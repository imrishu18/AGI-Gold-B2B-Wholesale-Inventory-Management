import mongoose, { type ClientSession, type QueryFilter, Types } from "mongoose";

import { ORDER_STATUSES, type OrderStatus } from "../constants/orderStatus";
import { ROLES, type Role } from "../constants/roles";
import { CartModel } from "../models/Cart.model";
import { CustomerModel } from "../models/Customer.model";
import { OrderModel, type Order } from "../models/Order.model";
import { ProductModel } from "../models/Product.model";
import { SalespersonModel } from "../models/Salesperson.model";
import { AppError } from "../utils/appError";
import { effectivePriceForCategory } from "../utils/effectivePricing";
import { generateOrderId } from "../utils/orderId";
import { canTransitionOrderStatus, recalculateOrderQuantities } from "../utils/orderRules";
import { createPaginationMeta } from "../utils/pagination";
import { createAdminNotification } from "./adminNotification.service";
import { deleteFile, uploadSingleFile } from "./cloudinary.service";
import { createOrderNotification, NOTIFICATION_TYPES } from "./orderNotification.service";
import {
  availableQuantityFor,
  consumeReservedStock,
  ensureExpiredReservationsCurrent,
  expireOneReservation,
  releaseReservedStock,
  reservationIsActive,
  reservationWindow,
  reserveStock,
  restoreConfirmedStock,
  withAvailableQuantity,
  type StockLineItem,
} from "./stockReservation.service";
import { ADMIN_NOTIFICATION_TYPES } from "../models/AdminNotification.model";

const money = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

const findOrder = async (code: string, session?: ClientSession) => {
  const query = OrderModel.findOne({ orderId: code });
  if (session) query.session(session);
  const order = await query;
  if (!order) throw new AppError("Order not found", 404);
  return order;
};

const orderItems = (order: { products: Array<{ productId: Types.ObjectId; quantity: number; productName?: string }> }): StockLineItem[] =>
  order.products.map((item) => ({ productId: item.productId, quantity: item.quantity, productName: item.productName }));

const createFromCart = async (userId: string, userType: "customer" | "salesperson", customerId: string) => {
  await ensureExpiredReservationsCurrent();
  const session = await mongoose.startSession();
  let created: unknown;
  try {
    await session.withTransaction(async () => {
      const customer = await CustomerModel.findOne({ _id: customerId, isActive: true }).session(session);
      if (!customer) throw new AppError("Active customer not found", 404);
      const cart = await CartModel.findOne({ userId, userType }).session(session);
      if (!cart?.items.length) throw new AppError("Cart is empty", 400);
      const productIds = cart.items.map((i: { productId: Types.ObjectId }) => i.productId);
      const products = await ProductModel.find({ _id: { $in: productIds }, isDeleted: false }).session(session);
      if (products.length !== cart.items.length) throw new AppError("Cart contains unavailable products", 409);
      const byId = new Map(products.map((p) => [p.id, p]));
      const snapshots = cart.items.map((item: { productId: Types.ObjectId; quantity: number }) => {
        const product = byId.get(item.productId.toString());
        if (!product) throw new AppError("Cart contains unavailable products", 409);
        const availableQuantity = availableQuantityFor(product);
        if (item.quantity > availableQuantity) {
          throw new AppError(
            `Only ${availableQuantity} units are currently available. Your cart contains ${item.quantity}.`,
            409,
            undefined,
            true,
            "INSUFFICIENT_AVAILABLE_STOCK",
            { requestedQuantity: item.quantity, availableQuantity, productName: product.name, productId: String(product._id) },
          );
        }
        const price = effectivePriceForCategory(product, customer.category);
        return { productId: product._id, productName: product.name, productImage: product.images[0], quantity: item.quantity, price, subtotal: money(price * item.quantity) };
      });
      await reserveStock(snapshots, session);
      const salesperson = userType === "salesperson" ? await SalespersonModel.findById(userId).session(session) : null;
      const orderId = await generateOrderId(session);
      const totalAmount = money(snapshots.reduce((n: number, i: { subtotal: number }) => n + i.subtotal, 0));
      const window = reservationWindow();
      const docs = await OrderModel.create([{
        orderId,
        customerId: customer._id,
        customerName: customer.name,
        customerPhone: customer.phone,
        customerEmail: customer.email,
        products: snapshots,
        totalQuantity: snapshots.reduce((n: number, i: { quantity: number }) => n + i.quantity, 0),
        totalAmount,
        placedBy: userType,
        salespersonId: salesperson?._id,
        salespersonName: salesperson?.name,
        orderStatus: ORDER_STATUSES.PENDING,
        paymentStatus: "pending",
        stockReduced: false,
        reservation: { status: "active", reservedAt: window.reservedAt, expiresAt: window.expiresAt, completedAt: null, reason: "order_placed" },
      }], { session });
      cart.items = [];
      await cart.save({ session });
      created = docs[0];
      await createAdminNotification(ADMIN_NOTIFICATION_TYPES.NEW_ORDER, "New Order Received", `Order ${orderId} placed by ${customer.name} for ?${totalAmount}`, String(docs[0]._id), session);
    });
    return created;
  } finally {
    await session.endSession();
  }
};

export const createCustomerOrder = (id: string) => createFromCart(id, "customer", id);
export const createSalespersonOrder = (id: string, customerId: string) => createFromCart(id, "salesperson", customerId);

const summary = (o: Record<string, unknown>) => {
  const products = o.products as Array<{ productName: string }> | undefined;
  return {
    id: String(o._id), orderId: o.orderId, customerName: o.customerName, customerPhone: o.customerPhone,
    customerEmail: o.customerEmail, productSummary: products?.length ? `${products[0].productName}${products.length > 1 ? ` + ${products.length - 1} more` : ""}` : "",
    totalQuantity: o.totalQuantity, totalAmount: o.totalAmount, orderStatus: o.orderStatus, paymentStatus: o.paymentStatus,
    invoice: o.invoice, placedBy: o.placedBy, salespersonName: o.salespersonName, reservation: o.reservation, createdAt: o.createdAt, updatedAt: o.updatedAt,
  };
};

export const listOrders = async (q: Record<string, unknown>, owner?: { role: Role; id: string }) => {
  await ensureExpiredReservationsCurrent();
  const page = Number(q.page), limit = Number(q.limit); const f: QueryFilter<Order> = {};
  if (owner) owner.role === ROLES.CUSTOMER ? f.customerId = owner.id : f.salespersonId = owner.id;
  if (q.search) { const e = String(q.search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); f.$or = ["orderId", "customerName", "customerPhone"].map(k => ({ [k]: { $regex: e, $options: "i" } })); }
  for (const k of ["orderStatus", "paymentStatus", "placedBy"] as const) if (q[k]) f[k] = q[k];
  const [rows, total] = await Promise.all([OrderModel.find(f).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean(), OrderModel.countDocuments(f)]);
  return { orders: rows.map(r => summary(r as unknown as Record<string, unknown>)), meta: createPaginationMeta(page, limit, total) };
};

export const getOrder = async (code: string, owner: { role: Role; id: string }) => {
  await ensureExpiredReservationsCurrent();
  const f: QueryFilter<Order> = { orderId: code }; if (owner.role === ROLES.CUSTOMER) f.customerId = owner.id; if (owner.role === ROLES.SALESPERSON) f.salespersonId = owner.id;
  const o = await OrderModel.findOne(f).select("-__v").lean();
  if (!o) throw new AppError("Order not found", 404);
  const productIds = o.products.map((p: any) => p.productId);
  const products = await ProductModel.find({ _id: { $in: productIds } }).lean();
  const productMap = new Map(products.map((product) => [product._id.toString(), withAvailableQuantity(product as unknown as Record<string, unknown>)]));
  o.products = o.products.map((p: any) => ({ ...p, availableQuantity: productMap.get(p.productId.toString())?.availableQuantity ?? 0 }));
  return o;
};

export const updateOrderStatus = async (code: string, next: OrderStatus, note?: string) => {
  const session = await mongoose.startSession();
  let result;
  let reservationExpired = false;
  let expiredOrderForNotification: { _id: unknown; customerId: unknown; orderId: string } | null = null;
  try {
    await session.withTransaction(async () => {
      const now = new Date();
      const order = await findOrder(code, session);
      const originalStatus = order.orderStatus as OrderStatus;
      const originalStockReduced = order.stockReduced;
      if (!canTransitionOrderStatus(originalStatus, next)) throw new AppError("Invalid order status transition", 409);

      if (originalStatus === ORDER_STATUSES.PENDING && next === ORDER_STATUSES.CONFIRMED) {
        if (!reservationIsActive(order, now)) {
          if (order.reservation?.status === "active" && order.reservation.expiresAt && new Date(order.reservation.expiresAt).getTime() <= now.getTime()) {
            expiredOrderForNotification = await expireOneReservation(order._id, now, session);
            reservationExpired = true;
            return;
          }
          throw new AppError("Order does not have an active stock reservation", 409, undefined, true, "RESERVATION_NOT_ACTIVE");
        }
        await consumeReservedStock(orderItems(order), session);
        order.orderStatus = ORDER_STATUSES.CONFIRMED;
        order.stockReduced = true;
        order.reservation = { status: "consumed", reservedAt: order.reservation?.reservedAt ?? null, expiresAt: order.reservation?.expiresAt ?? null, completedAt: now, reason: "confirmed" } as never;
      } else if (originalStatus === ORDER_STATUSES.PENDING && next === ORDER_STATUSES.CANCELLED) {
        if (order.reservation?.status === "active") await releaseReservedStock(orderItems(order), session);
        order.orderStatus = ORDER_STATUSES.CANCELLED;
        order.stockReduced = false;
        order.reservation = { status: "released", reservedAt: order.reservation?.reservedAt ?? null, expiresAt: order.reservation?.expiresAt ?? null, completedAt: now, reason: "pending_cancelled" } as never;
      } else if (originalStatus === ORDER_STATUSES.CONFIRMED && next === ORDER_STATUSES.CANCELLED && originalStockReduced) {
        await restoreConfirmedStock(orderItems(order), session);
        order.orderStatus = ORDER_STATUSES.CANCELLED;
        order.stockReduced = false;
      } else {
        order.orderStatus = next;
      }

      if (note !== undefined) order.adminNote = note;
      await order.save({ session });
      await createOrderNotification(order, next === ORDER_STATUSES.CANCELLED ? "Order cancelled" : "Order status updated", `Order ${order.orderId} is now ${next}.`, next === ORDER_STATUSES.CANCELLED ? NOTIFICATION_TYPES.ORDER_CANCELLED : NOTIFICATION_TYPES.ORDER_STATUS, session);
      result = order;
    });
    const expiredOrder = expiredOrderForNotification as { _id: unknown; customerId: unknown; orderId: string } | null;
    if (expiredOrder) {
      await createOrderNotification(expiredOrder, "Reservation expired", `Order ${expiredOrder.orderId} reservation expired.`, NOTIFICATION_TYPES.ORDER_CANCELLED)
        .catch((error) => console.error("Reservation expiry notification failed", {
          orderId: expiredOrder.orderId,
          error: error instanceof Error ? error.message : String(error),
        }));
    }
    if (reservationExpired) throw new AppError("Reservation has expired", 409, undefined, true, "RESERVATION_EXPIRED");
    return result;
  } finally {
    await session.endSession();
  }
};

export const updatePayment = async (code: string, status: string) => {
  const order = await findOrder(code);
  if (order.paymentStatus === status) return order;
  order.paymentStatus = status as never;
  await order.save();
  await createOrderNotification(order, "Payment status updated", `Payment for ${order.orderId} is now ${status}.`, NOTIFICATION_TYPES.PAYMENT_STATUS);
  return order;
};

export const updateQuantities = async (code: string, items: Array<{ productId: string; quantity: number }>, updatedAt?: string) => {
  await ensureExpiredReservationsCurrent();
  const session = await mongoose.startSession();
  let result;
  try {
    await session.withTransaction(async () => {
      const now = new Date();
      const order = await findOrder(code, session);
      if (!reservationIsActive(order, now)) throw new AppError("Quantity can only be edited while the reservation is active", 409, undefined, true, "RESERVATION_NOT_ACTIVE");
      if (updatedAt && new Date(order.updatedAt).getTime() !== new Date(updatedAt).getTime()) throw new AppError("Stale update. The order has been modified by someone else.", 409);
      const recalculated = recalculateOrderQuantities(order.orderStatus, order.products.map((product: { productId: Types.ObjectId; price: number; quantity: number }) => ({ productId: product.productId.toString(), price: product.price, quantity: product.quantity })), items);
      const currentById = new Map<string, number>(order.products.map((item: { productId: Types.ObjectId; quantity: number }) => [item.productId.toString(), item.quantity]));
      const increases = recalculated.items.filter((item) => item.quantity > (currentById.get(item.productId) ?? 0)).map((item) => ({ productId: item.productId, quantity: item.quantity - (currentById.get(item.productId) ?? 0) }));
      const decreases = recalculated.items.filter((item) => item.quantity < (currentById.get(item.productId) ?? 0)).map((item) => ({ productId: item.productId, quantity: (currentById.get(item.productId) ?? 0) - item.quantity }));
      if (increases.length) await reserveStock(increases, session);
      if (decreases.length) await releaseReservedStock(decreases, session);
      for (const product of order.products) {
        const updated = recalculated.items.find((item) => item.productId === product.productId.toString());
        if (!updated) throw new AppError("Invalid order products", 400);
        product.quantity = updated.quantity;
        product.subtotal = updated.subtotal;
      }
      order.totalQuantity = recalculated.totalQuantity;
      order.totalAmount = recalculated.totalAmount;
      await order.save({ session });
      await createOrderNotification(order, "Order quantity updated", `Quantities for ${order.orderId} were updated.`, NOTIFICATION_TYPES.ORDER_UPDATE, session);
      result = order;
    });
    return result;
  } finally {
    await session.endSession();
  }
};

export const uploadInvoice = async (code: string, file: Express.Multer.File) => {
  const order = await findOrder(code);
  const old = order.invoice?.publicId;
  const uploaded = await uploadSingleFile(file, "invoice");
  try { order.invoice = uploaded; await order.save(); } catch (error) { await deleteFile(uploaded.publicId).catch(() => undefined); throw error; }
  if (old) await deleteFile(old).catch(() => console.warn("Old invoice cleanup failed"));
  await createOrderNotification(order, "Invoice uploaded", `Invoice for ${order.orderId} is available.`, NOTIFICATION_TYPES.INVOICE);
  return order;
};
