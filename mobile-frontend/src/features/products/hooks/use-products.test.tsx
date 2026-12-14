import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react-native";
import type React from "react";

import type { ApiClient, ApiMeta } from "@/shared/api";

import { productQueryKeys } from "../api/products-api";
import { useFlattenedProducts, useProducts } from "./use-products";

type RequestConfig = { url: string; params?: { page?: number; limit?: number; search?: string; categoryId?: string; minPrice?: number; maxPrice?: number; minQuantity?: number; lowStock?: string }; signal?: AbortSignal };
type TestApiClient = ApiClient & {
  requestMock: jest.Mock<Promise<{ success: true; message: string; data: unknown; meta?: ApiMeta }>, [RequestConfig, { parse(value: unknown): unknown }]>;
};

function createQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
}

function wrapper(queryClient: QueryClient) {
  return function TestWrapper({ children }: { children: React.ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  };
}

function product(id: string, name = id) {
  return { _id: id, name, images: [], quantity: 10, availableQuantity: 10, priceA: 100 };
}

function createApiClient(): TestApiClient {
  const request: TestApiClient["requestMock"] = jest.fn(async (config, schema) => {
    const page = config.params?.page ?? 1;
    const products = page === 1 ? [product("product-1", "PVC Pipe")] : [product("product-2", "GI Elbow"), product("product-1", "PVC Pipe duplicate")];
    return {
      success: true as const,
      message: "ok",
      data: schema.parse({ products }),
      meta: { page, limit: 2, total: 3, totalPages: 2 },
    };
  });

  return {
    raw: {} as ApiClient["raw"],
    upload: jest.fn() as ApiClient["upload"],
    request: request as unknown as ApiClient["request"],
    requestMock: request,
  };
}

describe("Products query behavior", () => {
  it("builds keys from actual backend inputs: role, user, search, category, and page size", () => {
    expect(productQueryKeys.list({ role: "customer", userId: "customer-1" }, { search: "pipe", categoryId: "cat-1", minPrice: null, maxPrice: null, minQuantity: null, lowStock: false }, 20)).toEqual([
      "products",
      "customer",
      "customer-1",
      "list",
      { search: "pipe", categoryId: "cat-1", minPrice: null, maxPrice: null, minQuantity: null, lowStock: false, pageSize: 20 },
    ]);
    expect(productQueryKeys.list({ role: "salesperson", userId: "sales-1", selectedCustomerId: "customer-2" }, { search: "pipe", categoryId: "cat-1", minPrice: null, maxPrice: null, minQuantity: null, lowStock: false }, 20))
      .toEqual(productQueryKeys.list({ role: "salesperson", userId: "sales-1", selectedCustomerId: null }, { search: "pipe", categoryId: "cat-1", minPrice: null, maxPrice: null, minQuantity: null, lowStock: false }, 20));
  });

  it("does not duplicate requests on rerender and forwards AbortSignal", async () => {
    const queryClient = createQueryClient();
    const client = createApiClient();
    const rendered = await renderHook(
      () => useProducts({
        apiClient: client,
        context: { role: "customer", userId: "customer-1" },
        filters: { search: "", categoryId: null, minPrice: null, maxPrice: null, minQuantity: null, lowStock: false },
        pageSize: 2,
      }),
      { wrapper: wrapper(queryClient) },
    );

    await waitFor(() => expect(rendered.result.current.data?.pages[0]?.products).toHaveLength(1));
    expect(client.requestMock).toHaveBeenCalledTimes(1);
    expect(client.requestMock.mock.calls[0]![0].signal).toBeInstanceOf(AbortSignal);

    await rendered.rerender(undefined);
    await waitFor(() => expect(client.requestMock).toHaveBeenCalledTimes(1));
    await rendered.unmount();
    queryClient.clear();
  });

  it("appends next page and deduplicates flattened products by stable ID", async () => {
    const queryClient = createQueryClient();
    const client = createApiClient();
    const rendered = await renderHook(
      () => {
        const query = useProducts({
          apiClient: client,
          context: { role: "salesperson", userId: "sales-1" },
          filters: { search: "", categoryId: null, minPrice: null, maxPrice: null, minQuantity: null, lowStock: false },
          pageSize: 2,
        });
        const products = useFlattenedProducts(query.data?.pages);
        return { query, products };
      },
      { wrapper: wrapper(queryClient) },
    );

    await waitFor(() => expect(rendered.result.current.products).toHaveLength(1));
    await rendered.result.current.query.fetchNextPage();
    await waitFor(() => expect(rendered.result.current.products.map((item) => item._id)).toEqual(["product-1", "product-2"]));
    expect(client.requestMock.mock.calls.map(([config]) => config.params)).toEqual([
      { page: 1, limit: 2 },
      { page: 2, limit: 2 },
    ]);
    await rendered.unmount();
    queryClient.clear();
  });

  it("changing search or category uses a fresh first-page request", async () => {
    const queryClient = createQueryClient();
    const client = createApiClient();
    let search = "pipe";
    let categoryId: string | null = null;

    const rendered = await renderHook(
      () => useProducts({
        apiClient: client,
        context: { role: "customer", userId: "customer-1" },
        filters: { search, categoryId, minPrice: null, maxPrice: null, minQuantity: null, lowStock: false },
        pageSize: 2,
      }),
      { wrapper: wrapper(queryClient) },
    );

    await waitFor(() => expect(client.requestMock).toHaveBeenCalledTimes(1));
    search = "elbow";
    categoryId = "category-1";
    await rendered.rerender(undefined);
    await waitFor(() => expect(client.requestMock).toHaveBeenCalledTimes(2));
    expect(client.requestMock.mock.calls[1]![0].params).toEqual({ page: 1, limit: 2, search: "elbow", categoryId: "category-1" });
    await rendered.unmount();
    queryClient.clear();
  });
});
