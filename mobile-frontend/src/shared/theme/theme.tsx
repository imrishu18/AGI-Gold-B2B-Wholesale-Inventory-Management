import { createContext, PropsWithChildren, useContext } from "react";
import { useWindowDimensions } from "react-native";

export const colors = {
  primary: "#F97316",
  primaryDark: "#C2410C",
  primaryLight: "#FFEDD5",
  accent: "#0F766E",
  accentLight: "#CCFBF1",
  background: "#F8FAFC",
  surface: "#FFFFFF",
  surfaceMuted: "#F1F5F9",
  textPrimary: "#0F172A",
  textSecondary: "#475569",
  textTertiary: "#64748B",
  textInverse: "#FFFFFF",
  border: "#E2E8F0",
  borderStrong: "#CBD5E1",
  success: "#16A34A",
  successBg: "#DCFCE7",
  warning: "#D97706",
  warningBg: "#FEF3C7",
  danger: "#DC2626",
  dangerBg: "#FEE2E2",
  info: "#2563EB",
  infoBg: "#DBEAFE",
  disabled: "#CBD5E1",
  disabledText: "#94A3B8",
  shadow: "#0F172A",
} as const;

export const typography = {
  display: { fontSize: 28, lineHeight: 34, fontWeight: "700" },
  h1: { fontSize: 24, lineHeight: 30, fontWeight: "700" },
  h2: { fontSize: 20, lineHeight: 26, fontWeight: "700" },
  h3: { fontSize: 18, lineHeight: 24, fontWeight: "600" },
  body: { fontSize: 15, lineHeight: 22, fontWeight: "400" },
  bodyStrong: { fontSize: 15, lineHeight: 22, fontWeight: "600" },
  small: { fontSize: 13, lineHeight: 18, fontWeight: "400" },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: "500" },
  button: { fontSize: 15, lineHeight: 20, fontWeight: "700" },
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  huge: 40,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  full: 999,
} as const;

export const borders = {
  hairline: 1,
  strong: 2,
} as const;

export const shadows = {
  card: {
    shadowColor: colors.shadow,
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  floating: {
    shadowColor: colors.shadow,
    shadowOpacity: 0.12,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
} as const;

export const iconSizes = {
  sm: 16,
  md: 20,
  lg: 24,
  xl: 32,
} as const;

export const touchTargets = {
  minimum: 44,
  control: 52,
  stepper: 40,
  tabHeight: 64,
} as const;

export const layout = {
  screenPaddingHorizontal: 16,
  cardPaddingCompact: 12,
  cardPadding: 16,
  gridGap: 12,
  inputHeight: 52,
  buttonHeight: 52,
  maxContentWidth: 430,
  referenceWidth: 390,
  minSupportedWidth: 360,
  maxSupportedWidth: 430,
} as const;

export const componentSizes = {
  buttonMinHeight: touchTargets.control,
  inputMinHeight: touchTargets.control,
  iconButton: touchTargets.minimum,
  bottomTabHeight: touchTargets.tabHeight,
  productImageAspectRatio: 1,
} as const;

export const statusColors = {
  success: { text: colors.success, background: colors.successBg },
  warning: { text: colors.warning, background: colors.warningBg },
  error: { text: colors.danger, background: colors.dangerBg },
  info: { text: colors.info, background: colors.infoBg },
  disabled: { text: colors.disabledText, background: colors.surfaceMuted },
  shipped: { text: colors.accent, background: colors.accentLight },
} as const;

export const breakpoints = {
  small: 360,
  standard: 390,
  large: 430,
} as const;

export const isCompactWidth = (width: number): boolean => width < breakpoints.standard;

export const theme = {
  colors,
  typography,
  spacing,
  radius,
  borders,
  shadows,
  iconSizes,
  touchTargets,
  layout,
  componentSizes,
  statusColors,
  breakpoints,
} as const;

export type AppTheme = typeof theme;
export type TextVariant = keyof typeof typography;

const ThemeContext = createContext<AppTheme>(theme);

export function ThemeProvider({ children }: PropsWithChildren) {
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export function useTheme(): AppTheme {
  return useContext(ThemeContext);
}

export function useResponsiveValue<T>(values: { small: T; standard: T; large?: T }): T {
  const { width } = useWindowDimensions();
  if (width >= breakpoints.large && values.large !== undefined) return values.large;
  if (width >= breakpoints.standard) return values.standard;
  return values.small;
}