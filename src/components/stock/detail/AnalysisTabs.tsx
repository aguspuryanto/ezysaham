"use client";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface AnalysisTab {
  key: string;
  label: string;
  content: ReactNode;
}

/**
 * Tab Analysis Center. Isi tiap tab dirender di server lalu dikirim sebagai props,
 * jadi berpindah tab tidak memicu request baru. Tab aktif ikut disimpan di hash URL
 * (#analisis-dividen) agar bisa dibagikan dan bertahan saat AutoRefresh.
 */
/** flush = tanpa kartu pembungkus (tab bar rata dengan konten halaman). */
export function AnalysisTabs({ tabs, flush = false }: { tabs: AnalysisTab[]; flush?: boolean }) {
  const [active, setActive] = useState(tabs[0]?.key);
  const id = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const rootRef = useRef<HTMLDivElement>(null);

  // Buka tab dari hash (#analisis-<key>) saat halaman dimuat & saat tautan di halaman diklik.
  useEffect(() => {
    const sync = (scroll: boolean) => {
      const fromHash = window.location.hash.replace("#analisis-", "");
      if (!tabs.some((t) => t.key === fromHash)) return;
      setActive(fromHash);
      if (scroll) rootRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    };
    sync(false);
    const onHash = () => sync(true);
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [tabs]);

  const select = (key: string) => {
    setActive(key);
    window.history.replaceState(null, "", `#analisis-${key}`);
  };

  const onKey = (e: KeyboardEvent, i: number) => {
    const dir = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!dir) return;
    e.preventDefault();
    const next = (i + dir + tabs.length) % tabs.length;
    select(tabs[next].key);
    refs.current[next]?.focus();
  };

  return (
    <div ref={rootRef} className="scroll-mt-20">
      <div className={cn("overflow-x-auto border-b scrollbar-none", !flush && "-mx-4 px-4 sm:-mx-5 sm:px-5")}>
        <div role="tablist" aria-label="Kategori analisis" className="flex w-max gap-1">
          {tabs.map((t, i) => {
            const selected = t.key === active;
            return (
              <button
                key={t.key}
                ref={(el) => {
                  refs.current[i] = el;
                }}
                id={`${id}-tab-${t.key}`}
                role="tab"
                type="button"
                aria-selected={selected}
                aria-controls={`${id}-panel-${t.key}`}
                tabIndex={selected ? 0 : -1}
                onClick={() => select(t.key)}
                onKeyDown={(e) => onKey(e, i)}
                className={cn(
                  "-mb-px min-h-11 border-b-2 px-3 text-sm font-medium whitespace-nowrap transition-colors",
                  selected ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>
      {tabs.map((t) => (
        <div
          key={t.key}
          id={`${id}-panel-${t.key}`}
          role="tabpanel"
          aria-labelledby={`${id}-tab-${t.key}`}
          hidden={t.key !== active}
          tabIndex={0}
          className="pt-5 focus-visible:outline-none"
        >
          {t.content}
        </div>
      ))}
    </div>
  );
}
