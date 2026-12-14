import { useMemo, useState } from "react";
import { FlatList, Pressable, RefreshControl, View } from "react-native";

import { useConnectivity } from "@/app/providers";
import { useSession, type SessionContextValue } from "@/app/session";
import type { NormalizedError } from "@/shared/api";
import { AppButton, AppCard, AppEmptyState, AppErrorState, AppLoader, AppScreen, AppText } from "@/shared/components";
import { useTheme } from "@/shared/theme";

import type { AppNotification } from "../api/notification-api";
import { useMarkAllNotificationsRead, useMarkNotificationRead } from "../hooks/use-notification-mutations";
import { useNotifications } from "../hooks/use-notifications";
import { useUnreadNotificationCount } from "../hooks/use-unread-notification-count";

type NotificationsScreenProps = {
  onBack: () => void;
  onOpenOrder: (orderId: string) => void;
};

type CustomerSessionContext = SessionContextValue & {
  state: Extract<SessionContextValue["state"], { status: "AUTHENTICATED_CUSTOMER" }>;
};

function isNormalizedError(error: unknown): error is NormalizedError {
  return typeof error === "object" && error !== null && "kind" in error && "message" in error;
}

function errorMessage(error: unknown): string {
  if (!isNormalizedError(error)) return "Malformed server response. Please try again.";
  if (error.kind === "network") return "Network error. Check your connection and try again.";
  if (error.kind === "timeout") return "The request timed out. Please try again.";
  if (error.kind === "server" || error.kind === "external_service") return "Server error. Please try again later.";
  if (error.kind === "unknown") return "Malformed server response. Please try again.";
  return error.message;
}

const knownNotificationTypes = new Map<string, string>([
  ["order_status", "Order Status"],
  ["invoice", "Invoice"],
]);

function notificationTypeLabel(type: string) {
  return knownNotificationTypes.get(type) ?? "Informational";
}
function formatDateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";
  return date.toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function uniqueNotifications(pages: { notifications: AppNotification[] }[] | undefined): AppNotification[] {
  const seen = new Set<string>();
  const merged: AppNotification[] = [];
  for (const page of pages ?? []) {
    for (const notification of page.notifications) {
      if (!seen.has(notification.id)) {
        seen.add(notification.id);
        merged.push(notification);
      }
    }
  }
  return merged;
}

function NotificationRow({ notification, onPress }: { notification: AppNotification; onPress: (notification: AppNotification) => void }) {
  const theme = useTheme();
  const stateLabel = notification.isRead ? "Read" : "Unread";
  const orderLabel = notification.orderCode ?? notification.orderId;

  return (
    <Pressable
      accessibilityLabel={`${stateLabel} notification: ${notification.title}`}
      accessibilityHint={orderLabel ? `Opens order ${orderLabel}` : "Marks notification as read"}
      accessibilityRole="button"
      onPress={() => onPress(notification)}
    >
      {({ pressed }) => (
        <AppCard style={{ borderColor: notification.isRead ? theme.colors.border : theme.colors.primary, gap: theme.spacing.sm, opacity: pressed ? 0.86 : 1 }} testID={`notification-${notification.id}`}>
          <View style={{ flexDirection: "row", gap: theme.spacing.md, justifyContent: "space-between" }}>
            <AppText variant="bodyStrong">{notification.title}</AppText>
            <AppText accessibilityLabel={`Notification state ${stateLabel}`} variant="caption" color={notification.isRead ? theme.colors.textSecondary : theme.colors.primaryDark}>
              {stateLabel}
            </AppText>
          </View>
          <AppText variant="body" color={theme.colors.textSecondary}>{notification.message}</AppText>
          {orderLabel ? <AppText variant="small">Order: {orderLabel}</AppText> : null}
          <AppText variant="caption" color={theme.colors.textSecondary}>Type: {notificationTypeLabel(notification.type)}</AppText>
          <AppText variant="caption" color={theme.colors.textSecondary}>{formatDateTime(notification.createdAt)}</AppText>
        </AppCard>
      )}
    </Pressable>
  );
}

export function NotificationsScreen({ onBack, onOpenOrder }: NotificationsScreenProps) {
  const session = useSession();

  if (session.state.status !== "AUTHENTICATED_CUSTOMER") {
    return (
      <AppScreen testID="notifications-denied">
        <AppErrorState title="Notifications unavailable" message="Please sign in as a customer to view notifications." />
        <AppButton label="Back" variant="secondary" onPress={onBack} />
      </AppScreen>
    );
  }

  return <CustomerNotificationsScreen session={session as CustomerSessionContext} onBack={onBack} onOpenOrder={onOpenOrder} />;
}

function CustomerNotificationsScreen({ session, onBack, onOpenOrder }: NotificationsScreenProps & { session: CustomerSessionContext }) {
  const theme = useTheme();
  const connectivity = useConnectivity();
  const [refreshing, setRefreshing] = useState(false);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const context = useMemo(() => ({ customerId: session.state.user.id }), [session.state.user.id]);
  const notifications = useNotifications({ apiClient: session.apiClient, context });
  const unreadCount = useUnreadNotificationCount({ apiClient: session.apiClient, context });
  const markOne = useMarkNotificationRead(session.apiClient, context);
  const markAll = useMarkAllNotificationsRead(session.apiClient, context);
  const items = useMemo(() => uniqueNotifications(notifications.data?.pages), [notifications.data?.pages]);
  const hasCachedData = items.length > 0;
  const count = unreadCount.data ?? 0;

  const refresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([notifications.refetch(), unreadCount.refetch()]);
    } finally {
      setRefreshing(false);
    }
  };

  const onPressNotification = (notification: AppNotification) => {
    setMutationError(null);
    if (!notification.isRead) {
      markOne.mutate(notification.id, {
        onError: (error) => setMutationError(errorMessage(error)),
      });
    }
    const orderId = notification.orderCode ?? notification.orderId;
    if (orderId) onOpenOrder(orderId);
  };

  const onMarkAll = () => {
    if (count <= 0 || markAll.isPending) return;
    setMutationError(null);
    markAll.mutate(undefined, { onError: (error) => setMutationError(errorMessage(error)) });
  };

  if (notifications.isLoading && !hasCachedData) {
    return (
      <AppScreen testID="customer-notifications-loading">
        <AppLoader label="Loading notifications" />
      </AppScreen>
    );
  }

  if (notifications.isError && !hasCachedData) {
    return (
      <AppScreen testID="customer-notifications-error">
        <AppButton label="Back" variant="secondary" onPress={onBack} />
        <AppErrorState title="Notifications unavailable" message={errorMessage(notifications.error)} onRetry={() => void notifications.refetch()} />
      </AppScreen>
    );
  }

  return (
    <AppScreen testID="customer-notifications-screen" contentContainerStyle={{ paddingHorizontal: 0, paddingVertical: 0 }}>
      <View style={{ gap: theme.spacing.md, padding: theme.layout.screenPaddingHorizontal, paddingBottom: 0 }}>
        <AppButton label="Back" variant="secondary" onPress={onBack} />
        <View style={{ alignItems: "center", flexDirection: "row", gap: theme.spacing.md, justifyContent: "space-between" }}>
          <AppText accessibilityRole="header" variant="h1">Notifications</AppText>
          <AppButton label="Mark All as Read" disabled={count <= 0 || markAll.isPending} loading={markAll.isPending} onPress={onMarkAll} variant="secondary" />
        </View>
        {connectivity.isOffline ? (
          <AppCard style={{ backgroundColor: theme.colors.warningBg }}>
            <AppText variant="bodyStrong" color={theme.colors.warning}>{hasCachedData ? "Offline. Showing saved Notifications data if available." : "Offline. Notifications are unavailable without saved data."}</AppText>
          </AppCard>
        ) : null}
        {mutationError ? (
          <AppCard style={{ backgroundColor: theme.colors.dangerBg }}>
            <AppText variant="bodyStrong" color={theme.colors.danger}>{mutationError}</AppText>
          </AppCard>
        ) : null}
      </View>
      <FlatList
        contentContainerStyle={{ gap: theme.spacing.md, padding: theme.layout.screenPaddingHorizontal }}
        data={items}
        keyExtractor={(notification) => notification.id}
        ListEmptyComponent={<AppEmptyState title="No notifications" message="Order updates will appear here." />}
        ListFooterComponent={notifications.isFetchingNextPage ? <AppLoader label="Loading more notifications" /> : items.length > 0 && !notifications.hasNextPage ? <AppText variant="small" color={theme.colors.textSecondary}>No more notifications</AppText> : null}
        onEndReached={() => {
          if (notifications.hasNextPage && !notifications.isFetchingNextPage) void notifications.fetchNextPage();
        }}
        onEndReachedThreshold={0.2}
        refreshControl={<RefreshControl refreshing={refreshing || notifications.isRefetching || unreadCount.isRefetching} onRefresh={() => void refresh()} />}
        renderItem={({ item }) => <NotificationRow notification={item} onPress={onPressNotification} />}
      />
      {notifications.isError && hasCachedData ? (
        <AppCard style={{ margin: theme.layout.screenPaddingHorizontal, backgroundColor: theme.colors.dangerBg }}>
          <AppText variant="bodyStrong" color={theme.colors.danger}>{errorMessage(notifications.error)}</AppText>
        </AppCard>
      ) : null}
      {items.length > 0 && notifications.hasNextPage ? (
        <View style={{ paddingHorizontal: theme.layout.screenPaddingHorizontal, paddingBottom: theme.spacing.lg }}>
          <AppButton label="Load More" loading={notifications.isFetchingNextPage} disabled={notifications.isFetchingNextPage} onPress={() => void notifications.fetchNextPage()} />
        </View>
      ) : null}
    </AppScreen>
  );
}
