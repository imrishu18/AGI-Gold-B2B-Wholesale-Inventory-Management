import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react-native";
import type React from "react";

import type { ApiClient } from "@/shared/api";

import { productDetailQueryKeys } from "../api/product-detail-api";
import { useProductDetail } from "./use-product-detail";

type RequestConfig = { url: string; signal?: AbortSignal };
type TestApiClient = ApiClient & {
  requestMock: jest.Mock<Promise<{ success: true; message: string; data: unknown }>, [RequestConfig, { parse(value: unknown): unknown }]>;
};

function createQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
}

function wrapper(queryClient: QueryClient) {
  return function TestWrapper({ children }: { children: React.ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  };
}

function payload(id: string) {
  return { product: { _id: id, name: `Product ${id}`, images: [], quantity: 5, availableQuantity: 5, priceA: 120 } };
}

function createApiClient(): TestApiClient {
  const request: TestApiClient["requestMock"] = jest.fn(async (config, schema) => ({
    success: true as const,
    message: "ok",
    data: schema.parse(payload(config.url.split("/").at(-1) ?? "unknown")),
  }));
  return { raw: {} as ApiClient["raw"], upload: jest.fn() as ApiClient["upload"], request: request as unknown as ApiClient["request"], requestMock: request };
}

describe("useProductDetail", () => {
  it("keeps role, user, selected-customer context, and product ID in the key", () => {
    expect(productDetailQueryKeys.detail({ role: "customer", userId: "customer-1" }, "product-1"))
      .not.toEqual(productDetailQueryKeys.detail({ role: "salesperson", userId: "sales-1" }, "product-1"));
    expect(productDetailQueryKeys.detail({ role: "customer", userId: "customer-1" }, "product-1"))
      .not.toEqual(productDetailQueryKeys.detail({ role: "customer", userId: "customer-1" }, "product-2"));
    expect(productDetailQueryKeys.detail({ role: "salesperson", userId: "sales-1", selectedCustomerId: "customer-2" }, "product-1"))
      .toEqual(productDetailQueryKeys.detail({ role: "salesperson", userId: "sales-1", selectedCustomerId: null }, "product-1"));
  });

  it("does not duplicate requests on rerender and forwards AbortSignal", async () => {
    const queryClient = createQueryClient();
    const client = createApiClient();
    const rendered = await renderHook(
      () => useProductDetail({ apiClient: client, context: { role: "customer", userId: "customer-1" }, productId: "product-1" }),
      { wrapper: wrapper(queryClient) },
    );

    await waitFor(() => expect(rendered.result.current.data?.name).toBe("Product product-1"));
    expect(client.requestMock).toHaveBeenCalledTimes(1);
    expect(client.requestMock.mock.calls[0]![0].signal).toBeInstanceOf(AbortSignal);
    await rendered.rerender(undefined);
    await waitFor(() => expect(client.requestMock).toHaveBeenCalledTimes(1));
    await rendered.unmount();
    queryClient.clear();
  });

  it("fetches a fresh detail when productId changes", async () => {
    const queryClient = createQueryClient();
    const client = createApiClient();
    let productId = "product-1";
    const rendered = await renderHook(
      () => useProductDetail({ apiClient: client, context: { role: "salesperson", userId: "sales-1" }, productId }),
      { wrapper: wrapper(queryClient) },
    );

    await waitFor(() => expect(client.requestMock).toHaveBeenCalledTimes(1));
    productId = "product-2";
    await rendered.rerender(undefined);
    await waitFor(() => expect(client.requestMock).toHaveBeenCalledTimes(2));
    expect(client.requestMock.mock.calls.map(([config]) => config.url)).toEqual(["/products/product-1", "/products/product-2"]);
    await rendered.unmount();
    queryClient.clear();
  });

  it("does not run for invalid disabled product IDs", async () => {
    const queryClient = createQueryClient();
    const client = createApiClient();
    const rendered = await renderHook(
      () => useProductDetail({ apiClient: client, context: { role: "customer", userId: "customer-1" }, productId: "", enabled: false }),
      { wrapper: wrapper(queryClient) },
    );

    expect(client.requestMock).not.toHaveBeenCalled();
    await rendered.unmount();
    queryClient.clear();
  });
});
