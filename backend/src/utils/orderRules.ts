import type { OrderStatus } from "../constants/orderStatus";
import { AppError } from "./appError";

const transitions: Readonly<Record<OrderStatus, readonly OrderStatus[]>> = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["shipped", "cancelled"],
  shipped: ["delivered"],
  delivered: [],
  cancelled: [],
};

export const canTransitionOrderStatus = (
  current: OrderStatus,
  next: OrderStatus,
): boolean => transitions[current].includes(next);

export const shouldReduceStockOnTransition = (
  current: OrderStatus,
  next: OrderStatus,
  stockReduced: boolean,
): boolean => current === "pending" && next === "confirmed" && !stockReduced;

export const shouldRestoreStockOnTransition = (
  current: OrderStatus,
  next: OrderStatus,
  stockReduced: boolean,
): boolean => current === "confirmed" && next === "cancelled" && stockReduced;

export interface StockRequirement {
  productId: string;
  requested: number;
  available: number;
}

export const validateStockAvailability = (
  requirements: readonly StockRequirement[],
): void => {
  const unavailable = requirements.find(
    ({ requested, available }) =>
      !Number.isInteger(requested) || requested < 1 || available < requested,
  );
  if (unavailable) {
    throw new AppError(`Insufficient stock for ${unavailable.productId}`, 409);
  }
};

export const stockAfterConfirmation = (
  available: number,
  requested: number,
): number => {
  validateStockAvailability([{ productId: "product", requested, available }]);
  return available - requested;
};

export const stockAfterCancellation = (
  available: number,
  ordered: number,
): number => available + ordered;

export interface OrderQuantityItem {
  productId: string;
  price: number;
  quantity: number;
}

export interface QuantityUpdate {
  productId: string;
  quantity: number;
}

export interface RecalculatedOrder {
  items: Array<OrderQuantityItem & { subtotal: number }>;
  totalQuantity: number;
  totalAmount: number;
}

const money = (value: number): number =>
  Math.round((value + Number.EPSILON) * 100) / 100;

export const recalculateOrderQuantities = (
  status: OrderStatus,
  existing: readonly OrderQuantityItem[],
  updates: readonly QuantityUpdate[],
): RecalculatedOrder => {
  if (status !== "pending") {
    throw new AppError("Quantity can only be edited for pending orders", 409);
  }
  const updateIds = new Set(updates.map(({ productId }) => productId));
  if (
    updates.length !== existing.length ||
    updateIds.size !== existing.length ||
    existing.some(({ productId }) => !updateIds.has(productId))
  ) {
    throw new AppError("All existing order products must be provided exactly once", 400);
  }
  const byId = new Map(updates.map((update) => [update.productId, update]));
  const items = existing.map((item) => {
    const update = byId.get(item.productId);
    if (!update || !Number.isInteger(update.quantity) || update.quantity < 1) {
      throw new AppError("Order quantity must be a positive integer", 400);
    }
    return {
      ...item,
      quantity: update.quantity,
      subtotal: money(item.price * update.quantity),
    };
  });
  return {
    items,
    totalQuantity: items.reduce((total, item) => total + item.quantity, 0),
    totalAmount: money(items.reduce((total, item) => total + item.subtotal, 0)),
  };
};
