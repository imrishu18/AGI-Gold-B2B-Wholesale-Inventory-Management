import { Ionicons } from "@expo/vector-icons";
import { ActivityIndicator, Image, Pressable, View } from "react-native";

import { AppCard, AppText } from "@/shared/components";
import { useTheme } from "@/shared/theme";
import { formatCurrency } from "@/shared/utils/format-currency";

import { cartItemImageUrl, type CartItem } from "../api/cart-api";

type CartItemCardProps = {
  item: CartItem;
  disabled?: boolean;
  pending?: boolean;
  showPricing?: boolean;
  onDecrease: (item: CartItem) => void;
  onIncrease: (item: CartItem) => void;
  onOpenProduct: (productId: string) => void;
  onRemove: (productId: string) => void;
};

function stockSummary(availableQuantity: number | undefined, atLimit: boolean): { text: string; tone: "muted" | "warning" } | null {
  if (typeof availableQuantity !== "number") return null;
  if (availableQuantity <= 0) return { text: "Stock unavailable", tone: "warning" };
  if (atLimit) return { text: "Maximum available quantity reached.", tone: "warning" };
  return { text: `${availableQuantity} available`, tone: "muted" };
}

function IconControl({
  accessibilityLabel,
  disabled,
  icon,
  onPress,
}: {
  accessibilityLabel: string;
  disabled: boolean;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={disabled ? undefined : onPress}
      style={({ pressed }) => ({
        alignItems: "center",
        backgroundColor: disabled ? theme.colors.surfaceMuted : theme.colors.surface,
        borderColor: theme.colors.borderStrong,
        borderRadius: theme.radius.sm,
        borderWidth: theme.borders.hairline,
        height: theme.touchTargets.minimum,
        justifyContent: "center",
        opacity: pressed && !disabled ? 0.76 : 1,
        width: theme.touchTargets.minimum,
      })}
    >
      <Ionicons name={icon} size={theme.iconSizes.md} color={disabled ? theme.colors.disabledText : theme.colors.textPrimary} />
    </Pressable>
  );
}

export function CartItemCard({
  item,
  disabled = false,
  pending = false,
  showPricing = true,
  onDecrease,
  onIncrease,
  onOpenProduct,
  onRemove,
}: CartItemCardProps) {
  const theme = useTheme();
  const imageUrl = cartItemImageUrl(item);
  const atLimit = typeof item.availableQuantity === "number" && item.quantity >= item.availableQuantity;
  const decreaseDisabled = disabled || pending || item.quantity <= 1;
  const increaseDisabled = disabled || pending || atLimit;
  const removeDisabled = disabled || pending;
  const stockText = stockSummary(item.availableQuantity, atLimit);

  return (
    <AppCard style={{ gap: theme.spacing.sm, padding: theme.layout.cardPaddingCompact }} testID="cart-item-card">
      <View style={{ alignItems: "flex-start", flexDirection: "row", gap: theme.spacing.md }}>
        <Pressable
          accessibilityHint={`Open ${item.name}`}
          accessibilityLabel={`Open ${item.name}`}
          accessibilityRole="button"
          disabled={disabled || pending}
          onPress={() => onOpenProduct(item.productId)}
          style={({ pressed }) => ({ opacity: pressed && !disabled && !pending ? 0.78 : 1 })}
        >
          {imageUrl ? (
            <Image
              accessibilityLabel={`${item.name} cart image`}
              source={{ uri: imageUrl }}
              style={{ backgroundColor: theme.colors.surfaceMuted, borderRadius: theme.radius.sm, height: 58, width: 58 }}
            />
          ) : (
            <View
              accessibilityLabel={`${item.name} cart image fallback`}
              style={{
                alignItems: "center",
                backgroundColor: theme.colors.surfaceMuted,
                borderRadius: theme.radius.sm,
                height: 58,
                justifyContent: "center",
                width: 58,
              }}
            >
              <Ionicons name="image-outline" size={theme.iconSizes.md} color={theme.colors.textTertiary} />
            </View>
          )}
        </Pressable>
        <View style={{ flex: 1, gap: theme.spacing.xs, minWidth: 0 }}>
          <Pressable
            accessibilityHint={`Open ${item.name}`}
            accessibilityLabel={`View ${item.name}`}
            accessibilityRole="button"
            disabled={disabled || pending}
            onPress={() => onOpenProduct(item.productId)}
            style={({ pressed }) => ({ opacity: pressed && !disabled && !pending ? 0.78 : 1 })}
          >
            <AppText variant="bodyStrong" numberOfLines={2}>{item.name}</AppText>
          </Pressable>
          {showPricing ? (
            <View style={{ gap: 2 }}>
              <AppText variant="small" color={theme.colors.textSecondary}>{formatCurrency(item.price)} each</AppText>
              <AppText variant="bodyStrong">{formatCurrency(item.subtotal)}</AppText>
            </View>
          ) : null}
          {stockText ? <AppText variant="small" color={stockText.tone === "warning" ? theme.colors.warning : theme.colors.textSecondary}>{stockText.text}</AppText> : null}
        </View>
        {pending ? <ActivityIndicator color={theme.colors.primary} testID={`cart-item-pending-${item.productId}`} /> : null}
      </View>

      <View style={{ alignItems: "center", flexDirection: "row", justifyContent: "space-between", gap: theme.spacing.sm }}>
        <View style={{ alignItems: "center", flexDirection: "row", gap: theme.spacing.sm }}>
          <IconControl accessibilityLabel="-" disabled={decreaseDisabled} icon="remove" onPress={() => onDecrease(item)} />
          <View
            accessibilityLabel={`${item.name} quantity ${item.quantity}`}
            style={{ alignItems: "center", minWidth: 36 }}
          >
            <AppText variant="bodyStrong">{item.quantity}</AppText>
          </View>
          <IconControl accessibilityLabel="+" disabled={increaseDisabled} icon="add" onPress={() => onIncrease(item)} />
        </View>
        <Pressable
          accessibilityHint={`Remove ${item.name} from cart`}
          accessibilityLabel="Remove"
          accessibilityRole="button"
          accessibilityState={{ disabled: removeDisabled }}
          disabled={removeDisabled}
          onPress={() => onRemove(item.productId)}
          style={({ pressed }) => ({
            alignItems: "center",
            flexDirection: "row",
            gap: theme.spacing.xs,
            minHeight: theme.touchTargets.minimum,
            opacity: pressed && !removeDisabled ? 0.72 : removeDisabled ? 0.5 : 1,
            paddingHorizontal: theme.spacing.sm,
          })}
        >
          <Ionicons name="trash-outline" size={theme.iconSizes.sm} color={theme.colors.danger} />
          <AppText variant="small" color={theme.colors.danger}>Remove</AppText>
        </Pressable>
      </View>
    </AppCard>
  );
}
