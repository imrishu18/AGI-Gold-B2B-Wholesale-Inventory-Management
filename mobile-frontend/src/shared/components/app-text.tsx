import { PropsWithChildren } from "react";
import { Text, TextProps, TextStyle } from "react-native";

import { TextVariant, useTheme } from "../theme";

type AppTextProps = PropsWithChildren<
  TextProps & {
    variant?: TextVariant;
    color?: string;
    align?: TextStyle["textAlign"];
  }
>;

export function AppText({
  variant = "body",
  color,
  align,
  style,
  children,
  selectable,
  ...rest
}: AppTextProps) {
  const theme = useTheme();
  const textStyle = theme.typography[variant];

  return (
    <Text
      allowFontScaling
      selectable={selectable}
      style={[
        textStyle,
        { color: color ?? theme.colors.textPrimary, textAlign: align },
        style,
      ]}
      {...rest}
    >
      {children}
    </Text>
  );
}