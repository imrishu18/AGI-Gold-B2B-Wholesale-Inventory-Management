import { Ionicons } from "@expo/vector-icons";
import { useMemo, useRef, useState } from "react";
import { Image, Pressable, RefreshControl, ScrollView, View } from "react-native";

import { useConnectivity } from "@/app/providers";
import { useSession, type SessionContextValue } from "@/app/session";
import type { NormalizedError } from "@/shared/api";
import { openExternalUrlSafely } from "@/shared/api";
import { AppButton, AppCard, AppErrorState, AppLoader, AppScreen, AppText } from "@/shared/components";
import { useTheme } from "@/shared/theme";
import { formatCurrency } from "@/shared/utils/format-currency";

import type { OrderDetail, OrderProductSnapshot } from "../api/order-api";
import { useOrderDetail } from "../hooks/use-order-detail";
import { formatOrderStatusLabel, orderStatusPresentation } from "../order-status-presentation";
import { formatReservationDateTime, reservationResultText, reservationStatusLabel } from "../reservation-presentation";

type OrderDetailScreenProps = {
  orderId?: string | null;
  onBack: () => void;
};

type AuthenticatedSessionContext = SessionContextValue & {
  state: Extract<SessionContextValue["state"], { status: "AUTHENTICATED_CUSTOMER" | "AUTHENTICATED_SALESPERSON_ACTIVE" }>;
};

const invoiceUnavailable = "Admin has not uploaded the invoice yet. You will see it here once available.";
const statusSteps = ["pending", "confirmed", "shipped", "delivered"];

function isNormalizedError(error: unknown): error is NormalizedError {
  return typeof error === "object" && error !== null && "kind" in error && "message" in error;
}

function errorMessage(error: unknown): string {
  if (!isNormalizedError(error)) return "Malformed server response. Please try again.";
  if (error.kind === "not_found" || error.kind === "authorization") return "Order unavailable.";
  if (error.kind === "network") return "Network error. Check your connection and try again.";
  if (error.kind === "timeout") return "The request timed out. Please try again.";
  if (error.kind === "server" || error.kind === "external_service") return "Server error. Please try again later.";
  if (error.kind === "unknown") return "Malformed server response. Please try again.";
  return error.message;
}

function formatDateTime(value: OrderDetail["createdAt"]) {
  if (!value) return "Date unavailable";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";
  return date.toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function orderProductImageUrl(product: OrderProductSnapshot): string | null {
  return product.productImage?.url?.trim() || null;
}

function DetailHeader({ order, onBack }: { order: OrderDetail; onBack: () => void }) {
  const theme = useTheme();
  const orderStatus = orderStatusPresentation(order.orderStatus);

  return (
    <View style={{ gap: theme.spacing.md }}>
      <View style={{ alignItems: "center", flexDirection: "row", gap: theme.spacing.md }}>
        <Pressable
          accessibilityHint="Return to orders"
          accessibilityLabel="Back"
          accessibilityRole="button"
          onPress={onBack}
          style={({ pressed }) => ({
            alignItems: "center",
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.border,
            borderRadius: theme.radius.sm,
            borderWidth: theme.borders.hairline,
            height: theme.touchTargets.minimum,
            justifyContent: "center",
            opacity: pressed ? 0.76 : 1,
            width: theme.touchTargets.minimum,
          })}
        >
          <Ionicons name="chevron-back" size={theme.iconSizes.lg} color={theme.colors.textPrimary} />
        </Pressable>
        <View style={{ flex: 1, minWidth: 0 }}>
          <AppText accessibilityRole="header" variant="h1">Order Detail</AppText>
          <AppText accessibilityLabel={`Order ID ${order.orderId}`} variant="bodyStrong" numberOfLines={1}>{order.orderId}</AppText>
        </View>
        <View style={{ backgroundColor: orderStatus.backgroundColor, borderRadius: theme.radius.full, paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.xs }}>
          <AppText accessibilityLabel={`Order status ${orderStatus.label}`} variant="small" color={orderStatus.textColor}>{orderStatus.label}</AppText>
        </View>
      </View>
      <AppText variant="small" color={theme.colors.textSecondary}>{formatDateTime(order.createdAt)}</AppText>
    </View>
  );
}

function MetaRow({ label, value, accessibilityLabel }: { label: string; value: string; accessibilityLabel?: string }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: "row", gap: theme.spacing.md, justifyContent: "space-between" }}>
      <AppText variant="small" color={theme.colors.textSecondary}>{label}</AppText>
      <AppText accessibilityLabel={accessibilityLabel} style={{ flex: 1 }} variant="small" align="right">{value}</AppText>
    </View>
  );
}

function OrderSummary({ order }: { order: OrderDetail }) {
  const theme = useTheme();
  return (
    <AppCard style={{ gap: theme.spacing.sm, padding: theme.layout.cardPaddingCompact }} testID="order-detail-summary">
      <View style={{ flexDirection: "row", gap: theme.spacing.md, justifyContent: "space-between" }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <AppText variant="bodyStrong" numberOfLines={1}>{order.customerName}</AppText>
          <AppText variant="small" color={theme.colors.textSecondary}>Placed by: {formatOrderStatusLabel(order.placedBy)}</AppText>
        </View>
        <View style={{ alignItems: "flex-end" }}>
          <AppText variant="caption" color={theme.colors.textSecondary}>Total</AppText>
          <AppText variant="h3">{formatCurrency(order.totalAmount)}</AppText>
        </View>
      </View>
      {order.salespersonName ? <AppText variant="small" color={theme.colors.textSecondary}>Salesperson: {order.salespersonName}</AppText> : null}
      <MetaRow label="Payment" value={formatOrderStatusLabel(order.paymentStatus)} accessibilityLabel={`Payment status ${formatOrderStatusLabel(order.paymentStatus)}`} />
      <MetaRow label="Total quantity" value={`${order.totalQuantity}`} />
      {order.adminNote ? <AppText variant="small">Admin note: {order.adminNote}</AppText> : null}
    </AppCard>
  );
}

function ProductSnapshotRow({ product }: { product: OrderProductSnapshot }) {
  const theme = useTheme();
  const imageUrl = orderProductImageUrl(product);
  return (
    <View accessibilityLabel={`Product ${product.productName}`} style={{ flexDirection: "row", gap: theme.spacing.md }}>
      {imageUrl ? (
        <Image source={{ uri: imageUrl }} style={{ backgroundColor: theme.colors.surfaceMuted, borderRadius: theme.radius.sm, height: 54, width: 54 }} />
      ) : (
        <View style={{ alignItems: "center", backgroundColor: theme.colors.surfaceMuted, borderRadius: theme.radius.sm, height: 54, justifyContent: "center", width: 54 }}>
          <Ionicons name="image-outline" size={theme.iconSizes.md} color={theme.colors.textTertiary} />
        </View>
      )}
      <View style={{ flex: 1, gap: theme.spacing.xs, minWidth: 0 }}>
        <View style={{ flexDirection: "row", gap: theme.spacing.sm, justifyContent: "space-between" }}>
          <AppText style={{ flex: 1 }} variant="bodyStrong" numberOfLines={2}>{product.productName}</AppText>
          <AppText variant="bodyStrong">{formatCurrency(product.subtotal)}</AppText>
        </View>
        <AppText variant="small" color={theme.colors.textSecondary}>{product.quantity} x {formatCurrency(product.price)}</AppText>
      </View>
    </View>
  );
}

function ProductsSection({ order }: { order: OrderDetail }) {
  const theme = useTheme();
  return (
    <AppCard style={{ gap: theme.spacing.md, padding: theme.layout.cardPaddingCompact }} testID="order-detail-products">
      <View style={{ flexDirection: "row", gap: theme.spacing.md, justifyContent: "space-between" }}>
        <AppText variant="bodyStrong">Products</AppText>
        <AppText variant="small" color={theme.colors.textSecondary}>{order.products.length} {order.products.length === 1 ? "product" : "products"}</AppText>
      </View>
      {order.products.map((product) => <ProductSnapshotRow key={product.productId} product={product} />)}
    </AppCard>
  );
}

function TimelineSection({ status, order }: { status: string; order: OrderDetail }) {
  const theme = useTheme();
  const normalizedStatus = status.trim().toLowerCase();
  const currentIndex = statusSteps.indexOf(normalizedStatus);
  const isCancelled = normalizedStatus === "cancelled";

  return (
    <AppCard style={{ gap: theme.spacing.md, padding: theme.layout.cardPaddingCompact }} testID="order-detail-timeline">
      <AppText variant="bodyStrong">Timeline</AppText>
      {statusSteps.map((step, index) => {
        const complete = !isCancelled && currentIndex >= index;
        const active = !isCancelled && currentIndex === index;
        return (
          <View key={step} style={{ alignItems: "center", flexDirection: "row", gap: theme.spacing.sm }}>
            <View style={{ alignItems: "center", backgroundColor: complete ? theme.colors.success : theme.colors.surfaceMuted, borderRadius: theme.radius.full, height: 22, justifyContent: "center", width: 22 }}>
              <Ionicons name={complete ? "checkmark" : "ellipse-outline"} size={theme.iconSizes.sm} color={complete ? theme.colors.textInverse : theme.colors.textTertiary} />
            </View>
            <AppText variant={active ? "bodyStrong" : "small"} color={complete ? theme.colors.textPrimary : theme.colors.textSecondary}>{formatOrderStatusLabel(step)}</AppText>
          </View>
        );
      })}
      {isCancelled ? <AppText variant="small" color={theme.colors.textSecondary}>{order.reservation?.status === "expired" || (order.reservation?.status === "released" && order.reservation.reason === "reservation_expired") ? "This order was cancelled after the reservation expired." : "This order was cancelled."}</AppText> : null}
    </AppCard>
  );
}

function ReservationSection({ order }: { order: OrderDetail }) {
  const theme = useTheme();
  const reservation = order.reservation;

  if (!reservation) {
    return (
      <AppCard style={{ gap: theme.spacing.sm, padding: theme.layout.cardPaddingCompact }} testID="order-detail-reservation">
        <AppText variant="bodyStrong">Reservation</AppText>
        <AppText variant="small" color={theme.colors.textSecondary}>Legacy order - no reservation information</AppText>
      </AppCard>
    );
  }

  const reservedAt = formatReservationDateTime(reservation.reservedAt);
  const expiresAt = formatReservationDateTime(reservation.expiresAt);
  const completedAt = formatReservationDateTime(reservation.completedAt);

  return (
    <AppCard style={{ gap: theme.spacing.sm, padding: theme.layout.cardPaddingCompact }} testID="order-detail-reservation">
      <AppText variant="bodyStrong">Reservation</AppText>
      <MetaRow label="Reservation status" value={reservationStatusLabel(reservation.status)} accessibilityLabel={`Reservation status ${reservationStatusLabel(reservation.status)}`} />
      {reservedAt ? <MetaRow label="Reserved at" value={reservedAt} /> : null}
      {expiresAt ? <MetaRow label="Reserved until" value={expiresAt} /> : null}
      {completedAt ? <MetaRow label="Completed at" value={completedAt} /> : null}
      <AppText variant="small" color={theme.colors.textSecondary}>{reservationResultText(reservation)}</AppText>
    </AppCard>
  );
}

function TotalsSection({ order }: { order: OrderDetail }) {
  const theme = useTheme();
  return (
    <AppCard style={{ gap: theme.spacing.sm, padding: theme.layout.cardPaddingCompact }} testID="order-detail-totals">
      <AppText variant="body">Total quantity: {order.totalQuantity}</AppText>
      <AppText variant="h3">Total: {formatCurrency(order.totalAmount)}</AppText>
      <AppText variant="small" color={theme.colors.textSecondary}>Payment and delivery will be handled offline by the business team.</AppText>
    </AppCard>
  );
}

function InvoiceSection({ invoiceUrl }: { invoiceUrl: string | null }) {
  const theme = useTheme();
  const [invoiceError, setInvoiceError] = useState<string | null>(null);
  const [openingInvoice, setOpeningInvoice] = useState(false);
  const openingInvoiceRef = useRef(false);

  const openInvoice = async () => {
    if (openingInvoiceRef.current) return;
    openingInvoiceRef.current = true;
    setOpeningInvoice(true);
    setInvoiceError(null);
    try {
      const result = await openExternalUrlSafely(invoiceUrl);
      if (!result.ok) setInvoiceError(result.message);
    } finally {
      openingInvoiceRef.current = false;
      setOpeningInvoice(false);
    }
  };

  return (
    <AppCard style={{ gap: theme.spacing.sm, padding: theme.layout.cardPaddingCompact }} testID="order-detail-invoice">
      <View style={{ alignItems: "center", flexDirection: "row", gap: theme.spacing.sm }}>
        <Ionicons name="document-text-outline" size={theme.iconSizes.md} color={theme.colors.textSecondary} />
        <AppText variant="bodyStrong">Invoice</AppText>
      </View>
      {invoiceUrl ? (
        <AppButton label="View Invoice" loading={openingInvoice} disabled={openingInvoice} onPress={() => { void openInvoice(); }} accessibilityHint="Open invoice with a supported external app" />
      ) : (
        <AppText variant="small" color={theme.colors.textSecondary}>{invoiceUnavailable}</AppText>
      )}
      {invoiceError ? <AppText variant="bodyStrong" color={theme.colors.danger}>{invoiceError}</AppText> : null}
    </AppCard>
  );
}

function OrderContent({ order, onBack }: { order: OrderDetail; onBack: () => void }) {
  const invoiceUrl = order.invoice?.url?.trim() ?? null;

  return (
    <>
      <DetailHeader order={order} onBack={onBack} />
      <OrderSummary order={order} />
      <ProductsSection order={order} />
      <TimelineSection status={order.orderStatus} order={order} />
      <ReservationSection order={order} />
      <TotalsSection order={order} />
      <InvoiceSection invoiceUrl={invoiceUrl} />
    </>
  );
}

export function OrderDetailScreen({ orderId, onBack }: OrderDetailScreenProps) {
  const session = useSession();

  if (session.state.status !== "AUTHENTICATED_CUSTOMER" && session.state.status !== "AUTHENTICATED_SALESPERSON_ACTIVE") {
    return (
      <AppScreen testID="order-detail-denied">
        <AppErrorState title="Order unavailable" message="Please sign in with an eligible account to view this order." />
        <AppButton label="Back" variant="secondary" onPress={onBack} />
      </AppScreen>
    );
  }

  return <AuthenticatedOrderDetailScreen session={session as AuthenticatedSessionContext} orderId={orderId} onBack={onBack} />;
}

function AuthenticatedOrderDetailScreen({ session, orderId, onBack }: { session: AuthenticatedSessionContext; orderId?: string | null; onBack: () => void }) {
  const theme = useTheme();
  const connectivity = useConnectivity();
  const [refreshing, setRefreshing] = useState(false);
  const role = session.state.user.role;
  const context = useMemo(() => ({ role, userId: session.state.user.id }), [role, session.state.user.id]);
  const detail = useOrderDetail({ apiClient: session.apiClient, context, orderId });
  const hasCachedData = Boolean(detail.data);

  const refresh = async () => {
    setRefreshing(true);
    try {
      await detail.refetch();
    } finally {
      setRefreshing(false);
    }
  };

  if (detail.isLoading && !detail.data) {
    return (
      <AppScreen testID={`${role}-order-detail-loading`}>
        <AppButton label="Back" variant="secondary" onPress={onBack} />
        <AppLoader label="Loading order" />
      </AppScreen>
    );
  }

  if (detail.isError && !detail.data) {
    return (
      <AppScreen testID={`${role}-order-detail-error`}>
        <AppButton label="Back" variant="secondary" onPress={onBack} />
        <AppErrorState title="Order unavailable" message={errorMessage(detail.error)} onRetry={() => void detail.refetch()} />
      </AppScreen>
    );
  }

  return (
    <AppScreen testID={`${role}-order-detail-screen`} contentContainerStyle={{ paddingHorizontal: 0, paddingVertical: 0 }}>
      <ScrollView
        contentContainerStyle={{ gap: theme.spacing.md, paddingBottom: theme.spacing.xxl, paddingHorizontal: theme.layout.screenPaddingHorizontal, paddingTop: theme.spacing.lg }}
        refreshControl={<RefreshControl refreshing={refreshing || detail.isRefetching} onRefresh={() => void refresh()} />}
        showsVerticalScrollIndicator={false}
      >
        {connectivity.isOffline ? (
          <View style={{ backgroundColor: theme.colors.warningBg, borderRadius: theme.radius.sm, padding: theme.spacing.md }}>
            <AppText variant="bodyStrong" color={theme.colors.warning}>{hasCachedData ? "Offline. Showing saved Order data if available." : "Offline. Order detail is unavailable without saved data."}</AppText>
          </View>
        ) : null}
        {detail.data ? <OrderContent order={detail.data} onBack={onBack} /> : null}
        {detail.isError && detail.data ? (
          <View style={{ backgroundColor: theme.colors.dangerBg, borderRadius: theme.radius.sm, padding: theme.spacing.md }}>
            <AppText variant="bodyStrong" color={theme.colors.danger}>{errorMessage(detail.error)}</AppText>
          </View>
        ) : null}
      </ScrollView>
    </AppScreen>
  );
}
