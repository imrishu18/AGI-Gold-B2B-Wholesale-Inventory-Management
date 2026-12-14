export const CUSTOMER_CATEGORIES = {
  A: "A",
  B: "B",
  C: "C",
} as const;

export const CUSTOMER_CATEGORY_VALUES = Object.values(CUSTOMER_CATEGORIES);

export type CustomerCategory = (typeof CUSTOMER_CATEGORY_VALUES)[number];
