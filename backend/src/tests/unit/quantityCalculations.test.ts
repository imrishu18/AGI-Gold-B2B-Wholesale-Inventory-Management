import { recalculateOrderQuantities } from "../../utils/orderRules";

const existing = [
  { productId: "a", price: 10.25, quantity: 1 },
  { productId: "b", price: 5, quantity: 2 },
];

describe("order quantity calculations", () => {
  it("recalculates subtotals and totals", () => {
    expect(recalculateOrderQuantities("pending", existing, [
      { productId: "a", quantity: 2 },
      { productId: "b", quantity: 3 },
    ])).toEqual({
      items: [
        { productId: "a", price: 10.25, quantity: 2, subtotal: 20.5 },
        { productId: "b", price: 5, quantity: 3, subtotal: 15 },
      ],
      totalQuantity: 5,
      totalAmount: 35.5,
    });
  });

  it.each(["confirmed", "shipped", "delivered", "cancelled"] as const)(
    "rejects edits for %s orders",
    (status) => expect(() => recalculateOrderQuantities(status, existing, [])).toThrow("pending orders"),
  );

  it("rejects quantity below one", () => {
    expect(() => recalculateOrderQuantities("pending", existing, [
      { productId: "a", quantity: 0 },
      { productId: "b", quantity: 2 },
    ])).toThrow("positive integer");
  });

  it("cannot add, remove, duplicate, or replace products", () => {
    expect(() => recalculateOrderQuantities("pending", existing, [{ productId: "a", quantity: 1 }])).toThrow("provided exactly once");
    expect(() => recalculateOrderQuantities("pending", existing, [
      { productId: "a", quantity: 1 }, { productId: "c", quantity: 1 },
    ])).toThrow("provided exactly once");
    expect(() => recalculateOrderQuantities("pending", existing, [
      { productId: "a", quantity: 1 }, { productId: "a", quantity: 2 },
    ])).toThrow("provided exactly once");
  });
});
