import type { ApiClient } from "@/shared/api";

import {
  getUnreadNotificationCount,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  notificationQueryKeys,
} from "./notification-api";

type RequestConfig = { method?: string; url: string; params?: Record<string, unknown>; signal?: AbortSignal };
type ApiSuccess = { success: true; message: string; data: unknown; meta?: unknown };
type TestApiClient = ApiClient & {
  requestMock: jest.Mock<Promise<ApiSuccess>, [RequestConfig, { parse(value: unknown): unknown }]>;
};

function createApiClient(payload: unknown, meta?: unknown): TestApiClient {
  const request: TestApiClient["requestMock"] = jest.fn(async (_config, schema) => ({
    success: true as const,
    message: "ok",
    data: schema.parse(payload),
    meta,
  }));
  return { raw: {} as ApiClient["raw"], upload: jest.fn() as ApiClient["upload"], request: request as unknown as ApiClient["request"], requestMock: request };
}

const notification = {
  _id: "notification-1",
  orderId: "mongo-order-1",
  orderCode: "ORD-1001",
  title: "Backend title",
  message: "Backend message ORD-1001",
  type: "mystery_type",
  isRead: false,
  createdAt: "2026-07-14T10:00:00.000Z",
};

describe("notification API adapters", () => {
  it("lists notifications with exact pagination params, signal, metadata, _id normalization, and preserved backend content", async () => {
    const signal = new AbortController().signal;
    const api = createApiClient({ notifications: [notification] }, { page: 2, limit: 5, total: 9, totalPages: 2 });

    await expect(listNotifications(api, { page: 2, limit: 5, isRead: false, type: "mystery_type" }, signal)).resolves.toEqual({
      notifications: [{ id: "notification-1", orderId: "mongo-order-1", orderCode: "ORD-1001", title: "Backend title", message: "Backend message ORD-1001", type: "mystery_type", isRead: false, createdAt: "2026-07-14T10:00:00.000Z" }],
      meta: { page: 2, limit: 5, total: 9, totalPages: 2 },
    });
    expect(api.requestMock).toHaveBeenCalledWith(
      { method: "GET", url: "/notifications", params: { page: 2, limit: 5, isRead: false, type: "mystery_type" }, signal },
      expect.any(Object),
    );
  });

  it("parses unread count and rejects malformed critical rows", async () => {
    await expect(getUnreadNotificationCount(createApiClient({ unreadCount: 7 }))).resolves.toBe(7);
    await expect(listNotifications(createApiClient({ notifications: [{ title: "Missing id", message: "Bad", type: "x", isRead: false, createdAt: "2026-07-14T10:00:00.000Z" }] }), { page: 1, limit: 20 })).rejects.toBeTruthy();
  });

  it("uses exact mutation routes and parses direct mark-all count fields", async () => {
    const markOneApi = createApiClient({ notification: { ...notification, id: "notification-1", isRead: true } });
    await expect(markNotificationRead(markOneApi, "notification 1/slash")).resolves.toMatchObject({ id: "notification-1", isRead: true });
    expect(markOneApi.requestMock.mock.calls[0]![0]).toMatchObject({ method: "PUT", url: "/notifications/notification%201%2Fslash/read" });

    const markAllApi = createApiClient({ modifiedCount: 3, unreadCount: 0 });
    await expect(markAllNotificationsRead(markAllApi)).resolves.toEqual({ modifiedCount: 3, unreadCount: 0 });
    expect(markAllApi.requestMock.mock.calls[0]![0]).toMatchObject({ method: "PUT", url: "/notifications/read-all" });
  });

  it("isolates notification query keys by customer", () => {
    expect(notificationQueryKeys.unreadCount({ customerId: "customer-a" })).toEqual(["notifications", "customer", "customer-a", "unread-count"]);
    expect(notificationQueryKeys.listPage({ customerId: "customer-a" }, { page: 1, limit: 20 })).not.toEqual(notificationQueryKeys.listPage({ customerId: "customer-b" }, { page: 1, limit: 20 }));
  });
});