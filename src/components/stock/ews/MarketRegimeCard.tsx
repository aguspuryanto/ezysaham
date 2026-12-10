import { ChevronDown, Gauge } from "lucide-react";
import { REGIME_THRESHOLDS, type MarketRegimeKey, type MarketRegimeResult } from "@/lib/ews/marketRegime";
import { formatDate } from "@/lib/format";
import type { Tone } from "@/lib/stockVerdict";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { InfoTip } from "@/components/ui/TermTooltip";
import { StatusChip, TONE_DOT, TONE_SOFT, TONE_TEXT } from "@/components/stock/detail/ui";

export const REGIME_TONE: Record<MarketRegimeKey, Tone> = { "RISK-OFF": "bad", SIDEWAYS: "warn", RECOVERY: "good" };

/** Badge untuk kartu grafik IHSG di dashboard. */
export function regimeBadge(r: MarketRegimeResult | null) {
  return r?.regime ? { label: r.regime, className: TONE_SOFT[REGIME_TONE[r.regime]] } : null;
}

/**
 * Kondisi Pasar (docs/EWS.md bagian 6): Market Uncertainty Score, regime, panduan porsi saham,
 * dan komponen aktif/nonaktif. Server component — tanpa JavaScript di browser.
 */
export function MarketRegimeCard({ result: r, className }: { result: MarketRegimeResult | null; className?: string }) {
  if (!r || r.score == null || !r.regime || !r.guidance) {
    return (
      <Card className={cn("p-4 text-xs text-muted-foreground sm:p-5", className)}>
        Kondisi pasar belum dapat dinilai: riwayat IHSG tidak tersedia atau kurang dari 50 hari bursa.
      </Card>
    );
  }
  const tone = REGIME_TONE[r.regime];
  const g = r.guidance;
  const [lo, hi] = g.equityRange;

  return (
    <Card className={cn("space-y-4 p-4 sm:p-5", className)}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1.5">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold">
            <Gauge className="size-4 text-primary" aria-hidden /> Kondisi Pasar
            <InfoTip
              icon
              title="Market Uncertainty Score"
              body={`Ukuran ketidakpastian pasar 0–100 dari tren IHSG, breadth, volatilitas, dan rupiah. ≥ ${REGIME_THRESHOLDS.riskOff} = Risk-off; < ${REGIME_THRESHOLDS.recovery} dengan IHSG di atas SMA200 = Recovery; selain itu Sideways. Bukan probabilitas IHSG turun.`}
            />
          </h3>
          <div className="flex flex-wrap items-baseline gap-3">
            <span className={cn("text-3xl font-bold tabular-nums", TONE_TEXT[tone])}>{r.score}</span>
            <span className="text-xs text-muted-foreground">/100</span>
            <StatusChip tone={tone} className="px-2.5 py-1 text-sm">
              {g.label}
            </StatusChip>
          </div>
          <p className="max-w-prose text-[13px]">{g.summary}</p>
        </div>
        <p className="text-xs text-muted-foreground">
          Data per {r.asOf ? formatDate(r.asOf) : "-"} · EOD · cakupan {r.coverage}%
        </p>
      </div>

      {/* Panduan porsi saham vs kas */}
      <div className="space-y-1.5">
        <p className="flex justify-between text-xs">
          <span className="font-semibold">Panduan porsi saham</span>
          <span className="tabular-nums">
            {lo}–{hi}% saham · {100 - hi}–{100 - lo}% kas
          </span>
        </p>
        <div className="relative h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
          <span className={cn("absolute inset-y-0 left-0 opacity-40", TONE_DOT[tone])} style={{ width: `${hi}%` }} />
          <span className={cn("absolute inset-y-0 left-0", TONE_DOT[tone])} style={{ width: `${lo}%` }} />
        </div>
        <p className="text-[11px] text-muted-foreground">Risiko per transaksi acuan {String(g.riskPerTrade).replace(".", ",")}% dari modal. Rentang edukatif, sesuaikan dengan profil risiko Anda.</p>
      </div>

      <ul className="list-disc space-y-0.5 pl-5 text-[13px]">
        {g.focus.map((f) => (
          <li key={f}>{f}</li>
        ))}
      </ul>

      {/* Komponen */}
      <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
        {r.components.map((c) => {
          const t: Tone = c.score == null ? "neutral" : c.score >= 60 ? "bad" : c.score >= 30 ? "warn" : "good";
          return (
            <div key={c.key} className="rounded-lg border px-2.5 py-1.5">
              <p className="flex items-center gap-1.5 text-muted-foreground">
                <span className={cn("size-1.5 shrink-0 rounded-full", TONE_DOT[t])} aria-hidden />
                {c.label}
              </p>
              <p className={cn("font-semibold tabular-nums", TONE_TEXT[t])}>{c.enabled ? `${c.score}/100` : "Nonaktif"}</p>
            </div>
          );
        })}
      </div>

      <details className="group text-xs">
        <summary className="flex cursor-pointer list-none items-center gap-1 font-medium text-primary [&::-webkit-details-marker]:hidden">
          Rincian sinyal &amp; keterbatasan
          <ChevronDown className="size-3.5 transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <div className="mt-3 space-y-3">
          {r.components
            .filter((c) => c.enabled)
            .map((c) => (
              <div key={c.key}>
                <p className="font-semibold">
                  {c.label} <span className="font-normal text-muted-foreground">· bobot {c.weight}</span>
                </p>
                <ul className="divide-y">
                  {c.signals.map((s) => (
                    <li key={s.key} className="flex items-start justify-between gap-3 py-1">
                      <span className="flex items-center gap-1.5">
                        <span className={cn("size-1.5 shrink-0 rounded-full", s.risk == null ? TONE_DOT.neutral : s.risk >= 0.5 ? TONE_DOT.bad : s.risk > 0 ? TONE_DOT.warn : TONE_DOT.good)} aria-hidden />
                        {s.label}
                        <span className="text-muted-foreground">(ambang: {s.threshold})</span>
                      </span>
                      <span className="shrink-0 text-right tabular-nums">
                        {s.value} <span className="text-muted-foreground">· {s.points == null ? "N/A" : `${s.points}/${s.weight}`}</span>
                      </span>
                    </li>
                  ))}
                </ul>
                {c.note && <p className="mt-1 text-muted-foreground">{c.note}</p>}
              </div>
            ))}
          <ul className="list-disc space-y-0.5 pl-4 text-muted-foreground">
            {r.limitations.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </div>
      </details>
    </Card>
  );
}
