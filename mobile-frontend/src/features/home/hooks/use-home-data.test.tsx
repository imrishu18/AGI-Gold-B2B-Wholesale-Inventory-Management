import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react-native";
import type React from "react";

import { createAppQueryClient } from "@/app/providers/query-client";
import type { ApiClient } from "@/shared/api";

import {
  getHomeBanners,
  getHomeCategories,
  getHomeOrders,
  getHomeProducts,
  getHomeProfile,
  homeQueryKeys,
} from "../api/home-api";
import { useHomeData } from "./use-home-data";

type TestApiClient = ApiClient & {
  requestMock: jest.Mock<Promise<{ success: true; message: string; data: unknown }>, [config: { url: string }, schema: { parse(value: unknown): unknown }]>;
};

function createApiClient(payloads: Record<string, unknown>): TestApiClient {
  const request: TestApiClient["requestMock"] = jest.fn(async (config, schema) => {
    const payload = payloads[config.url];
    if (payload === undefined) throw new Error(`Missing test fixture for ${config.url}`);
    return {
      success: true as const,
      message: "ok",
      data: schema.parse(payload),
    };
  });
  return {
    raw: {} as ApiClient["raw"],
    upload: jest.fn() as ApiClient["upload"],
    request: request as unknown as ApiClient["request"],
    requestMock: request,
  };
}

const apiPayloads = {
  "/auth/me": { user: { _id: "customer-1", name: "Shree Ram", role: "customer", category: "C", isActive: true } },
  "/banners": { banners: [{ _id: "banner-1", image: { url: "https://example.test/banner.png" }, displayOrder: 1 }] },
  "/categories": { categories: [{ _id: "cat-1", name: "Pipes", image: { url: "https://example.test/category.png" } }] },
  "/products": { products: [{ _id: "product-1", name: "PVC Pipe", categoryId: { _id: "cat-1", name: "Pipes" }, images: [], quantity: 12, availableQuantity: 7, effectivePrice: 120 }] },
  "/orders/my-orders": { orders: [{ id: "order-1", orderId: "ORD-1", totalAmount: 120 }] },
};

describe("Home API adapters", () => {
  it("uses the composed Home endpoints and request parameters", async () => {
    const client = createApiClient(apiPayloads);

    await expect(getHomeProfile(client)).resolves.toMatchObject({ id: "customer-1", name: "Shree Ram", category: "C" });
    await expect(getHomeBanners(client)).resolves.toHaveLength(1);
    await expect(getHomeCategories(client)).resolves.toHaveLength(1);
    await expect(getHomeProducts(client, "customer")).resolves.toHaveLength(1);
    await expect(getHomeOrders(client)).resolves.toHaveLength(1);

    expect(client.requestMock.mock.calls.map(([config]) => config)).toEqual([
      expect.objectContaining({ method: "GET", url: "/auth/me" }),
      expect.objectContaining({ method: "GET", url: "/banners" }),
      expect.objectContaining({ method: "GET", url: "/categories" }),
      expect.objectContaining({ method: "GET", url: "/products", params: { page: 1, limit: 6 } }),
      expect.objectContaining({ method: "GET", url: "/orders/my-orders", params: { page: 1, limit: 3 } }),
    ]);
  });

  it("maps salesperson profile identity and preserves active status from /auth/me", async () => {
    const client = createApiClient({
      ...apiPayloads,
      "/auth/me": { user: { _id: "salesperson-1", name: "Rakesh", role: "salesperson", status: "active", isActive: true } },
    });

    await expect(getHomeProfile(client)).resolves.toMatchObject({
      id: "salesperson-1",
      name: "Rakesh",
      role: "salesperson",
      status: "active",
      isActive: true,
    });
  });


  it("hides customer pricing internals and preserves salesperson catalog fields", async () => {
    const client = createApiClient({
      ...apiPayloads,
      "/products": {
        products: [{
          _id: "product-1",
          name: "PVC Pipe",
          categoryId: { _id: "cat-1", name: "Pipes" },
          images: [],
          quantity: 12,
          availableQuantity: 7,
          effectivePrice: 120,
          priceA: 999,
          priceB: 888,
          priceC: 777,
          basePrice: 666,
          discountA: 1,
        }],
      },
    });

    await expect(getHomeProducts(client, "customer")).resolves.toEqual([
      expect.not.objectContaining({ priceA: 999, basePrice: 666, discountA: 1 }),
    ]);
    await expect(getHomeProducts(client, "salesperson")).resolves.toEqual([
      expect.objectContaining({ priceA: 999, basePrice: 666 }),
    ]);
  });
  it("requires valid availableQuantity on home products", async () => {
    await expect(getHomeProducts(createApiClient(apiPayloads), "customer")).resolves.toEqual([
      expect.objectContaining({ availableQuantity: 7 }),
    ]);

    await expect(getHomeProducts(createApiClient({
      ...apiPayloads,
      "/products": { products: [{ _id: "product-1", name: "PVC Pipe", images: [], availableQuantity: -1 }] },
    }), "customer")).rejects.toBeTruthy();

    await expect(getHomeProducts(createApiClient({
      ...apiPayloads,
      "/products": { products: [{ _id: "product-1", name: "PVC Pipe", images: [], availableQuantity: 1.5 }] },
    }), "customer")).rejects.toBeTruthy();
  });

  it("rejects malformed response data", async () => {
    const client = createApiClient({ ...apiPayloads, "/products": { products: [{ _id: "bad" }] } });

    await expect(getHomeProducts(client, "customer")).rejects.toBeTruthy();
  });
});

describe("useHomeData query behavior", () => {
  function wrapper(queryClient: QueryClient) {
    return function TestWrapper({ children }: { children: React.ReactNode }) {
      return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
    };
  }

  it("separates cache keys by role and user", () => {
    expect(homeQueryKeys.products("customer", "customer-1")).not.toEqual(homeQueryKeys.products("salesperson", "sales-1"));
    expect(homeQueryKeys.profile("customer", "customer-1")).toEqual(["home", "customer", "customer-1", "profile"]);
  });

  it("does not duplicate requests on rerender and disables broad retries", async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
    const client = createApiClient(apiPayloads);
    const rendered = await renderHook(() => useHomeData({ apiClient: client, role: "customer", userId: "customer-1" }), {
      wrapper: wrapper(queryClient),
    });

    await waitFor(() => expect(rendered.result.current.products.data).toHaveLength(1));
    const afterInitialLoad = client.requestMock.mock.calls.length;

    await rendered.rerender(undefined);

    await waitFor(() => expect(client.requestMock.mock.calls.length).toBe(afterInitialLoad));
    await rendered.unmount();
    queryClient.clear();
  });

  it("can skip profile queries and refreshes when the screen already has session identity", async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
    const client = createApiClient(apiPayloads);
    const rendered = await renderHook(() => useHomeData({ apiClient: client, role: "customer", userId: "customer-1", includeProfile: false }), {
      wrapper: wrapper(queryClient),
    });

    await waitFor(() => expect(rendered.result.current.products.data).toHaveLength(1));
    expect(client.requestMock.mock.calls.map(([config]) => config.url)).not.toContain("/auth/me");

    await rendered.result.current.refresh();

    expect(client.requestMock.mock.calls.map(([config]) => config.url)).not.toContain("/auth/me");
    await rendered.unmount();
    queryClient.clear();
  });

  it("inherits bounded safe GET retries from the app query client", async () => {
    const queryClient = createAppQueryClient();
    let categoryAttempts = 0;
    const request: TestApiClient["requestMock"] = jest.fn(async (config, schema) => {
      if (config.url === "/categories") {
        categoryAttempts += 1;
        if (categoryAttempts < 3) {
          throw { kind: "external_service", status: 502, message: "A required service is temporarily unavailable.", fieldErrors: [], retryable: true };
        }
      }
      const payload = apiPayloads[config.url as keyof typeof apiPayloads];
      if (payload === undefined) throw new Error(`Missing test fixture for ${config.url}`);
      return { success: true as const, message: "ok", data: schema.parse(payload) };
    });
    const client: TestApiClient = {
      raw: {} as ApiClient["raw"],
      upload: jest.fn() as ApiClient["upload"],
      request: request as unknown as ApiClient["request"],
      requestMock: request,
    };
    const rendered = await renderHook(() => useHomeData({ apiClient: client, role: "customer", userId: "customer-1" }), {
      wrapper: wrapper(queryClient),
    });

    try {
      await waitFor(() => expect(rendered.result.current.categories.data).toHaveLength(1), { timeout: 5000 });
      expect(categoryAttempts).toBe(3);
    } finally {
      await rendered.unmount();
      await queryClient.cancelQueries();
      queryClient.clear();
    }
  });
  it("does not query customer-only notifications for salespersons", async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
    const client = createApiClient(apiPayloads);
    const rendered = await renderHook(() => useHomeData({ apiClient: client, role: "salesperson", userId: "sales-1" }), {
      wrapper: wrapper(queryClient),
    });

    await waitFor(() => expect(rendered.result.current.products.data).toHaveLength(1));
    expect(client.requestMock.mock.calls.map(([config]) => config.url)).not.toContain("/notifications/unread-count");
    await rendered.unmount();
    queryClient.clear();
  });
});
