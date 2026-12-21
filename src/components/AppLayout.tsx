import type { ReactNode } from "react";
import { SettingsDialog } from "./SettingsDialog";

interface Props {
  selectionPanel: ReactNode;
  controlsPanel: ReactNode;
  loopsPanel: ReactNode;
  textDisplay: ReactNode;
}

export function AppLayout({ selectionPanel, controlsPanel, loopsPanel, textDisplay }: Props) {
  return (
    <div className="min-h-screen bg-stone-50 dark:bg-stone-950 text-stone-900 dark:text-stone-100 transition-colors">
      {/* Header */}
      <header className="bg-white/95 dark:bg-stone-900/95 backdrop-blur-xs border-b border-stone-200/80 dark:border-stone-800 shadow-sm sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-emerald-600 dark:bg-emerald-500 flex items-center justify-center text-white text-lg font-bold shadow-xs">
            ق
          </div>
          <div>
            <h1 className="text-lg font-bold text-stone-800 dark:text-stone-100 leading-none">
              Quran Loop Memorizer
            </h1>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
              Select · Loop · Memorize
            </p>
          </div>
          <div className="ml-auto">
            <SettingsDialog />
          </div>
        </div>
      </header>

      {/* Main 3-column grid */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Left: Selection */}
        <section className="bg-white dark:bg-stone-900 rounded-2xl shadow-sm border border-stone-200/70 dark:border-stone-800 p-5 flex flex-col gap-5">
          {selectionPanel}
        </section>

        {/* Center: Controls */}
        <section className="bg-white dark:bg-stone-900 rounded-2xl shadow-sm border border-stone-200/70 dark:border-stone-800 p-5 flex flex-col gap-5">
          {controlsPanel}
        </section>

        {/* Right: Saved loops */}
        <section className="bg-white dark:bg-stone-900 rounded-2xl shadow-sm border border-stone-200/70 dark:border-stone-800 p-5">
          {loopsPanel}
        </section>

        {/* Full-width text display */}
        <section className="lg:col-span-3">
          {textDisplay}
        </section>
      </main>
    </div>
  );
}
