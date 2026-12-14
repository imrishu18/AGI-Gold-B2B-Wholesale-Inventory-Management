export const NOTIFICATION_TYPES = {
  ORDER_STATUS: "order_status",
  PAYMENT_STATUS: "payment_status",
  INVOICE: "invoice",
  ORDER_UPDATE: "order_update",
  ORDER_CANCELLED: "order_cancelled",
} as const;

export const NOTIFICATION_TYPE_VALUES = Object.values(NOTIFICATION_TYPES);

export type NotificationType = (typeof NOTIFICATION_TYPE_VALUES)[number];
