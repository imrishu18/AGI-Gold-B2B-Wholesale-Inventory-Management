import { ActivityIndicator, Pressable, PressableProps } from "react-native";

import { useTheme } from "../theme";
import { AppText } from "./app-text";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

type AppButtonProps = Omit<PressableProps, "children"> & {
  label: string;
  variant?: ButtonVariant;
  loading?: boolean;
  accessibilityHint?: string;
};

export function AppButton({
  label,
  variant = "primary",
  loading = false,
  disabled = false,
  onPress,
  accessibilityHint,
  style,
  ...rest
}: AppButtonProps) {
  const theme = useTheme();
  const isDisabled = disabled || loading;
  const backgroundColor = getButtonBackground(variant, isDisabled, theme.colors);
  const borderColor = variant === "secondary" ? theme.colors.borderStrong : backgroundColor;
  const textColor = getButtonTextColor(variant, isDisabled, theme.colors);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      onPress={isDisabled ? undefined : onPress}
      style={({ pressed }) => [
        {
          alignItems: "center",
          backgroundColor,
          borderColor,
          borderRadius: theme.radius.md,
          borderWidth: variant === "ghost" ? 0 : theme.borders.hairline,
          flexDirection: "row",
          gap: theme.spacing.sm,
          justifyContent: "center",
          minHeight: theme.componentSizes.buttonMinHeight,
          opacity: pressed && !isDisabled ? 0.86 : 1,
          paddingHorizontal: theme.spacing.lg,
        },
        typeof style === "function" ? style({ pressed }) : style,
      ]}
      {...rest}
    >
      {loading ? <ActivityIndicator color={textColor} testID="app-button-loader" /> : null}
      <AppText variant="button" color={textColor}>
        {label}
      </AppText>
    </Pressable>
  );
}

type AppColors = ReturnType<typeof useTheme>["colors"];

function getButtonBackground(variant: ButtonVariant, disabled: boolean, colors: AppColors): string {
  if (disabled) return colors.disabled;
  if (variant === "secondary") return colors.surface;
  if (variant === "ghost") return "transparent";
  if (variant === "danger") return colors.danger;
  return colors.primary;
}

function getButtonTextColor(variant: ButtonVariant, disabled: boolean, colors: AppColors): string {
  if (disabled) return colors.disabledText;
  if (variant === "secondary" || variant === "ghost") return colors.primaryDark;
  return colors.textInverse;
}