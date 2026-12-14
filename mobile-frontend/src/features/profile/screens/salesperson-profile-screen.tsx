import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useSession } from "@/app/session";
import { AppButton, AppCard, AppErrorState, AppScreen, AppText } from "@/shared/components";
import { useTheme } from "@/shared/theme";

import { LogoutConfirmationModal } from "./logout-confirmation-modal";

function ProfileAppBar() {
  const theme = useTheme();
  return (
    <View style={{ justifyContent: "center", minHeight: theme.touchTargets.minimum }}>
      <AppText accessibilityRole="header" variant="h2">Profile</AppText>
    </View>
  );
}

function Row({ icon, label, value }: { icon: keyof typeof Ionicons.glyphMap; label: string; value?: string | null }) {
  const theme = useTheme();
  const displayValue = value?.trim() || "Not provided";
  const missing = !value?.trim();
  return (
    <View accessibilityLabel={`${label}: ${displayValue}`} style={{ alignItems: "flex-start", flexDirection: "row", gap: theme.spacing.md, paddingVertical: theme.spacing.sm }}>
      <Ionicons name={icon} size={18} color={theme.colors.textSecondary} />
      <View style={{ flex: 1, gap: theme.spacing.xs }}>
        <AppText variant="caption" color={theme.colors.textSecondary}>{label}</AppText>
        <AppText variant="bodyStrong" color={missing ? theme.colors.textTertiary : theme.colors.textPrimary} selectable>{displayValue}</AppText>
      </View>
    </View>
  );
}

function StatusBadge({ active }: { active?: boolean }) {
  const theme = useTheme();
  const tone = active === true ? theme.statusColors.success : active === false ? theme.statusColors.error : theme.statusColors.disabled;
  const label = typeof active === "boolean" ? (active ? "Active" : "Inactive") : "Status unavailable";
  return (
    <View style={{ alignItems: "center", alignSelf: "flex-start", backgroundColor: tone.background, borderRadius: theme.radius.full, flexDirection: "row", gap: theme.spacing.xs, paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.xs }}>
      <Ionicons name={active ? "checkmark-circle-outline" : "alert-circle-outline"} size={14} color={tone.text} />
      <AppText variant="caption" color={tone.text}>{label}</AppText>
    </View>
  );
}

export function SalespersonProfileScreen() {
  const session = useSession();
  const [logoutVisible, setLogoutVisible] = useState(false);
  const [logoutPending, setLogoutPending] = useState(false);
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  if (session.state.status !== "AUTHENTICATED_SALESPERSON_ACTIVE") {
    return <AppScreen testID="salesperson-profile-denied"><AppErrorState title="Profile unavailable" message="Please sign in as an active salesperson." /></AppScreen>;
  }

  const user = session.state.user;
  const displayName = user.name?.trim() || "Salesperson";
  const initial = (displayName[0] ?? "S").toUpperCase();
  const logout = async () => {
    setLogoutPending(true);
    try {
      await session.logout();
    } finally {
      setLogoutPending(false);
      setLogoutVisible(false);
    }
  };

  return (
    <AppScreen contentContainerStyle={{ gap: 0, paddingHorizontal: 0, paddingVertical: 0 }} testID="salesperson-profile-screen">
      <ScrollView
        contentContainerStyle={{ gap: theme.spacing.lg, paddingBottom: theme.componentSizes.bottomTabHeight + insets.bottom + theme.spacing.xl, paddingHorizontal: theme.layout.screenPaddingHorizontal, paddingTop: theme.spacing.lg }}
        contentInsetAdjustmentBehavior="automatic"
        showsVerticalScrollIndicator={false}
      >
        <ProfileAppBar />
        <AppCard style={{ alignItems: "center", flexDirection: "row", gap: theme.spacing.md }} testID="salesperson-profile-identity">
          <View accessibilityLabel="Salesperson profile image fallback" style={{ alignItems: "center", backgroundColor: theme.colors.surfaceMuted, borderRadius: 28, height: 56, justifyContent: "center", width: 56 }}>
            <AppText variant="h2">{initial}</AppText>
          </View>
          <View style={{ flex: 1, gap: theme.spacing.xs }}>
            <AppText accessibilityRole="header" variant="h2">{displayName}</AppText>
            <AppText variant="small" color={theme.colors.textSecondary}>Salesperson Mode</AppText>
            <StatusBadge active={user.isActive} />
          </View>
        </AppCard>
        <View style={{ gap: theme.spacing.sm }}>
          <AppText variant="bodyStrong">Contact</AppText>
          <AppCard style={{ gap: theme.spacing.xs }}>
            <Row icon="call-outline" label="Phone" value={user.phone} />
            <Row icon="mail-outline" label="Email" value={user.email} />
          </AppCard>
        </View>
        <View style={{ gap: theme.spacing.sm }}>
          <AppText variant="bodyStrong">Account</AppText>
          <AppCard style={{ gap: theme.spacing.xs }}>
            <Row icon="shield-checkmark-outline" label="Status" value={user.isActive ? "Active" : "Inactive"} />
            <Row icon="briefcase-outline" label="Mode" value="Enabled" />
          </AppCard>
        </View>
        <AppButton label="Logout" variant="secondary" onPress={() => setLogoutVisible(true)} />
      </ScrollView>
      <LogoutConfirmationModal visible={logoutVisible} loading={logoutPending} onCancel={() => setLogoutVisible(false)} onConfirm={logout} />
    </AppScreen>
  );
}
