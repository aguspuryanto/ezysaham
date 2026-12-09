import { Building2 } from "lucide-react";
import type { DividendTrapResult, EvidenceKind } from "@/lib/dividendTrap";
import type { Fundamentals } from "@/lib/types";
import { formatDate, formatNumber, formatPercent } from "@/lib/format";
import { InfoTip, TermTooltip } from "@/components/ui/TermTooltip";
import { cn } from "@/lib/utils";
import { DividendCalculator } from "../DividendCalculator";
import { EmptyState, StatusChip, TONE_TEXT } from "./ui";

const KIND_LABEL: Record<EvidenceKind, string> = { fakta: "Fakta", indikasi: "Indikasi", hipotesis: "Hipotesis" };
const KIND_STYLE: Record<EvidenceKind, string> = {
  fakta: "bg-muted text-foreground/80",
  indikasi: "bg-warn-soft text-warn",
  hipotesis: "border border-dashed text-muted-foreground",
};

/**
 * Tab Dividen — gabungan cek jebakan dividen (lib/dividendTrap.ts, docs/DIVIDEN_TRAP.md) dan data dividen:
 * kesimpulan → Yield/Payout/DPS + riwayat ex-date (Rp diterima, yield, reaksi harga, waktu pulih) | kalkulator
 * → temuan → strategi & batas risiko.
 */
export function DividendSection({
  trap,
  fundamentals: f,
  price,
  symbol,
}: {
  trap: DividendTrapResult;
  fundamentals: Fundamentals | null;
  price: number;
  symbol: string;
}) {
  const history = (f?.dividendHistory ?? []).filter((d) => d.amount > 0);
  if (!trap.available && !history.length) {
    return (
      <EmptyState icon={Building2} title="Belum ada data dividen">
        Saham ini tidak membagikan dividen dalam riwayat yang tersedia, atau datanya belum ada di sumber.
      </EmptyState>
    );
  }
  const { health: h, fundamental: fu, exDates: ex } = trap;
  const yieldPct = h.yieldPct ?? f?.dividendYield ?? null;
  const payout = h.payoutPct ?? (f?.payoutRatio && f.payoutRatio > 0 ? f.payoutRatio : null);
  const dps = h.dps ?? f?.dividendPerShare ?? null;
  const byDate = new Map(ex.events.map((e) => [e.date, e]));
  const rows = history.slice(0, 8);

  return (
    <section aria-labelledby="dividend-title" className="space-y-5">
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 id="dividend-title" className="flex items-center gap-1.5 text-sm font-semibold">
            Anti-Dividen Trap
            <InfoTip
              icon
              title="Apa itu dividen trap (jebakan dividen)?"
              body="Saham yang yield dividennya terlihat menggoda, tetapi dividennya tidak berkelanjutan (laba turun, dibayar dari utang) atau harganya jatuh lebih dalam dari dividen yang diterima."
            />
          </h3>
          {trap.risk && <StatusChip tone={trap.tone}>{trap.riskLabel}</StatusChip>}
        </div>
        <p className="text-[13px] leading-relaxed">{trap.summary}</p>
        {trap.available && <p className="text-xs text-muted-foreground">Kelengkapan data: {trap.confidence}</p>}
      </header>

      <div className="grid gap-x-8 gap-y-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)]">
        <div className="space-y-4">
          <dl className="grid grid-cols-3 gap-3 text-sm">
            <Metric label={<TermTooltip term="dividend-yield">Yield</TermTooltip>} value={yieldPct == null ? "—" : `${formatNumber(yieldPct, 2)}%`} />
            <Metric label={<TermTooltip term="payout-ratio">Payout</TermTooltip>} value={payout == null ? "—" : `${formatNumber(payout, 0)}%`} />
            <Metric label={<TermTooltip term="dps">DPS (TTM)</TermTooltip>} value={dps == null ? "—" : formatNumber(dps, dps % 1 ? 2 : 0)} />
          </dl>

          <div className="space-y-2">
            <div className="flex items-start justify-between gap-2">
              <h4 className="flex items-center gap-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                Riwayat ex-date
                <InfoTip
                  icon
                  title="Ex-date & cum date"
                  body="Ex-date = hari pertama saham diperdagangkan TANPA hak dividen, jadi harga biasanya turun kira-kira sebesar dividennya. Cum date = hari terakhir membeli agar dapat dividen (sehari bursa sebelum ex-date)."
                />
              </h4>
              {ex.events.length > 0 && (
                <span className={cn("shrink-0 text-xs font-semibold", TONE_TEXT[ex.tone])}>
                  {ex.recoveredCount}/{ex.events.length} pulih
                </span>
              )}
            </div>
            {ex.events.length > 0 && <p className="text-[13px] leading-relaxed">{ex.text}</p>}
            <div className="overflow-x-auto">
              <table className="w-full text-[13px] tabular-nums">
                <thead className="text-xs text-muted-foreground">
                  <tr className="text-left">
                    <th className="py-1.5 font-medium">Ex-date</th>
                    <th className="py-1.5 text-right font-medium">Dividen/lembar</th>
                    <th className="py-1.5 text-right font-medium">Yield</th>
                    <th className="py-1.5 text-right font-medium">Harga ex-date</th>
                    <th className="py-1.5 text-right font-medium">Pulih</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {rows.map((d) => {
                    const e = byDate.get(d.date);
                    return (
                      <tr key={d.date}>
                        <td className="py-1.5 text-muted-foreground">{formatDate(d.date)}</td>
                        <td className="py-1.5 text-right font-medium">Rp{formatNumber(d.amount, d.amount % 1 ? 2 : 0)}</td>
                        <td className="py-1.5 text-right">{e ? `${formatNumber(e.yieldPct, 1)}%` : "—"}</td>
                        <td className={cn("py-1.5 text-right", e && (e.dropPct < 0 ? "text-down" : "text-up"))}>{e ? formatPercent(e.dropPct, 1) : "—"}</td>
                        <td className="py-1.5 text-right">
                          {!e ? "—" : e.recoveryDays === 0 ? "hari itu" : e.recoveryDays != null ? `${e.recoveryDays} hari` : <span className="text-muted-foreground">belum</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              Dividen/lembar = rupiah yang diterima per lembar sebelum pajak (1 lot = 100 lembar) · Yield = % dari harga cum · Harga ex-date = perubahan harga di
              hari ex-date · Pulih = hari bursa sampai harga kembali ke harga cum. Tanggal pembayaran belum tersedia di sumber data.
            </p>
          </div>
        </div>
        <div>{dps != null && dps > 0 && <DividendCalculator dps={dps} price={price} />}</div>
      </div>

      {trap.flags.length > 0 && (
        <div>
          <h4 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Temuan</h4>
          <ul className="mt-1.5 space-y-1.5 text-[13px]">
            {trap.flags.map((x) => (
              <li key={x.text} className="flex items-start gap-2">
                <span className={cn("mt-px shrink-0 rounded px-1.5 py-px text-[10px] font-semibold uppercase", KIND_STYLE[x.kind])}>{KIND_LABEL[x.kind]}</span>
                <span className={cn(x.tone === "bad" && "text-down")}>{x.text}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {trap.available && (
        <div className="grid gap-4 rounded-lg bg-muted/50 p-3 text-[13px] lg:grid-cols-2">
          <div>
            <h4 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Strategi untuk pemula</h4>
            <p className="mt-1 font-semibold">{trap.strategy.approach}</p>
            <ul className="mt-1 list-disc space-y-1 pl-4 text-foreground/85">
              {trap.strategy.steps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
            {trap.nextExEstimate && (
              <p className="mt-2 text-xs text-muted-foreground">
                <span className="rounded border border-dashed px-1 py-px text-[10px] font-semibold uppercase">Hipotesis</span> Dari pola tahun lalu, ex-date berikutnya
                kemungkinan sekitar {formatDate(trap.nextExEstimate)}. Jadwal resmi baru pasti setelah RUPS {symbol}.
              </p>
            )}
          </div>
          <div>
            <h4 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Batas risiko yang perlu diwaspadai</h4>
            <ul className="mt-1 list-disc space-y-1 pl-4 text-foreground/85">
              {trap.strategy.watch.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <footer className="space-y-0.5 text-[11px] leading-relaxed text-muted-foreground">
        {fu.period && <p>Laporan keuangan: {fu.period}.</p>}
        <p>Sumber: {trap.sources.join(" · ")}. Yield dihitung dari dividen 12 bulan terakhir ÷ harga sekarang.</p>
        <p>Analisis berbasis aturan dari data historis, bukan rekomendasi beli/jual. Kinerja dividen masa lalu tidak menjamin dividen berikutnya.</p>
      </footer>
    </section>
  );
}

function Metric({ label, value }: { label: React.ReactNode; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-semibold tabular-nums">{value}</dd>
    </div>
  );
}
