import { Monitor, Moon, Palette, Settings, Sun, Type } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "./ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import { useUiSettings } from "../contexts/UiSettingsContext";
import type { ArabicFontSize, ThemePreference } from "../types/settings";

const NAV_ITEMS = [
  { value: "appearance", label: "Appearance", icon: Palette },
  { value: "translation", label: "Translation", icon: Type },
];

const THEME_OPTIONS: {
  value: ThemePreference;
  label: string;
  description: string;
  icon: typeof Sun;
}[] = [
  {
    value: "system",
    label: "System",
    description: "Follow your device color scheme",
    icon: Monitor,
  },
  {
    value: "light",
    label: "Light",
    description: "Always use the light theme",
    icon: Sun,
  },
  {
    value: "dark",
    label: "Dark",
    description: "Always use the dark theme",
    icon: Moon,
  },
];

export function SettingsDialog() {
  const {
    arabicFontSize,
    setArabicFontSize,
    theme,
    systemTheme,
    setTheme,
  } = useUiSettings();

  return (
    <Dialog>
      <DialogTrigger
        className="p-2 rounded-lg text-stone-500 hover:text-stone-700 hover:bg-stone-100 dark:text-stone-400 dark:hover:text-stone-100 dark:hover:bg-stone-800 transition-colors"
        aria-label="Open settings"
      >
        <Settings size={20} />
        <span className="sr-only">Open settings</span>
      </DialogTrigger>

      <DialogContent
        showCloseButton
        className="p-0 gap-0 w-[calc(100%-2rem)] sm:max-w-2xl overflow-hidden bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800"
      >
        {/* Visually hidden title for screen readers */}
        <DialogTitle className="sr-only">Settings</DialogTitle>

        <Tabs
          defaultValue="appearance"
          orientation="vertical"
          className="h-[460px] flex-col sm:flex-row"
        >
          {/* Sidebar nav */}
          <div className="flex sm:flex-col sm:w-52 shrink-0 border-b sm:border-b-0 sm:border-r border-stone-200/80 dark:border-stone-800 bg-stone-50 dark:bg-stone-950/60 p-3 gap-1">
            <p className="hidden sm:block px-3 pt-2 pb-3 text-xs font-semibold text-stone-500 dark:text-stone-400 uppercase tracking-wider">
              Settings
            </p>
            <TabsList
              variant="line"
              className="flex-row sm:flex-col items-stretch h-auto w-full gap-1 sm:gap-0.5 bg-transparent p-0"
            >
              {NAV_ITEMS.map(({ value, label, icon: Icon }) => (
                <TabsTrigger
                  key={value}
                  value={value}
                  className="justify-start gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-stone-600 dark:text-stone-400 data-active:bg-white dark:data-active:bg-stone-800 data-active:text-emerald-700 dark:data-active:text-emerald-400 data-active:shadow-sm hover:bg-white/70 dark:hover:bg-stone-800/60"
                >
                  <Icon size={15} className="shrink-0" />
                  {label}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>

          {/* Content area */}
          <div className="flex-1 overflow-y-auto">
            <TabsContent
              value="appearance"
              className="m-0 p-6 flex flex-col gap-6 h-full"
            >
              <div>
                <h2 className="text-base font-semibold text-stone-800 dark:text-stone-100">
                  Appearance
                </h2>
                <p className="text-sm text-stone-500 dark:text-stone-400 mt-0.5">
                  Choose how Quran Loop Memorizer looks on this device.
                </p>
              </div>

              <hr className="border-stone-200/70 dark:border-stone-800" />

              <div className="flex flex-col gap-3">
                <div className="flex flex-col gap-0.5">
                  <span className="text-sm font-medium text-stone-700 dark:text-stone-200">
                    Theme
                  </span>
                  <span className="text-xs text-stone-500 dark:text-stone-400">
                    Switch between light, dark, or match your system preference.
                  </span>
                </div>

                <div
                  role="radiogroup"
                  aria-label="Theme preference"
                  className="grid grid-cols-1 gap-2"
                  onKeyDown={(e) => {
                    const keys = ["ArrowDown", "ArrowRight", "ArrowUp", "ArrowLeft"];
                    if (!keys.includes(e.key)) return;
                    e.preventDefault();
                    const dir = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : -1;
                    const i = THEME_OPTIONS.findIndex((o) => o.value === theme);
                    const next =
                      THEME_OPTIONS[(i + dir + THEME_OPTIONS.length) % THEME_OPTIONS.length];
                    setTheme(next.value);
                    e.currentTarget
                      .querySelector<HTMLButtonElement>(`[data-theme-option="${next.value}"]`)
                      ?.focus();
                  }}
                >
                  {THEME_OPTIONS.map(({ value, label, description, icon: Icon }) => {
                    const selected = theme === value;
                    const displayLabel =
                      value === "system"
                        ? `${label} (Currently ${systemTheme})`
                        : label;
                    return (
                      <button
                        key={value}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        tabIndex={selected ? 0 : -1}
                        data-theme-option={value}
                        onClick={() => setTheme(value)}
                        className={`flex items-center gap-3 w-full text-left px-3.5 py-2.5 rounded-xl border transition-colors ${
                          selected
                            ? "border-emerald-600 bg-emerald-50 text-emerald-900 dark:border-emerald-500 dark:bg-emerald-950/60 dark:text-emerald-100"
                            : "border-stone-200 bg-white text-stone-700 hover:bg-stone-50 dark:border-stone-700 dark:bg-stone-800/50 dark:text-stone-200 dark:hover:bg-stone-800"
                        }`}
                      >
                        <Icon
                          size={18}
                          className={
                            selected
                              ? "text-emerald-700 dark:text-emerald-400 shrink-0"
                              : "text-stone-500 dark:text-stone-400 shrink-0"
                          }
                        />
                        <div className="flex flex-col min-w-0">
                          <span className="text-sm font-medium">
                            {displayLabel}
                          </span>
                          <span className="text-xs text-stone-500 dark:text-stone-400">
                            {description}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </TabsContent>

            <TabsContent
              value="translation"
              className="m-0 p-6 flex flex-col gap-6 h-full"
            >
              <div>
                <h2 className="text-base font-semibold text-stone-800 dark:text-stone-100">
                  Translation
                </h2>
                <p className="text-sm text-stone-500 dark:text-stone-400 mt-0.5">
                  Adjust how the Quran text is displayed.
                </p>
              </div>

              <hr className="border-stone-200/70 dark:border-stone-800" />

              <div className="flex items-center justify-between gap-6">
                <div className="flex flex-col gap-0.5">
                  <span className="text-sm font-medium text-stone-700 dark:text-stone-200">
                    Arabic text size
                  </span>
                  <span className="text-xs text-stone-500 dark:text-stone-400">
                    Font size of the Arabic ayah text
                  </span>
                </div>
                <Select
                  value={arabicFontSize}
                  onValueChange={(v) => setArabicFontSize(v as ArabicFontSize)}
                >
                  <SelectTrigger className="w-32">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="small">Small</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="large">Large</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </TabsContent>
          </div>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
