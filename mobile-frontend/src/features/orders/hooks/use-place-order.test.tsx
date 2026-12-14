import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react-native";
import type React from "react";

import { cartQueryKeys, type Cart, type CartContext } from "@/features/cart";
import { homeQueryKeys } from "@/features/home/api/home-api";
import { notificationQueryKeys } from "@/features/notifications/api/notification-api";
import { productDetailQueryKeys } from "@/features/products/api/product-detail-api";
import { productQueryKeys, type ProductListFilters } from "@/features/products/api/products-api";
import type { ApiClient, NormalizedError } from "@/shared/api";

import { ordersQueryKeys, type PlacedOrder } from "../api/order-api";
import { usePlaceOrder } from "./use-place-order";

type RequestConfig = { method?: string; url: string; data?: unknown };
type TestApiClient = ApiClient & {
  requestMock: jest.Mock<Promise<{ success: true; message: string; data: unknown }>, [RequestConfig, { parse(value: unknown): unknown }]>;
};

const productFilters: ProductListFilters = {
  search: "",
  categoryId: null,
  minPrice: null,
  maxPrice: null,
  minQuantity: null,
  lowStock: false,
};

function order(overrides: Partial<PlacedOrder> = {}) {
  return {
    order: {
      id: "mongo-order-1",
      orderId: "ORD-1001",
      customerId: "customer-1",
      customerName: "Sri Stores",
      products: [{ productId: "product-1", productName: "PVC Pipe", quantity: 2, price: 20, subtotal: 40 }],
      totalQuantity: 2,
      totalAmount: 40,
      orderStatus: "pending" as const,
      paymentStatus: "pending" as const,
      placedBy: "customer" as const,
      stockReduced: false as const,
      ...overrides,
    },
  };
}

function cart(quantity: number, context: CartContext): Cart {
  return {
    id: "cart-1",
    userId: context.userId,
    userType: context.role,
    items: quantity ? [{ productId: "product-1", name: "PVC Pipe", image: null, quantity, price: 9, subtotal: quantity * 9, availableQuantity: 7 }] : [],
    totalQuantity: quantity,
    totalAmount: quantity * 9,
  };
}

function createApiClient(options: { error?: unknown; order?: unknown } = {}): TestApiClient {
  const request: TestApiClient["requestMock"] = jest.fn(async (_config, schema) => {
    if (options.error) throw options.error;
    return { success: true as const, message: "ok", data: schema.parse(options.order ?? order()) };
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

function seedReservationSensitiveCaches(queryClient: QueryClient, context: CartContext) {
  const productContext = { role: context.role, userId: context.userId };
  const keys = {
    cart: cartQueryKeys.detail({ ...context, selectedCustomerId: "customer-x" }),
    orders: ordersQueryKeys.myOrdersPage(context, { page: 1, limit: 10 }),
    productList: productQueryKeys.list(productContext, productFilters, 20),
    productDetail: productDetailQueryKeys.detail(productContext, "product-1"),
    homeProducts: homeQueryKeys.products(context.role, context.userId),
    notifications: notificationQueryKeys.customerRoot({ customerId: context.userId }),
  };

  queryClient.setQueryData(keys.cart, cart(2, context));
  queryClient.setQueryData(keys.orders, { pages: [{ orders: [{ orderId: "OLD" }], meta: { page: 1, limit: 10, total: 1, totalPages: 1 } }], pageParams: [1] });
  queryClient.setQueryData(keys.productList, { pages: [{ products: [{ _id: "product-1", availableQuantity: 7 }], meta: { page: 1, limit: 20, total: 1, totalPages: 1 } }], pageParams: [1] });
  queryClient.setQueryData(keys.productDetail, { _id: "product-1", availableQuantity: 7 });
  queryClient.setQueryData(keys.homeProducts, [{ _id: "product-1", availableQuantity: 7 }]);
  queryClient.setQueryData(keys.notifications, { unreadCount: 1 });

  return keys;
}

const stockConflictError: NormalizedError = {
  kind: "conflict",
  status: 409,
  message: "Only 2 units are available.",
  fieldErrors: [],
  retryable: false,
  code: "INSUFFICIENT_AVAILABLE_STOCK",
  details: { productId: "product-1", requestedQuantity: 5, availableQuantity: 2 },
};

describe("Order placement mutation", () => {
  it("submits customer orders once, clears cart, and refreshes reservation-sensitive caches after success without refetching cart", async () => {
    const context = { role: "customer" as const, userId: "customer-1" };
    const queryClient = createQueryClient();
    const keys = seedReservationSensitiveCaches(queryClient, context);
    const api = createApiClient();
    const rendered = await renderHook(() => usePlaceOrder({ apiClient: api, context }), { wrapper: wrapper(queryClient) });

    await act(async () => { await rendered.result.current.mutateAsync({}); });

    expect(api.requestMock.mock.calls.map(([config]) => `${config.method} ${config.url}`)).toEqual(["POST /orders"]);
    expect(api.requestMock.mock.calls[0]![0]).not.toHaveProperty("data");
    expect(queryClient.getQueryData<Cart>(keys.cart)?.items).toEqual([]);
    expect(queryClient.getQueryState(keys.cart)?.isInvalidated).toBe(false);
    expect(queryClient.getQueryState(keys.orders)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(keys.productList)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(keys.productDetail)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(keys.homeProducts)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(keys.notifications)?.isInvalidated).toBe(false);
    await rendered.unmount();
    queryClient.clear();
  });

  it("submits salesperson orders with only selected customerId and clears one owner cart cache", async () => {
    const context = { role: "salesperson" as const, userId: "sales-1" };
    const queryClient = createQueryClient();
    const keys = seedReservationSensitiveCaches(queryClient, context);
    const api = createApiClient({ order: order({ placedBy: "salesperson", customerName: "Build Mart" }) });
    const rendered = await renderHook(() => usePlaceOrder({ apiClient: api, context }), { wrapper: wrapper(queryClient) });

    await act(async () => { await rendered.result.current.mutateAsync({ customerId: "customer-2" }); });

    expect(api.requestMock.mock.calls[0]![0]).toMatchObject({ method: "POST", url: "/orders/on-behalf", data: { customerId: "customer-2" } });
    expect(queryClient.getQueryData<Cart>(keys.cart)?.totalQuantity).toBe(0);
    expect(queryClient.getQueryState(keys.cart)?.isInvalidated).toBe(false);
    expect(queryClient.getQueryState(keys.orders)?.isInvalidated).toBe(true);
    await rendered.unmount();
    queryClient.clear();
  });

  it("preserves cart cache when a generic order failure leaves outcome ambiguous", async () => {
    const context = { role: "salesperson" as const, userId: "sales-1" };
    const queryClient = createQueryClient();
    const keys = seedReservationSensitiveCaches(queryClient, context);
    const api = createApiClient({ error: { kind: "timeout", message: "The request timed out. Please try again.", fieldErrors: [], retryable: true } });
    const rendered = await renderHook(() => usePlaceOrder({ apiClient: api, context }), { wrapper: wrapper(queryClient) });

    await act(async () => { await expect(rendered.result.current.mutateAsync({ customerId: "customer-2" })).rejects.toMatchObject({ kind: "timeout" }); });

    expect(queryClient.getQueryData<Cart>(keys.cart)?.totalQuantity).toBe(2);
    expect(queryClient.getQueryState(keys.cart)?.isInvalidated).toBe(false);
    expect(queryClient.getQueryState(keys.orders)?.isInvalidated).toBe(false);
    expect(queryClient.getQueryState(keys.productList)?.isInvalidated).toBe(false);
    expect(queryClient.getQueryState(keys.productDetail)?.isInvalidated).toBe(false);
    expect(queryClient.getQueryState(keys.homeProducts)?.isInvalidated).toBe(false);
    expect(queryClient.getQueryState(keys.notifications)?.isInvalidated).toBe(false);
    await rendered.unmount();
    queryClient.clear();
  });

  it("refreshes cart and inventory caches, but not orders or notifications, on reservation stock conflicts", async () => {
    const context = { role: "customer" as const, userId: "customer-1" };
    const queryClient = createQueryClient();
    const keys = seedReservationSensitiveCaches(queryClient, context);
    const api = createApiClient({ error: stockConflictError });
    const rendered = await renderHook(() => usePlaceOrder({ apiClient: api, context }), { wrapper: wrapper(queryClient) });

    await act(async () => { await expect(rendered.result.current.mutateAsync({})).rejects.toMatchObject({ code: "INSUFFICIENT_AVAILABLE_STOCK" }); });

    expect(queryClient.getQueryData<Cart>(keys.cart)?.totalQuantity).toBe(2);
    expect(queryClient.getQueryState(keys.cart)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(keys.orders)?.isInvalidated).toBe(false);
    expect(queryClient.getQueryState(keys.productList)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(keys.productDetail)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(keys.homeProducts)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(keys.notifications)?.isInvalidated).toBe(false);
    await rendered.unmount();
    queryClient.clear();
  });

  it("refreshes inventory caches for reservation lifecycle conflict codes without inventing new backend codes", async () => {
    const context = { role: "customer" as const, userId: "customer-1" };

    for (const code of ["RESERVATION_EXPIRED", "RESERVATION_NOT_ACTIVE"] as const) {
      const queryClient = createQueryClient();
      const keys = seedReservationSensitiveCaches(queryClient, context);
      const api = createApiClient({ error: { ...stockConflictError, code } });
      const rendered = await renderHook(() => usePlaceOrder({ apiClient: api, context }), { wrapper: wrapper(queryClient) });

      await act(async () => { await expect(rendered.result.current.mutateAsync({})).rejects.toMatchObject({ code }); });

      expect(queryClient.getQueryState(keys.productList)?.isInvalidated).toBe(true);
      expect(queryClient.getQueryState(keys.productDetail)?.isInvalidated).toBe(true);
      expect(queryClient.getQueryState(keys.homeProducts)?.isInvalidated).toBe(true);
      expect(queryClient.getQueryState(keys.orders)?.isInvalidated).toBe(false);
      await rendered.unmount();
      queryClient.clear();
    }
  });

  it("does not call the salesperson endpoint without a selected customer", async () => {
    const context = { role: "salesperson" as const, userId: "sales-1" };
    const queryClient = createQueryClient();
    const api = createApiClient();
    const rendered = await renderHook(() => usePlaceOrder({ apiClient: api, context }), { wrapper: wrapper(queryClient) });

    await act(async () => { await expect(rendered.result.current.mutateAsync({})).rejects.toMatchObject({ kind: "validation" }); });

    expect(api.requestMock).not.toHaveBeenCalled();
    await rendered.unmount();
    queryClient.clear();
  });
});
