import { buildOrderNotificationContent } from "../../utils/notificationEvent";

describe("order notification content", () => {
  it.each([
    ["confirmed", "order_status"],
    ["shipped", "order_status"],
    ["delivered", "order_status"],
    ["cancelled", "order_cancelled"],
    ["payment_changed", "payment_status"],
    ["invoice_uploaded", "invoice"],
    ["invoice_reuploaded", "invoice"],
    ["quantity_updated", "order_update"],
  ] as const)("maps %s", (event, type) => {
    const content = buildOrderNotificationContent(event, "ORD-000001");
    expect(content).toMatchObject({ type, orderCode: "ORD-000001", userType: "customer" });
    expect(content.title).not.toHaveLength(0);
    expect(content.message).toContain("ORD-000001");
  });

  it("rejects unsupported runtime events", () => {
    expect(() => buildOrderNotificationContent("unknown" as "confirmed", "ORD-1")).toThrow();
  });
});
