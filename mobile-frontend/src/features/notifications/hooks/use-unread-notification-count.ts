import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";

import { useAppLifecycleStatus } from "@/app/providers";
import type { ApiClient } from "@/shared/api";

import { getUnreadNotificationCount, notificationQueryKeys, type NotificationsContext } from "../api/notification-api";

export const NOTIFICATION_UNREAD_POLL_MS = 30_000;

type UseUnreadNotificationCountOptions = {
  apiClient: ApiClient;
  context: NotificationsContext;
  enabled?: boolean;
};

export function useUnreadNotificationCount({ apiClient, context, enabled = true }: UseUnreadNotificationCountOptions) {
  const appStatus = useAppLifecycleStatus();
  const wasActive = useRef(appStatus === "active");
  const query = useQuery({
    enabled: enabled && context.customerId.trim().length > 0,
    queryKey: notificationQueryKeys.unreadCount(context),
    queryFn: ({ signal }) => getUnreadNotificationCount(apiClient, signal),
    refetchInterval: appStatus === "active" ? NOTIFICATION_UNREAD_POLL_MS : false,
    refetchIntervalInBackground: false,
    retry: false,
    staleTime: 0,
  });

  useEffect(() => {
    const isActive = appStatus === "active";
    if (enabled && isActive && !wasActive.current) {
      void query.refetch();
    }
    wasActive.current = isActive;
  }, [appStatus, enabled, query]);

  return query;
}