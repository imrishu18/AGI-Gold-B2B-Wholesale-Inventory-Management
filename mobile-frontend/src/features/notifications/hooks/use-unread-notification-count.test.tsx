import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import type React from "react";

import type { ApiClient } from "@/shared/api";

import { NOTIFICATION_UNREAD_POLL_MS, useUnreadNotificationCount } from "./use-unread-notification-count";

let mockStatus: "active" | "background" | "inactive" = "active";

jest.mock("@/app/providers", () => ({
  useAppLifecycleStatus: () => mockStatus,
}));

type RequestConfig = { method?: string; url: string; signal?: AbortSignal };
type ApiSuccess = { success: true; message: string; data: unknown };
type TestApiClient = ApiClient & { requestMock: jest.Mock<Promise<ApiSuccess>, [RequestConfig, { parse(value: unknown): unknown }]> };

function createQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: 0 } } });
}

function wrapper(queryClient: QueryClient) {
  return function TestWrapper({ children }: { children: React.ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  };
}

function createApiClient(): TestApiClient {
  let count = 0;
  const request: TestApiClient["requestMock"] = jest.fn(async (config, schema) => ({
    success: true as const,
    message: "ok",
    data: schema.parse({ unreadCount: ++count }),
  }));
  return { raw: {} as ApiClient["raw"], upload: jest.fn() as ApiClient["upload"], request: request as unknown as ApiClient["request"], requestMock: request };
}

describe("useUnreadNotificationCount", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockStatus = "active";
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    jest.clearAllMocks();
  });

  it("fetches immediately, polls every 30 seconds only while active, and does not poll earlier", async () => {
    const queryClient = createQueryClient();
    const api = createApiClient();
    const pollingStartedAt = jest.now();
    const rendered = await renderHook(() => useUnreadNotificationCount({ apiClient: api, context: { customerId: "customer-1" } }), { wrapper: wrapper(queryClient) });

    await waitFor(() => expect(rendered.result.current.data).toBe(1));
    expect(api.requestMock).toHaveBeenCalledTimes(1);
    expect(api.requestMock.mock.calls[0]![0]).toMatchObject({ method: "GET", url: "/notifications/unread-count" });

    const elapsedSincePollingStart = jest.now() - pollingStartedAt;
    const remainingBeforeBoundary = NOTIFICATION_UNREAD_POLL_MS - elapsedSincePollingStart - 1;
    expect(remainingBeforeBoundary).toBeGreaterThanOrEqual(0);
    await act(async () => { jest.advanceTimersByTime(remainingBeforeBoundary); });
    expect(api.requestMock).toHaveBeenCalledTimes(1);
    await act(async () => { jest.advanceTimersByTime(1); });
    await waitFor(() => expect(api.requestMock).toHaveBeenCalledTimes(2));

    mockStatus = "background";
    await rendered.rerender(undefined);
    await act(async () => { jest.advanceTimersByTime(NOTIFICATION_UNREAD_POLL_MS); });
    expect(api.requestMock).toHaveBeenCalledTimes(2);

    mockStatus = "active";
    await rendered.rerender(undefined);
    await waitFor(() => expect(api.requestMock).toHaveBeenCalledTimes(3));
    await act(async () => { jest.advanceTimersByTime(NOTIFICATION_UNREAD_POLL_MS); });
    await waitFor(() => expect(api.requestMock).toHaveBeenCalledTimes(4));

    await rendered.unmount();
    queryClient.clear();
  });

  it("does not request when disabled or missing a customer", async () => {
    const queryClient = createQueryClient();
    const api = createApiClient();
    const rendered = await renderHook(() => useUnreadNotificationCount({ apiClient: api, context: { customerId: "" }, enabled: false }), { wrapper: wrapper(queryClient) });
    await act(async () => { jest.advanceTimersByTime(NOTIFICATION_UNREAD_POLL_MS); });
    expect(api.requestMock).not.toHaveBeenCalled();
    await rendered.unmount();
    queryClient.clear();
  });
});
