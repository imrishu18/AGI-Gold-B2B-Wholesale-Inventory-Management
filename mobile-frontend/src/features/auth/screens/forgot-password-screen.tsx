import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useRef, useState } from "react";
import { View } from "react-native";
import { z } from "zod";

import type { AuthStackParamList } from "@/app/navigation";
import { useSession } from "@/app/session";
import { AppButton, AppCard, AppText, AppTextInput, AuthScreenLayout } from "@/shared/components";
import { useTheme } from "@/shared/theme";

import { sendForgotPasswordOtp, type ForgotPasswordRole } from "../api";
import { authErrorMessage, authFieldErrors, isNormalizedError } from "../errors/auth-error-handling";

type Props = NativeStackScreenProps<AuthStackParamList, "ForgotPassword">;

type FormErrors = {
  email?: string;
  form?: string;
};

const emailSchema = z.string().trim().toLowerCase().email();
const safeSuccessMessage = "If an eligible account matches these details, password reset instructions will be sent.";

const roleLoginRoute: Record<ForgotPasswordRole, "CustomerLogin" | "SalespersonLogin"> = {
  customer: "CustomerLogin",
  salesperson: "SalespersonLogin",
};

const roleLabel: Record<ForgotPasswordRole, string> = {
  customer: "Customer",
  salesperson: "Salesperson",
};

function roleFromParams(route: Props["route"]): ForgotPasswordRole {
  return route.params?.role === "salesperson" ? "salesperson" : "customer";
}

function validateEmail(email: string): FormErrors {
  if (!email.trim()) return { email: "Email is required." };
  if (!emailSchema.safeParse(email).success) return { email: "Enter a valid email address." };
  return {};
}

export function ForgotPasswordScreen({ navigation, route }: Props) {
  const theme = useTheme();
  const session = useSession();
  const role = roleFromParams(route);
  const [email, setEmail] = useState("");
  const emailRef = useRef("");
  const [errors, setErrors] = useState<FormErrors>({});
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const submit = async () => {
    if (submittingRef.current) return;

    const nextErrors = validateEmail(emailRef.current);
    setErrors(nextErrors);
    setSuccessMessage(null);
    if (nextErrors.email) return;

    const normalizedEmail = emailRef.current.trim().toLowerCase();
    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      await sendForgotPasswordOtp(session.apiClient, { email: normalizedEmail, role });
      setSuccessMessage(safeSuccessMessage);
      navigation.navigate("OtpVerification", { role, email: normalizedEmail });
    } catch (error: unknown) {
      if (isNormalizedError(error)) {
        const message = error.kind === "not_found" ? safeSuccessMessage : authErrorMessage(error, "forgotPassword");
        if (error.kind === "not_found") {
          setSuccessMessage(message);
          navigation.navigate("OtpVerification", { role, email: normalizedEmail });
        } else {
          setErrors({ ...authFieldErrors(error, ["email"] as const), form: message });
        }
      } else {
        setErrors({ form: "We could not send a password reset code. Please try again." });
      }
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const updateEmail = (value: string) => {
    emailRef.current = value;
    setEmail(value);
    if (errors.email || errors.form || successMessage) {
      setErrors((current) => ({ ...current, email: undefined, form: undefined }));
      setSuccessMessage(null);
    }
  };

  return (
    <AuthScreenLayout compact testID="forgot-password-scroll">
      <View style={{ gap: theme.spacing.sm }}>
        <AppText accessibilityRole="header" variant="display">Forgot Password</AppText>
        <AppText variant="body" color={theme.colors.textSecondary}>
          Enter the email for your {roleLabel[role].toLowerCase()} account. We will send a password reset OTP if the account is eligible.
        </AppText>
      </View>

      <AppCard>
        <View style={{ gap: theme.spacing.lg }}>
          {errors.form ? (
            <AppText accessibilityRole="alert" selectable variant="small" color={theme.colors.danger}>
              {errors.form}
            </AppText>
          ) : null}
          {successMessage ? (
            <AppText accessibilityRole="alert" selectable variant="small" color={theme.colors.success}>
              {successMessage}
            </AppText>
          ) : null}

          <AppTextInput
            label={`${roleLabel[role]} email`}
            accessibilityLabel={`${roleLabel[role]} email`}
            autoCapitalize="none"
            autoComplete="email"
            autoCorrect={false}
            editable={!isSubmitting}
            errorText={errors.email}
            keyboardType="email-address"
            onChangeText={updateEmail}
            onSubmitEditing={submit}
            placeholder={role === "customer" ? "customer@example.com" : "sales@example.com"}
            returnKeyType="send"
            textContentType="emailAddress"
            value={email}
          />

          <AppText variant="small" color={theme.colors.textSecondary}>
            For your security, this screen never shows whether an account exists.
          </AppText>

          <AppButton label="Send OTP" loading={isSubmitting} disabled={isSubmitting} onPress={submit} />
        </View>
      </AppCard>

      <AppButton label={`Back to ${roleLabel[role]} Login`} variant="secondary" onPress={() => navigation.navigate(roleLoginRoute[role])} />
    </AuthScreenLayout>
  );
}
