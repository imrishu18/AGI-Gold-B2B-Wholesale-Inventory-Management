import { fireEvent } from "@testing-library/react-native";

import { renderWithProviders } from "@/test/helpers/render";

import type { PlacedOrder } from "../api/order-api";
import { OrderSuccessScreen } from "./order-success-screen";

function order(overrides: Partial<PlacedOrder> = {}): PlacedOrder {
  return {
    id: "mongo-order-1",
    orderId: "ORD-1001",
    customerId: "customer-1",
    customerName: "Sri Stores",
    products: [{ productId: "product-1", productName: "PVC Pipe", quantity: 2, price: 20, subtotal: 40 }],
    totalQuantity: 2,
    totalAmount: 40,
    orderStatus: "pending",
    paymentStatus: "pending",
    placedBy: "customer",
    stockReduced: false,
    ...overrides,
  };
}

describe("OrderSuccessScreen", () => {
  it("renders customer success from the returned order and no payment actions", async () => {
    const onContinue = jest.fn();
    const screen = await renderWithProviders(<OrderSuccessScreen order={order()} onContinue={onContinue} />);

    expect(screen.getByTestId("customer-order-success-screen")).toBeTruthy();
    expect(screen.getByText("Order placed successfully.")).toBeTruthy();
    expect(screen.getByText("ORD-1001")).toBeTruthy();
    expect(screen.getByText("Order Status")).toBeTruthy();
    expect(screen.getByText("Payment Status")).toBeTruthy();
    expect(screen.getAllByText("PENDING")).toHaveLength(2);
    expect(screen.getByText("Pending admin confirmation.")).toBeTruthy();
    expect(screen.getByText("Stock is reserved while the order awaits admin confirmation.")).toBeTruthy();
    expect(screen.queryByText(/Stock reserved until/)).toBeNull();
    expect(screen.getByText("Payment and delivery will be handled offline by the business team.")).toBeTruthy();
    expect(screen.getByText("PVC Pipe")).toBeTruthy();
    expect(screen.queryByText("Pay Now")).toBeNull();
    expect(screen.queryByText("View Order")).toBeNull();

    await fireEvent.press(screen.getByLabelText("Continue Shopping"));
    expect(onContinue).toHaveBeenCalledTimes(1);
  });

  it("shows active reservation deadline and 48-hour release guidance", async () => {
    const screen = await renderWithProviders(<OrderSuccessScreen order={order({ reservation: { status: "active", reservedAt: "2026-07-14T10:30:00.000Z", expiresAt: "2026-07-16T10:30:00.000Z", completedAt: null, reason: "order_placed" } })} onContinue={jest.fn()} />);

    expect(screen.getByText(/Stock reserved until/)).toBeTruthy();
    expect(screen.getByText("The order must be confirmed within 48 hours or the reserved stock will be released.")).toBeTruthy();
    expect(screen.getByText("Stock is reserved while the order awaits admin confirmation.")).toBeTruthy();
  });

  it("renders salesperson success using the returned customer snapshot", async () => {
    const onContinue = jest.fn();
    const screen = await renderWithProviders(<OrderSuccessScreen order={order({ placedBy: "salesperson", customerName: "Build Mart" })} onContinue={onContinue} />);

    expect(screen.getByTestId("salesperson-order-success-screen")).toBeTruthy();
    expect(screen.getByText("Placed for: Build Mart")).toBeTruthy();
    expect(screen.queryByText("Selected customer: Build Mart")).toBeNull();
    expect(screen.queryByText("Pay Now")).toBeNull();

    await fireEvent.press(screen.getByLabelText("Continue Selling"));
    expect(onContinue).toHaveBeenCalledTimes(1);
  });
  it("opens order detail from success using only the orderId", async () => {
    const onContinue = jest.fn();
    const onViewOrder = jest.fn();
    const screen = await renderWithProviders(<OrderSuccessScreen order={order({ invoice: { url: "https://example.test/invoice.pdf", publicId: "invoice" } })} onContinue={onContinue} onViewOrder={onViewOrder} />);

    await fireEvent.press(screen.getByLabelText("View Order"));

    expect(onViewOrder).toHaveBeenCalledTimes(1);
    expect(onViewOrder).toHaveBeenCalledWith("ORD-1001");
    expect(onViewOrder).not.toHaveBeenCalledWith(expect.objectContaining({ orderId: "ORD-1001" }));
    expect(onContinue).not.toHaveBeenCalled();
  });
});