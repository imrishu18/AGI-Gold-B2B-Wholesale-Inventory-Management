import { View } from "react-native";

import { useTheme } from "../theme";
import { AppButton } from "./app-button";
import { AppText } from "./app-text";

type AppErrorStateProps = {
  title?: string;
  message: string;
  retryLabel?: string;
  onRetry?: () => void;
};

export function AppErrorState({
  title = "Something went wrong",
  message,
  retryLabel = "Try again",
  onRetry,
}: AppErrorStateProps) {
  const theme = useTheme();

  return (
    <View
      accessibilityRole="alert"
      style={{ alignItems: "center", gap: theme.spacing.md, padding: theme.spacing.xxl }}
    >
      <AppText variant="h2" align="center">
        {title}
      </AppText>
      <AppText variant="body" color={theme.colors.textSecondary} align="center">
        {message}
      </AppText>
      {onRetry ? <AppButton label={retryLabel} onPress={onRetry} variant="secondary" /> : null}
    </View>
  );
}