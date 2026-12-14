import { View } from "react-native";

import { useTheme } from "../theme";
import { AppButton } from "./app-button";
import { AppText } from "./app-text";

type AppEmptyStateProps = {
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
};

export function AppEmptyState({ title, message, actionLabel, onAction }: AppEmptyStateProps) {
  const theme = useTheme();

  return (
    <View style={{ alignItems: "center", gap: theme.spacing.md, padding: theme.spacing.xxl }}>
      <AppText variant="h3" align="center">
        {title}
      </AppText>
      {message ? (
        <AppText variant="body" color={theme.colors.textSecondary} align="center">
          {message}
        </AppText>
      ) : null}
      {actionLabel && onAction ? <AppButton label={actionLabel} onPress={onAction} variant="secondary" /> : null}
    </View>
  );
}