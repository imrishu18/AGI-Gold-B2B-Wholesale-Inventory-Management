import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useRef, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { z } from "zod";

import type { AuthStackParamList } from "@/app/navigation";
import { useSession } from "@/app/session";
import { AppButton, AppCard, AppText, AuthScreenLayout } from "@/shared/components";
import { useTheme } from "@/shared/theme";

import { resetForgottenPassword, type ForgotPasswordRole } from "../api";
import { authErrorMessage, authFieldErrors, isNormalizedError } from "../errors/auth-error-handling";

type Props = NativeStackScreenProps<AuthStackParamList, "ResetPassword">;

type FormErrors = {
  password?: string;
  confirmPassword?: string;
  form?: string;
};

const passwordSchema = z.string().min(8).max(128);

const roleLoginRoute: Record<ForgotPasswordRole, "CustomerLogin" | "SalespersonLogin"> = {
  customer: "CustomerLogin",
  salesperson: "SalespersonLogin",
};

const roleLabel: Record<ForgotPasswordRole, string> = {
  customer: "Customer",
  salesperson: "Salesperson",
};

function validatePassword(password: string, confirmPassword: string): FormErrors {
  const errors: FormErrors = {};
  if (!passwordSchema.safeParse(password).success) errors.password = "Password must be 8 to 128 characters.";
  if (!confirmPassword) errors.confirmPassword = "Confirm password is required.";
  if (confirmPassword && password !== confirmPassword) errors.confirmPassword = "Passwords do not match.";
  return errors;
}

export function ResetPasswordScreen({ navigation, route }: Props) {
  const theme = useTheme();
  const session = useSession();
  const { role } = route.params;
  const resetTokenRef = useRef(route.params.resetToken);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const passwordRef = useRef("");
  const confirmPasswordRef = useRef("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [confirmPasswordVisible, setConfirmPasswordVisible] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const confirmInputRef = useRef<TextInput>(null);

  const clearSensitiveState = () => {
    passwordRef.current = "";
    confirmPasswordRef.current = "";
    resetTokenRef.current = "";
    setPassword("");
    setConfirmPassword("");
  };

  const submit = async () => {
    if (submittingRef.current) return;

    const nextErrors = validatePassword(passwordRef.current, confirmPasswordRef.current);
    setErrors(nextErrors);
    setSuccessMessage(null);
    if (nextErrors.password || nextErrors.confirmPassword) return;

    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      await resetForgottenPassword(session.apiClient, { resetToken: resetTokenRef.current, newPassword: passwordRef.current });
      clearSensitiveState();
      setSuccessMessage("Password reset successful. Please log in with your new password.");
      navigation.reset({ index: 0, routes: [{ name: roleLoginRoute[role] }] });
    } catch (error: unknown) {
      if (isNormalizedError(error)) {
        const fatalChallengeError =
          error.kind === "authentication" ||
          error.kind === "authorization" ||
          error.kind === "not_found" ||
          (error.kind === "validation" && (/otp verification/i.test(error.message) || /token/i.test(error.message)));
        if (fatalChallengeError) clearSensitiveState();
        setErrors({ ...authFieldErrors(error, ["password"] as const, { newPassword: "password" }), form: authErrorMessage(error, "resetPassword") });
      } else {
        setErrors({ form: "We could not reset your password. Please try again." });
      }
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const updatePassword = (value: string) => {
    passwordRef.current = value;
    setPassword(value);
    if (errors.password || errors.form || successMessage) {
      setErrors((current) => ({ ...current, password: undefined, form: undefined }));
      setSuccessMessage(null);
    }
  };

  const updateConfirmPassword = (value: string) => {
    confirmPasswordRef.current = value;
    setConfirmPassword(value);
    if (errors.confirmPassword || errors.form || successMessage) {
      setErrors((current) => ({ ...current, confirmPassword: undefined, form: undefined }));
      setSuccessMessage(null);
    }
  };

  return (
    <AuthScreenLayout compact testID="reset-password-scroll">
      <View style={{ gap: theme.spacing.sm }}>
        <AppText accessibilityRole="header" variant="display">Reset Password</AppText>
        <AppText variant="body" color={theme.colors.textSecondary}>
          Create a new password for your {roleLabel[role].toLowerCase()} account.
        </AppText>
      </View>

      <AppCard>
        <View style={{ gap: theme.spacing.lg }}>
          {errors.form ? (
            <AppText accessibilityRole="alert" selectable variant="small" color={theme.colors.danger}>{errors.form}</AppText>
          ) : null}
          {successMessage ? (
            <AppText accessibilityRole="alert" selectable variant="small" color={theme.colors.success}>{successMessage}</AppText>
          ) : null}

          <View style={{ gap: theme.spacing.xs }}>
            <AppText variant="caption" color={theme.colors.textSecondary}>New Password</AppText>
            <View style={{ flexDirection: "row", gap: theme.spacing.sm }}>
              <TextInput
                accessibilityLabel="New Password"
                accessibilityState={{ disabled: isSubmitting }}
                autoCapitalize="none"
                autoComplete="new-password"
                autoCorrect={false}
                editable={!isSubmitting}
                onChangeText={updatePassword}
                onSubmitEditing={() => confirmInputRef.current?.focus()}
                placeholder="Enter new password"
                placeholderTextColor={theme.colors.textTertiary}
                returnKeyType="next"
                secureTextEntry={!passwordVisible}
                style={{
                  backgroundColor: isSubmitting ? theme.colors.surfaceMuted : theme.colors.surface,
                  borderColor: errors.password ? theme.colors.danger : theme.colors.borderStrong,
                  borderRadius: theme.radius.md,
                  borderWidth: theme.borders.hairline,
                  color: theme.colors.textPrimary,
                  flex: 1,
                  fontSize: theme.typography.body.fontSize,
                  minHeight: theme.componentSizes.inputMinHeight,
                  paddingHorizontal: theme.spacing.lg,
                }}
                textContentType="newPassword"
                value={password}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={passwordVisible ? "Hide new password" : "Show new password"}
                onPress={() => setPasswordVisible((visible) => !visible)}
                style={({ pressed }) => ({
                  alignItems: "center",
                  borderColor: theme.colors.borderStrong,
                  borderRadius: theme.radius.md,
                  borderWidth: theme.borders.hairline,
                  justifyContent: "center",
                  minHeight: theme.componentSizes.inputMinHeight,
                  opacity: pressed ? 0.82 : 1,
                  paddingHorizontal: theme.spacing.md,
                })}
              >
                <AppText variant="button" color={theme.colors.primaryDark}>{passwordVisible ? "Hide" : "Show"}</AppText>
              </Pressable>
            </View>
            {errors.password ? <AppText accessibilityRole="alert" variant="small" color={theme.colors.danger}>{errors.password}</AppText> : null}
          </View>

          <View style={{ gap: theme.spacing.xs }}>
            <AppText variant="caption" color={theme.colors.textSecondary}>Confirm Password</AppText>
            <View style={{ flexDirection: "row", gap: theme.spacing.sm }}>
              <TextInput
                ref={confirmInputRef}
                accessibilityLabel="Confirm Password"
                accessibilityState={{ disabled: isSubmitting }}
                autoCapitalize="none"
                autoComplete="new-password"
                autoCorrect={false}
                editable={!isSubmitting}
                onChangeText={updateConfirmPassword}
                onSubmitEditing={submit}
                placeholder="Confirm new password"
                placeholderTextColor={theme.colors.textTertiary}
                returnKeyType="done"
                secureTextEntry={!confirmPasswordVisible}
                style={{
                  backgroundColor: isSubmitting ? theme.colors.surfaceMuted : theme.colors.surface,
                  borderColor: errors.confirmPassword ? theme.colors.danger : theme.colors.borderStrong,
                  borderRadius: theme.radius.md,
                  borderWidth: theme.borders.hairline,
                  color: theme.colors.textPrimary,
                  flex: 1,
                  fontSize: theme.typography.body.fontSize,
                  minHeight: theme.componentSizes.inputMinHeight,
                  paddingHorizontal: theme.spacing.lg,
                }}
                textContentType="newPassword"
                value={confirmPassword}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={confirmPasswordVisible ? "Hide confirm password" : "Show confirm password"}
                onPress={() => setConfirmPasswordVisible((visible) => !visible)}
                style={({ pressed }) => ({
                  alignItems: "center",
                  borderColor: theme.colors.borderStrong,
                  borderRadius: theme.radius.md,
                  borderWidth: theme.borders.hairline,
                  justifyContent: "center",
                  minHeight: theme.componentSizes.inputMinHeight,
                  opacity: pressed ? 0.82 : 1,
                  paddingHorizontal: theme.spacing.md,
                })}
              >
                <AppText variant="button" color={theme.colors.primaryDark}>{confirmPasswordVisible ? "Hide" : "Show"}</AppText>
              </Pressable>
            </View>
            {errors.confirmPassword ? <AppText accessibilityRole="alert" variant="small" color={theme.colors.danger}>{errors.confirmPassword}</AppText> : null}
          </View>

          <AppText variant="small" color={theme.colors.textSecondary}>Password must be 8 to 128 characters.</AppText>
          <AppButton label="Reset Password" loading={isSubmitting} disabled={isSubmitting} onPress={submit} />
        </View>
      </AppCard>
    </AuthScreenLayout>
  );
}
