import { ScrollView, View } from "react-native";

import { AppButton, AppCard, AppScreen, AppText } from "@/shared/components";
import { useTheme } from "@/shared/theme";

import type { PlacedOrder } from "../api/order-api";
import { formatReservationDateTime } from "../reservation-presentation";

type OrderSuccessScreenProps = {
  order: PlacedOrder;
  onContinue: () => void;
  onViewOrder?: (orderId: string) => void;
};

function formatMoney(value: number) {
  return `INR ${value.toFixed(2)}`;
}

function formatStatus(status: string) {
  return status.toUpperCase();
}

export function OrderSuccessScreen({ order, onContinue, onViewOrder }: OrderSuccessScreenProps) {
  const theme = useTheme();
  const isSalesperson = order.placedBy === "salesperson";
  const reservedUntil = order.reservation?.status === "active" ? formatReservationDateTime(order.reservation.expiresAt) : null;

  return (
    <AppScreen testID={isSalesperson ? "salesperson-order-success-screen" : "customer-order-success-screen"} contentContainerStyle={{ paddingHorizontal: 0, paddingVertical: 0 }}>
      <ScrollView contentContainerStyle={{ gap: theme.spacing.lg, padding: theme.layout.screenPaddingHorizontal }}>
        <View style={{ gap: theme.spacing.xs }}>
          <AppText accessibilityRole="header" variant="h1">Order placed successfully.</AppText>
          <AppText variant="body" color={theme.colors.textSecondary}>Pending admin confirmation.</AppText>
          {isSalesperson ? <AppText variant="bodyStrong">Placed for: {order.customerName}</AppText> : null}
        </View>

        <AppCard style={{ gap: theme.spacing.md }} testID="order-success-summary">
          <View style={{ gap: theme.spacing.xs }}>
            <AppText variant="small" color={theme.colors.textSecondary}>Order ID</AppText>
            <AppText variant="h2">{order.orderId}</AppText>
          </View>
          <View style={{ gap: theme.spacing.xs }}>
            <AppText variant="small" color={theme.colors.textSecondary}>Order Status</AppText>
            <AppText variant="bodyStrong">{formatStatus(order.orderStatus)}</AppText>
          </View>
          <View style={{ gap: theme.spacing.xs }}>
            <AppText variant="small" color={theme.colors.textSecondary}>Payment Status</AppText>
            <AppText variant="bodyStrong">{formatStatus(order.paymentStatus)}</AppText>
          </View>
          <View style={{ gap: theme.spacing.xs }}>
            <AppText variant="small" color={theme.colors.textSecondary}>Items</AppText>
            <AppText variant="bodyStrong">{order.totalQuantity}</AppText>
          </View>
          <View style={{ gap: theme.spacing.xs }}>
            <AppText variant="small" color={theme.colors.textSecondary}>Order Total</AppText>
            <AppText variant="bodyStrong">{formatMoney(order.totalAmount)}</AppText>
          </View>
          {order.products.map((product) => (
            <View key={product.productId} style={{ gap: theme.spacing.xs }}>
              <AppText variant="bodyStrong">{product.productName}</AppText>
              <AppText variant="body" color={theme.colors.textSecondary}>{product.quantity} x {formatMoney(product.price)}</AppText>
            </View>
          ))}
        </AppCard>

        <AppCard style={{ gap: theme.spacing.sm }}>
          <AppText variant="bodyStrong">Stock is reserved while the order awaits admin confirmation.</AppText>
          {reservedUntil ? <AppText variant="bodyStrong">Stock reserved until {reservedUntil}</AppText> : null}
          {reservedUntil ? <AppText variant="body" color={theme.colors.textSecondary}>The order must be confirmed within 48 hours or the reserved stock will be released.</AppText> : null}
          <AppText variant="body" color={theme.colors.textSecondary}>Payment and delivery will be handled offline by the business team.</AppText>
        </AppCard>

        {onViewOrder ? <AppButton label="View Order" variant="secondary" onPress={() => onViewOrder(order.orderId)} /> : null}
        <AppButton label={isSalesperson ? "Continue Selling" : "Continue Shopping"} onPress={onContinue} />
      </ScrollView>
    </AppScreen>
  );
}