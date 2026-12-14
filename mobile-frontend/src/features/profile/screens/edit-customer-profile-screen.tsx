import { useRef, useState } from "react";
import { View } from "react-native";

import { useConnectivity } from "@/app/providers";
import { useSession } from "@/app/session";
import type { ApiClient, NormalizedError } from "@/shared/api";
import { AppButton, AppCard, AppErrorState, AppLoader, AppScreen, AppText, AppTextInput } from "@/shared/components";
import { useTheme } from "@/shared/theme";

import type { CustomerProfile, SelectedUploadFile } from "../api/profile-api";
import { useCustomerProfile } from "../hooks/use-customer-profile";
import { useUpdateCustomerProfile } from "../hooks/use-update-customer-profile";
import { humanFileSize, pickBusinessDocument, pickProfilePicture } from "../utils/file-validation";

function isNormalizedError(error: unknown): error is NormalizedError {
  return typeof error === "object" && error !== null && "kind" in error && "message" in error;
}

function errorMessage(error: unknown): string {
  if (!isNormalizedError(error)) return "Malformed server response. Please try again.";
  if (error.kind === "network") return "Network error. Check your connection and try again.";
  if (error.kind === "upload_too_large") return "The selected file is too large.";
  if (error.kind === "server" || error.kind === "external_service") return "Server error. Please try again later.";
  return error.message;
}

function panOrGstFieldError(error: unknown): string | undefined {
  if (!isNormalizedError(error)) return undefined;
  return error.fieldErrors.find((fieldError) => fieldError.path?.toLowerCase().includes("panorgst"))?.message;
}

function SelectedFile({ label, file }: { label: string; file: SelectedUploadFile | null }) {
  if (!file) return null;
  return <AppText accessibilityLabel={`${label} selected ${file.name}, ${humanFileSize(file.size)}`} variant="small">{label}: {file.name} ({humanFileSize(file.size)})</AppText>;
}

function LockedReference({ profile }: { profile: CustomerProfile }) {
  const theme = useTheme();
  return (
    <AppCard style={{ gap: theme.spacing.sm }}>
      <AppText variant="bodyStrong">Locked account details</AppText>
      <AppText variant="small">Phone: {profile.phone}</AppText>
      <AppText variant="small">Email: {profile.email}</AppText>
      <AppText variant="small">Category: {profile.category ?? "Not provided"}</AppText>
    </AppCard>
  );
}

type EditCustomerProfileContentProps = {
  apiClient: ApiClient;
  customerId: string;
  onBack: () => void;
  onProfileUpdated: (profile: CustomerProfile) => void;
};

function EditCustomerProfileContent({ apiClient, customerId, onBack, onProfileUpdated }: EditCustomerProfileContentProps) {
  const connectivity = useConnectivity();
  const theme = useTheme();
  const submitGuard = useRef(false);
  const [name, setName] = useState<string | null>(null);
  const [panOrGst, setPanOrGst] = useState<string | null>(null);
  const [panOrGstError, setPanOrGstError] = useState<string | undefined>();
  const [profilePic, setProfilePic] = useState<SelectedUploadFile | null>(null);
  const [document, setDocument] = useState<SelectedUploadFile | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const profile = useCustomerProfile({ apiClient, customerId });
  const update = useUpdateCustomerProfile(apiClient, customerId);
  const currentName = name ?? profile.data?.name ?? "";
  const currentPanOrGst = panOrGst ?? profile.data?.panOrGst ?? "";
  const trimmedName = currentName.trim();
  const trimmedPanOrGst = currentPanOrGst.trim();
  const canonicalPanOrGst = trimmedPanOrGst.toUpperCase();
  const originalPanOrGst = profile.data?.panOrGst?.trim().toUpperCase() ?? "";
  const nameChanged = Boolean(profile.data && trimmedName !== profile.data.name);
  const panOrGstChanged = Boolean(profile.data && canonicalPanOrGst !== originalPanOrGst);
  const canSave = !connectivity.isOffline && !update.isPending && (nameChanged || panOrGstChanged || profilePic !== null || document !== null);

  const selectProfilePic = async () => {
    setFormError(null);
    const result = await pickProfilePicture();
    if (!result) return;
    if (!result.ok) {
      setFormError(result.message);
      return;
    }
    setProfilePic(result.file);
  };

  const selectDocument = async () => {
    setFormError(null);
    const result = await pickBusinessDocument();
    if (!result) return;
    if (!result.ok) {
      setFormError(result.message);
      return;
    }
    setDocument(result.file);
  };

  const save = async () => {
    if (submitGuard.current || update.isPending) return;
    setFormError(null);
    setPanOrGstError(undefined);
    setSuccess(null);
    if (connectivity.isOffline) {
      setFormError("Reconnect before saving profile changes.");
      return;
    }
    if (!trimmedName) {
      setFormError("Name cannot be empty.");
      return;
    }
    if (trimmedName.length > 100) {
      setFormError("Name must be 100 characters or fewer.");
      return;
    }
    if (panOrGstChanged && !trimmedPanOrGst) {
      setPanOrGstError("PAN/GST cannot be empty.");
      return;
    }
    if (trimmedPanOrGst && trimmedPanOrGst.length > 30) {
      setPanOrGstError("PAN/GST must be 30 characters or fewer.");
      return;
    }
    if (!canSave) return;

    submitGuard.current = true;
    try {
      const updatedProfile = await update.mutateAsync({
        name: nameChanged ? trimmedName : undefined,
        panOrGst: panOrGstChanged ? canonicalPanOrGst : undefined,
        profilePic: profilePic ?? undefined,
        document: document ?? undefined,
      });
      onProfileUpdated(updatedProfile);
      setProfilePic(null);
      setDocument(null);
      setName(trimmedName);
      setPanOrGst(updatedProfile.panOrGst ?? "");
      setSuccess("Profile updated successfully.");
      onBack();
    } catch (error: unknown) {
      const fieldError = panOrGstFieldError(error);
      if (fieldError) {
        setPanOrGstError(fieldError);
      } else {
        setFormError(errorMessage(error));
      }
    } finally {
      submitGuard.current = false;
    }
  };

  if (profile.isLoading && !profile.data) return <AppScreen><AppLoader label="Loading profile" /></AppScreen>;
  if (profile.isError && !profile.data) return <AppScreen><AppErrorState title="Edit unavailable" message={errorMessage(profile.error)} onRetry={() => void profile.refetch()} /></AppScreen>;

  return (
    <AppScreen scroll keyboardAware testID="edit-customer-profile-screen">
      <AppButton label="Back" variant="secondary" onPress={onBack} />
      <AppText accessibilityRole="header" variant="h1">Edit Profile</AppText>
      {profile.data ? <LockedReference profile={profile.data} /> : null}
      <AppTextInput label="Name / Shop Name" value={currentName} onChangeText={setName} errorText={formError && !trimmedName ? formError : undefined} />
      <AppTextInput
        label="PAN / GST"
        accessibilityLabel="PAN / GST"
        autoCapitalize="characters"
        autoCorrect={false}
        editable={!update.isPending}
        errorText={panOrGstError}
        onChangeText={(value) => {
          setPanOrGst(value);
          if (panOrGstError) setPanOrGstError(undefined);
        }}
        placeholder="Optional"
        value={currentPanOrGst}
      />
      <AppCard style={{ gap: theme.spacing.md }}>
        <AppButton label="Select Profile Picture" variant="secondary" disabled={update.isPending} onPress={() => void selectProfilePic()} />
        <SelectedFile label="Profile picture" file={profilePic} />
        <AppButton label="Select Business Document" variant="secondary" disabled={update.isPending} onPress={() => void selectDocument()} />
        <SelectedFile label="Business document" file={document} />
      </AppCard>
      {connectivity.isOffline ? <AppText accessibilityRole="alert" color={theme.colors.warning}>Reconnect before saving profile changes.</AppText> : null}
      {formError && trimmedName ? <AppText accessibilityRole="alert" color={theme.colors.danger}>{formError}</AppText> : null}
      {success ? <AppText accessibilityRole="alert" color={theme.colors.success}>{success}</AppText> : null}
      <View style={{ gap: theme.spacing.md }}>
        <AppButton label="Save" loading={update.isPending} disabled={!canSave} onPress={() => void save()} />
      </View>
    </AppScreen>
  );
}

export function EditCustomerProfileScreen({ onBack }: { onBack: () => void }) {
  const session = useSession();

  if (session.state.status !== "AUTHENTICATED_CUSTOMER") {
    return <AppScreen testID="edit-profile-denied"><AppErrorState title="Edit unavailable" message="Please sign in as a customer." /></AppScreen>;
  }

  return (
    <EditCustomerProfileContent
      apiClient={session.apiClient}
      customerId={session.state.user.id}
      onBack={onBack}
      onProfileUpdated={(profile) => session.updateCurrentUser?.({ name: profile.name, email: profile.email, phone: profile.phone, isActive: profile.isActive })}
    />
  );
}
