import { Ionicons } from "@expo/vector-icons";
import { useMemo, useRef, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useConnectivity } from "@/app/providers";
import { useSession, type SessionContextValue } from "@/app/session";
import { useAddCartItem, useCart, useRemoveCartItem, useUpdateCartItem } from "@/features/cart";
import type { CartItem } from "@/features/cart/api/cart-api";
import type { NormalizedError } from "@/shared/api";
import { AppButton, AppCard, AppErrorState, AppLoader, AppScreen, AppText } from "@/shared/components";
import { useTheme } from "@/shared/theme";

import {
  productDetailCategoryName,
  productDetailImageUrls,
  productDetailPrice,
  productDetailPriceLabel,
  type ProductDetail,
} from "../api/product-detail-api";
import { ProductImageGallery } from "../components/product-image-gallery";
import { useProductDetail } from "../hooks/use-product-detail";

type ProductDetailScreenProps = {
  productId?: string | null;
  onBack: () => void;
  selectedCustomerId?: string | null;
};

type AuthenticatedSessionContext = SessionContextValue & {
  state: Extract<SessionContextValue["state"], { status: "AUTHENTICATED_CUSTOMER" | "AUTHENTICATED_SALESPERSON_ACTIVE" }>;
};

type PurchaseOperation = "add" | "increase" | "decrease" | "remove" | null;

function isNormalizedError(error: unknown): error is NormalizedError {
  return typeof error === "object" && error !== null && "kind" in error && "message" in error;
}

function errorMessage(error: unknown): string {
  if (!isNormalizedError(error)) return "Malformed server response. Please try again.";
  if (error.kind === "not_found") return "Product not found.";
  if (error.kind === "network") return "Network error. Check your connection and try again.";
  if (error.kind === "timeout") return "The request timed out. Please try again.";
  if (error.kind === "external_service") return "Service temporarily unavailable. We will retry briefly; pull to refresh or try again shortly.";
  if (error.kind === "server") return "Server error. Please try again later.";
  if (error.kind === "unknown") return "Malformed server response. Please try again.";
  return error.message;
}

function formatMoney(value: number | null) {
  return typeof value === "number" && Number.isFinite(value) ? `INR ${value.toFixed(2)}` : "Price unavailable";
}

function stockLabel(availableQuantity: number): { label: string; tone: "success" | "warning" | "error" } {
  if (availableQuantity <= 0) return { label: "Out of stock", tone: "error" };
  return { label: `${availableQuantity} available`, tone: availableQuantity < 20 ? "warning" : "success" };
}

function ProductTopBar({ onBack }: { onBack: () => void }) {
  const theme = useTheme();
  return (
    <View style={{ alignItems: "center", flexDirection: "row", gap: theme.spacing.sm, minHeight: theme.touchTargets.minimum }}>
      <Pressable
        accessibilityHint="Return to Products"
        accessibilityLabel="Back"
        accessibilityRole="button"
        hitSlop={theme.spacing.sm}
        onPress={onBack}
        style={({ pressed }) => ({
          alignItems: "center",
          borderRadius: theme.radius.full,
          height: theme.touchTargets.minimum,
          justifyContent: "center",
          opacity: pressed ? 0.72 : 1,
          width: theme.touchTargets.minimum,
        })}
      >
        <Ionicons name="chevron-back" size={24} color={theme.colors.textPrimary} />
      </Pressable>
      <AppText accessibilityRole="header" variant="h2">Product details</AppText>
    </View>
  );
}

function Chip({ label, tone = "neutral", testID }: { label: string; tone?: "neutral" | "success" | "warning" | "error" | "disabled"; testID?: string }) {
  const theme = useTheme();
  const color = tone === "neutral" ? { text: theme.colors.primaryDark, background: theme.colors.primaryLight } : theme.statusColors[tone];
  return (
    <View testID={testID} style={{ alignSelf: "flex-start", backgroundColor: color.background, borderRadius: theme.radius.full, paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.xs }}>
      <AppText variant="caption" color={color.text}>{label}</AppText>
    </View>
  );
}

function ProductInfo({ product, role, selectedCustomerId }: { product: ProductDetail; role: "customer" | "salesperson"; selectedCustomerId?: string | null }) {
  const theme = useTheme();
  const category = productDetailCategoryName(product);
  const stock = stockLabel(product.availableQuantity);
  const label = productDetailPriceLabel(role, selectedCustomerId);
  const price = productDetailPrice(product, role);

  return (
    <AppCard style={{ gap: theme.spacing.md }} testID="product-detail-purchase-section">
      <View style={{ gap: theme.spacing.sm }}>
        <AppText accessibilityRole="header" variant="h1">{product.name}</AppText>
        <View style={{ alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: theme.spacing.sm }}>
          {category ? <Chip label={category} /> : null}
          <Chip label={stock.label} tone={stock.tone} testID="product-detail-stock-chip" />
        </View>
      </View>
      <View style={{ gap: theme.spacing.xs }}>
        <AppText accessibilityLabel={`${label} ${formatMoney(price)}`} variant="caption" color={theme.colors.textSecondary}>{label}</AppText>
        <AppText variant="h2">{formatMoney(price)}</AppText>
        {role === "salesperson" ? (
          <AppText variant="small" color={theme.colors.textSecondary}>Final price depends on selected customer category.</AppText>
        ) : null}
      </View>
    </AppCard>
  );
}

function DescriptionSection({ description }: { description?: string | null }) {
  const theme = useTheme();
  const text = description?.trim();
  return (
    <View style={{ gap: theme.spacing.sm }} testID="product-detail-description-section">
      <AppText variant="bodyStrong">Description</AppText>
      <AppText variant="body" color={text ? theme.colors.textSecondary : theme.colors.textTertiary}>{text || "No description available"}</AppText>
    </View>
  );
}

function QuantityControl({
  disabled,
  maxQuantity,
  onDecrease,
  onIncrease,
  pending,
  quantity,
  removeAtOne = false,
}: {
  disabled: boolean;
  maxQuantity?: number;
  onDecrease: () => void;
  onIncrease: () => void;
  pending: PurchaseOperation;
  quantity: number;
  removeAtOne?: boolean;
}) {
  const theme = useTheme();
  const decreaseDisabled = disabled || pending !== null || (!removeAtOne && quantity <= 1);
  const increaseDisabled = disabled || pending !== null || (typeof maxQuantity === "number" && quantity >= maxQuantity);
  const controlButton = (label: "Decrease quantity" | "Increase quantity", icon: "remove" | "add", onPress: () => void, isDisabled: boolean, isBusy: boolean) => (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: isBusy }}
      disabled={isDisabled}
      onPress={onPress}
      style={({ pressed }) => ({
        alignItems: "center",
        backgroundColor: isDisabled ? theme.colors.surfaceMuted : theme.colors.surface,
        borderColor: theme.colors.borderStrong,
        borderRadius: theme.radius.md,
        borderWidth: theme.borders.hairline,
        height: theme.touchTargets.minimum,
        justifyContent: "center",
        opacity: pressed && !isDisabled ? 0.72 : 1,
        width: theme.touchTargets.minimum,
      })}
    >
      {isBusy ? <ActivityIndicator color={theme.colors.primary} /> : <Ionicons name={icon} size={20} color={isDisabled ? theme.colors.disabledText : theme.colors.textPrimary} />}
    </Pressable>
  );

  return (
    <View style={{ alignItems: "center", flexDirection: "row", gap: theme.spacing.sm }}>
      {controlButton("Decrease quantity", "remove", onDecrease, decreaseDisabled, pending === "decrease" || pending === "remove")}
      <View accessibilityLabel={`Quantity ${quantity}`} style={{ alignItems: "center", minWidth: 52 }}>
        <AppText variant="bodyStrong" style={{ fontVariant: ["tabular-nums"] }}>{quantity}</AppText>
      </View>
      {controlButton("Increase quantity", "add", onIncrease, increaseDisabled, pending === "increase")}
    </View>
  );
}

function PurchaseBar({
  addQuantity,
  cartItem,
  error,
  maxQuantity,
  onAdd,
  onDecrease,
  onIncrease,
  outOfStock,
  pending,
  setAddQuantity,
}: {
  addQuantity: number;
  cartItem: CartItem | null;
  error: string | null;
  maxQuantity?: number;
  onAdd: () => void;
  onDecrease: () => void;
  onIncrease: () => void;
  outOfStock: boolean;
  pending: PurchaseOperation;
  setAddQuantity: (quantity: number) => void;
}) {
  const theme = useTheme();
  const disabled = outOfStock || pending !== null;
  const quantity = cartItem?.quantity ?? addQuantity;
  const limitText = typeof maxQuantity === "number" ? `Only ${maxQuantity} units are currently available.` : null;

  return (
    <View style={{ backgroundColor: theme.colors.surface, borderColor: theme.colors.border, borderTopWidth: theme.borders.hairline, gap: theme.spacing.sm, paddingHorizontal: theme.layout.screenPaddingHorizontal, paddingTop: theme.spacing.md }} testID="product-detail-purchase-bar">
      {outOfStock ? <AppText accessibilityRole="alert" variant="small" color={theme.colors.danger}>Out of stock. Purchase controls are disabled.</AppText> : null}
      {error ? <AppText accessibilityRole="alert" variant="small" color={theme.colors.danger}>{error}</AppText> : null}
      {!outOfStock && limitText ? <AppText variant="small" color={theme.colors.textSecondary}>{limitText}</AppText> : null}
      <View style={{ alignItems: "center", flexDirection: "row", gap: theme.spacing.md, justifyContent: "space-between" }}>
        <QuantityControl
          disabled={outOfStock}
          maxQuantity={maxQuantity}
          onDecrease={cartItem ? onDecrease : () => setAddQuantity(Math.max(1, addQuantity - 1))}
          onIncrease={cartItem ? onIncrease : () => setAddQuantity(typeof maxQuantity === "number" ? Math.min(maxQuantity, addQuantity + 1) : addQuantity + 1)}
          pending={pending}
          quantity={quantity}
          removeAtOne={Boolean(cartItem)}
        />
        {cartItem ? (
          <View style={{ alignItems: "flex-end", flex: 1 }}>
            <AppText variant="bodyStrong">In cart</AppText>
            <AppText variant="small" color={theme.colors.textSecondary}>Backend quantity: {cartItem.quantity}</AppText>
          </View>
        ) : (
          <AppButton
            label="Add to cart"
            disabled={disabled}
            loading={pending === "add"}
            onPress={onAdd}
            accessibilityHint={outOfStock ? "Product is out of stock" : "Add selected quantity to cart"}
            style={{ flex: 1 }}
          />
        )}
      </View>
    </View>
  );
}

export function ProductDetailScreen({ productId, onBack, selectedCustomerId = null }: ProductDetailScreenProps) {
  const session = useSession();
  const normalizedProductId = productId?.trim() ?? "";

  if (!normalizedProductId) {
    return (
      <AppScreen testID="product-detail-invalid-route">
        <ProductTopBar onBack={onBack} />
        <AppErrorState title="Invalid product" message="Product ID is missing. Return to Products and try again." onRetry={onBack} retryLabel="Back to Products" />
      </AppScreen>
    );
  }

  if (session.state.status !== "AUTHENTICATED_CUSTOMER" && session.state.status !== "AUTHENTICATED_SALESPERSON_ACTIVE") {
    return (
      <AppScreen testID="product-detail-unauthenticated">
        <ProductTopBar onBack={onBack} />
        <AppErrorState title="Sign in required" message="Please sign in to view Product Detail." />
      </AppScreen>
    );
  }

  return <AuthenticatedProductDetailScreen session={session as AuthenticatedSessionContext} productId={normalizedProductId} onBack={onBack} selectedCustomerId={selectedCustomerId} />;
}

function AuthenticatedProductDetailScreen({ session, productId, onBack, selectedCustomerId }: { session: AuthenticatedSessionContext; productId: string; onBack: () => void; selectedCustomerId: string | null }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const connectivity = useConnectivity();
  const [refreshing, setRefreshing] = useState(false);
  const [addQuantity, setAddQuantityState] = useState(1);
  const [pendingOperation, setPendingOperation] = useState<PurchaseOperation>(null);
  const mutationLockRef = useRef(false);
  const addQuantityRef = useRef(1);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const role = session.state.user.role;
  const context = useMemo(() => ({ role, userId: session.state.user.id }), [role, session.state.user.id]);
  const detail = useProductDetail({ apiClient: session.apiClient, context, productId });
  const cart = useCart({ apiClient: session.apiClient, context });
  const addToCart = useAddCartItem({ apiClient: session.apiClient, context });
  const updateCart = useUpdateCartItem({ apiClient: session.apiClient, context });
  const removeCart = useRemoveCartItem({ apiClient: session.apiClient, context });

  const cartItem = cart.data?.items.find((item) => item.productId === productId) ?? null;
  const maxQuantity = detail.data?.availableQuantity;
  const outOfStock = typeof maxQuantity === "number" && maxQuantity <= 0;
  const setAddQuantity = (quantity: number) => {
    const boundedQuantity = typeof maxQuantity === "number" ? Math.min(maxQuantity, Math.max(1, quantity)) : Math.max(1, quantity);
    addQuantityRef.current = boundedQuantity;
    setAddQuantityState(boundedQuantity);
  };
  const bottomPadding = 132 + insets.bottom;

  const refetchAuthoritativeState = () => {
    void detail.refetch();
    void cart.refetch();
  };

  const releaseMutation = () => {
    mutationLockRef.current = false;
    setPendingOperation(null);
  };

  const handleMutationError = (error: unknown) => {
    setMutationError(errorMessage(error));
    refetchAuthoritativeState();
  };

  const runMutation = (operation: Exclude<PurchaseOperation, null>, mutate: () => void) => {
    if (mutationLockRef.current) return;
    mutationLockRef.current = true;
    setPendingOperation(operation);
    setMutationError(null);
    mutate();
  };

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([detail.refetch(), cart.refetch()]);
    } finally {
      setRefreshing(false);
    }
  };

  if ((detail.isLoading && !detail.data) || (cart.isLoading && !cart.data)) {
    return (
      <AppScreen testID={`${role}-product-detail-loading`}>
        <ProductTopBar onBack={onBack} />
        <AppLoader label="Loading product detail" />
      </AppScreen>
    );
  }

  if (detail.isError && !detail.data) {
    return (
      <AppScreen testID={`${role}-product-detail-error`}>
        <ProductTopBar onBack={onBack} />
        <AppErrorState title={isNormalizedError(detail.error) && detail.error.kind === "not_found" ? "Product not found" : "Product unavailable"} message={errorMessage(detail.error)} onRetry={() => void detail.refetch()} />
      </AppScreen>
    );
  }

  const product = detail.data;
  if (!product) {
    return (
      <AppScreen testID={`${role}-product-detail-empty`}>
        <ProductTopBar onBack={onBack} />
        <AppErrorState title="Product unavailable" message="Malformed server response. Please try again." onRetry={() => void detail.refetch()} />
      </AppScreen>
    );
  }

  return (
    <AppScreen contentContainerStyle={{ gap: 0, paddingHorizontal: 0, paddingVertical: 0 }} testID={`${role}-product-detail-screen`}>
      <ScrollView
        contentContainerStyle={{ gap: theme.spacing.lg, paddingBottom: bottomPadding, paddingHorizontal: theme.layout.screenPaddingHorizontal, paddingTop: theme.spacing.lg }}
        contentInsetAdjustmentBehavior="automatic"
        refreshControl={<RefreshControl refreshing={refreshing || detail.isRefetching || cart.isRefetching} onRefresh={() => void onRefresh()} />}
        showsVerticalScrollIndicator={false}
      >
        <ProductTopBar onBack={onBack} />
        {connectivity.isOffline ? (
          <AppCard style={{ backgroundColor: theme.colors.warningBg }}>
            <AppText variant="bodyStrong" color={theme.colors.warning}>Offline. Showing saved Product Detail data if available.</AppText>
          </AppCard>
        ) : null}
        {cart.isError && cart.data ? (
          <AppCard style={{ backgroundColor: theme.colors.warningBg }} testID="product-detail-cart-refetch-warning">
            <AppText variant="small" color={theme.colors.warning}>Cart refresh failed. Showing saved cart quantity.</AppText>
          </AppCard>
        ) : null}
        <ProductImageGallery images={productDetailImageUrls(product).slice(0, 4)} productName={product.name} />
        <ProductInfo product={product} role={role} selectedCustomerId={selectedCustomerId} />
        <DescriptionSection description={product.description} />
      </ScrollView>
      <View style={{ paddingBottom: Math.max(insets.bottom, theme.spacing.sm) }}>
        <PurchaseBar
          addQuantity={addQuantity}
          cartItem={cartItem}
          error={mutationError}
          maxQuantity={maxQuantity}
          outOfStock={outOfStock}
          pending={pendingOperation}
          setAddQuantity={setAddQuantity}
          onAdd={() => {
            if (typeof maxQuantity === "number" && (maxQuantity <= 0 || addQuantityRef.current > maxQuantity)) return;
            runMutation("add", () => addToCart.mutate(
              { productId, quantity: addQuantityRef.current },
              { onError: handleMutationError, onSettled: releaseMutation },
            ));
          }}
          onDecrease={() => {
            if (!cartItem) return;
            if (cartItem.quantity <= 1) {
              runMutation("remove", () => removeCart.mutate(productId, { onError: handleMutationError, onSettled: releaseMutation }));
              return;
            }
            runMutation("decrease", () => updateCart.mutate(
              { productId, quantity: cartItem.quantity - 1 },
              { onError: handleMutationError, onSettled: releaseMutation },
            ));
          }}
          onIncrease={() => {
            if (!cartItem) return;
            if (typeof maxQuantity === "number" && cartItem.quantity >= maxQuantity) return;
            runMutation("increase", () => updateCart.mutate(
              { productId, quantity: cartItem.quantity + 1 },
              { onError: handleMutationError, onSettled: releaseMutation },
            ));
          }}
        />
      </View>
    </AppScreen>
  );
}
