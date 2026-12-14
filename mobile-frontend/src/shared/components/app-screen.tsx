import { PropsWithChildren } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View, ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTheme } from "../theme";
import { AppOfflineBanner } from "./app-offline-banner";

type AppScreenProps = PropsWithChildren<{
  scroll?: boolean;
  keyboardAware?: boolean;
  showOfflineBanner?: boolean;
  contentContainerStyle?: ViewStyle;
  testID?: string;
}>;

export function AppScreen({
  children,
  scroll = false,
  keyboardAware = false,
  showOfflineBanner = true,
  contentContainerStyle,
  testID,
}: AppScreenProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const containerStyle: ViewStyle = {
    backgroundColor: theme.colors.background,
    flex: 1,
    paddingTop: insets.top,
  };
  const contentStyle: ViewStyle = {
    flexGrow: scroll ? 1 : undefined,
    gap: theme.spacing.lg,
    paddingBottom: keyboardAware ? theme.spacing.huge : theme.spacing.lg,
    paddingHorizontal: theme.layout.screenPaddingHorizontal,
    paddingTop: theme.spacing.lg,
    ...contentContainerStyle,
  };
  const content = scroll ? (
    <ScrollView
      contentContainerStyle={contentStyle}
      contentInsetAdjustmentBehavior="automatic"
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      testID={testID}
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[{ flex: 1 }, contentStyle]} testID={testID}>
      {children}
    </View>
  );

  const body = (
    <View style={containerStyle}>
      {showOfflineBanner ? <AppOfflineBanner /> : null}
      {content}
    </View>
  );

  if (!keyboardAware) return body;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={Platform.OS === "ios" ? insets.top : 0}
      style={{ flex: 1 }}
    >
      {body}
    </KeyboardAvoidingView>
  );
}
