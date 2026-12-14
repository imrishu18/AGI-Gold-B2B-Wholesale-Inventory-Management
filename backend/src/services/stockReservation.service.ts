import mongoose, { type ClientSession, Types } from "mongoose";

import { env } from "../config/env";
import { ORDER_STATUSES } from "../constants/orderStatus";
import { OrderModel } from "../models/Order.model";
import { ProductModel } from "../models/Product.model";
import { AppError } from "../utils/appError";
import { createOrderNotification, NOTIFICATION_TYPES } from "./orderNotification.service";

export type ReservationReason =
  | "order_placed"
  | "confirmed"
  | "pending_cancelled"
  | "admin_rejected"
  | "reservation_expired"
  | "migration";

export interface StockLineItem {
  productId: Types.ObjectId | string;
  quantity: number;
  productName?: string;
}

export const availableQuantityFor = (product: { quantity: number; reservedQuantity?: number | null }): number =>
  Math.max(0, product.quantity - (product.reservedQuantity ?? 0));

export const withAvailableQuantity = <T extends Record<string, unknown>>(product: T): T & { availableQuantity: number } => ({
  ...product,
  reservedQuantity: Number(product.reservedQuantity ?? 0),
  availableQuantity: availableQuantityFor({
    quantity: Number(product.quantity ?? 0),
    reservedQuantity: Number(product.reservedQuantity ?? 0),
  }),
});

export const reservationWindow = (now = new Date()) => ({
  reservedAt: now,
  expiresAt: new Date(now.getTime() + env.STOCK_RESERVATION_HOURS * 60 * 60 * 1000),
});

const sortedItems = (items: readonly StockLineItem[]): StockLineItem[] =>
  [...items].sort((a, b) => String(a.productId).localeCompare(String(b.productId)));

const stockConflict = async (item: StockLineItem, session: ClientSession): Promise<AppError> => {
  const product = await ProductModel.findById(item.productId).select("name quantity reservedQuantity").session(session).lean();
  return new AppError(
    `Only ${availableQuantityFor(product ?? { quantity: 0, reservedQuantity: 0 })} units are currently available. Your cart contains ${item.quantity}.`,
    409,
    undefined,
    true,
    "INSUFFICIENT_AVAILABLE_STOCK",
    {
      productId: String(item.productId),
      productName: product?.name ?? item.productName ?? "Product",
      requestedQuantity: item.quantity,
      availableQuantity: availableQuantityFor(product ?? { quantity: 0, reservedQuantity: 0 }),
    },
  );
};

export const reserveStock = async (items: readonly StockLineItem[], session: ClientSession): Promise<void> => {
  for (const item of sortedItems(items)) {
    const updated = await ProductModel.findOneAndUpdate(
      {
        _id: item.productId,
        isDeleted: false,
        $expr: {
          $gte: [
            { $subtract: ["$quantity", { $ifNull: ["$reservedQuantity", 0] }] },
            item.quantity,
          ],
        },
      },
      { $inc: { reservedQuantity: item.quantity } },
      { session, new: true },
    );
    if (!updated) throw await stockConflict(item, session);
  }
};

export const releaseReservedStock = async (items: readonly StockLineItem[], session: ClientSession): Promise<void> => {
  for (const item of sortedItems(items)) {
    const updated = await ProductModel.updateOne(
      { _id: item.productId, reservedQuantity: { $gte: item.quantity } },
      { $inc: { reservedQuantity: -item.quantity } },
      { session },
    );
    if (updated.modifiedCount !== 1) {
      throw new AppError("Reserved stock cannot be released safely", 409, undefined, true, "RESERVATION_RELEASE_CONFLICT", { productId: String(item.productId) });
    }
  }
};

export const consumeReservedStock = async (items: readonly StockLineItem[], session: ClientSession): Promise<void> => {
  for (const item of sortedItems(items)) {
    const updated = await ProductModel.findOneAndUpdate(
      { _id: item.productId, quantity: { $gte: item.quantity }, reservedQuantity: { $gte: item.quantity } },
      { $inc: { quantity: -item.quantity, reservedQuantity: -item.quantity } },
      { session, returnDocument: "before" },
    );
    if (!updated) throw new AppError(`Insufficient reserved stock for ${item.productName ?? item.productId}`, 409, undefined, true, "INSUFFICIENT_RESERVED_STOCK");
  }
};

export const restoreConfirmedStock = async (items: readonly StockLineItem[], session: ClientSession): Promise<void> => {
  for (const item of sortedItems(items)) {
    await ProductModel.updateOne({ _id: item.productId }, { $inc: { quantity: item.quantity } }, { session });
  }
};

export const reservationIsActive = (order: { reservation?: { status?: string; expiresAt?: Date | string | null } }, now = new Date()): boolean =>
  order.reservation?.status === "active" && !!order.reservation.expiresAt && new Date(order.reservation.expiresAt).getTime() > now.getTime();

const orderItems = (order: { products: Array<{ productId: Types.ObjectId; quantity: number; productName?: string }> }): StockLineItem[] =>
  order.products.map((item) => ({ productId: item.productId, quantity: item.quantity, productName: item.productName }));

type ExpiredReservationOrder = {
  _id: unknown;
  customerId: unknown;
  orderId: string;
  products: Array<{ productId: Types.ObjectId; quantity: number; productName?: string }>;
};

const notifyReservationExpired = async (order: { _id: unknown; customerId: unknown; orderId: string }): Promise<void> => {
  try {
    await createOrderNotification(order, "Reservation expired", `Order ${order.orderId} reservation expired.`, NOTIFICATION_TYPES.ORDER_CANCELLED);
  } catch (error) {
    console.error("Reservation expiry notification failed", {
      orderId: order.orderId,
      error: error instanceof Error ? error.message : String(error),
    });
  }
};

export const expireOneReservation = async (orderId: Types.ObjectId | string, now = new Date(), session: ClientSession): Promise<ExpiredReservationOrder | null> => {
  const order = await OrderModel.findOneAndUpdate(
    { _id: orderId, orderStatus: ORDER_STATUSES.PENDING, "reservation.status": "active", "reservation.expiresAt": { $lte: now }, stockReduced: false },
    { $set: { "reservation.status": "expired", "reservation.reason": "reservation_expired", "reservation.completedAt": now, orderStatus: ORDER_STATUSES.CANCELLED, stockReduced: false } },
    { session, new: true },
  );
  if (!order) return null;
  await releaseReservedStock(orderItems(order), session);
  return order;
};

export const expireDueReservations = async (now = new Date(), batchSize = 50): Promise<number> => {
  const due = await OrderModel.find({ orderStatus: ORDER_STATUSES.PENDING, "reservation.status": "active", "reservation.expiresAt": { $lte: now }, stockReduced: false })
    .select("_id")
    .sort({ "reservation.expiresAt": 1, _id: 1 })
    .limit(batchSize)
    .lean();
  let expired = 0;
  for (const item of due) {
    const session = await mongoose.startSession();
    let expiredOrder: ExpiredReservationOrder | null = null;
    try {
      await session.withTransaction(async () => {
        expiredOrder = await expireOneReservation(item._id, now, session);
      });
      if (expiredOrder) {
        expired += 1;
        await notifyReservationExpired(expiredOrder);
      }
    } catch (error) {
      console.error("Reservation expiry failed for order", {
        orderId: String(item._id),
        error: error instanceof Error ? error.message : String(error),
      });
    } finally {
      await session.endSession();
    }
  }
  return expired;
};

let reservationSweepTimer: NodeJS.Timeout | undefined;
let reservationSweepRunning = false;
let catchUpPromise: Promise<void> | undefined;
let lastCatchUpStartedAt = 0;
const REQUEST_CATCH_UP_THROTTLE_MS = 45_000;

export const ensureExpiredReservationsCurrent = async (now = new Date()): Promise<void> => {
  if (catchUpPromise) return catchUpPromise;
  const timestamp = now.getTime();
  if (timestamp - lastCatchUpStartedAt < REQUEST_CATCH_UP_THROTTLE_MS) return;
  lastCatchUpStartedAt = timestamp;
  catchUpPromise = expireDueReservations(now)
    .then(() => undefined)
    .catch((error) => {
      console.error("Reservation expiry catch-up failed", error instanceof Error ? error.message : error);
    })
    .finally(() => {
      catchUpPromise = undefined;
    });
  return catchUpPromise;
};

export const resetReservationExpiryCatchUpForTests = (): void => {
  catchUpPromise = undefined;
  lastCatchUpStartedAt = 0;
};

export const startReservationExpiryWorker = (): void => {
  if (reservationSweepTimer || env.NODE_ENV === "test") return;
  const sweep = async () => {
    if (reservationSweepRunning) return;
    reservationSweepRunning = true;
    try { await expireDueReservations(); } catch (error) { console.error("Reservation expiry sweep failed", error); } finally { reservationSweepRunning = false; }
  };
  reservationSweepTimer = setInterval(() => { void sweep(); }, env.STOCK_RESERVATION_SWEEP_INTERVAL_MS);
  reservationSweepTimer.unref?.();
};

export const stopReservationExpiryWorker = (): void => {
  if (reservationSweepTimer) clearInterval(reservationSweepTimer);
  reservationSweepTimer = undefined;
};
