import { View } from "react-native";

import { useTheme } from "../theme";

type AppDividerProps = {
  inset?: boolean;
};

export function AppDivider({ inset = false }: AppDividerProps) {
  const theme = useTheme();

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no"
      style={{
        height: theme.borders.hairline,
        backgroundColor: theme.colors.border,
        marginLeft: inset ? theme.spacing.lg : 0,
      }}
    />
  );
}