import {
  canTransitionOrderStatus,
  shouldReduceStockOnTransition,
  shouldRestoreStockOnTransition,
} from "../../utils/orderRules";

describe("order status transitions", () => {
  it.each([
    ["pending", "confirmed"],
    ["pending", "cancelled"],
    ["confirmed", "shipped"],
    ["confirmed", "cancelled"],
    ["shipped", "delivered"],
  ] as const)("allows %s -> %s", (current, next) => {
    expect(canTransitionOrderStatus(current, next)).toBe(true);
  });

  it.each([
    ["shipped", "cancelled"],
    ["delivered", "cancelled"],
    ["cancelled", "pending"],
    ["cancelled", "confirmed"],
    ["delivered", "shipped"],
    ["confirmed", "pending"],
    ["pending", "shipped"],
    ["pending", "delivered"],
    ["shipped", "confirmed"],
    ["pending", "pending"],
  ] as const)("rejects %s -> %s", (current, next) => {
    expect(canTransitionOrderStatus(current, next)).toBe(false);
  });

  it("only reduces and restores stock for the correct transitions", () => {
    expect(shouldReduceStockOnTransition("pending", "confirmed", false)).toBe(true);
    expect(shouldReduceStockOnTransition("pending", "confirmed", true)).toBe(false);
    expect(shouldReduceStockOnTransition("pending", "cancelled", false)).toBe(false);
    expect(shouldRestoreStockOnTransition("confirmed", "cancelled", true)).toBe(true);
    expect(shouldRestoreStockOnTransition("pending", "cancelled", false)).toBe(false);
  });

  it("exhaustively rejects every transition outside the documented allow-list", () => {
    const statuses = ["pending", "confirmed", "shipped", "delivered", "cancelled"] as const;
    const allowed = new Set([
      "pending:confirmed", "pending:cancelled", "confirmed:shipped",
      "confirmed:cancelled", "shipped:delivered",
    ]);
    for (const current of statuses) {
      for (const next of statuses) {
        expect(canTransitionOrderStatus(current, next)).toBe(allowed.has(`${current}:${next}`));
      }
    }
  });});
