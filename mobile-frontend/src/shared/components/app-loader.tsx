import { ActivityIndicator, View } from "react-native";

import { useTheme } from "../theme";
import { AppText } from "./app-text";

type AppLoaderProps = {
  label?: string;
};

export function AppLoader({ label = "Loading" }: AppLoaderProps) {
  const theme = useTheme();

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      style={{ alignItems: "center", gap: theme.spacing.sm, padding: theme.spacing.lg }}
    >
      <ActivityIndicator color={theme.colors.primary} />
      <AppText variant="small" color={theme.colors.textSecondary}>
        {label}
      </AppText>
    </View>
  );
}