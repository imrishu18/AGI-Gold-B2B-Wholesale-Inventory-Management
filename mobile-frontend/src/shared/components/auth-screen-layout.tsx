import type React from "react";
import { View, type ViewStyle } from "react-native";

import { useTheme } from "../theme";
import { AppScreen } from "./app-screen";

type AuthScreenLayoutProps = {
  children: React.ReactNode;
  compact?: boolean;
  testID?: string;
};

export function AuthScreenLayout({ children, compact = false, testID = "auth-screen-layout" }: AuthScreenLayoutProps) {
  const theme = useTheme();
  const contentStyle: ViewStyle = {
    alignSelf: "center",
    justifyContent: "flex-start",
    maxWidth: theme.layout.maxContentWidth,
    paddingTop: compact ? theme.spacing.md : theme.spacing.lg,
    width: "100%",
  };

  return (
    <AppScreen scroll keyboardAware contentContainerStyle={contentStyle} testID={testID}>
      <View style={{ gap: compact ? theme.spacing.md : theme.spacing.lg }} testID={`${testID}-content`}>
        {children}
      </View>
    </AppScreen>
  );
}
