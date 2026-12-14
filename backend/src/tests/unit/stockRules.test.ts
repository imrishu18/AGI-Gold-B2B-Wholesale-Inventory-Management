import {
  shouldReduceStockOnTransition,
  stockAfterCancellation,
  stockAfterConfirmation,
  validateStockAvailability,
} from "../../utils/orderRules";

describe("stock rules", () => {
  it("does not reduce stock on order placement or payment-only changes", () => {
    expect(shouldReduceStockOnTransition("pending", "pending", false)).toBe(false);
    expect(shouldReduceStockOnTransition("confirmed", "confirmed", true)).toBe(false);
  });

  it("calculates confirmation and cancellation stock", () => {
    expect(stockAfterConfirmation(10, 3)).toBe(7);
    expect(stockAfterCancellation(7, 3)).toBe(10);
  });

  it("rejects insufficient stock and invalid requested quantity", () => {
    expect(() => stockAfterConfirmation(2, 3)).toThrow("Insufficient stock");
    expect(() => stockAfterConfirmation(2, 0)).toThrow("Insufficient stock");
  });

  it("rejects an entire multi-product availability decision", () => {
    expect(() => validateStockAvailability([
      { productId: "one", requested: 2, available: 10 },
      { productId: "two", requested: 5, available: 4 },
    ])).toThrow("Insufficient stock for two");
  });
});
