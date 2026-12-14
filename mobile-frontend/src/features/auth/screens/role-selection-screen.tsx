import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Pressable, View } from "react-native";

import { AppButton, AppCard, AppScreen, AppText, AuthBrandLogo } from "@/shared/components";
import { useTheme } from "@/shared/theme";
import type { AuthStackParamList } from "@/app/navigation";

type Props = NativeStackScreenProps<AuthStackParamList, "RoleSelection">;

function RoleCard({
  title,
  message,
  onPress,
}: {
  title: string;
  message: string;
  onPress: () => void;
}) {
  const theme = useTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={message}
      onPress={onPress}
      style={({ pressed }) => [{ opacity: pressed ? 0.86 : 1 }]}
    >
      <AppCard>
        <View style={{ gap: theme.spacing.sm }}>
          <AppText variant="h3">{title}</AppText>
          <AppText variant="body" color={theme.colors.textSecondary}>
            {message}
          </AppText>
        </View>
      </AppCard>
    </Pressable>
  );
}

export function RoleSelectionScreen({ navigation }: Props) {
  const theme = useTheme();

  return (
    <AppScreen scroll contentContainerStyle={{ justifyContent: "flex-start", maxWidth: theme.layout.maxContentWidth, width: "100%", alignSelf: "center", paddingTop: theme.spacing.md }} testID="role-selection-scroll">
      <View style={{ alignItems: "center", gap: theme.spacing.lg }}>
        <AuthBrandLogo variant="roleSelection" />
        <View style={{ gap: theme.spacing.sm }}>
          <AppText variant="display" align="center">Welcome to AGI GOLD</AppText>
          <AppText variant="body" color={theme.colors.textSecondary} align="center">
            Choose how you want to continue.
          </AppText>
        </View>
      </View>

      <View style={{ gap: theme.spacing.md }}>
        <RoleCard
          title="Customer"
          message="Browse products, manage your cart and place orders."
          onPress={() => navigation.navigate("CustomerLogin")}
        />
        <RoleCard
          title="Salesperson"
          message="Manage customers and place orders after admin approval."
          onPress={() => navigation.navigate("SalespersonLogin")}
        />
      </View>

      <AppButton label="Continue as customer" onPress={() => navigation.navigate("CustomerLogin")} />
    </AppScreen>
  );
}
