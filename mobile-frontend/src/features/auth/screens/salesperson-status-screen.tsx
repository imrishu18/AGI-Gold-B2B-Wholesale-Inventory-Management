import { View } from "react-native";

import { AppButton, AppCard, AppScreen, AppText } from "@/shared/components";
import { useTheme } from "@/shared/theme";

type SalespersonStatusKind = "pending" | "blocked";

type SalespersonStatusScreenProps = {
  kind: SalespersonStatusKind;
  message?: string;
  onReturnToLogin: () => void | Promise<void>;
};

const contentByKind: Record<SalespersonStatusKind, {
  icon: string;
  iconLabel: string;
  title: string;
  message: string;
  detail: string;
  action: string;
  tone: "pending" | "blocked";
}> = {
  pending: {
    icon: "...",
    iconLabel: "Approval pending status",
    title: "Approval Pending",
    message: "Your salesperson account has been created. Admin approval is required before you can use the app.",
    detail: "Protected app features are unavailable until approval is complete.",
    action: "Return to Salesperson Login",
    tone: "pending",
  },
  blocked: {
    icon: "!",
    iconLabel: "Account unavailable status",
    title: "Account Unavailable",
    message: "This salesperson account cannot use the app right now.",
    detail: "Protected app features remain unavailable. Please return to login when your account status changes.",
    action: "Return to Salesperson Login",
    tone: "blocked",
  },
};

export function SalespersonStatusScreen({ kind, message, onReturnToLogin }: SalespersonStatusScreenProps) {
  const theme = useTheme();
  const content = contentByKind[kind];
  const accentColor = content.tone === "pending" ? theme.colors.warning : theme.colors.danger;
  const accentBackground = content.tone === "pending" ? theme.colors.warningBg : theme.colors.dangerBg;

  return (
    <AppScreen
      scroll
      showOfflineBanner={false}
      contentContainerStyle={{
        alignSelf: "center",
        justifyContent: "center",
        maxWidth: theme.layout.maxContentWidth,
        width: "100%",
      }}
      testID={`salesperson-${kind}-status-screen`}
    >
      <AppCard accessibilityRole="summary" style={{ alignItems: "center", gap: theme.spacing.lg }}>
        <View
          accessibilityLabel={content.iconLabel}
          accessible
          style={{
            alignItems: "center",
            backgroundColor: accentBackground,
            borderColor: accentColor,
            borderRadius: 36,
            borderWidth: theme.borders.hairline,
            height: 72,
            justifyContent: "center",
            width: 72,
          }}
        >
          <AppText variant="h1" color={accentColor} align="center">
            {content.icon}
          </AppText>
        </View>

        <View style={{ gap: theme.spacing.sm, width: "100%" }}>
          <AppText accessibilityRole="header" variant="h1" align="center">
            {content.title}
          </AppText>
          <AppText variant="body" color={theme.colors.textSecondary} align="center">
            {message ?? content.message}
          </AppText>
          <AppText variant="small" color={theme.colors.textTertiary} align="center">
            {content.detail}
          </AppText>
        </View>

        <AppButton
          label={content.action}
          onPress={onReturnToLogin}
          accessibilityHint="Clears the local session state and opens salesperson login."
          style={{ width: "100%" }}
        />
      </AppCard>
    </AppScreen>
  );
}
