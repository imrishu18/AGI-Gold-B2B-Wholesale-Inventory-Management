import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import type React from "react";

import type { ApiClient } from "@/shared/api";

import { cartQueryKeys, type Cart, type CartContext } from "../api/cart-api";
import { useAddCartItem, useCart, useClearCart, useRemoveCartItem, useUpdateCartItem } from "./use-cart";

type RequestConfig = { method?: string; url: string; data?: unknown; signal?: AbortSignal };
type TestApiClient = ApiClient & {
  requestMock: jest.Mock<Promise<{ success: true; message: string; data: unknown }>, [RequestConfig, { parse(value: unknown): unknown }]>;
};

function cart(quantity: number, userId = "customer-1"): { cart: Cart } {
  return {
    cart: {
      id: "cart-1",
      userId,
      userType: "customer",
      items: quantity > 0 ? [{ productId: "product-1", name: "PVC Pipe", image: null, quantity, price: 50, subtotal: quantity * 50, availableQuantity: 10 }] : [],
      totalQuantity: quantity,
      totalAmount: quantity * 50,
    },
  };
}

function createQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: 0 } } });
}

function wrapper(queryClient: QueryClient) {
  return function TestWrapper({ children }: { children: React.ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  };
}

function createApiClient(options: { failMutations?: boolean } = {}): TestApiClient {
  const request: TestApiClient["requestMock"] = jest.fn(async (config, schema) => {
    if (options.failMutations && config.method !== "GET") {
      throw { kind: "server", message: "Server error. Please try again later.", fieldErrors: [], retryable: true };
    }
    const quantity = config.method === "POST" ? 2 : config.method === "PUT" ? 3 : config.method === "DELETE" ? 0 : 1;
    return { success: true as const, message: "ok", data: schema.parse(cart(quantity)) };
  });
  return { raw: {} as ApiClient["raw"], upload: jest.fn() as ApiClient["upload"], request: request as unknown as ApiClient["request"], requestMock: request };
}

describe("Cart query behavior", () => {
  it("builds keys from the real backend owner identity only", () => {
    expect(cartQueryKeys.detail({ role: "customer", userId: "customer-1" })).toEqual(["cart", "customer", "customer-1"]);
    expect(cartQueryKeys.detail({ role: "customer", userId: "customer-1" }))
      .not.toEqual(cartQueryKeys.detail({ role: "customer", userId: "customer-2" }));
    expect(cartQueryKeys.detail({ role: "salesperson", userId: "sales-1" }))
      .not.toEqual(cartQueryKeys.detail({ role: "customer", userId: "sales-1" }));
    expect(cartQueryKeys.detail({ role: "salesperson", userId: "sales-1", selectedCustomerId: "customer-1" }))
      .toEqual(cartQueryKeys.detail({ role: "salesperson", userId: "sales-1" }));
  });

  it("fetches once for the cart key and forwards AbortSignal", async () => {
    const queryClient = createQueryClient();
    const api = createApiClient();
    const context = { role: "customer" as const, userId: "customer-1" };
    const rendered = await renderHook(() => useCart({ apiClient: api, context }), { wrapper: wrapper(queryClient) });

    await waitFor(() => expect(rendered.result.current.data?.totalQuantity).toBe(1));
    expect(api.requestMock).toHaveBeenCalledTimes(1);
    expect(api.requestMock.mock.calls[0]![0]).toMatchObject({ method: "GET", url: "/cart" });
    expect(api.requestMock.mock.calls[0]![0].signal).toBeInstanceOf(AbortSignal);

    await rendered.rerender(undefined);
    await waitFor(() => expect(api.requestMock).toHaveBeenCalledTimes(1));
    await rendered.unmount();
    queryClient.clear();
  });

  it("add, update, remove, and clear write returned carts without a duplicate GET", async () => {
    const queryClient = createQueryClient();
    const api = createApiClient();
    const context = { role: "customer" as const, userId: "customer-1" };
    const rendered = await renderHook(
      () => ({
        add: useAddCartItem({ apiClient: api, context }),
        update: useUpdateCartItem({ apiClient: api, context }),
        remove: useRemoveCartItem({ apiClient: api, context }),
        clear: useClearCart({ apiClient: api, context }),
      }),
      { wrapper: wrapper(queryClient) },
    );
    const key = cartQueryKeys.detail(context);

    await act(async () => { await rendered.result.current.add.mutateAsync({ productId: "product-1", quantity: 1 }); });
    expect(queryClient.getQueryData<Cart>(key)?.totalQuantity).toBe(2);

    await act(async () => { await rendered.result.current.update.mutateAsync({ productId: "product-1", quantity: 3 }); });
    expect(queryClient.getQueryData<Cart>(key)?.totalQuantity).toBe(3);

    await act(async () => { await rendered.result.current.remove.mutateAsync("product-1"); });
    expect(queryClient.getQueryData<Cart>(key)?.totalQuantity).toBe(0);

    await act(async () => { await rendered.result.current.clear.mutateAsync(); });
    expect(queryClient.getQueryData<Cart>(key)?.items).toEqual([]);
    expect(api.requestMock.mock.calls.map(([config]) => `${config.method} ${config.url}`)).toEqual([
      "POST /cart/items",
      "PUT /cart/items/product-1",
      "DELETE /cart/items/product-1",
      "DELETE /cart",
    ]);

    await rendered.unmount();
    queryClient.clear();
  });


  it("serial sequential mutations finish with the last returned cart", async () => {
    const queryClient = createQueryClient();
    const api = createApiClient();
    const context = { role: "customer" as const, userId: "customer-1" };
    const key = cartQueryKeys.detail(context);
    const rendered = await renderHook(() => useUpdateCartItem({ apiClient: api, context }), { wrapper: wrapper(queryClient) });

    await act(async () => {
      await rendered.result.current.mutateAsync({ productId: "product-1", quantity: 2 });
      await rendered.result.current.mutateAsync({ productId: "product-1", quantity: 3 });
    });

    expect(queryClient.getQueryData<Cart>(key)?.totalQuantity).toBe(3);
    expect(api.requestMock.mock.calls.map(([config]) => config.data)).toEqual([{ quantity: 2 }, { quantity: 3 }]);
    await rendered.unmount();
    queryClient.clear();
  });

  it("uses one salesperson cart cache across selected-customer switching and mutation writes", async () => {
    const queryClient = createQueryClient();
    const api = createApiClient();
    const customerAContext = { role: "salesperson" as const, userId: "sales-1", selectedCustomerId: "customer-a" };
    const customerBContext = { role: "salesperson" as const, userId: "sales-1", selectedCustomerId: "customer-b" };
    const key = cartQueryKeys.detail(customerAContext);
    expect(key).toEqual(cartQueryKeys.detail(customerBContext));

    type SelectedCustomerCartHookProps = { context: CartContext };
    type SelectedCustomerCartHookResult = {
      cart: ReturnType<typeof useCart>;
      update: ReturnType<typeof useUpdateCartItem>;
    };
    const rendered = await renderHook<SelectedCustomerCartHookResult, SelectedCustomerCartHookProps>(
      ({ context }) => ({
        cart: useCart({ apiClient: api, context }),
        update: useUpdateCartItem({ apiClient: api, context }),
      }),
      { initialProps: { context: customerBContext }, wrapper: wrapper(queryClient) },
    );

    await waitFor(() => expect(rendered.result.current.cart.data?.totalQuantity).toBe(1));
    await act(async () => { await rendered.result.current.update.mutateAsync({ productId: "product-1", quantity: 3 }); });
    expect(queryClient.getQueryData<Cart>(key)?.totalQuantity).toBe(3);

    await rendered.rerender({ context: customerAContext });
    await waitFor(() => expect(rendered.result.current.cart.data?.totalQuantity).toBe(3));
    expect(api.requestMock.mock.calls.filter(([config]) => config.method === "GET")).toHaveLength(1);
    await rendered.unmount();
    queryClient.clear();
  });
  it("preserves previous cache and exposes mutation errors on failure", async () => {
    const queryClient = createQueryClient();
    const api = createApiClient({ failMutations: true });
    const context = { role: "customer" as const, userId: "customer-1" };
    const key = cartQueryKeys.detail(context);
    queryClient.setQueryData(key, cart(4).cart);
    const rendered = await renderHook(() => useUpdateCartItem({ apiClient: api, context }), { wrapper: wrapper(queryClient) });

    await act(async () => {
      await expect(rendered.result.current.mutateAsync({ productId: "product-1", quantity: 5 })).rejects.toMatchObject({ kind: "server" });
    });

    expect(queryClient.getQueryData<Cart>(key)?.totalQuantity).toBe(4);
    await waitFor(() => expect(rendered.result.current.error).toMatchObject({ kind: "server" }));
    expect(api.requestMock.mock.calls.map(([config]) => config.url)).toEqual(["/cart/items/product-1"]);
    await rendered.unmount();
    queryClient.clear();
  });
});
