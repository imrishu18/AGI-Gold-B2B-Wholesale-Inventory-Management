import { TextInput, TextInputProps, View } from "react-native";

import { useTheme } from "../theme";
import { AppText } from "./app-text";

type AppTextInputProps = TextInputProps & {
  label: string;
  helperText?: string;
  errorText?: string;
};

export function AppTextInput({
  label,
  helperText,
  errorText,
  editable = true,
  style,
  accessibilityLabel,
  ...rest
}: AppTextInputProps) {
  const theme = useTheme();
  const hasError = Boolean(errorText);

  return (
    <View style={{ gap: theme.spacing.xs }}>
      <AppText variant="caption" color={theme.colors.textSecondary}>
        {label}
      </AppText>
      <TextInput
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityHint={helperText}
        allowFontScaling
        accessibilityState={{ disabled: !editable }}
        editable={editable}
        placeholderTextColor={theme.colors.textTertiary}
        style={[
          {
            backgroundColor: editable ? theme.colors.surface : theme.colors.surfaceMuted,
            borderColor: hasError ? theme.colors.danger : theme.colors.borderStrong,
            borderRadius: theme.radius.md,
            borderWidth: theme.borders.hairline,
            color: theme.colors.textPrimary,
            fontSize: theme.typography.body.fontSize,
            lineHeight: theme.typography.body.lineHeight,
            minHeight: theme.componentSizes.inputMinHeight,
            paddingHorizontal: theme.spacing.lg,
          },
          style,
        ]}
        {...rest}
      />
      {hasError ? (
        <AppText accessibilityRole="alert" variant="small" color={theme.colors.danger}>
          {errorText}
        </AppText>
      ) : helperText ? (
        <AppText variant="small" color={theme.colors.textTertiary}>
          {helperText}
        </AppText>
      ) : null}
    </View>
  );
}