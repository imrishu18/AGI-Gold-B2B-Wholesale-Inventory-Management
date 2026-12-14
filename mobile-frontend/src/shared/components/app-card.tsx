import { PropsWithChildren } from "react";
import { View, ViewProps } from "react-native";

import { useTheme } from "../theme";

type AppCardProps = PropsWithChildren<
  ViewProps & {
    padded?: boolean;
  }
>;

export function AppCard({ children, padded = true, style, ...rest }: AppCardProps) {
  const theme = useTheme();

  return (
    <View
      style={[
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.border,
          borderRadius: theme.radius.lg,
          borderWidth: theme.borders.hairline,
          padding: padded ? theme.layout.cardPadding : 0,
          ...theme.shadows.card,
        },
        style,
      ]}
      {...rest}
    >
      {children}
    </View>
  );
}