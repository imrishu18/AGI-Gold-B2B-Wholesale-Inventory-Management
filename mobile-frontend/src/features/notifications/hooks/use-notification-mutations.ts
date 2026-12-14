import { InfiniteData, useMutation, useQueryClient } from "@tanstack/react-query";

import type { ApiClient } from "@/shared/api";

import { markAllNotificationsRead, markNotificationRead, notificationQueryKeys, type NotificationsContext, type NotificationsPage } from "../api/notification-api";

type NotificationPages = InfiniteData<NotificationsPage>;

function updateNotificationPages(data: NotificationPages | undefined, update: (page: NotificationsPage) => NotificationsPage): NotificationPages | undefined {
  if (!data) return data;
  return { ...data, pages: data.pages.map(update) };
}

function decrement(value: number | undefined) {
  return Math.max(0, (value ?? 0) - 1);
}

export function useMarkNotificationRead(apiClient: ApiClient, context: NotificationsContext) {
  const queryClient = useQueryClient();
  const listKey = notificationQueryKeys.listPage(context, { page: 1, limit: 20 });
  const countKey = notificationQueryKeys.unreadCount(context);

  return useMutation({
    mutationFn: (notificationId: string) => markNotificationRead(apiClient, notificationId),
    retry: false,
    onMutate: async (notificationId) => {
      await queryClient.cancelQueries({ queryKey: notificationQueryKeys.customerRoot(context) });
      const previousPages = queryClient.getQueryData<NotificationPages>(listKey);
      const previousCount = queryClient.getQueryData<number>(countKey);
      let changedUnread = false;
      queryClient.setQueryData<NotificationPages>(listKey, (current) => updateNotificationPages(current, (page) => ({
        ...page,
        notifications: page.notifications.map((item) => {
          if (item.id !== notificationId || item.isRead) return item;
          changedUnread = true;
          return { ...item, isRead: true };
        }),
      })));
      if (changedUnread) queryClient.setQueryData<number>(countKey, decrement);
      return { previousPages, previousCount };
    },
    onError: (_error, _notificationId, contextValue) => {
      if (contextValue?.previousPages) queryClient.setQueryData(listKey, contextValue.previousPages);
      if (typeof contextValue?.previousCount === "number") queryClient.setQueryData(countKey, contextValue.previousCount);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: notificationQueryKeys.customerRoot(context) });
    },
  });
}

export function useMarkAllNotificationsRead(apiClient: ApiClient, context: NotificationsContext) {
  const queryClient = useQueryClient();
  const listKey = notificationQueryKeys.listPage(context, { page: 1, limit: 20 });
  const countKey = notificationQueryKeys.unreadCount(context);

  return useMutation({
    mutationFn: () => markAllNotificationsRead(apiClient),
    retry: false,
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: notificationQueryKeys.customerRoot(context) });
      const previousPages = queryClient.getQueryData<NotificationPages>(listKey);
      const previousCount = queryClient.getQueryData<number>(countKey);
      queryClient.setQueryData<NotificationPages>(listKey, (current) => updateNotificationPages(current, (page) => ({
        ...page,
        notifications: page.notifications.map((item) => ({ ...item, isRead: true })),
      })));
      queryClient.setQueryData<number>(countKey, 0);
      return { previousPages, previousCount };
    },
    onError: (_error, _variables, contextValue) => {
      if (contextValue?.previousPages) queryClient.setQueryData(listKey, contextValue.previousPages);
      if (typeof contextValue?.previousCount === "number") queryClient.setQueryData(countKey, contextValue.previousCount);
    },
    onSuccess: (result) => {
      queryClient.setQueryData<number>(countKey, result.unreadCount);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: notificationQueryKeys.customerRoot(context) });
    },
  });
}