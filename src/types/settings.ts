export type ArabicFontSize = "small" | "medium" | "large";
export type ThemePreference = "system" | "light" | "dark";
export type ResolvedTheme = "light" | "dark";

export type UiSettings = {
  arabicFontSize: ArabicFontSize;
  theme?: ThemePreference;
};
