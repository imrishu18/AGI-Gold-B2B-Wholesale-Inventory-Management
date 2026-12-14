import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useCallback, useRef, useState } from "react";
import { View } from "react-native";

import type { AuthStackParamList } from "@/app/navigation";
import { useSession } from "@/app/session";
import { AppButton, AppCard, AppText, AppTextInput, AuthScreenLayout } from "@/shared/components";
import { useTheme } from "@/shared/theme";

import { verifyForgotPasswordOtp, type ForgotPasswordRole } from "../api";
import { authErrorMessage, isNormalizedError } from "../errors/auth-error-handling";
import { useOtpResend } from "../hooks/use-otp-resend";

type Props = NativeStackScreenProps<AuthStackParamList, "OtpVerification">;

type FormErrors = {
  otp?: string;
  form?: string;
};

const otpLength = 6;

const roleLabel: Record<ForgotPasswordRole, string> = {
  customer: "Customer",
  salesperson: "Salesperson",
};

function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return "your email";
  const visible = local.slice(0, 1).toLowerCase();
  return `${visible}***@${domain.toLowerCase()}`;
}

function normalizeOtp(value: string): string {
  return value.replace(/\D/g, "").slice(0, otpLength);
}

function validateOtp(otp: string): FormErrors {
  if (!otp) return { otp: "OTP is required." };
  if (!/^\d{6}$/.test(otp)) return { otp: "OTP must contain exactly 6 digits." };
  return {};
}

export function OtpVerificationScreen({ navigation, route }: Props) {
  const theme = useTheme();
  const session = useSession();
  const { email, role } = route.params;
  const [otp, setOtp] = useState("");
  const otpRef = useRef("");
  const [errors, setErrors] = useState<FormErrors>({});
  const [isVerifying, setIsVerifying] = useState(false);
  const verifyingRef = useRef(false);

  const clearOtp = useCallback(() => {
    otpRef.current = "";
    setOtp("");
  }, []);

  const { remainingSeconds, isResending, resendError, resendSuccessMessage, resend, clearResendMessages } = useOtpResend({
    apiClient: session.apiClient,
    email,
    role,
    onResendSuccess: clearOtp,
  });

  const updateOtp = (value: string) => {
    const nextOtp = normalizeOtp(value);
    otpRef.current = nextOtp;
    setOtp(nextOtp);
    if (errors.otp || errors.form || resendError || resendSuccessMessage) {
      setErrors({});
      clearResendMessages();
    }
  };

  const verify = async () => {
    if (verifyingRef.current) return;

    const nextErrors = validateOtp(otpRef.current);
    setErrors(nextErrors);
    clearResendMessages();
    if (nextErrors.otp) return;

    verifyingRef.current = true;
    setIsVerifying(true);
    try {
      const result = await verifyForgotPasswordOtp(session.apiClient, { email, role, otp: otpRef.current });
      clearOtp();
      navigation.navigate("ResetPassword", { role, resetToken: result.resetToken });
    } catch (error: unknown) {
      if (isNormalizedError(error)) {
        setErrors({ form: authErrorMessage(error, "otpVerification") });
        if (error.kind === "authentication" || error.kind === "validation" || error.kind === "rate_limit") clearOtp();
      } else {
        setErrors({ form: "We could not verify the password reset code. Please try again." });
      }
    } finally {
      verifyingRef.current = false;
      setIsVerifying(false);
    }
  };

  const resendLabel = remainingSeconds > 0 ? `Resend OTP in ${remainingSeconds}s` : "Resend OTP";
  const maskedEmail = maskEmail(email);

  return (
    <AuthScreenLayout compact testID="otp-verification-scroll">
      <View style={{ gap: theme.spacing.sm }}>
        <AppText accessibilityRole="header" variant="display">OTP Verification</AppText>
        <AppText variant="body" color={theme.colors.textSecondary}>
          Enter the 6-digit code sent to {maskedEmail} for your {roleLabel[role].toLowerCase()} account.
        </AppText>
      </View>

      <AppCard>
        <View style={{ gap: theme.spacing.lg }}>
          {errors.form ? (
            <AppText accessibilityRole="alert" selectable variant="small" color={theme.colors.danger}>{errors.form}</AppText>
          ) : null}
          {resendSuccessMessage ? (
            <AppText accessibilityRole="alert" selectable variant="small" color={theme.colors.success}>{resendSuccessMessage}</AppText>
          ) : null}

          <AppTextInput
            label="6-digit OTP"
            accessibilityLabel="OTP code"
            autoCapitalize="none"
            autoCorrect={false}
            editable={!isVerifying && !isResending}
            errorText={errors.otp}
            keyboardType="number-pad"
            maxLength={otpLength}
            onChangeText={updateOtp}
            onSubmitEditing={verify}
            placeholder="123456"
            returnKeyType="done"
            textContentType="oneTimeCode"
            value={otp}
          />

          <AppButton label="Verify OTP" loading={isVerifying} disabled={isVerifying || isResending} onPress={verify} />
          <View style={{ gap: theme.spacing.xs }}>
            <AppButton label={resendLabel} variant="secondary" loading={isResending} disabled={isVerifying || isResending || remainingSeconds > 0} onPress={resend} accessibilityLabel="Resend OTP" accessibilityHint="Requests another password reset code after the cooldown ends." />
            {resendError ? (
              <AppText accessibilityRole="alert" selectable variant="small" color={theme.colors.danger}>{resendError}</AppText>
            ) : null}
          </View>
        </View>
      </AppCard>

      <AppButton label="Back to Forgot Password" variant="secondary" onPress={() => navigation.navigate("ForgotPassword", { role })} />
    </AuthScreenLayout>
  );
}
