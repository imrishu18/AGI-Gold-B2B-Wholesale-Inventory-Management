import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useRef, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { z } from "zod";

import type { AuthStackParamList } from "@/app/navigation";
import { useSession } from "@/app/session";
import { AppButton, AppCard, AppText, AppTextInput, AuthBrandLogo, AuthScreenLayout } from "@/shared/components";
import { useTheme } from "@/shared/theme";

import { loginSalesperson } from "../api";
import { authErrorMessage, authFieldErrors, classifyAuthError, isNormalizedError } from "../errors/auth-error-handling";

type Props = NativeStackScreenProps<AuthStackParamList, "SalespersonLogin">;

type FormErrors = {
  identifier?: string;
  password?: string;
  form?: string;
};

const emailSchema = z.string().trim().toLowerCase().email();
const phoneSchema = z.string().trim().min(7).max(20);
const passwordSchema = z.string().min(8).max(128);

function validateSalespersonLogin(identifier: string, password: string): FormErrors {
  const errors: FormErrors = {};
  const trimmedIdentifier = identifier.trim();

  if (!trimmedIdentifier) {
    errors.identifier = "Email or phone is required.";
  } else if (trimmedIdentifier.includes("@")) {
    if (!emailSchema.safeParse(trimmedIdentifier).success) errors.identifier = "Enter a valid email address.";
  } else if (!phoneSchema.safeParse(trimmedIdentifier).success) {
    errors.identifier = "Phone must be 7 to 20 characters.";
  }

  if (!passwordSchema.safeParse(password).success) {
    errors.password = "Password must be 8 to 128 characters.";
  }

  return errors;
}

function toSalespersonLoginInput(identifier: string, password: string) {
  const trimmedIdentifier = identifier.trim();
  return {
    ...(trimmedIdentifier.includes("@") ? { email: trimmedIdentifier.toLowerCase() } : { phone: trimmedIdentifier }),
    password,
  };
}

export function SalespersonLoginScreen({ navigation }: Props) {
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
    const nextErrors = validateSalespersonLogin(currentIdentifier, currentPassword);
    setErrors(nextErrors);
    if (nextErrors.identifier || nextErrors.password) return;

    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      const restored = await loginSalesperson(session.apiClient, toSalespersonLoginInput(currentIdentifier, currentPassword));
      await session.establishSession(restored);
      navigation.reset({ index: 0, routes: [{ name: "RoleSelection" }] });
    } catch (error: unknown) {
      if (isNormalizedError(error) && classifyAuthError(error, "salespersonLogin") === "SALESPERSON_PENDING_INFORMATION") {
        await session.enterSalespersonPending("Salesperson account is pending approval.");
      } else if (isNormalizedError(error) && classifyAuthError(error, "salespersonLogin") === "SALESPERSON_BLOCKED") {
        await session.enterSalespersonBlocked("Salesperson account is blocked or inactive.");
      } else if (isNormalizedError(error)) {
        setErrors({ ...authFieldErrors(error, ["identifier", "password"] as const, { email: "identifier", phone: "identifier", loginId: "identifier" }), form: authErrorMessage(error, "salespersonLogin") });
      } else {
        setErrors({ form: "We could not sign you in. Please try again." });
      }
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <AuthScreenLayout compact testID="salesperson-login-scroll">
      <AuthBrandLogo variant="compact" />
      <View style={{ gap: theme.spacing.sm }}>
        <AppText variant="display">Salesperson login</AppText>
        <AppText variant="body" color={theme.colors.textSecondary}>
          Salesperson access works only after admin approval.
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
            {errors.password ? <AppText accessibilityRole="alert" variant="small" color={theme.colors.danger}>{errors.password}</AppText> : null}
          </View>

          <AppButton label="Log in" loading={isSubmitting} disabled={isSubmitting} onPress={submit} />
        </View>
      </AppCard>

      <View style={{ gap: theme.spacing.sm }}>
        <AppButton label="Create salesperson account" variant="ghost" onPress={() => navigation.navigate("SalespersonSignup")} />
        <AppButton label="Forgot password?" variant="ghost" onPress={() => navigation.navigate("ForgotPassword", { role: "salesperson" })} />
        <AppButton label="Back to role selection" variant="secondary" onPress={() => navigation.navigate("RoleSelection")} />
      </View>
    </AuthScreenLayout>
  );
}
