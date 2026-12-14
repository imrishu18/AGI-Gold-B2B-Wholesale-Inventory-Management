import type { ApiClient } from "@/shared/api";

import { createCustomerOrder, createSalespersonOrder, getOrderDetail, listMyOrders, ordersQueryKeys, type PlacedOrder } from "./order-api";

type RequestConfig = { method?: string; url: string; data?: unknown; params?: unknown; signal?: AbortSignal };
type TestApiClient = ApiClient & {
  requestMock: jest.Mock<Promise<{ success: true; message: string; data: unknown; meta?: unknown }>, [RequestConfig, { parse(value: unknown): unknown }]>;
};

function order(overrides: Partial<PlacedOrder> = {}) {
  return {
    order: {
      id: "mongo-order-1",
      orderId: "ORD-1001",
      customerId: "customer-1",
      customerName: "Sri Stores",
      customerPhone: "9999999999",
      customerEmail: "sri@example.test",
      products: [
        {
          productId: "product-1",
          productName: "PVC Pipe",
          productImage: { url: "https://example.test/pipe.png", publicId: "pipe" },
          quantity: 2,
          price: 20,
          subtotal: 40,
        },
      ],
      totalQuantity: 2,
      totalAmount: 40,
      orderStatus: "pending" as const,
      paymentStatus: "pending" as const,
      placedBy: "customer" as const,
      stockReduced: false,
      createdAt: "2026-07-14T00:00:00.000Z",
      updatedAt: "2026-07-14T00:00:00.000Z",
      ...overrides,
    },
  };
}

const activeReservation = {
  status: "active" as const,
  reservedAt: "2026-07-14T00:00:00.000Z",
  expiresAt: "2026-07-14T00:15:00.000Z",
  completedAt: null,
  reason: "order_placed",
};

const expiredReservation = {
  status: "expired" as const,
  reservedAt: "2026-07-14T00:00:00.000Z",
  expiresAt: "2026-07-14T00:15:00.000Z",
  completedAt: null,
  reason: "reservation_expired",
};

const consumedReservation = {
  status: "consumed" as const,
  reservedAt: "2026-07-14T00:00:00.000Z",
  expiresAt: "2026-07-14T00:15:00.000Z",
  completedAt: "2026-07-14T00:10:00.000Z",
  reason: "order_confirmed",
};

function orderSummary(overrides: Record<string, unknown> = {}) {
  return {
    id: "mongo-order-1",
    orderId: "ORD-1001",
    customerName: "Sri Stores",
    customerPhone: "9999999999",
    customerEmail: "sri@example.test",
    productSummary: "PVC Pipe +1 more",
    totalQuantity: 3,
    totalAmount: 55,
    orderStatus: "pending",
    paymentStatus: "pending",
    placedBy: "salesperson",
    invoice: { url: "https://example.test/invoice.pdf", publicId: "invoice" },
    createdAt: "2026-07-14T00:00:00.000Z",
    updatedAt: "2026-07-14T00:00:00.000Z",
    ...overrides,
  };
}

function createApiClient(response: unknown = order(), meta?: unknown): TestApiClient {
  const request: TestApiClient["requestMock"] = jest.fn(async (_config, schema) => ({
    success: true as const,
    message: "ok",
    data: schema.parse(response),
    meta,
  }));
  return { raw: {} as ApiClient["raw"], upload: jest.fn() as ApiClient["upload"], request: request as unknown as ApiClient["request"], requestMock: request };
}

describe("Order API contract", () => {
  it("creates a customer order with the backend cart source and no invented totals", async () => {
    const api = createApiClient();

    const placed = await createCustomerOrder(api);

    expect(api.requestMock).toHaveBeenCalledWith({ method: "POST", url: "/orders" }, expect.any(Object));
    expect(api.requestMock.mock.calls[0]![0]).not.toHaveProperty("data");
    expect(placed).toMatchObject({ orderId: "ORD-1001", orderStatus: "pending", paymentStatus: "pending", stockReduced: false });
    expect(placed.products[0]).toMatchObject({ productName: "PVC Pipe", price: 20, subtotal: 40 });
  });

  it("creates a salesperson on-behalf order with only customerId", async () => {
    const api = createApiClient(order({ placedBy: "salesperson", salespersonId: "sales-1", salespersonName: "Rakesh" }));

    const placed = await createSalespersonOrder(api, { customerId: "customer-2" });

    expect(api.requestMock).toHaveBeenCalledWith({ method: "POST", url: "/orders/on-behalf", data: { customerId: "customer-2" } }, expect.any(Object));
    expect(api.requestMock.mock.calls[0]![0].data).toEqual({ customerId: "customer-2" });
    expect(api.requestMock.mock.calls[0]![0].data).not.toMatchObject({ totalAmount: expect.anything(), salespersonId: expect.anything() });
    expect(placed.placedBy).toBe("salesperson");
  });

  it("lists my orders with exact route, pagination params, AbortSignal, and parsed meta", async () => {
    const meta = { page: 2, limit: 10, total: 21, totalPages: 3 };
    const api = createApiClient({ orders: [orderSummary()] }, meta);
    const signal = new AbortController().signal;

    const page = await listMyOrders(api, { page: 2, limit: 10 }, signal);

    expect(api.requestMock).toHaveBeenCalledWith({ method: "GET", url: "/orders/my-orders", params: { page: 2, limit: 10 }, signal }, expect.any(Object));
    expect(page.meta).toEqual(meta);
    expect(page.orders[0]).toMatchObject({ orderId: "ORD-1001", productSummary: "PVC Pipe +1 more", orderStatus: "pending", paymentStatus: "pending" });
    expect(page.orders[0]).not.toHaveProperty("customerPhone");
    expect(page.orders[0]).not.toHaveProperty("customerEmail");
  });

  it("gets owner-scoped order detail with exact route, encoded orderId, AbortSignal, snapshots, note, and invoice", async () => {
    const api = createApiClient(order({ orderId: "ORD 1001/2", invoice: { url: "https://example.test/invoice.pdf", publicId: "invoice" }, adminNote: "Packed after confirmation." }));
    const signal = new AbortController().signal;

    const detail = await getOrderDetail(api, "ORD 1001/2", signal);

    expect(api.requestMock).toHaveBeenCalledWith({ method: "GET", url: "/orders/ORD%201001%2F2", signal }, expect.any(Object));
    expect(detail).toMatchObject({ orderId: "ORD 1001/2", customerName: "Sri Stores", orderStatus: "pending", paymentStatus: "pending", adminNote: "Packed after confirmation." });
    expect(detail.products[0]).toMatchObject({ productName: "PVC Pipe", quantity: 2, price: 20, subtotal: 40 });
    expect(detail.invoice).toMatchObject({ url: "https://example.test/invoice.pdf" });
    expect(api.requestMock.mock.calls[0]![0].url).not.toContain("products");
  });

  it("parses salesperson order detail without changing owner-scoped backend shape", async () => {
    const api = createApiClient(order({ placedBy: "salesperson", salespersonId: "sales-1", salespersonName: "Rakesh", invoice: null }));

    const detail = await getOrderDetail(api, "ORD-1001");

    expect(detail).toMatchObject({ placedBy: "salesperson", salespersonId: "sales-1", salespersonName: "Rakesh", invoice: null });
  });

  it("preserves future backend order and payment statuses", async () => {
    const listApi = createApiClient({ orders: [orderSummary({ orderStatus: "awaiting_admin_review", paymentStatus: "manual-review", totalAmount: 123.45 })] });
    await expect(listMyOrders(listApi, { page: 1, limit: 10 })).resolves.toMatchObject({
      orders: [{ orderStatus: "awaiting_admin_review", paymentStatus: "manual-review", totalAmount: 123.45 }],
    });

    const detailApi = createApiClient(order({ orderStatus: "awaiting_admin_review", paymentStatus: "manual-review", totalAmount: 123.45 }));
    await expect(getOrderDetail(detailApi, "ORD-1001")).resolves.toMatchObject({
      orderStatus: "awaiting_admin_review",
      paymentStatus: "manual-review",
      totalAmount: 123.45,
    });
  });
  it("preserves order reservation metadata across create, list, and detail responses", async () => {
    await expect(createCustomerOrder(createApiClient(order({ reservation: activeReservation })))).resolves.toMatchObject({
      reservation: activeReservation,
    });

    await expect(listMyOrders(createApiClient({ orders: [orderSummary({ reservation: expiredReservation })] }), { page: 1, limit: 10 }))
      .resolves.toMatchObject({ orders: [expect.objectContaining({ reservation: expiredReservation })] });

    await expect(getOrderDetail(createApiClient(order({ reservation: consumedReservation })), "ORD-1001"))
      .resolves.toMatchObject({ reservation: consumedReservation });
  });

  it("accepts legacy orders without reservation metadata and rejects invalid reservation status", async () => {
    const legacyDetail = await getOrderDetail(createApiClient(order()), "ORD-1001");
    expect(legacyDetail.reservation).toBeUndefined();

    await expect(getOrderDetail(createApiClient(order({ reservation: { ...activeReservation, status: "unknown" } as never })), "ORD-1001"))
      .rejects.toThrow();
  });

  it("isolates query keys by role, user, page, limit, and detail order", () => {
    expect(ordersQueryKeys.myOrdersPage({ role: "customer", userId: "customer-1" }, { page: 1, limit: 10 }))
      .not.toEqual(ordersQueryKeys.myOrdersPage({ role: "salesperson", userId: "customer-1" }, { page: 1, limit: 10 }));
    expect(ordersQueryKeys.myOrdersPage({ role: "salesperson", userId: "sales-1" }, { page: 1, limit: 10 }))
      .not.toEqual(ordersQueryKeys.myOrdersPage({ role: "salesperson", userId: "sales-2" }, { page: 1, limit: 10 }));
    expect(ordersQueryKeys.myOrdersPage({ role: "customer", userId: "customer-1" }, { page: 1, limit: 10 }))
      .not.toEqual(ordersQueryKeys.myOrdersPage({ role: "customer", userId: "customer-1" }, { page: 2, limit: 10 }));
    expect(ordersQueryKeys.detail({ role: "customer", userId: "customer-1" }, "ORD-1"))
      .not.toEqual(ordersQueryKeys.detail({ role: "customer", userId: "customer-2" }, "ORD-1"));
    expect(ordersQueryKeys.detail({ role: "customer", userId: "customer-1" }, "ORD-1"))
      .not.toEqual(ordersQueryKeys.detail({ role: "salesperson", userId: "customer-1" }, "ORD-1"));
    expect(ordersQueryKeys.detail({ role: "customer", userId: "customer-1" }, "ORD-1"))
      .not.toEqual(ordersQueryKeys.detail({ role: "customer", userId: "customer-1" }, "ORD-2"));
  });

  it("rejects malformed list and detail responses", async () => {
    const listApi = createApiClient({ orders: [{ orderId: "ORD-1001" }] });
    const detailApi = createApiClient({ order: { orderId: "ORD-1001" } });

    await expect(listMyOrders(listApi, { page: 1, limit: 10 })).rejects.toThrow();
    await expect(getOrderDetail(detailApi, "ORD-1001")).rejects.toThrow();
  });
});