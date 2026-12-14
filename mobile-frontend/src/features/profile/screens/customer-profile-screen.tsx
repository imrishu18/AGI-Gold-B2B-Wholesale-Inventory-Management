import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Image, RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useConnectivity } from "@/app/providers";
import { useSession } from "@/app/session";
import type { ApiClient, NormalizedError } from "@/shared/api";
import { AppButton, AppCard, AppEmptyState, AppErrorState, AppLoader, AppScreen, AppText } from "@/shared/components";
import { useTheme } from "@/shared/theme";

import type { CustomerProfile } from "../api/profile-api";
import { useCustomerProfile } from "../hooks/use-customer-profile";
import { LogoutConfirmationModal } from "./logout-confirmation-modal";

function isNormalizedError(error: unknown): error is NormalizedError {
  return typeof error === "object" && error !== null && "kind" in error && "message" in error;
}

function errorMessage(error: unknown): string {
  if (!isNormalizedError(error)) return "Malformed profile response. Please try again.";
  if (error.kind === "network") return "Network error. Check your connection and try again.";
  if (error.kind === "timeout") return "The request timed out. Please try again.";
  if (error.kind === "server" || error.kind === "external_service") return "Server error. Please try again later.";
  return error.message;
}

function statusLabel(isActive?: boolean): string {
  if (typeof isActive === "boolean") return isActive ? "Active" : "Inactive";
  return "Status unavailable";
}

function ProfileAppBar() {
  const theme = useTheme();
  return (
    <View style={{ justifyContent: "center", minHeight: theme.touchTargets.minimum }}>
      <AppText accessibilityRole="header" variant="h2">Profile</AppText>
    </View>
  );
}

function InfoRow({ icon, label, missingLabel = "Not provided", value }: { icon: keyof typeof Ionicons.glyphMap; label: string; missingLabel?: string; value?: string | null }) {
  const theme = useTheme();
  const displayValue = value?.trim() || missingLabel;
  const missing = !value?.trim();
  return (
    <View accessibilityLabel={`${label}: ${displayValue}`} accessibilityRole="text" style={{ alignItems: "flex-start", flexDirection: "row", gap: theme.spacing.md, paddingVertical: theme.spacing.sm }}>
      <Ionicons name={icon} size={18} color={theme.colors.textSecondary} />
      <View style={{ flex: 1, gap: theme.spacing.xs }}>
        <AppText variant="caption" color={theme.colors.textSecondary}>{label}</AppText>
        <AppText variant="bodyStrong" color={missing ? theme.colors.textTertiary : theme.colors.textPrimary} selectable>{displayValue}</AppText>
      </View>
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <View style={{ gap: theme.spacing.sm }}>
      <AppText variant="bodyStrong">{title}</AppText>
      <AppCard style={{ gap: theme.spacing.xs }}>{children}</AppCard>
    </View>
  );
}

function StatusBadge({ active }: { active?: boolean }) {
  const theme = useTheme();
  const tone = active === true ? theme.statusColors.success : active === false ? theme.statusColors.error : theme.statusColors.disabled;
  const label = statusLabel(active);
  return (
    <View style={{ alignItems: "center", alignSelf: "flex-start", backgroundColor: tone.background, borderRadius: theme.radius.full, flexDirection: "row", gap: theme.spacing.xs, paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.xs }}>
      <Ionicons name={active ? "checkmark-circle-outline" : "alert-circle-outline"} size={14} color={tone.text} />
      <AppText variant="caption" color={tone.text}>{label}</AppText>
    </View>
  );
}

function IdentitySummary({ profile }: { profile: CustomerProfile }) {
  const theme = useTheme();
  const initial = (profile.name.trim()[0] ?? "H").toUpperCase();
  return (
    <AppCard style={{ alignItems: "center", flexDirection: "row", gap: theme.spacing.md }} testID="customer-profile-identity">
      {profile.profilePic?.url ? (
        <Image accessibilityLabel="Customer profile picture" source={{ uri: profile.profilePic.url }} style={{ borderRadius: 28, height: 56, width: 56 }} />
      ) : (
        <View accessibilityLabel="Customer profile picture not set" style={{ alignItems: "center", backgroundColor: theme.colors.surfaceMuted, borderRadius: 28, height: 56, justifyContent: "center", width: 56 }}>
          <AppText variant="h2">{initial}</AppText>
        </View>
      )}
      <View style={{ flex: 1, gap: theme.spacing.xs }}>
        <AppText variant="h2">{profile.name}</AppText>
        <AppText variant="small" color={theme.colors.textSecondary}>Customer</AppText>
        <View style={{ alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: theme.spacing.sm }}>
          <StatusBadge active={profile.isActive} />
        </View>
      </View>
    </AppCard>
  );
}

function CustomerProfileDetails({ profile, onEdit, onLogout }: { profile: CustomerProfile; onEdit: () => void; onLogout: () => void }) {
  const theme = useTheme();
  const documentValue = profile.document ? (profile.document.originalName ?? profile.document.fileType ?? "Uploaded") : null;
  return (
    <>
      <ProfileAppBar />
      <IdentitySummary profile={profile} />
      <Section title="Contact">
        <InfoRow icon="call-outline" label="Phone" value={profile.phone} />
        <InfoRow icon="mail-outline" label="Email" value={profile.email} />
      </Section>
      <Section title="Business details">
        <InfoRow icon="document-text-outline" label="PAN/GST" value={profile.panOrGst} />
        <InfoRow icon="folder-outline" label="Business Document" missingLabel="Not uploaded" value={documentValue} />
      </Section>
      <Section title="Account">
        <InfoRow icon="person-circle-outline" label="Role" value="Customer" />
        <InfoRow icon="shield-checkmark-outline" label="Account Status" value={statusLabel(profile.isActive)} />
      </Section>
      <View style={{ gap: theme.spacing.md }}>
        <AppButton label="Edit profile" accessibilityHint="Opens editable customer profile fields" onPress={onEdit} />
        <AppButton label="Logout" variant="secondary" onPress={onLogout} />
      </View>
    </>
  );
}

type CustomerProfileContentProps = {
  apiClient: ApiClient;
  customerId: string;
  onEditProfile: () => void;
  onLogout: () => Promise<void> | void;
};

function CustomerProfileContent({ apiClient, customerId, onEditProfile, onLogout }: CustomerProfileContentProps) {
  const connectivity = useConnectivity();
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const [logoutVisible, setLogoutVisible] = useState(false);
  const [logoutPending, setLogoutPending] = useState(false);
  const profile = useCustomerProfile({ apiClient, customerId });
  const hasProfile = Boolean(profile.data);

  const logout = async () => {
    setLogoutPending(true);
    try {
      await onLogout();
    } finally {
      setLogoutPending(false);
      setLogoutVisible(false);
    }
  };

  if (profile.isLoading && !hasProfile) {
    return <AppScreen testID="customer-profile-loading"><ProfileAppBar /><AppLoader label="Loading profile" /></AppScreen>;
  }

  if (profile.isError && !hasProfile) {
    return (
      <AppScreen testID="customer-profile-error">
        <ProfileAppBar />
        {connectivity.isOffline ? <AppEmptyState title="Profile unavailable offline" message="Reconnect to load your profile." /> : <AppErrorState title="Profile unavailable" message={errorMessage(profile.error)} onRetry={() => void profile.refetch()} />}
      </AppScreen>
    );
  }

  return (
    <AppScreen contentContainerStyle={{ gap: 0, paddingHorizontal: 0, paddingVertical: 0 }} testID="customer-profile-screen">
      <ScrollView
        contentContainerStyle={{ gap: theme.spacing.lg, paddingBottom: theme.componentSizes.bottomTabHeight + insets.bottom + theme.spacing.xl, paddingHorizontal: theme.layout.screenPaddingHorizontal, paddingTop: theme.spacing.lg }}
        contentInsetAdjustmentBehavior="automatic"
        refreshControl={<RefreshControl refreshing={profile.isRefetching} onRefresh={() => void profile.refetch()} />}
        showsVerticalScrollIndicator={false}
      >
        {connectivity.isOffline ? (
          <AppCard><AppText variant="bodyStrong">Offline. Showing saved Profile data if available.</AppText></AppCard>
        ) : null}
        {profile.data ? <CustomerProfileDetails profile={profile.data} onEdit={onEditProfile} onLogout={() => setLogoutVisible(true)} /> : null}
      </ScrollView>
      <LogoutConfirmationModal visible={logoutVisible} loading={logoutPending} onCancel={() => setLogoutVisible(false)} onConfirm={logout} />
    </AppScreen>
  );
}

export function CustomerProfileScreen({ onEditProfile }: { onEditProfile: () => void }) {
  const session = useSession();

  if (session.state.status !== "AUTHENTICATED_CUSTOMER") {
    return <AppScreen testID="customer-profile-denied"><AppErrorState title="Profile unavailable" message="Please sign in as a customer." /></AppScreen>;
  }

  return (
    <CustomerProfileContent
      apiClient={session.apiClient}
      customerId={session.state.user.id}
      onEditProfile={onEditProfile}
      onLogout={session.logout}
    />
  );
}
