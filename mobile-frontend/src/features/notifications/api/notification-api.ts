import { z } from "zod";

import type { ApiClient, PaginationMeta } from "@/shared/api";

const dateLikeSchema = z.union([z.string(), z.date()]).transform((value) => value instanceof Date ? value.toISOString() : value);

const notificationSchema = z
  .object({
    id: z.string().optional(),
    _id: z.string().optional(),
    orderId: z.string().optional(),
    orderCode: z.string().optional(),
    title: z.string(),
    message: z.string(),
    type: z.string(),
    isRead: z.boolean(),
    createdAt: dateLikeSchema,
  })
  .passthrough()
  .transform((notification) => {
    const id = notification.id ?? notification._id;
    if (!id) throw new Error("Notification ID missing");
    return {
      id,
      orderId: notification.orderId,
      orderCode: notification.orderCode,
      title: notification.title,
      message: notification.message,
      type: notification.type,
      isRead: notification.isRead,
      createdAt: notification.createdAt,
    };
  });

const notificationsEnvelopeSchema = z.object({ notifications: z.array(notificationSchema) });
const unreadCountSchema = z.object({ unreadCount: z.number().int().nonnegative() });
const markOneEnvelopeSchema = z.object({ notification: notificationSchema });
const markAllEnvelopeSchema = z.object({ modifiedCount: z.number().int().nonnegative().optional(), unreadCount: z.number().int().nonnegative() });

export type AppNotification = z.infer<typeof notificationSchema>;

export type NotificationsContext = {
  customerId: string;
};

export type NotificationsListInput = {
  page: number;
  limit: number;
  isRead?: boolean;
  type?: string;
};

export type NotificationsPage = {
  notifications: AppNotification[];
  meta: Required<Pick<PaginationMeta, "page" | "limit" | "total" | "totalPages">>;
};

export type MarkAllNotificationsResult = z.infer<typeof markAllEnvelopeSchema>;

export const NOTIFICATIONS_PAGE_SIZE = 20;

export const notificationQueryKeys = {
  all: ["notifications"] as const,
  customerRoot: (context: NotificationsContext) => ["notifications", "customer", context.customerId] as const,
  listRoot: (context: NotificationsContext) => [...notificationQueryKeys.customerRoot(context), "list"] as const,
  listPage: (context: NotificationsContext, input: Pick<NotificationsListInput, "page" | "limit" | "isRead" | "type">) => [...notificationQueryKeys.listRoot(context), input] as const,
  unreadCount: (context: NotificationsContext) => [...notificationQueryKeys.customerRoot(context), "unread-count"] as const,
};

function normalizeMeta(meta: PaginationMeta | null | undefined, input: NotificationsListInput): NotificationsPage["meta"] {
  const total = typeof meta?.total === "number" ? meta.total : 0;
  const limit = typeof meta?.limit === "number" ? meta.limit : input.limit;
  return {
    page: typeof meta?.page === "number" ? meta.page : input.page,
    limit,
    total,
    totalPages: typeof meta?.totalPages === "number" ? meta.totalPages : Math.ceil(total / limit),
  };
}

export async function listNotifications(apiClient: ApiClient, input: NotificationsListInput, signal?: AbortSignal): Promise<NotificationsPage> {
  const response = await apiClient.request(
    { method: "GET", url: "/notifications", params: { page: input.page, limit: input.limit, isRead: input.isRead, type: input.type }, signal },
    notificationsEnvelopeSchema,
  );
  return { notifications: response.data.notifications, meta: normalizeMeta(response.meta, input) };
}

export async function getUnreadNotificationCount(apiClient: ApiClient, signal?: AbortSignal): Promise<number> {
  const response = await apiClient.request({ method: "GET", url: "/notifications/unread-count", signal }, unreadCountSchema);
  return response.data.unreadCount;
}

export async function markNotificationRead(apiClient: ApiClient, notificationId: string): Promise<AppNotification> {
  const response = await apiClient.request(
    { method: "PUT", url: `/notifications/${encodeURIComponent(notificationId)}/read` },
    markOneEnvelopeSchema,
  );
  return response.data.notification;
}

export async function markAllNotificationsRead(apiClient: ApiClient): Promise<MarkAllNotificationsResult> {
  const response = await apiClient.request({ method: "PUT", url: "/notifications/read-all" }, markAllEnvelopeSchema);
  return response.data;
}