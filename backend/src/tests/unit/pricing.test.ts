import { CustomerModel } from "../../models/Customer.model";
import { effectivePriceForCategory } from "../../utils/effectivePricing";
import { calculatePricing } from "../../utils/pricing";

describe("pricing", () => {
  it("stores direct tier prices when valid and positive", () => {
    expect(calculatePricing({ pricingMode: "direct", priceA: 10, priceB: 20, priceC: 30 }))
      .toEqual({ pricingMode: "direct", priceA: 10, priceB: 20, priceC: 30 });
  });

  it.each(["priceA", "priceB", "priceC"] as const)("requires direct %s to be positive", (field) => {
    const input = { pricingMode: "direct" as const, priceA: 10, priceB: 20, priceC: 30 };
    delete input[field];
    expect(() => calculatePricing(input)).toThrow(`${field} must be a positive number greater than 0`);
  });

  it("rejects zero, negative and non-finite direct prices", () => {
    expect(() => calculatePricing({ pricingMode: "direct", priceA: 0, priceB: 2, priceC: 3 })).toThrow("priceA must be a positive number greater than 0");
    expect(() => calculatePricing({ pricingMode: "direct", priceA: -1, priceB: 2, priceC: 3 })).toThrow();
    expect(() => calculatePricing({ pricingMode: "direct", priceA: Number.NaN, priceB: 2, priceC: 3 })).toThrow();
  });

  it("calculates discount tiers and boundary discounts", () => {
    expect(calculatePricing({ pricingMode: "discount", basePrice: 100, discountA: 0, discountB: 12.5, discountC: 100 }))
      .toEqual({ pricingMode: "discount", basePrice: 100, discountA: 0, discountB: 12.5, discountC: 100, priceA: 100, priceB: 87.5, priceC: 0 });
  });

  it.each(["basePrice", "discountA", "discountB", "discountC"] as const)("requires discount %s", (field) => {
    const input = { pricingMode: "discount" as const, basePrice: 100, discountA: 10, discountB: 20, discountC: 30 };
    delete input[field];
    expect(() => calculatePricing(input)).toThrow();
  });

  it("rejects discounts outside 0-100", () => {
    expect(() => calculatePricing({ pricingMode: "discount", basePrice: 100, discountA: -1, discountB: 0, discountC: 0 })).toThrow();
    expect(() => calculatePricing({ pricingMode: "discount", basePrice: 100, discountA: 101, discountB: 0, discountC: 0 })).toThrow();
  });

  it.each([["A", 10], ["B", 20], ["C", 30]] as const)("maps category %s to its selected-customer tier", (category, expected) => {
    expect(effectivePriceForCategory({ priceA: 10, priceB: 20, priceC: 30 }, category)).toBe(expected);
  });

  it("rejects an invalid customer category", () => {
    expect(() => effectivePriceForCategory({ priceA: 1, priceB: 2, priceC: 3 }, "D" as "A")).toThrow("Invalid customer category");
  });
  it("keeps customer category C as the schema default", () => {
    const categoryPath = CustomerModel.schema.path("category");
    expect(categoryPath.getDefault(undefined, false)).toBe("C");
  });
});
