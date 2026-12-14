import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react-native";
import type React from "react";

import type { ApiClient } from "@/shared/api";

import { ordersQueryKeys, type OrdersContext } from "../api/order-api";
import { useOrderDetail } from "./use-order-detail";

type RequestConfig = { method?: string; url: string; signal?: AbortSignal };
type TestApiClient = ApiClient & {
  requestMock: jest.Mock<Promise<{ success: true; message: string; data: unknown }>, [RequestConfig, { parse(value: unknown): unknown }]>;
};

function detail(orderId = "ORD-1001") {
  return {
    order: {
      id: `mongo-${orderId}`,
      orderId,
      customerId: "customer-1",
      customerName: "Sri Stores",
      products: [{ productId: "product-1", productName: "PVC Pipe", quantity: 2, price: 20, subtotal: 40 }],
      totalQuantity: 2,
      totalAmount: 40,
      orderStatus: "pending",
      paymentStatus: "pending",
      invoice: null,
      placedBy: "customer",
      stockReduced: false,
      createdAt: "2026-07-14T00:00:00.000Z",
    },
  };
}

function createApiClient(options: { error?: unknown } = {}): TestApiClient {
  const request: TestApiClient["requestMock"] = jest.fn(async (config, schema) => {
    if (options.error) throw options.error;
    return { success: true as const, message: "ok", data: schema.parse(detail(config.url.split("/").pop())) };
  });
  return { raw: {} as ApiClient["raw"], upload: jest.fn() as ApiClient["upload"], request: request as unknown as ApiClient["request"], requestMock: request };
}

function createQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: 0 } } });
}

function wrapper(queryClient: QueryClient) {
  return function TestWrapper({ children }: { children: React.ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  };
}

describe("Order detail query", () => {
  it("fetches order detail once and forwards AbortSignal", async () => {
    const context = { role: "customer" as const, userId: "customer-1" };
    const queryClient = createQueryClient();
    const api = createApiClient();
    const rendered = await renderHook(() => useOrderDetail({ apiClient: api, context, orderId: "ORD-1001" }), { wrapper: wrapper(queryClient) });

    await waitFor(() => expect(rendered.result.current.data?.orderId).toBe("ORD-1001"));
    expect(api.requestMock.mock.calls[0]![0]).toMatchObject({ method: "GET", url: "/orders/ORD-1001" });
    expect(api.requestMock.mock.calls[0]![0].signal).toBeInstanceOf(AbortSignal);
    await rendered.unmount();
    queryClient.clear();
  });

  it("does not request when disabled, missing orderId, or missing user", async () => {
    const queryClient = createQueryClient();
    const api = createApiClient();
    const context = { role: "customer" as const, userId: "customer-1" };
    const rendered = await renderHook(
      ({ orderId, enabled, userId }: { orderId?: string | null; enabled: boolean; userId: string }) =>
        useOrderDetail({ apiClient: api, context: { ...context, userId }, orderId, enabled }),
      { initialProps: { orderId: "ORD-1001", enabled: false, userId: "customer-1" }, wrapper: wrapper(queryClient) },
    );

    await waitFor(() => expect(rendered.result.current.fetchStatus).toBe("idle"));
    await rendered.rerender({ orderId: " ", enabled: true, userId: "customer-1" });
    await waitFor(() => expect(rendered.result.current.fetchStatus).toBe("idle"));
    await rendered.rerender({ orderId: "ORD-1001", enabled: true, userId: " " });
    await waitFor(() => expect(rendered.result.current.fetchStatus).toBe("idle"));
    expect(api.requestMock).not.toHaveBeenCalled();
    await rendered.unmount();
    queryClient.clear();
  });

  it("keeps cached details isolated by role, user, and orderId", async () => {
    const queryClient = createQueryClient();
    const api = createApiClient();
    const customerA = { role: "customer" as const, userId: "customer-a" };
    const customerB = { role: "customer" as const, userId: "customer-b" };
    const rendered = await renderHook(
      ({ context, orderId }: { context: OrdersContext; orderId: string }) => useOrderDetail({ apiClient: api, context, orderId }),
      { initialProps: { context: customerA, orderId: "ORD-1" }, wrapper: wrapper(queryClient) },
    );

    await waitFor(() => expect(rendered.result.current.data?.orderId).toBe("ORD-1"));
    await rendered.rerender({ context: customerB, orderId: "ORD-1" });
    await waitFor(() => expect(api.requestMock).toHaveBeenCalledTimes(2));
    await rendered.rerender({ context: customerB, orderId: "ORD-2" });
    await waitFor(() => expect(rendered.result.current.data?.orderId).toBe("ORD-2"));

    expect(ordersQueryKeys.detail(customerA, "ORD-1")).not.toEqual(ordersQueryKeys.detail(customerB, "ORD-1"));
    expect(ordersQueryKeys.detail(customerB, "ORD-1")).not.toEqual(ordersQueryKeys.detail(customerB, "ORD-2"));
    await rendered.unmount();
    queryClient.clear();
  });

  it("returns owner-scope errors without leaking previous user detail", async () => {
    const queryClient = createQueryClient();
    const api = createApiClient({ error: { kind: "not_found", status: 404, message: "Order not found", fieldErrors: [], retryable: false } });
    const rendered = await renderHook(() => useOrderDetail({ apiClient: api, context: { role: "customer", userId: "customer-other" }, orderId: "ORD-1001" }), { wrapper: wrapper(queryClient) });

    await waitFor(() => expect(rendered.result.current.isError).toBe(true));
    expect(rendered.result.current.data).toBeUndefined();
    await rendered.unmount();
    queryClient.clear();
  });
});