export const ROLES = {
  ADMIN: "admin",
  CUSTOMER: "customer",
  SALESPERSON: "salesperson",
} as const;

export const ROLE_VALUES = Object.values(ROLES);

export type Role = (typeof ROLE_VALUES)[number];
