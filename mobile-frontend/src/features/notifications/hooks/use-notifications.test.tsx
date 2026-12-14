import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import type React from "react";

import type { ApiClient } from "@/shared/api";

import { useNotifications } from "./use-notifications";

type RequestConfig = { method?: string; url: string; params?: { page?: number; limit?: number }; signal?: AbortSignal };
type ApiSuccess = { success: true; message: string; data: unknown; meta?: unknown };
type TestApiClient = ApiClient & { requestMock: jest.Mock<Promise<ApiSuccess>, [RequestConfig, { parse(value: unknown): unknown }]> };

function createQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: 0 } } });
}

function wrapper(queryClient: QueryClient) {
  return function TestWrapper({ children }: { children: React.ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  };
}

function notification(id: string, title = id) {
  return { id, title, message: `Message ${id}`, type: "order_status", isRead: false, createdAt: "2026-07-14T10:00:00.000Z", orderCode: "ORD-1001" };
}

function createApiClient(options: { failPage?: number } = {}): TestApiClient {
  const request: TestApiClient["requestMock"] = jest.fn(async (config, schema) => {
    const page = config.params?.page ?? 1;
    if (options.failPage === page) throw { kind: "server", message: "Server error. Please try again later.", fieldErrors: [], retryable: true };
    const rows = page === 1 ? [notification("n-1"), notification("n-2")] : [notification("n-2", "duplicate"), notification("n-3")];
    return { success: true as const, message: "ok", data: schema.parse({ notifications: rows }), meta: { page, limit: config.params?.limit ?? 20, total: 3, totalPages: 2 } };
  });
  return { raw: {} as ApiClient["raw"], upload: jest.fn() as ApiClient["upload"], request: request as unknown as ApiClient["request"], requestMock: request };
}

describe("useNotifications", () => {
  it("loads pages with customer-scoped keys, abort signals, and deduplicatable IDs", async () => {
    const queryClient = createQueryClient();
    const api = createApiClient();
    const rendered = await renderHook(() => useNotifications({ apiClient: api, context: { customerId: "customer-1" }, limit: 2 }), { wrapper: wrapper(queryClient) });

    await waitFor(() => expect(rendered.result.current.data?.pages[0]?.notifications.map((item) => item.id)).toEqual(["n-1", "n-2"]));
    expect(api.requestMock.mock.calls[0]![0]).toMatchObject({ method: "GET", url: "/notifications", params: { page: 1, limit: 2 } });
    expect(api.requestMock.mock.calls[0]![0].signal).toBeTruthy();

    await act(async () => { await rendered.result.current.fetchNextPage(); });
    await waitFor(() => expect(rendered.result.current.data?.pages.flatMap((page) => page.notifications.map((item) => item.id))).toEqual(["n-1", "n-2", "n-2", "n-3"]));
    expect(api.requestMock.mock.calls.map(([config]) => config.params?.page)).toEqual([1, 2]);
    await rendered.unmount();
    queryClient.clear();
  });

  it("does not request without a customer and preserves loaded pages after pagination failure", async () => {
    const disabledClient = createQueryClient();
    const disabledApi = createApiClient();
    const disabled = await renderHook(() => useNotifications({ apiClient: disabledApi, context: { customerId: "" } }), { wrapper: wrapper(disabledClient) });
    expect(disabledApi.requestMock).not.toHaveBeenCalled();
    await disabled.unmount();
    disabledClient.clear();

    const queryClient = createQueryClient();
    const api = createApiClient({ failPage: 2 });
    const rendered = await renderHook(() => useNotifications({ apiClient: api, context: { customerId: "customer-1" }, limit: 2 }), { wrapper: wrapper(queryClient) });
    await waitFor(() => {
      expect(rendered.result.current.isSuccess).toBe(true);
      expect(rendered.result.current.hasNextPage).toBe(true);
      expect(rendered.result.current.data?.pages[0]?.notifications.map((item) => item.id)).toEqual(["n-1", "n-2"]);
    });

    let fetchResult: Awaited<ReturnType<typeof rendered.result.current.fetchNextPage>> | undefined;
    await act(async () => {
      fetchResult = await rendered.result.current.fetchNextPage();
    });

    expect(api.requestMock.mock.calls.filter(([config]) => config.params?.page === 2)).toHaveLength(1);
    expect(api.requestMock.mock.calls[1]![0]).toMatchObject({ method: "GET", url: "/notifications", params: { page: 2, limit: 2 } });
    expect(fetchResult?.isFetchNextPageError).toBe(true);
    await waitFor(() => expect(rendered.result.current.isFetchNextPageError).toBe(true));
    expect(rendered.result.current.data?.pages[0]?.notifications.map((item) => item.id)).toEqual(["n-1", "n-2"]);
    await rendered.unmount();
    queryClient.clear();
  });
});
