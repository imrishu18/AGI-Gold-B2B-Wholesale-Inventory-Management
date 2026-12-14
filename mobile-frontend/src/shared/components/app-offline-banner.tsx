import { View } from "react-native";

import { useConnectivity } from "../../app/providers/connectivity-provider";
import { useTheme } from "../theme";
import { AppText } from "./app-text";

type AppOfflineBannerProps = {
  visible?: boolean;
};

export function AppOfflineBanner({ visible }: AppOfflineBannerProps) {
  const theme = useTheme();
  const connectivity = useConnectivity();
  const shouldShow = visible ?? connectivity.isOffline;

  if (!shouldShow) return null;

  return (
    <View
      accessibilityRole="alert"
      style={{
        backgroundColor: theme.colors.warningBg,
        borderBottomColor: theme.colors.border,
        borderBottomWidth: theme.borders.hairline,
        paddingHorizontal: theme.layout.screenPaddingHorizontal,
        paddingVertical: theme.spacing.sm,
      }}
    >
      <AppText variant="small" color={theme.colors.warning}>
        You are offline. Some actions will be unavailable until connection returns.
      </AppText>
    </View>
  );
}