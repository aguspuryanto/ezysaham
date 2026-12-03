import { Building2, CircleAlert, CircleCheck, ExternalLink, Globe, Info, Newspaper, Sparkles, TriangleAlert, Users } from "lucide-react";
import type { Fundamentals, Stock } from "@/lib/types";
import type { TermId } from "@/lib/glossary";
import { isFinancial, type EntrySignal } from "@/lib/entrySignal";
import type { Signal, TechnicalSummary } from "@/lib/indicators";
import type { PhaseFlag } from "@/lib/phaseFlag";
import type { FomoResult } from "@/lib/fomoDetector";
import type { AqsResult } from "@/lib/aqs";
import type { Suspension } from "@/lib/suspension";
import type { fairValues } from "@/lib/valuation";
import {
  FUNDAMENTAL_DISCLAIMER,
  RATIO_EXPLANATIONS,
  buildIndustryComparisons,
  prepareYearlyFinancials,
  summarizeFundamentalsPlainLanguage,
  type ComparisonTone,
} from "@/lib/fundamentalInsights";
import { GLOSSARY } from "@/lib/glossary";
import { formatDate, formatNumber, formatPercent, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/misc";
import { TermTooltip } from "@/components/ui/TermTooltip";
import { FinancialTrendChart } from "@/components/charts/FinancialTrendChart";
import { AqsBox, FomoDetectorList, FundamentalChecklist, PhaseFlagBox, TimingNotes } from "../SignalBlocks";
import { DividendCalculator } from "../DividendCalculator";
import { EmptyState } from "./ui";

type Rate = "good" | "ok" | "bad";

const BANK_NOTE = "Tidak dipakai untuk bank & lembaga keuangan: bisnisnya memang mengelola dana pihak lain.";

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

/** Diskon (hijau) bila harga di bawah harga wajar, premium (merah) bila di atas. */
function Upside({ price, fair }: { price: number; fair: number }) {
  const diff = (price / fair - 1) * 100;
  return (
    <p className={cn("text-xs font-medium tabular-nums", diff <= 0 ? "text-up" : "text-down")}>
      {diff <= 0 ? `Diskon ${formatNumber(-diff, 1)}%` : `Premium ${formatNumber(diff, 1)}%`}
    </p>
  );
}

const SUMMARY_TONE: Record<ComparisonTone, { icon: typeof Info; cls: string }> = {
  good: { icon: CircleCheck, cls: "text-up" },
  ok: { icon: Info, cls: "text-sky-600 dark:text-sky-400" },
  bad: { icon: TriangleAlert, cls: "text-down" },
  neutral: { icon: CircleAlert, cls: "text-muted-foreground" },
};

const COMPARE_BADGE: Record<ComparisonTone, "up" | "warn" | "down" | "outline"> = {
  good: "up",
  ok: "warn",
  bad: "down",
  neutral: "outline",
};

// ── A. Fundamental ───────────────────────────────────────────────────────
export function FundamentalPanel({
  stock,
  fundamentals: f,
  signal,
  score,
  valuation,
}: {
  stock: Stock;
  fundamentals: Fundamentals | null;
  signal: EntrySignal;
  score: number | null;
  valuation: ReturnType<typeof fairValues>;
}) {
  const pct1 = (v: number) => `${formatNumber(v, 1)}%`;
  const bank = isFinancial(stock);
  const yearlyPoints = prepareYearlyFinancials(f?.yearly);
  const comparisons = buildIndustryComparisons({ stock, fundamentals: f, peers: valuation.peers });
  const plainSummary = summarizeFundamentalsPlainLanguage({
    stock,
    fundamentals: f,
    peers: valuation.peers,
    signal,
  });

  return (
    <div className="space-y-6">
      {/* 1. Ringkasan Fundamental Bahasa Awam */}
      <section aria-labelledby="fundamental-summary-title" className="rounded-xl border bg-muted/30 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id="fundamental-summary-title" className="flex items-center gap-1.5 text-sm font-semibold">
            <Sparkles className="size-4 text-primary" aria-hidden /> Ringkasan Fundamental
          </h3>
          {score != null && (
            <span className="text-xs text-muted-foreground">
              <TermTooltip term="skor-fundamental">Skor fundamental</TermTooltip>:{" "}
              <span className="font-semibold text-foreground tabular-nums">{score}/100</span>
            </span>
          )}
        </div>
        <ul className="mt-3 space-y-2">
          {plainSummary.map((pt) => {
            const meta = SUMMARY_TONE[pt.tone];
            const Icon = meta.icon;
            return (
              <li key={pt.topic} className="flex items-start gap-2.5 text-[13px] leading-relaxed">
                <Icon className={cn("mt-0.5 size-4 shrink-0", meta.cls)} aria-hidden />
                <p className="text-muted-foreground">
                  <span className="font-semibold text-foreground">{pt.topic}: </span>
                  {pt.text}
                </p>
              </li>
            );
          })}
        </ul>
        <p className="mt-3 border-t pt-2.5 text-[11px] leading-relaxed text-muted-foreground">{FUNDAMENTAL_DISCLAIMER}</p>
      </section>

      {/* 2. Grafik Tren Laba & Pendapatan + Perbandingan Industri */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Group title="Tren pendapatan & laba bersih">
          <FinancialTrendChart points={yearlyPoints} currency={f?.financialCurrency} />
        </Group>

        <Group title="Perbandingan rasio dengan industri">
          <div className="space-y-2.5 rounded-xl border bg-card p-3.5 sm:p-4">
            <p className="text-xs text-muted-foreground">
              {valuation.peers
                ? `Dibandingkan dengan median ${valuation.peers.level} ${valuation.peers.group} (${valuation.peers.count} emiten).`
                : "Pembanding median industri belum mencukupi; ditampilkan patokan umum."}
            </p>
            <div className="divide-y">
              {comparisons.map((item) => (
                <div key={item.key} className="space-y-2 py-3 first:pt-1 last:pb-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold">
                        <TermTooltip term={item.key}>{item.label}</TermTooltip>
                      </span>
                      <Badge variant={COMPARE_BADGE[item.tone]}>{item.statusLabel}</Badge>
                    </div>
                    <div className="text-right text-xs tabular-nums">
                      <span className="font-bold text-foreground">{stock.symbol}: {item.companyFormatted}</span>
                      <span className="mx-1.5 text-muted-foreground">vs</span>
                      <span className="text-muted-foreground">
                        {item.benchmarkLabel}: {item.benchmarkFormatted}
                      </span>
                    </div>
                  </div>

                  {item.companyBarPct != null && item.benchmarkBarPct != null && (
                    <div className="grid grid-cols-2 gap-2 text-[11px] text-muted-foreground">
                      <div className="space-y-1">
                        <div className="flex justify-between">
                          <span>{stock.symbol}</span>
                          <span className="tabular-nums">{item.companyFormatted}</span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                          <div
                            className={cn(
                              "h-full rounded-full",
                              item.tone === "good" ? "bg-up" : item.tone === "bad" ? "bg-down" : "bg-primary",
                            )}
                            style={{ width: `${item.companyBarPct}%` }}
                          />
                        </div>
                      </div>
                      <div className="space-y-1">
                        <div className="flex justify-between">
                          <span>{item.benchmarkLabel}</span>
                          <span className="tabular-nums">{item.benchmarkFormatted}</span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                          <div className="h-full rounded-full bg-muted-foreground/50" style={{ width: `${item.benchmarkBarPct}%` }} />
                        </div>
                      </div>
                    </div>
                  )}

                  <p className="text-xs leading-relaxed text-foreground/85">{item.detail}</p>
                  <p className="text-[11px] leading-relaxed text-muted-foreground">{item.explanation}</p>
                </div>
              ))}
            </div>
          </div>
        </Group>
      </div>

      {/* 3. Detail Rasio + Harga Wajar + Checklist */}
      <div className="grid gap-x-8 gap-y-6 lg:grid-cols-2">
        <div className="space-y-6">
          <Group title="Valuasi">
            <Ratio label="PER" term="per" value={stock.peRatio} fmt={(v) => `${formatNumber(v, 1)}x`} rate={(v) => (v <= 0 ? "bad" : v < 15 ? "good" : v < 25 ? "ok" : "bad")} note={RATIO_EXPLANATIONS.per} />
            <Ratio label="PBV" term="pbv" value={stock.pbv} fmt={(v) => `${formatNumber(v, 2)}x`} rate={(v) => (v <= 0 ? "bad" : v < 1.5 ? "good" : v < 3 ? "ok" : "bad")} note={RATIO_EXPLANATIONS.pbv} />
          </Group>
          <Group title="Profitabilitas">
            <Ratio label="ROE" term="roe" value={stock.roe} fmt={pct1} rate={(v) => (v >= 15 ? "good" : v >= 8 ? "ok" : "bad")} note={RATIO_EXPLANATIONS.roe} />
            <Ratio label="Net margin" term="net-margin" value={f?.netMargin ?? null} fmt={pct1} rate={(v) => (v >= 15 ? "good" : v >= 5 ? "ok" : "bad")} note={RATIO_EXPLANATIONS.netMargin} />
          </Group>
          <Group title="Pertumbuhan">
            <Ratio label="Pertumbuhan pendapatan" term="yoy" value={f?.revenueGrowth ?? null} fmt={(v) => formatPercent(v, 1)} rate={(v) => (v >= 10 ? "good" : v >= 0 ? "ok" : "bad")} />
            <Ratio label="Pertumbuhan laba" term="yoy" value={f?.earningsGrowth ?? null} fmt={(v) => formatPercent(v, 1)} rate={(v) => (v >= 10 ? "good" : v >= 0 ? "ok" : "bad")} />
          </Group>
          <Group title="Kesehatan keuangan">
            <Ratio label="DER" term="der" value={f?.der ?? null} fmt={pct1} rate={bank ? undefined : (v) => (v < 50 ? "good" : v < 100 ? "ok" : "bad")} note={bank ? BANK_NOTE : RATIO_EXPLANATIONS.der} />
            <Ratio label="Current ratio" term="current-ratio" value={f?.currentRatio ?? null} fmt={(v) => `${formatNumber(v, 2)}x`} rate={bank ? undefined : (v) => (v >= 1.5 ? "good" : v >= 1 ? "ok" : "bad")} note={bank ? BANK_NOTE : RATIO_EXPLANATIONS.currentRatio} />
          </Group>
          <Group title="Lainnya">
            <Ratio label="Beta 1 tahun" term="beta" value={stock.beta} fmt={(v) => formatNumber(v, 2)} note={RATIO_EXPLANATIONS.beta} />
            <Ratio label="Free float" term="free-float" value={stock.freeFloat} fmt={pct1} note={RATIO_EXPLANATIONS.freeFloat} />
          </Group>
        </div>

        <div className="space-y-6">
          <Group title="Estimasi harga wajar">
            <div className="rounded-xl border bg-muted/40 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold">
                    <TermTooltip term="harga-wajar">Nilai wajar (tengah)</TermTooltip>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    EPS {valuation.graham ? formatNumber(valuation.graham.eps, 0) : "-"} · BVPS {valuation.graham ? formatNumber(valuation.graham.bvps, 0) : "-"}
                    {valuation.peers && <> · pembanding: {valuation.peers.level} {valuation.peers.group} ({valuation.peers.count} emiten)</>}
                  </p>
                </div>
                {valuation.median != null && (
                  <div className="text-right">
                    <p className="text-xl font-bold tabular-nums">{formatPrice(valuation.median)}</p>
                    <Upside price={stock.price} fair={valuation.median} />
                  </div>
                )}
              </div>
              {valuation.median != null && valuation.list.length > 1 && (
                <p className="mt-2 text-xs text-muted-foreground">
                  Nilai tengah (median) dari {valuation.list.length} metode di bawah — dipakai di seluruh halaman (kartu &quot;Murah atau Mahal?&quot;, kesimpulan, garis chart) karena tidak terseret satu metode yang ekstrem.
                </p>
              )}
              {valuation.list.length ? (
                <ul className="mt-3 divide-y text-sm">
                  {valuation.list.map((v) => (
                    <li key={v.method} className="flex items-center justify-between gap-3 py-2">
                      <div className="min-w-0">
                        <p className="font-medium">{v.method}</p>
                        <p className="text-xs text-muted-foreground">{v.detail}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold tabular-nums">{formatPrice(v.value)}</p>
                        <Upside price={stock.price} fair={v.value} />
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-muted-foreground">Tidak dapat dihitung: butuh PER dan PBV positif (laba & ekuitas tidak boleh negatif).</p>
              )}
              <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                PER/PBV sektor = median emiten sejenis. Graham Number cocok untuk laba yang stabil; kurang pas untuk saham bertumbuh
                tinggi, siklikal, atau bank.
              </p>
            </div>
          </Group>

          <Group title="Checklist kualitas bisnis">
            <div className="flex items-baseline justify-between gap-3 pb-1 text-xs text-muted-foreground">
              <span>Skor kualitas {signal.checks.length ? signal.quality : "—"}</span>
              {score != null && (
                <span>
                  <TermTooltip term="skor-fundamental">Skor fundamental</TermTooltip> <span className="font-semibold text-foreground">{score}</span>
                </span>
              )}
            </div>
            <FundamentalChecklist signal={signal} />
          </Group>
        </div>
      </div>

      <p className="border-t pt-3 text-xs leading-relaxed text-muted-foreground">{FUNDAMENTAL_DISCLAIMER}</p>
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
    <div className="grid gap-x-8 gap-y-6 lg:grid-cols-2">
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
    <div className="grid gap-x-8 gap-y-4 lg:grid-cols-2">
      <div className="space-y-4">
        <AqsBox aqs={aqs} defaultOpen />
      </div>
      <div className="space-y-4">
        <PhaseFlagBox flag={flag} />
        <EmptyState icon={Users} title="Broker summary & konsentrasi broker belum tersedia">
          Sumber data EzySaham belum menyediakan <TermTooltip term="broker-summary">broker summary</TermTooltip>, sehingga tidak ada
          penilaian broker yang ditampilkan.
        </EmptyState>
        <EmptyState icon={Globe} title="Foreign flow belum tersedia">
          Data <TermTooltip term="foreign-flow">arus dana asing</TermTooltip> belum tersedia dari sumber data saat ini.
        </EmptyState>
      </div>
    </div>
  );
}

// ── D. Dividen ───────────────────────────────────────────────────────────
export function DividendPanel({ fundamentals: f, price }: { fundamentals: Fundamentals | null; price: number }) {
  if (f?.dividendYield == null && !f?.dividendHistory.length) {
    return (
      <EmptyState icon={Building2} title="Belum ada data dividen">
        Saham ini tidak membagikan dividen dalam riwayat yang tersedia, atau datanya belum ada di sumber.
      </EmptyState>
    );
  }
  const dps = f.dividendPerShare;
  return (
    <div className="grid gap-x-8 gap-y-6 lg:grid-cols-2">
      <div className="space-y-4">
        <dl className="grid grid-cols-3 gap-3 text-sm">
          <Metric label={<TermTooltip term="dividend-yield">Yield</TermTooltip>} value={f.dividendYield == null ? "—" : `${formatNumber(f.dividendYield, 2)}%`} />
          <Metric label={<TermTooltip term="payout-ratio">Payout</TermTooltip>} value={f.payoutRatio == null ? "—" : `${formatNumber(f.payoutRatio, 0)}%`} />
          <Metric label={<TermTooltip term="dps">DPS (TTM)</TermTooltip>} value={dps == null ? "—" : formatNumber(dps, dps % 1 ? 2 : 0)} />
        </dl>
        {f.dividendHistory.length > 0 && (
          <Group title="Riwayat (tanggal ex-dividen)">
            <ul className="divide-y text-sm">
              {f.dividendHistory.slice(0, 8).map((d) => (
                <li key={d.date} className="flex justify-between py-1.5">
                  <span className="text-muted-foreground">{formatDate(d.date)}</span>
                  <span className="font-medium tabular-nums">Rp{formatNumber(d.amount, d.amount % 1 ? 2 : 0)}</span>
                </li>
              ))}
            </ul>
          </Group>
        )}
        <p className="text-xs text-muted-foreground">Tanggal pembayaran belum tersedia di sumber data. Yield dihitung dari dividen 12 bulan terakhir.</p>
      </div>
      <div>{dps != null && dps > 0 && <DividendCalculator dps={dps} price={price} />}</div>
    </div>
  );
}

// ── E. Berita & aksi korporasi ───────────────────────────────────────────
export function NewsPanel({ symbol, suspension }: { symbol: string; suspension: Suspension | null }) {
  return (
    <div className="space-y-4">
      {suspension && (
        <div className="rounded-xl border border-down/40 bg-down-soft p-4 text-[13px]">
          <p className="font-semibold text-down">Kemungkinan sedang disuspensi</p>
          <p className="mt-0.5 text-muted-foreground">
            {suspension.idleDays == null ? "Tidak ada transaksi dan harga tidak bergerak selama ≥ 1 bulan" : `Tidak ada transaksi selama ${suspension.idleDays} hari bursa`}
            {suspension.lastTraded ? ` (transaksi terakhir ${formatDate(suspension.lastTraded)})` : ""}. Status resmi ada di pengumuman BEI.
          </p>
        </div>
      )}
      <EmptyState icon={Newspaper} title="Berita & aksi korporasi belum tersedia di EzySaham">
        <p>
          Untuk informasi material resmi (RUPS, right issue, stock split, dividen), cek keterbukaan informasi {symbol} di situs BEI. Riwayat
          dividen ada di tab Dividen.
        </p>
        <a
          href="https://www.idx.co.id/id/perusahaan-tercatat/keterbukaan-informasi/"
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2 inline-flex items-center gap-1 font-medium text-primary hover:underline"
        >
          Keterbukaan informasi BEI <ExternalLink className="size-3.5" aria-hidden />
        </a>
      </EmptyState>
    </div>
  );
}
