import { Newspaper } from "lucide-react";
import type { Fundamentals, Stock } from "@/lib/types";
import type { TermId } from "@/lib/glossary";
import { isFinancial, type EntrySignal } from "@/lib/entrySignal";
import type { Signal, TechnicalSummary } from "@/lib/indicators";
import type { PhaseFlag } from "@/lib/phaseFlag";
import type { FomoResult } from "@/lib/fomoDetector";
import type { AqsResult } from "@/lib/aqs";
import { RATIO_EXPLANATIONS, prepareYearlyFinancials } from "@/lib/fundamentalInsights";
import { GLOSSARY } from "@/lib/glossary";
import { formatNumber, formatPercent, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { TermTooltip } from "@/components/ui/TermTooltip";
import { FinancialTrendChart } from "@/components/charts/FinancialTrendChart";
import { AqsBox, FomoDetectorList, FundamentalChecklist, PhaseFlagBox, TimingNotes } from "../SignalBlocks";
import { EmptyState } from "./ui";

type Rate = "good" | "ok" | "bad";

function Group({ title, children, className }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("space-y-1", className)}>
      <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{title}</h3>
      {children}
    </section>
  );
}

/** Satu indikator: nama (tooltip), arti sederhana, nilai, dan status warna. */
function Ratio({
  label,
  term,
  value,
  fmt,
  rate,
  note,
}: {
  label: string;
  term: TermId;
  value: number | null;
  fmt: (v: number) => string;
  rate?: (v: number) => Rate;
  note?: string;
}) {
  const r = value != null && rate ? rate(value) : null;
  return (
    <div className="flex items-center justify-between gap-3 border-b py-2.5 last:border-0">
      <div className="min-w-0">
        <p className="text-sm font-medium">
          <TermTooltip term={term}>{label}</TermTooltip>
        </p>
        <p className="text-xs text-muted-foreground">{note ?? GLOSSARY[term].short}</p>
      </div>
      <span
        className={cn(
          "shrink-0 rounded-md px-2 py-0.5 text-sm font-semibold tabular-nums",
          r === "good" && "bg-up-soft text-up",
          r === "ok" && "bg-warn-soft text-warn",
          r === "bad" && "bg-down-soft text-down",
          !r && "text-foreground",
        )}
      >
        {value == null ? "—" : fmt(value)}
      </span>
    </div>
  );
}

// ── A. Fundamental (detail) ──────────────────────────────────────────────
/**
 * Hanya data yang BELUM tampil di ringkasan Fundamental (tabel indikator) maupun kartu "Murah atau Mahal?":
 * tren pendapatan & laba, pertumbuhan, EPS, likuiditas jangka pendek, beta, free float, dan checklist kualitas.
 * PER/PBV/ROE/margin/DER + pembanding sektor ada di tabel ringkasan; nilai wajar ada di kartu valuasi.
 */
export function FundamentalPanel({
  stock,
  fundamentals: f,
  signal,
  score,
}: {
  stock: Stock;
  fundamentals: Fundamentals | null;
  signal: EntrySignal;
  score: number | null;
}) {
  const pct1 = (v: number) => `${formatNumber(v, 1)}%`;
  const bank = isFinancial(stock);
  const yearlyPoints = prepareYearlyFinancials(f?.yearly);
  const eps = stock.peRatio != null && stock.peRatio !== 0 && stock.price > 0 ? stock.price / stock.peRatio : null;

  return (
    <div className="grid gap-x-8 gap-y-6 @2xl:grid-cols-2">
      <div className="space-y-6">
        <Group title="Tren pendapatan & laba bersih">
          <FinancialTrendChart points={yearlyPoints} currency={f?.financialCurrency} />
        </Group>
        <Group title="Pertumbuhan & laba per saham">
          <Ratio label="Pertumbuhan pendapatan" term="yoy" value={f?.revenueGrowth ?? null} fmt={(v) => formatPercent(v, 1)} rate={(v) => (v >= 10 ? "good" : v >= 0 ? "ok" : "bad")} note="Dibanding periode yang sama tahun lalu." />
          <Ratio label="Pertumbuhan laba" term="yoy" value={f?.earningsGrowth ?? null} fmt={(v) => formatPercent(v, 1)} rate={(v) => (v >= 10 ? "good" : v >= 0 ? "ok" : "bad")} note="Dibanding periode yang sama tahun lalu." />
          <Ratio label="EPS (laba per saham)" term="eps" value={eps} fmt={(v) => `Rp${formatNumber(v, Math.abs(v) < 10 ? 2 : 0)}`} rate={(v) => (v > 0 ? "good" : "bad")} />
        </Group>
        <Group title="Lainnya">
          {!bank && (
            <Ratio label="Current ratio" term="current-ratio" value={f?.currentRatio ?? null} fmt={(v) => `${formatNumber(v, 2)}x`} rate={(v) => (v >= 1.5 ? "good" : v >= 1 ? "ok" : "bad")} note={RATIO_EXPLANATIONS.currentRatio} />
          )}
          <Ratio label="Beta 1 tahun" term="beta" value={stock.beta} fmt={(v) => formatNumber(v, 2)} note={RATIO_EXPLANATIONS.beta} />
          <Ratio label="Free float" term="free-float" value={stock.freeFloat} fmt={pct1} rate={(v) => (v >= 20 ? "good" : v >= 10 ? "ok" : "bad")} note={RATIO_EXPLANATIONS.freeFloat} />
        </Group>
      </div>

      <Group title="Checklist kualitas bisnis">
        <div className="flex items-baseline justify-between gap-3 pb-1 text-xs text-muted-foreground">
          <span>Skor kualitas {signal.checks.length ? signal.quality : "—"}</span>
          {score != null && (
            <span>
              <TermTooltip term="skor-fundamental">Skor fundamental</TermTooltip> <span className="font-semibold text-foreground">{score}/100</span>
            </span>
          )}
        </div>
        <FundamentalChecklist signal={signal} />
      </Group>
    </div>
  );
}

// ── B. Teknikal ──────────────────────────────────────────────────────────
const TIP_BORDER: Record<Signal, string> = { bullish: "border-up", bearish: "border-down", neutral: "border-warn" };

export function TechnicalPanel({
  stock,
  tech,
  signal,
  fomo,
}: {
  stock: Stock;
  tech: TechnicalSummary | null;
  signal: EntrySignal;
  fomo: FomoResult | null;
}) {
  const range52 =
    stock.high52 && stock.low52 && stock.high52 > stock.low52 ? ((stock.price - stock.low52) / (stock.high52 - stock.low52)) * 100 : null;
  return (
    <div className="grid gap-x-8 gap-y-6 @2xl:grid-cols-2">
      <div className="space-y-6">
        {tech ? (
          <>
            <Group title="Indikator (data harian 1 tahun)">
              <dl className="grid grid-cols-2 gap-3 pt-1 text-sm sm:grid-cols-4">
                <Metric label={<TermTooltip term="moving-average">SMA 20</TermTooltip>} value={formatPrice(tech.sma20)} />
                <Metric label={<TermTooltip term="moving-average">SMA 50</TermTooltip>} value={formatPrice(tech.sma50)} />
                <Metric label={<TermTooltip term="rsi">RSI 14</TermTooltip>} value={formatNumber(tech.rsi, 1)} />
                <Metric label={<TermTooltip term="macd">MACD hist.</TermTooltip>} value={formatNumber(tech.macdHist, 1)} />
              </dl>
            </Group>
            <Group title="Tren, momentum & volume">
              <ul className="space-y-2.5 pt-1">
                {tech.tips.map((t) => (
                  <li key={t.title} className={cn("rounded-lg border-l-4 bg-muted/50 p-3", TIP_BORDER[t.tone])}>
                    <p className="text-sm font-semibold">{t.title}</p>
                    <p className="mt-0.5 text-[13px] leading-relaxed text-muted-foreground">{t.text}</p>
                  </li>
                ))}
              </ul>
            </Group>
          </>
        ) : (
          <EmptyState icon={Newspaper} title="Data historis belum cukup">
            Indikator teknikal butuh minimal 30 hari bursa.
          </EmptyState>
        )}
        {signal.timing.length > 0 && (
          <Group title="Catatan timing">
            <TimingNotes signal={signal} />
          </Group>
        )}
      </div>

      <div className="space-y-6">
        <Group title="Rentang 52 minggu">
          {range52 != null && (
            <div className="pt-1">
              <p className="mb-1.5 text-xs text-muted-foreground">Posisi harga sekarang di antara terendah & tertinggi setahun. Return per periode ada di bawah chart.</p>
              <div className="relative h-2 rounded-full bg-gradient-to-r from-down/60 via-warn/60 to-up/60">
                <span
                  className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card bg-foreground"
                  style={{ left: `${Math.min(Math.max(range52, 0), 100)}%` }}
                  aria-hidden
                />
              </div>
              <div className="mt-1 flex justify-between text-xs tabular-nums text-muted-foreground">
                <span>{formatPrice(stock.low52)}</span>
                <span>{formatPrice(stock.high52)}</span>
              </div>
            </div>
          )}
        </Group>
        {fomo && fomo.checked > 0 && <FomoDetectorList fomo={fomo} />}
      </div>
    </div>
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

// ── C. Akumulasi ─────────────────────────────────────────────────────────
export function AccumulationPanel({ aqs, flag }: { aqs: AqsResult; flag: PhaseFlag }) {
  return (
    <div className="grid gap-x-8 gap-y-4 @2xl:grid-cols-2">
      <div className="space-y-4">
        <AqsBox aqs={aqs} defaultOpen />
      </div>
      <div className="space-y-4">
        <PhaseFlagBox flag={flag} />
      </div>
    </div>
  );
}
