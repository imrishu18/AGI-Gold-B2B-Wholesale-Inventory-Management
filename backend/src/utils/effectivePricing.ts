import type { CustomerCategory } from "../constants/customerCategory";
import { CUSTOMER_CATEGORY_VALUES } from "../constants/customerCategory";
import { AppError } from "./appError";

export interface TierPrices {
  priceA: number;
  priceB: number;
  priceC: number;
}

export const effectivePriceForCategory = (
  prices: TierPrices,
  category: CustomerCategory,
): number => {
  if (!CUSTOMER_CATEGORY_VALUES.includes(category)) {
    throw new AppError("Invalid customer category", 400);
  }
  return category === "A"
    ? prices.priceA
    : category === "B"
      ? prices.priceB
      : prices.priceC;
};
