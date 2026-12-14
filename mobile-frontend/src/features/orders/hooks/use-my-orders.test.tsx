import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import type React from "react";

import type { ApiClient } from "@/shared/api";

import { ordersQueryKeys, type OrdersContext } from "../api/order-api";
import { ORDERS_PAGE_SIZE, useMyOrders } from "./use-my-orders";

type RequestConfig = { method?: string; url: string; params?: { page?: number; limit?: number }; signal?: AbortSignal };
type TestApiClient = ApiClient & {
  requestMock: jest.Mock<Promise<{ success: true; message: string; data: unknown; meta?: unknown }>, [RequestConfig, { parse(value: unknown): unknown }]>;
};

function orderSummary(orderId: string, productSummary = "PVC Pipe") {
  return {
    id: `mongo-${orderId}`,
    orderId,
    customerName: "Sri Stores",
    productSummary,
    totalQuantity: 2,
    totalAmount: 40,
    orderStatus: "pending",
    paymentStatus: "pending",
    placedBy: "customer",
    createdAt: "2026-07-14T00:00:00.000Z",
  };
}

function createApiClient(options: { failPage?: number; duplicateSecondPage?: boolean } = {}): TestApiClient {
  const request: TestApiClient["requestMock"] = jest.fn(async (config, schema) => {
    const page = config.params?.page ?? 1;
    if (options.failPage === page) throw { kind: "server", message: "Server error. Please try again later.", fieldErrors: [], retryable: true };
    const orders = page === 1 ? [orderSummary("ORD-1"), orderSummary("ORD-2")] : [orderSummary(options.duplicateSecondPage ? "ORD-2" : "ORD-3")];
    return { success: true as const, message: "ok", data: schema.parse({ orders }), meta: { page, limit: config.params?.limit ?? ORDERS_PAGE_SIZE, total: 3, totalPages: 2 } };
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

describe("My orders query pagination", () => {
  it("fetches the initial page and forwards AbortSignal", async () => {
    const context = { role: "customer" as const, userId: "customer-1" };
    const queryClient = createQueryClient();
    const api = createApiClient();
    const rendered = await renderHook(() => useMyOrders({ apiClient: api, context }), { wrapper: wrapper(queryClient) });

    await waitFor(() => expect(rendered.result.current.data?.pages[0]?.orders).toHaveLength(2));
    expect(api.requestMock.mock.calls[0]![0]).toMatchObject({ method: "GET", url: "/orders/my-orders", params: { page: 1, limit: ORDERS_PAGE_SIZE } });
    expect(api.requestMock.mock.calls[0]![0].signal).toBeInstanceOf(AbortSignal);
    await rendered.unmount();
    queryClient.clear();
  });

  it("loads the next page once and preserves page order", async () => {
    const context = { role: "salesperson" as const, userId: "sales-1" };
    const queryClient = createQueryClient();
    const api = createApiClient();
    const rendered = await renderHook(() => useMyOrders({ apiClient: api, context }), { wrapper: wrapper(queryClient) });

    await waitFor(() => expect(rendered.result.current.hasNextPage).toBe(true));
    await act(async () => { await rendered.result.current.fetchNextPage(); });
    await waitFor(() => expect(rendered.result.current.data?.pages.flatMap((page) => page.orders.map((order) => order.orderId))).toEqual(["ORD-1", "ORD-2", "ORD-3"]));
    await act(async () => { await rendered.result.current.fetchNextPage(); });

    expect(api.requestMock.mock.calls.map(([config]) => config.params?.page)).toEqual([1, 2]);
    await rendered.unmount();
    queryClient.clear();
  });

  it("refresh replaces the first page without appending duplicate data", async () => {
    const context = { role: "customer" as const, userId: "customer-1" };
    const queryClient = createQueryClient();
    const api = createApiClient();
    const rendered = await renderHook(() => useMyOrders({ apiClient: api, context }), { wrapper: wrapper(queryClient) });

    await waitFor(() => expect(rendered.result.current.data?.pages).toHaveLength(1));
    await act(async () => { await rendered.result.current.refetch(); });

    expect(rendered.result.current.data?.pages).toHaveLength(1);
    expect(rendered.result.current.data?.pages[0]?.orders.map((order) => order.orderId)).toEqual(["ORD-1", "ORD-2"]);
    await rendered.unmount();
    queryClient.clear();
  });

  it("pagination failure preserves the already loaded page", async () => {
    const context = { role: "customer" as const, userId: "customer-1" };
    const queryClient = createQueryClient();
    const api = createApiClient({ failPage: 2 });
    const rendered = await renderHook(() => useMyOrders({ apiClient: api, context }), { wrapper: wrapper(queryClient) });

    await waitFor(() => expect(rendered.result.current.data?.pages[0]?.orders).toHaveLength(2));
    await act(async () => { await rendered.result.current.fetchNextPage().catch(() => undefined); });

    expect(rendered.result.current.data?.pages[0]?.orders.map((order) => order.orderId)).toEqual(["ORD-1", "ORD-2"]);
    await rendered.unmount();
    queryClient.clear();
  });

  it("does not request when disabled and keeps cache isolated by user", async () => {
    const queryClient = createQueryClient();
    const api = createApiClient();
    const customerA = { role: "customer" as const, userId: "customer-a" };
    const customerB = { role: "customer" as const, userId: "customer-b" };
    const rendered = await renderHook(
      ({ context, enabled }: { context: OrdersContext; enabled: boolean }) => useMyOrders({ apiClient: api, context, enabled }),
      { initialProps: { context: customerA, enabled: false }, wrapper: wrapper(queryClient) },
    );

    expect(api.requestMock).not.toHaveBeenCalled();
    await rendered.rerender({ context: customerB, enabled: true });
    await waitFor(() => expect(api.requestMock).toHaveBeenCalledTimes(1));

    expect(ordersQueryKeys.myOrdersPage(customerA, { page: 1, limit: ORDERS_PAGE_SIZE })).not.toEqual(ordersQueryKeys.myOrdersPage(customerB, { page: 1, limit: ORDERS_PAGE_SIZE }));
    await rendered.unmount();
    queryClient.clear();
  });
});
