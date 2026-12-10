import { AlertTriangle, Ban, CheckCircle2, CircleHelp, Layers, ShieldAlert, XCircle } from "lucide-react";
import type { AddCheck, TradingPlan } from "@/lib/tradingPlan";
import type { StyleGuideItem } from "@/lib/styleGuide";
import { setupName } from "@/lib/styleGuide";
import { formatDate, formatNumber, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { InfoTip } from "@/components/ui/TermTooltip";
import { PositionSizer } from "@/components/quality/PositionSizer";
import { StatusChip, TONE_BORDER, TONE_SOFT } from "./ui";

/**
 * Section 6: Trading Plan (Point 3 docs/DAILY_WORKFLOW.md: MALAM — Trading Plan).
 * Entry zone, maximum entry, SL/TP, invalidasi, prioritas setup, dan kalkulator jumlah lot (PositionSizer).
 * Support/resistance tidak diulang di sini — sudah ada di bagian Pergerakan Harga.
 */
export function TradingPlanSection({ plan, currentPrice, swing }: { plan: TradingPlan; currentPrice: number; swing?: StyleGuideItem }) {
  const lv = plan.levels;
  // Satu jawaban: status Swing dari Panduan per gaya (data penutupan). Prioritas trading plan hanya dipakai bila panduan tidak tersedia.
  const head = swing
    ? { tone: swing.tone, label: `Swing: ${swing.status}`, reason: swing.headline }
    : { tone: plan.priorityTone, label: plan.priority, reason: plan.priorityReason };

  return (
    <div className="space-y-4">
      <Card className={cn("space-y-5 border-l-4 p-4 sm:p-5", TONE_BORDER[head.tone])}>
        {/* Header Prioritas & Status Harga */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 max-w-2xl space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <StatusChip tone={head.tone}>{head.label}</StatusChip>
              <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-foreground first-letter:uppercase">{setupName(plan.setupLabel)}</span>
            </div>
            <p className="text-[13px] leading-relaxed text-foreground">{head.reason}</p>
            {swing && <p className="text-[11px] text-muted-foreground">Status sama dengan Panduan per gaya (data penutupan). Posisi harga di bawah memakai harga terkini.</p>}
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

              {plan.stages.length > 0 && (
                <div className="space-y-1.5">
                  <h4 className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    <Layers className="size-3.5" aria-hidden /> Beli bertahap
                  </h4>
                  <ol className="space-y-1.5">
                    {plan.stages.map((st) => (
                      <li key={st.step} className="flex gap-2.5 rounded-lg border px-3 py-2 text-xs leading-relaxed">
                        <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/10 font-semibold text-primary">{st.step}</span>
                        <span className="min-w-0">
                          <span className="font-semibold text-foreground">
                            {Math.round(st.share * 100)}% dana · acuan {formatPrice(st.price)}
                          </span>
                          <span className="block text-muted-foreground">{st.condition}</span>
                        </span>
                      </li>
                    ))}
                  </ol>
                  <p className="text-xs text-muted-foreground">Bila stop loss tersentuh, tahap berikutnya dibatalkan. Ini skema simulasi, bukan instruksi order otomatis.</p>
                </div>
              )}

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
              <PositionSizer
                symbol={plan.symbol}
                entry={lv.recommendedEntry}
                stop={lv.stopLoss}
                target={lv.tp1}
                currentPrice={currentPrice}
                stages={plan.stages.map((st) => ({ step: st.step, price: st.price }))}
              />
              <AddChecklist checks={plan.addChecks} verdict={plan.addVerdict} />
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

/** Syarat menambah posisi (average down) — dari data penutupan. */
function AddChecklist({ checks, verdict }: { checks: AddCheck[]; verdict: TradingPlan["addVerdict"] }) {
  return (
    <div className="space-y-2 rounded-xl border p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold">Syarat menambah posisi (average down)</p>
        <InfoTip
          icon
          title="Kenapa perlu syarat?"
          body="Membeli lebih murah menurunkan harga rata-rata, tetapi belum tentu tepat waktu: harga bisa terus turun. Tambah posisi hanya bila fundamental tidak memburuk, support bertahan, dan ada tanda pembeli mulai masuk."
        />
      </div>
      <p className={cn("rounded-lg px-2.5 py-1.5 text-xs", TONE_SOFT[verdict.tone])}>{verdict.text}</p>
      <ul className="space-y-1.5 text-xs">
        {checks.map((c) => (
          <li key={c.label} className="flex gap-2">
            {c.ok === true ? (
              <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-up" aria-label="Terpenuhi" />
            ) : c.ok === false ? (
              <XCircle className="mt-0.5 size-3.5 shrink-0 text-down" aria-label="Belum terpenuhi" />
            ) : (
              <CircleHelp className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-label="Data tidak cukup" />
            )}
            <span className="min-w-0">
              <span className="font-medium text-foreground">{c.label}</span>
              <span className="block text-muted-foreground">{c.detail}</span>
            </span>
          </li>
        ))}
      </ul>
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
