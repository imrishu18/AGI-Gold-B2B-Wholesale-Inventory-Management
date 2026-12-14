import { Ionicons } from "@expo/vector-icons";
import { memo } from "react";
import { ActivityIndicator, Image, Pressable, type GestureResponderEvent, View } from "react-native";

import { AppCard, AppText } from "@/shared/components";
import { useTheme } from "@/shared/theme";

import {
  productCategoryName,
  productDisplayPrice,
  productImageUrl,
  productPriceLabel,
  productSku,
  productStableId,
  type ProductListItem,
  type ProductRole,
} from "../api/products-api";

type ProductCardProps = {
  product: ProductListItem;
  role: ProductRole;
  selectedCustomerId?: string | null;
  width: number;
  onPress: (productId: string) => void;
  onAddToCart: (productId: string) => void;
  onDecreaseCartQuantity?: (productId: string, currentQuantity: number) => void;
  onIncreaseCartQuantity?: (productId: string, currentQuantity: number) => void;
  addDisabled?: boolean;
  adding?: boolean;
  cartQuantity?: number;
  quantityPending?: boolean;
};

function formatMoney(value: number | null) {
  return typeof value === "number" && Number.isFinite(value) ? `INR ${value.toFixed(2)}` : "Price unavailable";
}

function stockLabel(availableQuantity: number): { label: string; tone: "success" | "warning" | "error" } {
  if (availableQuantity <= 0) return { label: "Out of stock", tone: "error" };
  return { label: `${availableQuantity} available`, tone: availableQuantity < 20 ? "warning" : "success" };
}

export const ProductCard = memo(function ProductCard({
  product,
  role,
  selectedCustomerId,
  width,
  onPress,
  onAddToCart,
  onDecreaseCartQuantity,
  onIncreaseCartQuantity,
  addDisabled = false,
  adding = false,
  cartQuantity = 0,
  quantityPending = false,
}: ProductCardProps) {
  const theme = useTheme();
  const productId = productStableId(product);
  const imageUrl = productImageUrl(product);
  const category = productCategoryName(product) ?? "AGI GOLD";
  const stock = stockLabel(product.availableQuantity);
  const sku = productSku(product);
  const priceLabel = productPriceLabel(role, selectedCustomerId);
  const price = productDisplayPrice(product, role);
  const isOutOfStock = product.availableQuantity <= 0;
  const isInCart = cartQuantity > 0;
  const addControlDisabled = addDisabled || adding || isOutOfStock;
  const canIncrease = cartQuantity < product.availableQuantity;
  const quantityControlDisabled = quantityPending;
  const increaseDisabled = quantityControlDisabled || cartQuantity >= product.availableQuantity;

  const addProduct = (event: GestureResponderEvent) => {
    event.stopPropagation();
    if (!addControlDisabled) onAddToCart(productId);
  };

  const decreaseQuantity = (event: GestureResponderEvent) => {
    event.stopPropagation();
    if (!quantityControlDisabled) onDecreaseCartQuantity?.(productId, cartQuantity);
  };

  const increaseQuantity = (event: GestureResponderEvent) => {
    event.stopPropagation();
    if (!quantityControlDisabled && canIncrease) onIncreaseCartQuantity?.(productId, cartQuantity);
  };

  return (
    <Pressable
      accessibilityLabel={`Open ${product.name}`}
      accessibilityRole="button"
      onPress={() => onPress(productId)}
      style={({ pressed }) => ({ opacity: pressed ? 0.86 : 1, width })}
    >
      <AppCard
        padded={false}
        style={{
          borderRadius: theme.radius.sm,
          minHeight: 262,
          overflow: "hidden",
          width,
        }}
        testID="product-card"
      >
        <View
          style={{
            alignItems: "center",
            aspectRatio: 1.05,
            backgroundColor: theme.colors.surfaceMuted,
            justifyContent: "center",
            overflow: "hidden",
            width: "100%",
          }}
        >
          {imageUrl ? (
            <Image
              accessibilityIgnoresInvertColors
              source={{ uri: imageUrl }}
              style={{ height: "100%", width: "100%" }}
              resizeMode="contain"
            />
          ) : (
            <AppText variant="h3" color={theme.colors.textTertiary}>
              H
            </AppText>
          )}
          <View
              style={{
                alignItems: "center",
                backgroundColor: theme.statusColors[stock.tone].background,
                borderColor: theme.statusColors[stock.tone].text,
                borderRadius: theme.radius.full,
                borderWidth: theme.borders.hairline,
                flexDirection: "row",
                gap: 3,
                left: theme.spacing.xs,
                paddingHorizontal: 5,
                paddingVertical: 2,
                position: "absolute",
                top: theme.spacing.xs,
              }}
            >
              <Ionicons name={stock.tone === "success" ? "checkmark-circle-outline" : stock.tone === "warning" ? "warning-outline" : "close-circle-outline"} size={10} color={theme.statusColors[stock.tone].text} />
              <AppText variant="caption" color={theme.statusColors[stock.tone].text} style={{ fontSize: 10, lineHeight: 12 }}>
                {stock.label}
              </AppText>
            </View>
        </View>
        <View style={{ flex: 1, gap: 3, paddingHorizontal: theme.spacing.sm, paddingTop: theme.spacing.sm, paddingBottom: 38 }}>
          <AppText variant="caption" color={theme.colors.textSecondary} numberOfLines={1} style={{ fontSize: 10, lineHeight: 12, textTransform: "uppercase" }}>
            {category}
          </AppText>
          <AppText variant="bodyStrong" numberOfLines={2} style={{ fontSize: 14, lineHeight: 17 }}>
            {product.name}
          </AppText>
          {sku ? (
            <AppText variant="caption" color={theme.colors.textSecondary} numberOfLines={1} style={{ fontSize: 10, lineHeight: 12 }}>
              SKU: {sku}
            </AppText>
          ) : null}
          <View style={{ marginTop: theme.spacing.xs }}>
            <AppText variant="caption" color={theme.colors.textSecondary} style={{ fontSize: 10, lineHeight: 12 }}>
              {priceLabel}
            </AppText>
            <AppText variant="bodyStrong" color={price === null ? theme.colors.textTertiary : theme.colors.primary} numberOfLines={1} style={{ fontSize: 15, lineHeight: 18 }}>
              {formatMoney(price)}
            </AppText>
          </View>
        </View>
        {isInCart ? (
          <View
            accessibilityLabel={`${product.name} quantity ${cartQuantity}`}
            style={{
              alignItems: "center",
              backgroundColor: theme.colors.primary,
              borderColor: theme.colors.primaryDark,
              borderRadius: theme.radius.full,
              borderWidth: theme.borders.hairline,
              bottom: theme.spacing.sm,
              flexDirection: "row",
              height: 36,
              justifyContent: "space-between",
              opacity: quantityControlDisabled ? 0.72 : 1,
              overflow: "hidden",
              position: "absolute",
              right: theme.spacing.sm,
              width: 96,
            }}
            onStartShouldSetResponder={() => true}
            testID={`quantity-selector-${productId}`}
          >
            <Pressable
              accessibilityLabel={`Decrease ${product.name} quantity`}
              accessibilityRole="button"
              accessibilityState={{ disabled: quantityControlDisabled, busy: quantityPending }}
              hitSlop={6}
              onPress={decreaseQuantity}
              style={({ pressed }) => ({ alignItems: "center", height: 36, justifyContent: "center", opacity: pressed ? 0.75 : 1, width: 32 })}
            >
              <Ionicons name="remove" size={18} color={theme.colors.textInverse} />
            </Pressable>
            <View style={{ alignItems: "center", flex: 1, justifyContent: "center" }}>
              <AppText variant="button" color={theme.colors.textInverse} style={{ fontSize: 14, lineHeight: 18, fontVariant: ["tabular-nums"] }}>
                {cartQuantity}
              </AppText>
            </View>
            <Pressable
              accessibilityLabel={`Increase ${product.name} quantity`}
              accessibilityRole="button"
              accessibilityState={{ disabled: increaseDisabled, busy: quantityPending }}
              hitSlop={6}
              onPress={increaseQuantity}
              style={({ pressed }) => ({ alignItems: "center", height: 36, justifyContent: "center", opacity: pressed ? 0.75 : 1, width: 32 })}
            >
              <Ionicons name="add" size={18} color={theme.colors.textInverse} />
            </Pressable>
          </View>
        ) : (
          <Pressable
            accessibilityLabel={`Add ${product.name} to cart`}
            accessibilityRole="button"
            accessibilityState={{ disabled: addControlDisabled, busy: adding }}
            hitSlop={6}
            onPress={addProduct}
            style={({ pressed }) => ({
              alignItems: "center",
              backgroundColor: addControlDisabled ? theme.colors.surfaceMuted : theme.colors.primary,
              borderColor: addControlDisabled ? theme.colors.borderStrong : theme.colors.primary,
              borderRadius: theme.radius.full,
              borderWidth: theme.borders.hairline,
              bottom: theme.spacing.sm,
              height: 32,
              justifyContent: "center",
              opacity: pressed ? 0.78 : 1,
              position: "absolute",
              right: theme.spacing.sm,
              width: 32,
            })}
          >
            {adding ? (
              <ActivityIndicator size="small" color={theme.colors.textInverse} />
            ) : (
              <Ionicons name="add" size={18} color={addControlDisabled ? theme.colors.textTertiary : theme.colors.textInverse} />
            )}
          </Pressable>
        )}
      </AppCard>
    </Pressable>
  );
});
