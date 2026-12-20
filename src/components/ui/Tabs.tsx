"use client";

import { useCallback, useRef, type ReactNode } from "react";

export type TabDef = { id: string; label: string; panel: ReactNode };

/**
 * Accessible tab list (WAI-ARIA pattern): roving tabindex, Arrow/Home/End keys, and the
 * selected tab is reflected in the URL by the caller so a link opens the same section.
 */
export function Tabs({ tabs, value, onChange, label }: { tabs: TabDef[]; value: string; onChange: (id: string) => void; label: string }) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const activeIndex = Math.max(0, tabs.findIndex((t) => t.id === value));

  const focusTab = useCallback(
    (index: number) => {
      const next = tabs[(index + tabs.length) % tabs.length];
      onChange(next.id);
      refs.current[next.id]?.focus();
    },
    [tabs, onChange]
  );

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      focusTab(activeIndex + 1); // RTL: left moves forward
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      focusTab(activeIndex - 1);
    } else if (e.key === "Home") {
      e.preventDefault();
      focusTab(0);
    } else if (e.key === "End") {
      e.preventDefault();
      focusTab(tabs.length - 1);
    }
  };

  return (
    <div>
      <div className="no-scrollbar -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <div role="tablist" aria-label={label} onKeyDown={onKeyDown} className="flex w-max min-w-full gap-1 rounded-xl border border-subtle bg-navy-900/60 p-1">
          {tabs.map((t) => {
            const selected = t.id === value;
            return (
              <button
                key={t.id}
                ref={(el) => { refs.current[t.id] = el; }}
                role="tab"
                id={`tab-${t.id}`}
                aria-selected={selected}
                aria-controls={`panel-${t.id}`}
                tabIndex={selected ? 0 : -1}
                onClick={() => onChange(t.id)}
                className={`min-h-[40px] whitespace-nowrap rounded-lg px-3.5 text-[13px] font-medium transition-colors ${
                  selected ? "bg-teal-500/15 text-teal-200" : "text-ink-muted hover:bg-white/5 hover:text-ink"
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {tabs.map((t) =>
        t.id === value ? (
          <div key={t.id} role="tabpanel" id={`panel-${t.id}`} aria-labelledby={`tab-${t.id}`} tabIndex={0} className="mt-4 animate-fade-in focus:outline-none">
            {t.panel}
          </div>
        ) : null
      )}
    </div>
  );
}
