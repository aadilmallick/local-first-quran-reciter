import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useLocalStorage } from "../hooks/useLocalStorage";
import { uiSettingsStorage } from "../utils/storage";
import type {
  ArabicFontSize,
  ResolvedTheme,
  ThemePreference,
  UiSettings,
} from "../types/settings";

const STORAGE_KEY = "quran_memorizer_ui_settings";
const DEFAULT: UiSettings = { arabicFontSize: "small", theme: "system" };

function getSystemTheme(): ResolvedTheme {
  if (typeof window === "undefined" || !window.matchMedia) return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function applyThemeToDocument(theme: ThemePreference, resolved: ResolvedTheme) {
  const metaContent = theme === "system" ? "light dark" : theme;
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.setAttribute("content", metaContent);
  }
  document.documentElement.classList.toggle("dark", resolved === "dark");

  const themeColorMeta = document.querySelector('meta[name="theme-color"]');
  if (themeColorMeta) {
    themeColorMeta.setAttribute(
      "content",
      resolved === "dark" ? "#0c0a09" : "#059669",
    );
  }
}

interface UiSettingsContextValue {
  arabicFontSize: ArabicFontSize;
  setArabicFontSize: (size: ArabicFontSize) => void;
  theme: ThemePreference;
  resolvedTheme: ResolvedTheme;
  systemTheme: ResolvedTheme;
  setTheme: (theme: ThemePreference) => void;
}

const UiSettingsContext = createContext<UiSettingsContextValue | null>(null);

export function UiSettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings, , setSettingsInMemory] = useLocalStorage(
    uiSettingsStorage,
    STORAGE_KEY,
    DEFAULT,
  );
  const [systemTheme, setSystemTheme] = useState<ResolvedTheme>(getSystemTheme);

  const theme: ThemePreference = settings.theme ?? "system";
  const resolvedTheme: ResolvedTheme =
    theme === "system" ? systemTheme : theme;

  // Listen for OS color-scheme changes; never clear an explicit user override.
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (e: MediaQueryListEvent) => {
      setSystemTheme(e.matches ? "dark" : "light");
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // Keep <meta name="color-scheme">, .dark class, and theme-color in sync.
  useEffect(() => {
    applyThemeToDocument(theme, resolvedTheme);
  }, [theme, resolvedTheme]);

  // Sync theme/settings changes across browser tabs.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY) return;
      try {
        const parsed = e.newValue ? (JSON.parse(e.newValue) as UiSettings) : DEFAULT;
        // State-only: the value is already persisted by the originating tab.
        setSettingsInMemory({
          arabicFontSize: parsed.arabicFontSize ?? DEFAULT.arabicFontSize,
          theme: parsed.theme ?? "system",
        });
      } catch {
        // Ignore malformed localStorage payloads
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [setSettingsInMemory]);

  const setArabicFontSize = useCallback(
    (size: ArabicFontSize) =>
      setSettings({ ...settings, arabicFontSize: size }),
    [settings, setSettings],
  );

  const setTheme = useCallback(
    (nextTheme: ThemePreference) =>
      setSettings({ ...settings, theme: nextTheme }),
    [settings, setSettings],
  );

  const value = useMemo<UiSettingsContextValue>(
    () => ({
      arabicFontSize: settings.arabicFontSize,
      setArabicFontSize,
      theme,
      resolvedTheme,
      systemTheme,
      setTheme,
    }),
    [settings.arabicFontSize, setArabicFontSize, theme, resolvedTheme, systemTheme, setTheme],
  );

  return (
    <UiSettingsContext.Provider value={value}>
      {children}
    </UiSettingsContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useUiSettings(): UiSettingsContextValue {
  const ctx = useContext(UiSettingsContext);
  if (!ctx) throw new Error("useUiSettings must be used inside UiSettingsProvider");
  return ctx;
}
