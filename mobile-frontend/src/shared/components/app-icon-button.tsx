import { Pressable, PressableProps } from "react-native";

import { useTheme } from "../theme";
import { AppText } from "./app-text";

type AppIconButtonProps = Omit<PressableProps, "children"> & {
  icon: string;
  accessibilityLabel: string;
  accessibilityHint?: string;
};

export function AppIconButton({
  icon,
  accessibilityLabel,
  accessibilityHint,
  disabled = false,
  style,
  ...rest
}: AppIconButtonProps) {
  const theme = useTheme();
  const isDisabled = disabled === true;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: isDisabled }}
      disabled={isDisabled}
      hitSlop={theme.spacing.sm}
      style={({ pressed }) => [
        {
          alignItems: "center",
          borderRadius: theme.radius.full,
          justifyContent: "center",
          minHeight: theme.componentSizes.iconButton,
          minWidth: theme.componentSizes.iconButton,
          opacity: isDisabled ? 0.45 : pressed ? 0.72 : 1,
        },
        typeof style === "function" ? style({ pressed }) : style,
      ]}
      {...rest}
    >
      <AppText variant="h3" color={isDisabled ? theme.colors.disabledText : theme.colors.textPrimary}>
        {icon}
      </AppText>
    </Pressable>
  );
}