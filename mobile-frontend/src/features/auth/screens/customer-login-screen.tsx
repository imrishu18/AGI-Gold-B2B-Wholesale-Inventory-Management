import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useRef, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { z } from "zod";

import type { AuthStackParamList } from "@/app/navigation";
import { useSession } from "@/app/session";
import { AppButton, AppCard, AppText, AppTextInput, AuthBrandLogo, AuthScreenLayout } from "@/shared/components";
import { useTheme } from "@/shared/theme";

import { loginCustomer } from "../api";
import { authErrorMessage, isNormalizedError } from "../errors/auth-error-handling";

type Props = NativeStackScreenProps<AuthStackParamList, "CustomerLogin">;

type FormErrors = {
  identifier?: string;
  password?: string;
  form?: string;
};

const emailSchema = z.string().trim().toLowerCase().email();
const phoneSchema = z.string().trim().min(7).max(20);
const passwordSchema = z.string().min(8).max(128);

function validateCustomerLogin(identifier: string, password: string): FormErrors {
  const errors: FormErrors = {};
  const trimmedIdentifier = identifier.trim();

  if (!trimmedIdentifier) {
    errors.identifier = "Email or phone is required.";
  } else if (trimmedIdentifier.includes("@")) {
    const result = emailSchema.safeParse(trimmedIdentifier);
    if (!result.success) errors.identifier = "Enter a valid email address.";
  } else {
    const result = phoneSchema.safeParse(trimmedIdentifier);
    if (!result.success) errors.identifier = "Phone must be 7 to 20 characters.";
  }

  const passwordResult = passwordSchema.safeParse(password);
  if (!passwordResult.success) {
    errors.password = "Password must be 8 to 128 characters.";
  }

  return errors;
}

function toCustomerLoginInput(identifier: string, password: string) {
  const trimmedIdentifier = identifier.trim();
  return {
    ...(trimmedIdentifier.includes("@") ? { email: trimmedIdentifier.toLowerCase() } : { phone: trimmedIdentifier }),
    password,
  };
}

export function CustomerLoginScreen({ navigation }: Props) {
  const theme = useTheme();
  const session = useSession();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const identifierValueRef = useRef("");
  const passwordValueRef = useRef("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const passwordRef = useRef<TextInput>(null);

  const submit = async () => {
    if (submittingRef.current) return;

    const currentIdentifier = identifierValueRef.current;
    const currentPassword = passwordValueRef.current;
    const nextErrors = validateCustomerLogin(currentIdentifier, currentPassword);
    setErrors(nextErrors);
    if (nextErrors.identifier || nextErrors.password) return;

    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      const restored = await loginCustomer(session.apiClient, toCustomerLoginInput(currentIdentifier, currentPassword));
      await session.establishSession(restored);
    } catch (error: unknown) {
      setErrors({
        form: isNormalizedError(error) ? authErrorMessage(error, "customerLogin") : "We could not sign you in. Please try again.",
      });
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <AuthScreenLayout compact testID="customer-login-scroll">
      <AuthBrandLogo variant="compact" />
      <View style={{ gap: theme.spacing.sm }}>
        <AppText variant="display">Customer login</AppText>
        <AppText variant="body" color={theme.colors.textSecondary}>
          Sign in with your registered email or phone number.
        </AppText>
      </View>

      <AppCard>
        <View style={{ gap: theme.spacing.lg }}>
          {errors.form ? (
            <AppText accessibilityRole="alert" selectable variant="small" color={theme.colors.danger}>
              {errors.form}
            </AppText>
          ) : null}

          <AppTextInput
            label="Email or phone"
            accessibilityLabel="Email or phone"
            autoCapitalize="none"
            autoComplete="email"
            autoCorrect={false}
            editable={!isSubmitting}
            errorText={errors.identifier}
            keyboardType="email-address"
            onChangeText={(value) => {
              identifierValueRef.current = value;
              setIdentifier(value);
              if (errors.identifier || errors.form) setErrors((current) => ({ ...current, identifier: undefined, form: undefined }));
            }}
            onSubmitEditing={() => passwordRef.current?.focus()}
            placeholder="name@example.com or phone"
            returnKeyType="next"
            textContentType="username"
            value={identifier}
          />

          <View style={{ gap: theme.spacing.xs }}>
            <AppText variant="caption" color={theme.colors.textSecondary}>Password</AppText>
            <View style={{ flexDirection: "row", gap: theme.spacing.sm }}>
              <TextInput
                ref={passwordRef}
                accessibilityLabel="Password"
                accessibilityState={{ disabled: isSubmitting }}
                autoCapitalize="none"
                autoComplete="password"
                autoCorrect={false}
                editable={!isSubmitting}
                onChangeText={(value) => {
                  passwordValueRef.current = value;
                  setPassword(value);
                  if (errors.password || errors.form) setErrors((current) => ({ ...current, password: undefined, form: undefined }));
                }}
                onSubmitEditing={submit}
                placeholder="Enter password"
                placeholderTextColor={theme.colors.textTertiary}
                returnKeyType="done"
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
                textContentType="password"
                value={password}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={passwordVisible ? "Hide password" : "Show password"}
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
            {errors.password ? (
              <AppText accessibilityRole="alert" variant="small" color={theme.colors.danger}>{errors.password}</AppText>
            ) : null}
          </View>

          <AppButton label="Log in" loading={isSubmitting} disabled={isSubmitting} onPress={submit} />
        </View>
      </AppCard>

      <View style={{ gap: theme.spacing.sm }}>
        <AppButton label="Create customer account" variant="ghost" onPress={() => navigation.navigate("CustomerSignup")} />
        <AppButton label="Forgot password?" variant="ghost" onPress={() => navigation.navigate("ForgotPassword", { role: "customer" })} />
        <AppButton label="Back to role selection" variant="secondary" onPress={() => navigation.navigate("RoleSelection")} />
      </View>
    </AuthScreenLayout>
  );
}
