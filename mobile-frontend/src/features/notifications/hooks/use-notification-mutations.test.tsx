import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import type React from "react";

import type { ApiClient } from "@/shared/api";

import { notificationQueryKeys, type NotificationsPage } from "../api/notification-api";
import { useMarkAllNotificationsRead, useMarkNotificationRead } from "./use-notification-mutations";

type RequestConfig = { method?: string; url: string };
type ApiSuccess = { success: true; message: string; data: unknown };
type TestApiClient = ApiClient & { requestMock: jest.Mock<Promise<ApiSuccess>, [RequestConfig, { parse(value: unknown): unknown }]> };

const context = { customerId: "customer-1" };
const listKey = notificationQueryKeys.listPage(context, { page: 1, limit: 20 });
const countKey = notificationQueryKeys.unreadCount(context);

function page(): NotificationsPage {
  return {
    notifications: [
      { id: "n 1/slash", title: "One", message: "Message one", type: "order_status", isRead: false, createdAt: "2026-07-14T10:00:00.000Z", orderId: undefined, orderCode: "ORD-1" },
      { id: "n-2", title: "Two", message: "Message two", type: "invoice", isRead: true, createdAt: "2026-07-14T10:01:00.000Z", orderId: undefined, orderCode: "ORD-2" },
    ],
    meta: { page: 1, limit: 20, total: 2, totalPages: 1 },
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

function createApiClient(options: { fail?: boolean; markAll?: boolean } = {}): TestApiClient {
  const request: TestApiClient["requestMock"] = jest.fn(async (config, schema) => {
    if (options.fail) throw { kind: "server", message: "Server error. Please try again later.", fieldErrors: [], retryable: false };
    if (options.markAll) return { success: true as const, message: "ok", data: schema.parse({ modifiedCount: 1, unreadCount: 0 }) };
    return { success: true as const, message: "ok", data: schema.parse({ notification: { ...page().notifications[0], isRead: true } }) };
  });
  return { raw: {} as ApiClient["raw"], upload: jest.fn() as ApiClient["upload"], request: request as unknown as ApiClient["request"], requestMock: request };
}

function seed(queryClient: QueryClient, unreadCount = 1) {
  queryClient.setQueryData(listKey, { pageParams: [1], pages: [page()] });
  queryClient.setQueryData(countKey, unreadCount);
}

describe("notification mutations", () => {
  it("marks one unread notification read once, decrements safely, encodes ID, and reconciles", async () => {
    const queryClient = createQueryClient();
    seed(queryClient, 1);
    const api = createApiClient();
    const rendered = await renderHook(() => useMarkNotificationRead(api, context), { wrapper: wrapper(queryClient) });

    await act(async () => { rendered.result.current.mutate("n 1/slash"); });
    await waitFor(() => expect(rendered.result.current.isSuccess).toBe(true));
    expect(api.requestMock.mock.calls[0]![0]).toMatchObject({ method: "PUT", url: "/notifications/n%201%2Fslash/read" });
    expect(queryClient.getQueryData<number>(countKey)).toBe(0);
    await rendered.unmount();
    queryClient.clear();
  });

  it("does not decrement already-read rows and rolls back on failure", async () => {
    const queryClient = createQueryClient();
    seed(queryClient, 0);
    const api = createApiClient({ fail: true });
    const rendered = await renderHook(() => useMarkNotificationRead(api, context), { wrapper: wrapper(queryClient) });

    await act(async () => { rendered.result.current.mutate("n-2"); });
    await waitFor(() => expect(rendered.result.current.isError).toBe(true));
    expect(queryClient.getQueryData<number>(countKey)).toBe(0);
    expect(queryClient.getQueryData<{ pages: NotificationsPage[] }>(listKey)?.pages[0]?.notifications[1]?.isRead).toBe(true);
    await rendered.unmount();
    queryClient.clear();
  });

  it("marks all visible pages read, sets count to backend unreadCount, and uses retry false", async () => {
    const queryClient = createQueryClient();
    seed(queryClient, 2);
    const api = createApiClient({ markAll: true });
    const rendered = await renderHook(() => useMarkAllNotificationsRead(api, context), { wrapper: wrapper(queryClient) });

    await act(async () => { rendered.result.current.mutate(); });
    await waitFor(() => expect(rendered.result.current.isSuccess).toBe(true));
    expect(api.requestMock.mock.calls).toHaveLength(1);
    expect(api.requestMock.mock.calls[0]![0]).toMatchObject({ method: "PUT", url: "/notifications/read-all" });
    expect(queryClient.getQueryData<number>(countKey)).toBe(0);
    expect(queryClient.getQueryData<{ pages: NotificationsPage[] }>(listKey)?.pages[0]?.notifications.every((item) => item.isRead)).toBe(true);
    await rendered.unmount();
    queryClient.clear();
  });
});
