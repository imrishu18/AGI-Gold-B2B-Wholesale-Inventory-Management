export const SALESPERSON_STATUSES = {
  PENDING: "pending",
  ACTIVE: "active",
  BLOCKED: "blocked",
} as const;

export const SALESPERSON_STATUS_VALUES = Object.values(SALESPERSON_STATUSES);

export type SalespersonStatus = (typeof SALESPERSON_STATUS_VALUES)[number];
