import { formatOrderId } from "../../utils/orderId";

describe("formatOrderId", () => {
  it.each([[1, "ORD-000001"], [12, "ORD-000012"], [123, "ORD-000123"], [999999, "ORD-999999"]])(
    "formats %i",
    (sequence, expected) => expect(formatOrderId(sequence)).toBe(expected),
  );

  it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])(
    "rejects invalid sequence %s",
    (sequence) => expect(() => formatOrderId(sequence)).toThrow("positive safe integer"),
  );

  it("rejects a runtime string without database access", () => {
    expect(() => formatOrderId("1" as unknown as number)).toThrow("positive safe integer");
  });});
