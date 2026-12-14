import { Image, View } from "react-native";

import { useTheme } from "../theme";

const logoSource = require("../../../assets/branding/agi-gold.png");
const logoAspectRatio = 524 / 326;

type AuthBrandLogoVariant = "compact" | "standard" | "roleSelection";

const logoSizes: Record<AuthBrandLogoVariant, { width: `${number}%`; maxWidth: number }> = {
  compact: { width: "52%", maxWidth: 190 },
  standard: { width: "58%", maxWidth: 220 },
  roleSelection: { width: "62%", maxWidth: 220 },
};

export function AuthBrandLogo({ variant = "standard" }: { variant?: AuthBrandLogoVariant }) {
  const theme = useTheme();
  const size = logoSizes[variant];

  return (
    <View style={{ alignItems: "center", marginBottom: variant === "compact" ? theme.spacing.xs : theme.spacing.sm, width: "100%" }}>
      <Image
        accessibilityLabel="AGI GOLD"
        accessible
        resizeMode="contain"
        source={logoSource}
        style={{
          aspectRatio: logoAspectRatio,
          maxWidth: size.maxWidth,
          width: size.width,
        }}
        testID="auth-brand-logo"
      />
    </View>
  );
}
