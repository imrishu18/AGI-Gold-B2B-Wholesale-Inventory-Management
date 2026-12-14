import { useInfiniteQuery } from "@tanstack/react-query";

import type { ApiClient } from "@/shared/api";

import { listNotifications, notificationQueryKeys, NOTIFICATIONS_PAGE_SIZE, type NotificationsContext } from "../api/notification-api";

type UseNotificationsOptions = {
  apiClient: ApiClient;
  context: NotificationsContext;
  enabled?: boolean;
  limit?: number;
};

export function useNotifications({ apiClient, context, enabled = true, limit = NOTIFICATIONS_PAGE_SIZE }: UseNotificationsOptions) {
  return useInfiniteQuery({
    enabled: enabled && context.customerId.trim().length > 0,
    initialPageParam: 1,
    queryKey: notificationQueryKeys.listPage(context, { page: 1, limit }),
    queryFn: ({ pageParam, signal }) => listNotifications(apiClient, { page: pageParam, limit }, signal),
    getNextPageParam: (lastPage) => (lastPage.meta.page < lastPage.meta.totalPages ? lastPage.meta.page + 1 : undefined),
    retry: false,
    staleTime: 15_000,
  });
}