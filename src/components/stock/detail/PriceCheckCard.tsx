import { Info, Scale } from "lucide-react";
import { barPosition, BAR_MAX, BAR_MIN, CHEAP_RATIO, EXPENSIVE_RATIO, type PriceCheck } from "@/lib/priceCheck";
import { formatDate, formatPercent, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { TermTooltip } from "@/components/ui/TermTooltip";
import { SectionHeading, StatusChip } from "./ui";

/** Lebar zona pada bar (60%–140% nilai wajar). */
const ZONE = {
  cheap: ((CHEAP_RATIO - BAR_MIN) / (BAR_MAX - BAR_MIN)) * 100,
  fair: ((EXPENSIVE_RATIO - CHEAP_RATIO) / (BAR_MAX - BAR_MIN)) * 100,
};

/**
 * Kartu "Murah atau Mahal?" — menjawab satu pertanyaan dengan satu status (lib/priceCheck.ts).
 * Sengaja tanpa target, rencana cicil, atau batas tinjau ulang: ini penilaian valuasi, bukan rencana transaksi.
 */
export function PriceCheckCard({ check, asOf }: { check: PriceCheck; asOf: string | null }) {
  const c = check;
  return (
    <Card className="flex flex-col gap-4 p-4 sm:p-5">
      <SectionHeading icon={Scale} title="Murah atau Mahal?" description="Harga sekarang dibanding perkiraan nilai wajar perusahaan." />

      <div className="flex items-center justify-between gap-3">
        <StatusChip tone={c.tone} className="px-3 py-1 text-base">
          {c.label}
        </StatusChip>
        {c.diffPct != null && (
          <span className="text-right text-xs text-muted-foreground tabular-nums">
            {formatPercent(c.diffPct, 0)} vs nilai wajar
          </span>
        )}
      </div>

      <p className="text-[14px] leading-relaxed text-foreground">{c.sentence}</p>

      {c.fair != null && (
        <div className="space-y-1.5" aria-label={`Posisi harga: ${c.label}`}>
          <div className="relative h-3">
            <div className="flex h-full overflow-hidden rounded-full">
              <span className="h-full bg-up/50" style={{ width: `${ZONE.cheap}%` }} />
              <span className="h-full bg-warn/50" style={{ width: `${ZONE.fair}%` }} />
              <span className="h-full flex-1 bg-down/50" />
            </div>
            <span
              className="absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card bg-foreground shadow"
              style={{ left: `${barPosition(c.price, c.fair)}%` }}
              title={`Harga sekarang ${formatPrice(c.price)}`}
              aria-hidden
            />
          </div>
          <div className="grid grid-cols-3 text-[11px] text-muted-foreground tabular-nums">
            <span>Murah<br />≤ {formatPrice(c.cheapBelow)}</span>
            <span className="text-center">
              <TermTooltip term="harga-wajar">Wajar</TermTooltip>
              <br />
              {formatPrice(c.fair)}
            </span>
            <span className="text-right">Mahal<br />&gt; {formatPrice(c.expensiveAbove)}</span>
          </div>
        </div>
      )}

      {c.notes.length > 0 && (
        <ul className="space-y-1.5 text-[13px] leading-relaxed text-muted-foreground">
          {c.notes.map((n) => (
            <li key={n} className="flex gap-2">
              <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              {n}
            </li>
          ))}
        </ul>
      )}

      {c.methods.length > 0 && (
        <details className="group text-xs">
          <summary className="inline-flex cursor-pointer list-none items-center gap-1 font-medium text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
            Cara menghitung nilai wajar ({c.methods.length} metode)
            <span className="transition-transform group-open:rotate-90" aria-hidden>
              ›
            </span>
          </summary>
          <ul className="mt-2 divide-y rounded-lg border">
            {c.methods.map((m) => (
              <li key={m.method} className="flex items-center justify-between gap-3 px-3 py-2">
                <span className="min-w-0">
                  <span className="block font-medium text-foreground">{m.method}</span>
                  <span className="block text-muted-foreground">{m.detail}</span>
                </span>
                <span className={cn("font-semibold tabular-nums", m.value === c.fair && "text-primary")}>{formatPrice(m.value)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 leading-relaxed text-muted-foreground">Nilai wajar = nilai tengah (median) dari metode di atas, agar tidak terseret satu metode yang ekstrem.</p>
        </details>
      )}

      <p className="mt-auto border-t pt-3 text-[11px] leading-relaxed text-muted-foreground">
        Rasio Pasardana per {formatDate(asOf)}. Perkiraan dari data masa lalu, bukan target harga dan bukan rekomendasi jual atau beli.
      </p>
    </Card>
  );
}
