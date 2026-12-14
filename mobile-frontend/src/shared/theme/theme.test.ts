import { colors, layout, statusColors, theme, typography } from "./theme";

describe("theme tokens", () => {
  it("exports approved brand, typography, and touch tokens", () => {
    expect(colors.primary).toBe("#F97316");
    expect(colors.background).toBe("#F8FAFC");
    expect(typography.h1).toEqual({ fontSize: 24, lineHeight: 30, fontWeight: "700" });
    expect(layout.screenPaddingHorizontal).toBe(16);
    expect(theme.touchTargets.minimum).toBeGreaterThanOrEqual(44);
    expect(statusColors.error.text).toBe(colors.danger);
  });
});