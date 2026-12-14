import { useMemo, useState } from "react";
import { FlatList, Pressable, RefreshControl, View } from "react-native";

import { useConnectivity } from "@/app/providers";
import { useSession, type SessionContextValue } from "@/app/session";
import type { NormalizedError } from "@/shared/api";
import { AppButton, AppCard, AppEmptyState, AppErrorState, AppLoader, AppScreen, AppText } from "@/shared/components";
import { useTheme } from "@/shared/theme";

import type { OrderSummary } from "../api/order-api";
import { useMyOrders } from "../hooks/use-my-orders";
import { formatOrderStatusLabel, orderStatusPresentation } from "../order-status-presentation";
import { orderListReservationLabel } from "../reservation-presentation";

type OrdersListScreenProps = {
  onOpenOrder: (orderId: string) => void;
};

type AuthenticatedSessionContext = SessionContextValue & {
  state: Extract<SessionContextValue["state"], { status: "AUTHENTICATED_CUSTOMER" | "AUTHENTICATED_SALESPERSON_ACTIVE" }>;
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

function formatMoney(value: number) {
  return `INR ${value.toFixed(2)}`;
}


function formatDate(value: OrderSummary["createdAt"]) {
  if (!value) return "Date unavailable";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";
  return date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function OrderCard({ order, role, onOpenOrder }: { order: OrderSummary; role: "customer" | "salesperson"; onOpenOrder: (orderId: string) => void }) {
  const theme = useTheme();
  const invoiceStatus = order.invoice?.url ? "Invoice available" : "Invoice pending";
  const orderStatus = orderStatusPresentation(order.orderStatus);
  const reservationLabel = orderListReservationLabel(order);

  return (
    <Pressable accessibilityLabel={`Order ${order.orderId}`} accessibilityRole="button" onPress={() => onOpenOrder(order.orderId)}>
      {({ pressed }) => (
        <AppCard style={{ gap: theme.spacing.sm, opacity: pressed ? 0.86 : 1 }} testID={`order-card-${order.orderId}`}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", gap: theme.spacing.md }}>
            <AppText variant="bodyStrong">{order.orderId}</AppText>
            <AppText variant="small" color={theme.colors.textSecondary}>{formatDate(order.createdAt)}</AppText>
          </View>
          {role === "salesperson" && order.customerName ? <AppText variant="body">{order.customerName}</AppText> : null}
          <AppText variant="body" color={theme.colors.textSecondary}>{order.productSummary || "Order items"}</AppText>
          <View style={{ flexDirection: "row", justifyContent: "space-between", gap: theme.spacing.md }}>
            <AppText variant="body">Items: {order.totalQuantity}</AppText>
            <AppText variant="bodyStrong">{formatMoney(order.totalAmount)}</AppText>
          </View>
          <View style={{ alignSelf: "flex-start", backgroundColor: orderStatus.backgroundColor, borderRadius: theme.radius.full, paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.xs }}>
            <AppText accessibilityLabel={`Order status ${orderStatus.label}`} variant="small" color={orderStatus.textColor}>Order: {orderStatus.label}</AppText>
          </View>
          {reservationLabel ? <AppText accessibilityLabel={`Reservation status ${reservationLabel}`} variant="small" color={theme.colors.textSecondary}>{reservationLabel}</AppText> : null}
          <AppText accessibilityLabel={`Payment status ${formatOrderStatusLabel(order.paymentStatus)}`} variant="small">Payment: {formatOrderStatusLabel(order.paymentStatus)}</AppText>
          <AppText variant="small" color={theme.colors.textSecondary}>{invoiceStatus}</AppText>
        </AppCard>
      )}
    </Pressable>
  );
}

function uniqueOrders(pages: { orders: OrderSummary[] }[] | undefined): OrderSummary[] {
  const seen = new Set<string>();
  const merged: OrderSummary[] = [];
  for (const page of pages ?? []) {
    for (const order of page.orders) {
      if (!seen.has(order.orderId)) {
        seen.add(order.orderId);
        merged.push(order);
      }
    }
  }
  return merged;
}

export function OrdersListScreen({ onOpenOrder }: OrdersListScreenProps) {
  const session = useSession();

  if (session.state.status !== "AUTHENTICATED_CUSTOMER" && session.state.status !== "AUTHENTICATED_SALESPERSON_ACTIVE") {
    return (
      <AppScreen testID="orders-unauthenticated">
        <AppErrorState title="Sign in required" message="Please sign in to view orders." />
      </AppScreen>
    );
  }

  return <AuthenticatedOrdersListScreen session={session as AuthenticatedSessionContext} onOpenOrder={onOpenOrder} />;
}

function AuthenticatedOrdersListScreen({ session, onOpenOrder }: { session: AuthenticatedSessionContext; onOpenOrder: (orderId: string) => void }) {
  const theme = useTheme();
  const connectivity = useConnectivity();
  const role = session.state.user.role;
  const context = useMemo(() => ({ role, userId: session.state.user.id }), [role, session.state.user.id]);
  const orders = useMyOrders({ apiClient: session.apiClient, context });
  const [refreshing, setRefreshing] = useState(false);
  const items = useMemo(() => uniqueOrders(orders.data?.pages), [orders.data?.pages]);
  const hasCachedData = items.length > 0;

  const refresh = async () => {
    setRefreshing(true);
    try {
      await orders.refetch();
    } finally {
      setRefreshing(false);
    }
  };

  if (orders.isLoading && !hasCachedData) {
    return (
      <AppScreen testID={`${role}-orders-loading`}>
        <AppLoader label="Loading orders" />
      </AppScreen>
    );
  }

  if (orders.isError && !hasCachedData) {
    return (
      <AppScreen testID={`${role}-orders-error`}>
        <AppErrorState title="Orders unavailable" message={errorMessage(orders.error)} onRetry={() => void orders.refetch()} />
      </AppScreen>
    );
  }

  return (
    <AppScreen testID={`${role}-orders-screen`} contentContainerStyle={{ paddingHorizontal: 0, paddingVertical: 0 }}>
      {connectivity.isOffline ? (
        <AppCard style={{ margin: theme.layout.screenPaddingHorizontal, marginBottom: 0, backgroundColor: theme.colors.warningBg }}>
          <AppText variant="bodyStrong" color={theme.colors.warning}>{hasCachedData ? "Offline. Showing saved Orders data if available." : "Offline. Orders are unavailable without saved data."}</AppText>
        </AppCard>
      ) : null}
      <FlatList
        contentContainerStyle={{ gap: theme.spacing.md, padding: theme.layout.screenPaddingHorizontal }}
        data={items}
        keyExtractor={(order) => order.orderId}
        ListEmptyComponent={<AppEmptyState title="No orders yet" message="Orders you place will appear here." />}
        ListFooterComponent={orders.isFetchingNextPage ? <AppLoader label="Loading more orders" /> : items.length > 0 && !orders.hasNextPage ? <AppText variant="small" color={theme.colors.textSecondary}>No more orders</AppText> : null}
        refreshControl={<RefreshControl refreshing={refreshing || orders.isRefetching} onRefresh={() => void refresh()} />}
        renderItem={({ item }) => <OrderCard order={item} role={role} onOpenOrder={onOpenOrder} />}
        onEndReached={() => {
          if (orders.hasNextPage && !orders.isFetchingNextPage) void orders.fetchNextPage();
        }}
        onEndReachedThreshold={0.2}
      />
      {orders.isError && hasCachedData ? (
        <AppCard style={{ margin: theme.layout.screenPaddingHorizontal, backgroundColor: theme.colors.dangerBg }}>
          <AppText variant="bodyStrong" color={theme.colors.danger}>{errorMessage(orders.error)}</AppText>
        </AppCard>
      ) : null}
      {items.length > 0 && orders.hasNextPage ? (
        <View style={{ paddingHorizontal: theme.layout.screenPaddingHorizontal, paddingBottom: theme.spacing.lg }}>
          <AppButton label="Load More" loading={orders.isFetchingNextPage} disabled={orders.isFetchingNextPage} onPress={() => void orders.fetchNextPage()} />
        </View>
      ) : null}
    </AppScreen>
  );
}
