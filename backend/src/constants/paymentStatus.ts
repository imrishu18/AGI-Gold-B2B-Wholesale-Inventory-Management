export const PAYMENT_STATUSES = {
  PENDING: "pending",
  PAID: "paid",
  PARTIALLY_PAID: "partially_paid",
} as const;

export const PAYMENT_STATUS_VALUES = Object.values(PAYMENT_STATUSES);

export type PaymentStatus = (typeof PAYMENT_STATUS_VALUES)[number];
