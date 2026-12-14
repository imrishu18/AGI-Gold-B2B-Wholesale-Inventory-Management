import { Ionicons } from "@expo/vector-icons";
import { useMemo, useRef, useState } from "react";
import { Alert, FlatList, Pressable, RefreshControl, View } from "react-native";

import { useConnectivity } from "@/app/providers";
import { useSession, type SessionContextValue } from "@/app/session";
import { useSalespersonCustomer } from "@/features/customers";
import type { PlacedOrder } from "@/features/orders/api/order-api";
import { usePlaceOrder } from "@/features/orders/hooks/use-place-order";
import type { NormalizedError } from "@/shared/api";

import { stockConflictMessage } from "../stock-conflict-presentation";
import { AppButton, AppCard, AppEmptyState, AppErrorState, AppLoader, AppScreen, AppText } from "@/shared/components";
import { useTheme } from "@/shared/theme";
import { formatCurrency } from "@/shared/utils/format-currency";

import type { CartItem } from "../api/cart-api";
import { CartItemCard } from "../components/cart-item-card";
import { useCart, useClearCart, useRemoveCartItem, useUpdateCartItem } from "../hooks/use-cart";

type CartScreenProps = {
  onOpenProducts: () => void;
  onOpenProduct: (productId: string) => void;
  onOrderSuccess?: (order: PlacedOrder) => void;
  onSelectCustomer?: () => void;
};

type AuthenticatedSessionContext = SessionContextValue & {
  state: Extract<SessionContextValue["state"], { status: "AUTHENTICATED_CUSTOMER" | "AUTHENTICATED_SALESPERSON_ACTIVE" }>;
};

type BlockingOperation = "all" | "order" | null;

const salespersonPricingGuidance = "Selected customer pricing is not available in the current system. Cart prices will remain hidden.";
const ambiguousOrderMessage = "We could not confirm whether the order was placed. Please check Orders before attempting again.";

function isNormalizedError(error: unknown): error is NormalizedError {
  return typeof error === "object" && error !== null && "kind" in error && "message" in error;
}

function isAmbiguousOutcome(error: unknown): boolean {
  return isNormalizedError(error) && (error.kind === "network" || error.kind === "timeout" || error.kind === "unknown");
}

function errorMessage(error: unknown): string {
  if (!isNormalizedError(error)) return "Malformed server response. Please try again.";
  if (error.kind === "server" || error.kind === "external_service") return "Server error. Please try again later.";
  return error.message;
}

function CartHeader({
  clearDisabled,
  distinctProducts,
  onClear,
  role,
  syncStatus,
  totalUnits,
}: {
  clearDisabled: boolean;
  distinctProducts: number;
  onClear: () => void;
  role: "customer" | "salesperson";
  syncStatus: string;
  totalUnits: number;
}) {
  const theme = useTheme();
  const showCustomerPricing = role === "customer";
  const separator = "\u2022";
  const countText = `${distinctProducts} ${distinctProducts === 1 ? "product" : "products"} ${separator} ${totalUnits} ${totalUnits === 1 ? "unit" : "units"}`;

  return (
    <View style={{ gap: theme.spacing.md }}>
      <View style={{ alignItems: "flex-start", flexDirection: "row", gap: theme.spacing.md, justifyContent: "space-between" }}>
        <View style={{ flex: 1, gap: theme.spacing.xs }}>
          <AppText accessibilityRole="header" variant="h1">Cart</AppText>
          {showCustomerPricing ? null : <AppText variant="body" color={theme.colors.textSecondary}>{salespersonPricingGuidance}</AppText>}
        </View>
        {distinctProducts > 0 ? (
          <Pressable
            accessibilityHint="Remove all items from your cart"
            accessibilityLabel="Clear Cart"
            accessibilityRole="button"
            accessibilityState={{ disabled: clearDisabled }}
            disabled={clearDisabled}
            onPress={onClear}
            style={({ pressed }) => ({
              alignItems: "center",
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
              borderRadius: theme.radius.sm,
              borderWidth: theme.borders.hairline,
              height: theme.touchTargets.minimum,
              justifyContent: "center",
              opacity: pressed && !clearDisabled ? 0.76 : clearDisabled ? 0.5 : 1,
              width: theme.touchTargets.minimum,
            })}
          >
            <Ionicons name="trash-outline" size={theme.iconSizes.md} color={theme.colors.danger} />
          </Pressable>
        ) : null}
      </View>
      <View style={{ alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: theme.spacing.sm }}>
        {distinctProducts > 0 ? (
          <View style={{ backgroundColor: theme.colors.surfaceMuted, borderRadius: theme.radius.full, paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.xs }}>
            <AppText variant="small" color={theme.colors.textSecondary}>{countText}</AppText>
          </View>
        ) : null}
        <View style={{ alignItems: "center", flexDirection: "row", gap: theme.spacing.xs }}>
          <Ionicons name="checkmark-circle-outline" size={theme.iconSizes.sm} color={theme.colors.success} />
          <AppText variant="small" color={theme.colors.textSecondary}>{syncStatus}</AppText>
        </View>
      </View>
    </View>
  );
}

function InlineNotice({ tone, message, testID }: { tone: "danger" | "warning"; message: string; testID?: string }) {
  const theme = useTheme();
  const colors = tone === "danger"
    ? { background: theme.colors.dangerBg, text: theme.colors.danger, icon: "alert-circle-outline" as const }
    : { background: theme.colors.warningBg, text: theme.colors.warning, icon: "cloud-offline-outline" as const };

  return (
    <View testID={testID} style={{ alignItems: "center", backgroundColor: colors.background, borderRadius: theme.radius.sm, flexDirection: "row", gap: theme.spacing.sm, padding: theme.spacing.md }}>
      <Ionicons name={colors.icon} size={theme.iconSizes.md} color={colors.text} />
      <AppText style={{ flex: 1 }} variant="small" color={colors.text}>{message}</AppText>
    </View>
  );
}

function StaleCartWarning({ items }: { items: CartItem[] }) {
  const messages = items.map((item) => {
    const productName = item.name.trim() || item.productId;
    return `Only ${item.availableQuantity} units of ${productName} are currently available. Your cart contains ${item.quantity}. Reduce the quantity before placing the order.`;
  });

  return <InlineNotice tone="danger" message={messages.join(" ")} testID="cart-stale-stock-warning" />;
}

function CartGuidance({ role, selectedCustomerName }: { role: "customer" | "salesperson"; selectedCustomerName: string | null }) {
  const theme = useTheme();
  return (
    <View style={{ gap: theme.spacing.sm }}>
      {role === "salesperson" ? (
        <AppCard style={{ gap: theme.spacing.xs, padding: theme.layout.cardPaddingCompact }} testID="cart-actions-card">
          <AppText variant="bodyStrong">Pricing unavailable</AppText>
          <AppText variant="small" color={theme.colors.textSecondary}>{selectedCustomerName ? `Selected customer: ${selectedCustomerName}` : "Select a customer before placing an order."}</AppText>
          <AppText variant="small" color={theme.colors.textSecondary}>{salespersonPricingGuidance}</AppText>
        </AppCard>
      ) : null}
      <View style={{ borderColor: theme.colors.border, borderRadius: theme.radius.sm, borderWidth: theme.borders.hairline, gap: theme.spacing.xs, padding: theme.spacing.md }}>
        <AppText variant="bodyStrong">Order notes</AppText>
        <AppText variant="small" color={theme.colors.textSecondary}>Stock is reserved while the order awaits admin confirmation.</AppText>
        <AppText variant="small" color={theme.colors.textSecondary}>Payment and delivery will be handled offline by the business team.</AppText>
      </View>
    </View>
  );
}

function CheckoutBar({
  canPlaceOrder,
  disabled,
  loading,
  onPlaceOrder,
  onSelectCustomer,
  role,
  selectedCustomerName,
  showPricing,
  totalAmount,
  totalQuantity,
}: {
  canPlaceOrder: boolean;
  disabled: boolean;
  loading: boolean;
  onPlaceOrder: () => void;
  onSelectCustomer?: () => void;
  role: "customer" | "salesperson";
  selectedCustomerName: string | null;
  showPricing: boolean;
  totalAmount: number;
  totalQuantity: number;
}) {
  const theme = useTheme();
  const primaryLabel = role === "salesperson" && !selectedCustomerName ? "Select Customer" : "Place Order";
  const primaryAction = role === "salesperson" && !selectedCustomerName && onSelectCustomer ? onSelectCustomer : onPlaceOrder;
  const primaryDisabled = role === "salesperson" && !selectedCustomerName ? !onSelectCustomer : disabled || !canPlaceOrder;

  return (
    <View
      style={{
        backgroundColor: theme.colors.surface,
        borderColor: theme.colors.border,
        borderTopWidth: theme.borders.hairline,
        flexGrow: 0,
        flexShrink: 0,
        paddingBottom: theme.spacing.md,
        paddingHorizontal: theme.layout.screenPaddingHorizontal,
        paddingTop: theme.spacing.md,
        ...theme.shadows.card,
      }}
      testID="cart-checkout-bar"
    >
      <View style={{ alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: theme.spacing.md, justifyContent: "space-between" }}>
        <View style={{ flex: 1, minWidth: 120 }}>
          <AppText variant="caption" color={theme.colors.textSecondary}>{totalQuantity} {totalQuantity === 1 ? "unit" : "units"}</AppText>
          {showPricing ? (
            <AppText variant="h3" numberOfLines={1}>{formatCurrency(totalAmount)}</AppText>
          ) : (
            <AppText variant="small" color={theme.colors.textSecondary} numberOfLines={2}>{selectedCustomerName ? `For ${selectedCustomerName}` : "Customer required"}</AppText>
          )}
        </View>
        <AppButton
          label={primaryLabel}
          disabled={primaryDisabled}
          loading={loading}
          onPress={primaryAction}
          accessibilityHint={role === "salesperson" ? "Create an order for the selected customer" : "Create an order from your backend cart"}
          style={{ flexGrow: 1, minWidth: 150 }}
        />
      </View>
    </View>
  );
}

export function CartScreen({ onOpenProducts, onOpenProduct, onOrderSuccess, onSelectCustomer }: CartScreenProps) {
  const session = useSession();
  const { selectedCustomer, clearSelectedCustomer } = useSalespersonCustomer();

  if (session.state.status !== "AUTHENTICATED_CUSTOMER" && session.state.status !== "AUTHENTICATED_SALESPERSON_ACTIVE") {
    return (
      <AppScreen testID="cart-unauthenticated">
        <AppErrorState title="Sign in required" message="Please sign in to view your cart." />
      </AppScreen>
    );
  }

  return (
    <AuthenticatedCartScreen
      clearSelectedCustomer={clearSelectedCustomer}
      onOpenProduct={onOpenProduct}
      onOpenProducts={onOpenProducts}
      onOrderSuccess={onOrderSuccess}
      onSelectCustomer={onSelectCustomer}
      selectedCustomerId={selectedCustomer?.id ?? null}
      selectedCustomerName={selectedCustomer?.displayName ?? null}
      session={session as AuthenticatedSessionContext}
    />
  );
}

function AuthenticatedCartScreen({
  clearSelectedCustomer,
  session,
  onOpenProducts,
  onOpenProduct,
  onOrderSuccess,
  onSelectCustomer,
  selectedCustomerId,
  selectedCustomerName,
}: {
  clearSelectedCustomer: () => void;
  session: AuthenticatedSessionContext;
  onOpenProducts: () => void;
  onOpenProduct: (productId: string) => void;
  onOrderSuccess?: (order: PlacedOrder) => void;
  onSelectCustomer?: () => void;
  selectedCustomerId: string | null;
  selectedCustomerName: string | null;
}) {
  const theme = useTheme();
  const connectivity = useConnectivity();
  const role = session.state.user.role;
  const context = useMemo(() => ({ role, userId: session.state.user.id }), [role, session.state.user.id]);
  const cart = useCart({ apiClient: session.apiClient, context });
  const updateItem = useUpdateCartItem({ apiClient: session.apiClient, context });
  const removeItem = useRemoveCartItem({ apiClient: session.apiClient, context });
  const clear = useClearCart({ apiClient: session.apiClient, context });
  const placeOrder = usePlaceOrder({ apiClient: session.apiClient, context });
  const [refreshing, setRefreshing] = useState(false);
  const [blockingOperation, setBlockingOperation] = useState<BlockingOperation>(null);
  const [pendingProductIds, setPendingProductIds] = useState<string[]>([]);
  const [mutationMessage, setMutationMessage] = useState<string | null>(null);
  const blockingRef = useRef<BlockingOperation>(null);
  const showPricing = role === "customer";

  const setBlocking = (operation: Exclude<BlockingOperation, null>): boolean => {
    if (blockingRef.current !== null || pendingProductIds.length > 0) return false;
    blockingRef.current = operation;
    setBlockingOperation(operation);
    return true;
  };

  const releaseBlocking = () => {
    blockingRef.current = null;
    setBlockingOperation(null);
  };

  const markProductPending = (productId: string): boolean => {
    if (blockingRef.current !== null || pendingProductIds.includes(productId)) return false;
    setPendingProductIds((current) => [...current, productId]);
    return true;
  };

  const releaseProductPending = (productId: string) => {
    setPendingProductIds((current) => current.filter((id) => id !== productId));
  };

  const onRefresh = async () => {
    if (refreshing || cart.isRefetching) return;
    setRefreshing(true);
    try {
      await cart.refetch();
    } finally {
      setRefreshing(false);
    }
  };

  const mutateQuantity = (item: CartItem, quantity: number) => {
    if (!markProductPending(item.productId)) return;
    setMutationMessage(null);
    updateItem.mutate(
      { productId: item.productId, quantity },
      {
        onError: (error) => {
          setMutationMessage(errorMessage(error));
          void cart.refetch();
        },
        onSettled: () => releaseProductPending(item.productId),
      },
    );
  };

  const removeProduct = (productId: string) => {
    Alert.alert("Remove item?", "This product will be removed from your cart.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: () => {
          if (!markProductPending(productId)) return;
          setMutationMessage(null);
          removeItem.mutate(productId, {
            onError: (error) => setMutationMessage(errorMessage(error)),
            onSettled: () => releaseProductPending(productId),
          });
        },
      },
    ]);
  };

  const clearCart = () => {
    Alert.alert("Clear cart?", "All products will be removed from this cart.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Clear Cart",
        style: "destructive",
        onPress: () => {
          if (!setBlocking("all")) return;
          setMutationMessage(null);
          clear.mutate(undefined, {
            onError: (error) => setMutationMessage(errorMessage(error)),
            onSettled: releaseBlocking,
          });
        },
      },
    ]);
  };

  const submitOrder = () => {
    if (connectivity.isOffline || !setBlocking("order")) return;
    if (role === "salesperson" && !selectedCustomerId) {
      releaseBlocking();
      return;
    }
    setMutationMessage(null);
    placeOrder.mutate(
      role === "salesperson" ? { customerId: selectedCustomerId ?? undefined } : {},
      {
        onSuccess: (order) => {
          if (role === "salesperson") clearSelectedCustomer();
          onOrderSuccess?.(order);
        },
        onError: (error) => setMutationMessage(stockConflictMessage(error) ?? (isAmbiguousOutcome(error) ? ambiguousOrderMessage : errorMessage(error))),
        onSettled: releaseBlocking,
      },
    );
  };

  if (cart.isLoading && !cart.data) {
    return (
      <AppScreen testID={`${role}-cart-loading`}>
        <CartHeader clearDisabled distinctProducts={0} onClear={clearCart} role={role} syncStatus="Syncing cart..." totalUnits={0} />
        <AppLoader label="Loading cart" />
      </AppScreen>
    );
  }

  if (cart.isError && !cart.data) {
    return (
      <AppScreen testID={`${role}-cart-error`}>
        <CartHeader clearDisabled distinctProducts={0} onClear={clearCart} role={role} syncStatus="Cart refresh failed" totalUnits={0} />
        <AppErrorState title="Cart unavailable" message={errorMessage(cart.error)} onRetry={() => void cart.refetch()} />
      </AppScreen>
    );
  }

  const currentCart = cart.data;
  const items = currentCart?.items ?? [];
  const hasItems = items.length > 0;
  const staleCartItems = items.filter((item) => item.quantity > item.availableQuantity);
  const hasStaleStock = staleCartItems.length > 0;
  const isBlocking = blockingOperation !== null;
  const cannotPlaceOrder = isBlocking || pendingProductIds.length > 0 || connectivity.isOffline || items.length === 0 || hasStaleStock;
  const syncStatus = connectivity.isOffline ? "Offline - showing saved cart" : cart.isError && cart.data ? "Cart refresh failed" : refreshing || cart.isRefetching ? "Syncing cart..." : "Cart is synced.";
  const listBottomPadding = hasItems ? theme.spacing.xxl : theme.spacing.xxl;

  return (
    <AppScreen contentContainerStyle={{ gap: 0, paddingHorizontal: 0, paddingVertical: 0 }} testID={`${role}-cart-screen`}>
      <FlatList
        testID="cart-items-list"
        style={{ flex: 1 }}
        contentContainerStyle={{ gap: theme.spacing.md, paddingBottom: listBottomPadding, paddingHorizontal: theme.layout.screenPaddingHorizontal, paddingTop: theme.spacing.lg }}
        data={items}
        keyExtractor={(item) => item.productId}
        ListHeaderComponent={
          <View style={{ gap: theme.spacing.md }}>
            <CartHeader
              clearDisabled={isBlocking || pendingProductIds.length > 0}
              distinctProducts={items.length}
              onClear={clearCart}
              role={role}
              syncStatus={syncStatus}
              totalUnits={currentCart?.totalQuantity ?? 0}
            />
            {mutationMessage ? <InlineNotice tone="danger" message={mutationMessage} testID="cart-mutation-error" /> : null}
            {hasStaleStock ? <StaleCartWarning items={staleCartItems} /> : null}
          </View>
        }
        ListEmptyComponent={<AppEmptyState title="Your cart is empty" message="Add products to build your order." actionLabel="Browse Products" onAction={onOpenProducts} />}
        ListFooterComponent={hasItems ? <CartGuidance role={role} selectedCustomerName={selectedCustomerName} /> : null}
        refreshControl={<RefreshControl refreshing={refreshing || cart.isRefetching} onRefresh={() => void onRefresh()} />}
        renderItem={({ item }) => (
          <CartItemCard
            item={item}
            disabled={isBlocking}
            pending={pendingProductIds.includes(item.productId)}
            showPricing={showPricing}
            onDecrease={(nextItem) => mutateQuantity(nextItem, nextItem.quantity - 1)}
            onIncrease={(nextItem) => mutateQuantity(nextItem, nextItem.quantity + 1)}
            onOpenProduct={onOpenProduct}
            onRemove={removeProduct}
          />
        )}
        showsVerticalScrollIndicator={false}
      />
      {hasItems ? (
        <CheckoutBar
          canPlaceOrder={role === "customer" || Boolean(selectedCustomerId)}
          disabled={cannotPlaceOrder}
          loading={blockingOperation === "order"}
          onPlaceOrder={submitOrder}
          onSelectCustomer={onSelectCustomer}
          role={role}
          selectedCustomerName={selectedCustomerName}
          showPricing={showPricing}
          totalAmount={currentCart?.totalAmount ?? 0}
          totalQuantity={currentCart?.totalQuantity ?? 0}
        />
      ) : null}
    </AppScreen>
  );
}
