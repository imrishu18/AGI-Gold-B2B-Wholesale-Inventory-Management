export const ORDER_STATUSES = {
  PENDING: "pending",
  CONFIRMED: "confirmed",
  SHIPPED: "shipped",
  DELIVERED: "delivered",
  CANCELLED: "cancelled",
} as const;

export const ORDER_STATUS_VALUES = Object.values(ORDER_STATUSES);

export type OrderStatus = (typeof ORDER_STATUS_VALUES)[number];
