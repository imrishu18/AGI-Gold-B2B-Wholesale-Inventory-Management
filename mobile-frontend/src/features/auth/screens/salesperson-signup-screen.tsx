import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useRef, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { z } from "zod";

import type { AuthStackParamList } from "@/app/navigation";
import { useSession } from "@/app/session";
import { AppButton, AppCard, AppScreen, AppText, AppTextInput, AuthBrandLogo } from "@/shared/components";
import { useTheme } from "@/shared/theme";

import { signupSalesperson } from "../api";
import { authErrorMessage, authFieldErrors, isNormalizedError } from "../errors/auth-error-handling";

type Props = NativeStackScreenProps<AuthStackParamList, "SalespersonSignup">;

type FormErrors = {
  name?: string;
  phone?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
  form?: string;
};

type FormValues = {
  name: string;
  phone: string;
  email: string;
  password: string;
  confirmPassword: string;
};

const nameSchema = z.string().trim().min(2).max(100);
const phoneSchema = z.string().trim().min(7).max(20);
const emailSchema = z.string().trim().toLowerCase().email();
const passwordSchema = z.string().min(8).max(128);

const emptyValues: FormValues = {
  name: "",
  phone: "",
  email: "",
  password: "",
  confirmPassword: "",
};

function validateSalespersonSignup(values: FormValues): FormErrors {
  const errors: FormErrors = {};

  if (!nameSchema.safeParse(values.name).success) errors.name = "Name must be 2 to 100 characters.";
  if (!phoneSchema.safeParse(values.phone).success) errors.phone = "Phone must be 7 to 20 characters.";
  if (!emailSchema.safeParse(values.email).success) errors.email = "Enter a valid email address.";
  if (!passwordSchema.safeParse(values.password).success) errors.password = "Password must be 8 to 128 characters.";
  if (!values.confirmPassword) {
    errors.confirmPassword = "Confirm password is required.";
  } else if (values.confirmPassword !== values.password) {
    errors.confirmPassword = "Passwords must match.";
  }

  return errors;
}

function toSignupInput(values: FormValues) {
  return {
    name: values.name.trim(),
    phone: values.phone.trim(),
    email: values.email.trim().toLowerCase(),
    password: values.password,
  };
}

export function SalespersonSignupScreen({ navigation }: Props) {
  const theme = useTheme();
  const session = useSession();
  const [values, setValues] = useState<FormValues>(emptyValues);
  const valuesRef = useRef<FormValues>(emptyValues);
  const [errors, setErrors] = useState<FormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [confirmPasswordVisible, setConfirmPasswordVisible] = useState(false);
  const submittingRef = useRef(false);
  const passwordRef = useRef<TextInput>(null);
  const confirmPasswordRef = useRef<TextInput>(null);

  const updateValue = (field: keyof FormValues, value: string) => {
    const nextValues = { ...valuesRef.current, [field]: value };
    valuesRef.current = nextValues;
    setValues(nextValues);
    if (errors[field] || errors.form) setErrors((current) => ({ ...current, [field]: undefined, form: undefined }));
  };

  const submit = async () => {
    if (submittingRef.current) return;

    const currentValues = valuesRef.current;
    const nextErrors = validateSalespersonSignup(currentValues);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      await signupSalesperson(session.apiClient, toSignupInput(currentValues));
      await session.enterSalespersonPending("Your salesperson account request has been submitted. You can login after admin approval.");
    } catch (error: unknown) {
      if (isNormalizedError(error)) {
        setErrors({ ...authFieldErrors(error, ["name", "phone", "email", "password"] as const), form: authErrorMessage(error, "salespersonSignup") });
      } else {
        setErrors({ form: "We could not create your account. Please try again." });
      }
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const passwordInputStyle = {
    backgroundColor: isSubmitting ? theme.colors.surfaceMuted : theme.colors.surface,
    borderColor: errors.password ? theme.colors.danger : theme.colors.borderStrong,
    borderRadius: theme.radius.md,
    borderWidth: theme.borders.hairline,
    color: theme.colors.textPrimary,
    flex: 1,
    fontSize: theme.typography.body.fontSize,
    minHeight: theme.componentSizes.inputMinHeight,
    paddingHorizontal: theme.spacing.lg,
  };

  const passwordToggleStyle = ({ pressed }: { pressed: boolean }) => ({
    alignItems: "center" as const,
    borderColor: theme.colors.borderStrong,
    borderRadius: theme.radius.md,
    borderWidth: theme.borders.hairline,
    justifyContent: "center" as const,
    minHeight: theme.componentSizes.inputMinHeight,
    opacity: pressed ? 0.82 : 1,
    paddingHorizontal: theme.spacing.md,
  });

  return (
    <AppScreen scroll keyboardAware contentContainerStyle={{ maxWidth: theme.layout.maxContentWidth, width: "100%", alignSelf: "center" }}>
      <AuthBrandLogo variant="compact" />
      <View style={{ gap: theme.spacing.xs }}>
        <AppText variant="display">Create salesperson account</AppText>
        <AppText variant="body" color={theme.colors.textSecondary}>
          Salesperson access works only after admin approval.
        </AppText>
      </View>

      <View style={{ gap: theme.spacing.xl }}>
        <AppCard style={{ gap: theme.spacing.md }}>
          <AppText variant="bodyStrong">Personal information</AppText>
          {errors.form ? (
            <AppText accessibilityRole="alert" selectable variant="small" color={theme.colors.danger}>
              {errors.form}
            </AppText>
          ) : null}

          <AppTextInput
            label="Name"
            accessibilityLabel="Name"
            autoCapitalize="words"
            autoComplete="name"
            editable={!isSubmitting}
            errorText={errors.name}
            onChangeText={(value) => updateValue("name", value)}
            placeholder="Rakesh Sharma"
            returnKeyType="next"
            textContentType="name"
            value={values.name}
          />
          <AppTextInput
            label="Phone"
            accessibilityLabel="Phone"
            autoComplete="tel"
            editable={!isSubmitting}
            errorText={errors.phone}
            keyboardType="phone-pad"
            onChangeText={(value) => updateValue("phone", value)}
            placeholder="9876543210"
            returnKeyType="next"
            textContentType="telephoneNumber"
            value={values.phone}
          />
          <AppTextInput
            label="Email"
            accessibilityLabel="Email"
            autoCapitalize="none"
            autoComplete="email"
            autoCorrect={false}
            editable={!isSubmitting}
            errorText={errors.email}
            keyboardType="email-address"
            onChangeText={(value) => updateValue("email", value)}
            placeholder="sales@example.com"
            returnKeyType="next"
            textContentType="emailAddress"
            value={values.email}
          />
        </AppCard>

        <AppCard style={{ gap: theme.spacing.md }}>
          <AppText variant="bodyStrong">Account security</AppText>
          <View style={{ gap: theme.spacing.xs }}>
            <AppText variant="caption" color={theme.colors.textSecondary}>Password</AppText>
            <View style={{ flexDirection: "row", gap: theme.spacing.sm }}>
              <TextInput
                ref={passwordRef}
                accessibilityLabel="Password"
                accessibilityState={{ disabled: isSubmitting }}
                autoCapitalize="none"
                autoComplete="new-password"
                autoCorrect={false}
                editable={!isSubmitting}
                onChangeText={(value) => updateValue("password", value)}
                onSubmitEditing={() => confirmPasswordRef.current?.focus()}
                placeholder="Enter password"
                placeholderTextColor={theme.colors.textTertiary}
                returnKeyType="next"
                secureTextEntry={!passwordVisible}
                style={passwordInputStyle}
                textContentType="newPassword"
                value={values.password}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={passwordVisible ? "Hide password" : "Show password"}
                onPress={() => setPasswordVisible((visible) => !visible)}
                style={passwordToggleStyle}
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
                ref={confirmPasswordRef}
                accessibilityLabel="Confirm Password"
                accessibilityState={{ disabled: isSubmitting }}
                autoCapitalize="none"
                autoComplete="new-password"
                autoCorrect={false}
                editable={!isSubmitting}
                onChangeText={(value) => updateValue("confirmPassword", value)}
                onSubmitEditing={submit}
                placeholder="Confirm password"
                placeholderTextColor={theme.colors.textTertiary}
                returnKeyType="done"
                secureTextEntry={!confirmPasswordVisible}
                style={[passwordInputStyle, { borderColor: errors.confirmPassword ? theme.colors.danger : theme.colors.borderStrong }]}
                textContentType="newPassword"
                value={values.confirmPassword}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={confirmPasswordVisible ? "Hide confirm password" : "Show confirm password"}
                onPress={() => setConfirmPasswordVisible((visible) => !visible)}
                style={passwordToggleStyle}
              >
                <AppText variant="button" color={theme.colors.primaryDark}>{confirmPasswordVisible ? "Hide" : "Show"}</AppText>
              </Pressable>
            </View>
            {errors.confirmPassword ? <AppText accessibilityRole="alert" variant="small" color={theme.colors.danger}>{errors.confirmPassword}</AppText> : null}
          </View>

          <AppText variant="small" color={theme.colors.textSecondary}>
            Your account request will be reviewed by an admin before login access is enabled.
          </AppText>

          <AppButton label="Create Account" loading={isSubmitting} disabled={isSubmitting} onPress={submit} />
        </AppCard>
      </View>

      <View style={{ gap: theme.spacing.sm }}>
        <View style={{ alignItems: "center", gap: theme.spacing.xs }}>
          <AppText variant="small" color={theme.colors.textSecondary}>Already registered?</AppText>
          <AppButton label="Sign in" variant="ghost" onPress={() => navigation.navigate("SalespersonLogin")} />
        </View>
        <AppButton label="Back to role selection" variant="secondary" onPress={() => navigation.navigate("RoleSelection")} />
      </View>
    </AppScreen>
  );
}
