import { useRef, useState } from "react";
import { Modal, View } from "react-native";

import { AppButton, AppCard, AppText } from "@/shared/components";
import { useTheme } from "@/shared/theme";

export function LogoutConfirmationModal({
  visible,
  loading = false,
  onCancel,
  onConfirm,
}: {
  visible: boolean;
  loading?: boolean;
  onCancel: () => void;
  onConfirm: () => Promise<void> | void;
}) {
  const theme = useTheme();
  const submittingRef = useRef(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const isBusy = loading || isConfirming;

  const confirm = async () => {
    if (submittingRef.current || isBusy) return;
    submittingRef.current = true;
    setIsConfirming(true);
    try {
      await onConfirm();
    } catch {
      // The caller owns logout error policy; the modal must remain usable.
    } finally {
      submittingRef.current = false;
      setIsConfirming(false);
    }
  };

  return (
    <Modal animationType="fade" transparent visible={visible} onRequestClose={isBusy ? undefined : onCancel}>
      <View
        accessibilityLabel="Logout confirmation"
        accessibilityRole="alert"
        style={{ alignItems: "center", backgroundColor: "rgba(0,0,0,0.35)", flex: 1, justifyContent: "center", padding: theme.layout.screenPaddingHorizontal }}
      >
        <AppCard style={{ gap: theme.spacing.lg, width: "100%" }}>
          <View style={{ gap: theme.spacing.sm }}>
            <AppText variant="h2">Logout?</AppText>
            <AppText variant="body" color={theme.colors.textSecondary}>Are you sure you want to log out of your account?</AppText>
          </View>
          <View style={{ flexDirection: "row", gap: theme.spacing.md }}>
            <AppButton label="Cancel" variant="secondary" disabled={isBusy} onPress={onCancel} style={{ flex: 1 }} />
            <AppButton label="Logout" variant="danger" loading={isBusy} onPress={() => void confirm()} style={{ flex: 1 }} />
          </View>
        </AppCard>
      </View>
    </Modal>
  );
}
