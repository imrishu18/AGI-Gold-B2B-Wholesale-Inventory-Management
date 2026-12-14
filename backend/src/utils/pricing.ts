import { AppError } from "./appError";

export type PricingMode = "direct" | "discount";

export interface PricingInput {
  pricingMode: PricingMode;
  priceA?: number;
  priceB?: number;
  priceC?: number;
  basePrice?: number;
  discountA?: number;
  discountB?: number;
  discountC?: number;
}

export interface CalculatedPricing {
  pricingMode: PricingMode;
  priceA: number;
  priceB: number;
  priceC: number;
  basePrice?: number;
  discountA?: number;
  discountB?: number;
  discountC?: number;
}

const roundMoney = (value: number): number =>
  Math.round((value + Number.EPSILON) * 100) / 100;

const requireNonNegative = (
  value: number | undefined,
  field: string,
): number => {
  if (value === undefined || !Number.isFinite(value) || value < 0) {
    throw new AppError(`${field} must be a non-negative number`, 400);
  }
  return value;
};

const requirePositive = (
  value: number | undefined,
  field: string,
): number => {
  if (value === undefined || !Number.isFinite(value) || value <= 0) {
    throw new AppError(`${field} must be a positive number greater than 0`, 400);
  }
  return value;
};

const requireDiscount = (
  value: number | undefined,
  field: string,
): number => {
  const discount = requireNonNegative(value, field);
  if (discount > 100) {
    throw new AppError(`${field} must be between 0 and 100`, 400);
  }
  return discount;
};

export const calculatePricing = (
  input: PricingInput,
): CalculatedPricing => {
  if (input.pricingMode === "direct") {
    return {
      pricingMode: "direct",
      priceA: requirePositive(input.priceA, "priceA"),
      priceB: requirePositive(input.priceB, "priceB"),
      priceC: requirePositive(input.priceC, "priceC"),
    };
  }

  const basePrice = requirePositive(input.basePrice, "basePrice");
  const discountA = requireDiscount(input.discountA, "discountA");
  const discountB = requireDiscount(input.discountB, "discountB");
  const discountC = requireDiscount(input.discountC, "discountC");
  const discounted = (discount: number): number =>
    roundMoney(basePrice - (basePrice * discount) / 100);

  return {
    pricingMode: "discount",
    basePrice,
    discountA,
    discountB,
    discountC,
    priceA: discounted(discountA),
    priceB: discounted(discountB),
    priceC: discounted(discountC),
  };
};
