import { AlertTriangle, Ban, CheckCircle2, ShieldAlert } from "lucide-react";
import type { TradingPlan } from "@/lib/tradingPlan";
import { formatDate, formatNumber, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { InfoTip } from "@/components/ui/TermTooltip";
import { PositionSizer } from "@/components/quality/PositionSizer";
import { StatusChip, TONE_BORDER } from "./ui";

/**
 * Section 6: Trading Plan (Point 3 docs/DAILY_WORKFLOW.md: MALAM — Trading Plan).
 * Entry zone, maximum entry, SL/TP, invalidasi, prioritas setup, dan kalkulator jumlah lot (PositionSizer).
 * Support/resistance tidak diulang di sini — sudah ada di bagian Pergerakan Harga.
 */
export function TradingPlanSection({ plan, currentPrice }: { plan: TradingPlan; currentPrice: number }) {
  const lv = plan.levels;

  return (
    <div className="space-y-4">
      <Card className={cn("space-y-5 border-l-4 p-4 sm:p-5", TONE_BORDER[plan.priorityTone])}>
        {/* Header Prioritas & Status Harga */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 max-w-2xl space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <StatusChip tone={plan.priorityTone}>{plan.priority}</StatusChip>
              <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-foreground">{plan.setupLabel}</span>
            </div>
            <p className="text-[13px] leading-relaxed text-foreground">{plan.priorityReason}</p>
          </div>
          <div className="text-right tabular-nums">
            <p className="text-xs text-muted-foreground">Harga acuan</p>
            <p className="text-xl font-bold">{formatPrice(currentPrice)}</p>
          </div>
        </div>

        {/* Status posisi harga vs Entry Zone & Maximum Entry */}
        <div
          className={cn(
            "flex items-start gap-2 rounded-lg px-3 py-2.5 text-[13px]",
            plan.priceStatus === "in_zone" || plan.priceStatus === "acceptable"
              ? "bg-up-soft text-up"
              : plan.priceStatus === "above_max"
                ? "bg-down-soft text-down"
                : "bg-muted text-muted-foreground",
          )}
        >
          {plan.priceStatus === "in_zone" || plan.priceStatus === "acceptable" ? (
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
          ) : (
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          )}
          <span>{plan.priceStatusText}</span>
        </div>

        {/* Level Entry Zone, Max Entry, SL, TP + Position Sizer */}
        {lv ? (
          <div className="grid gap-6 @2xl:grid-cols-2">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">Harga beli, batas rugi &amp; target</h3>
                <InfoTip
                  icon
                  title="Cara penentuan level"
                  body="Level dibulatkan ke fraksi harga BEI. Stop loss memperhitungkan support & ATR(14); Target Profit memakai rasio 1 : 1,5 / 1 : 2 / 1 : 3 dari jarak risiko. Maximum entry membatasi agar tidak mengejar harga terlalu jauh dari EMA."
                />
              </div>

              <dl className="divide-y rounded-xl border px-3.5 text-sm">
                <LevelRow
                  label="Area beli (entry zone)"
                  value={`${formatPrice(lv.entryZoneLow)} – ${formatPrice(lv.entryZoneHigh)}`}
                  sub={`Acuan hitung: ${formatPrice(lv.recommendedEntry)}`}
                />
                <LevelRow
                  label="Harga beli maksimal"
                  value={formatPrice(lv.maxEntry)}
                  sub="Batas atas agar risiko tidak melebar"
                  subTone="text-muted-foreground"
                />
                <LevelRow
                  label="Batas rugi (stop loss)"
                  value={formatPrice(lv.stopLoss)}
                  sub={`−${formatNumber(lv.stopLossPct, 1)}% dari entry`}
                  valueTone="text-down"
                  subTone="text-down"
                />
                <LevelRow
                  label="Target jual (TP1 / TP2 / TP3)"
                  value={`${formatPrice(lv.tp1)} · ${formatPrice(lv.tp2)} · ${formatPrice(lv.tp3)}`}
                  sub={`Risk : Reward 1 : ${formatNumber(lv.riskRewardTp1, 1)} (TP1) · 1 : ${formatNumber(lv.riskRewardTp2, 1)} (TP2)`}
                  valueTone="text-up"
                  subTone="text-up"
                />
              </dl>

              {plan.invalidation.length > 0 && (
                <div className="space-y-1.5">
                  <h4 className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    <Ban className="size-3.5" aria-hidden /> Rencana batal bila
                  </h4>
                  <ul className="list-disc space-y-1 pl-4 text-xs leading-relaxed text-muted-foreground">
                    {plan.invalidation.map((inv) => (
                      <li key={inv}>{inv}</li>
                    ))}
                  </ul>
                </div>
              )}

              {plan.blockers.length > 0 && plan.priority !== "Prioritas Utama" && (
                <div className="rounded-lg border border-warn/40 bg-warn-soft p-3 text-xs text-warn">
                  <p className="flex items-center gap-1.5 font-semibold">
                    <ShieldAlert className="size-3.5 shrink-0" aria-hidden /> Catatan kelayakan setup
                  </p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4">
                    {plan.blockers.map((b) => (
                      <li key={b}>{b}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="space-y-3">
              <PositionSizer entry={lv.recommendedEntry} stop={lv.stopLoss} />
              <div className="rounded-xl border bg-muted/30 p-3 text-xs leading-relaxed text-muted-foreground">
                <p className="font-semibold text-foreground">Sebelum market buka (09:00 WIB)</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-4">
                  <li>Periksa harga indikatif &amp; antrean bid/offer.</li>
                  <li>Pastikan jumlah lot sesuai batas risiko pribadimu (kalkulator di atas).</li>
                </ul>
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed p-5 text-center text-sm text-muted-foreground">
            <p className="font-semibold text-foreground">Level Trading Plan belum dapat dihitung</p>
            <p className="mt-1 text-xs">
              Dibutuhkan riwayat harga harian minimal 30 hari bursa untuk menghitung ATR, support/resistance, Entry Zone, dan Stop Loss secara objektif.
            </p>
          </div>
        )}

        <p className="border-t pt-3 text-[11px] leading-relaxed text-muted-foreground">
          Simulasi berdasarkan data penutupan per {formatDate(plan.asOf)}.
        </p>
      </Card>
    </div>
  );
}

function LevelRow({
  label,
  value,
  sub,
  valueTone,
  subTone,
}: {
  label: string;
  value: string;
  sub?: string;
  valueTone?: string;
  subTone?: string;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right tabular-nums">
        <span className={cn("font-semibold", valueTone)}>{value}</span>
        {sub && <span className={cn("block text-xs", subTone ?? "text-muted-foreground")}>{sub}</span>}
      </dd>
    </div>
  );
}
