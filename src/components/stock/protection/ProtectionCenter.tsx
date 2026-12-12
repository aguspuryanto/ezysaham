import Link from "next/link";
import { CheckCircle2, CircleHelp, ExternalLink, FileSearch, ShieldAlert, ShieldCheck, TriangleAlert } from "lucide-react";
import type { CorporateItem, ProtectionPillar, ProtectionResult } from "@/lib/protection";
import type { EwsResult } from "@/lib/ews";
import type { Tone } from "@/lib/tone";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { InfoTip } from "@/components/ui/TermTooltip";
import { StatusChip, TONE_DOT, TONE_SOFT, TONE_TEXT } from "@/components/stock/detail/ui";
import { MoreDetails } from "@/components/stock/detail/ReportSections";
import { ProtectionAlerts } from "./ProtectionAlerts";
import { PortfolioExposure } from "./PortfolioExposure";

/**
 * Investor Protection Center (docs/INVESTOR_PROTECTION.md). Urutan: ringkasan → skor & status →
 * peringatan → pilar risiko → informasi korporasi → eksposur portofolio → penjelasan → sumber & kelengkapan.
 * Semua angka deterministik dari lib/protection; tidak ada rekomendasi beli/jual.
 */
export function ProtectionCenter({
  result: r,
  currentPrice,
  stopLoss,
  sector,
}: {
  result: ProtectionResult;
  currentPrice: number;
  stopLoss: number | null;
  sector: string;
}) {
  return (
    <div className="space-y-4">
      <ProtectionSummary r={r} />

      <ProtectionAlerts symbol={r.symbol} alerts={r.alerts} asOf={r.asOf} />

      {(r.conflicts.length > 0 || r.consistency.length > 0) && (
        <Card className="space-y-2 p-4 sm:p-5">
          <h3 className="text-sm font-semibold">Kenapa skor-skor ini bisa berbeda?</h3>
          <ul className="list-disc space-y-1 pl-4 text-[13px] leading-relaxed text-muted-foreground">
            {r.consistency.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
          {r.conflicts.length > 0 && (
            <div className="rounded-lg border border-warn/40 bg-warn-soft p-3 text-xs text-warn">
              <p className="font-semibold">Data Conflict — sumber data tidak sejalan</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4">
                {r.conflicts.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      )}

      <PillarChart pillars={r.pillars} />

      <CorporateMonitor items={r.corporate} />

      <PortfolioExposure symbol={r.symbol} sector={sector} price={currentPrice} stopLoss={stopLoss} />

      <Explanation r={r} />

      <MoreDetails summary="Sumber & kelengkapan data" hint={`Kelengkapan ${r.completeness}% · dihitung ${formatDate(r.generatedAt)}`}>
        <div className="space-y-3 text-xs">
          <ul className="space-y-1">
            {r.sources.map((s) => (
              <li key={s.label} className="flex flex-wrap justify-between gap-x-3">
                <span>
                  <span className="font-semibold text-foreground">{s.label}</span> <span className="text-muted-foreground">— {s.detail}</span>
                </span>
                <span className="text-muted-foreground tabular-nums">{s.asOf ? `per ${formatDate(s.asOf)}` : "-"}</span>
              </li>
            ))}
          </ul>
          <div>
            <p className="font-semibold text-foreground">Belum tersedia di sumber data EzySaham (tidak dihitung, bukan nol)</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-muted-foreground">
              {r.dataGaps.map((g) => (
                <li key={g}>{g}</li>
              ))}
            </ul>
          </div>
          <p className="text-muted-foreground">
            Skor ini rancangan sistem bantu EzySaham, bukan standar resmi BEI/OJK, belum divalidasi dengan backtest, dan bukan jaminan saham akan naik atau turun.
          </p>
        </div>
      </MoreDetails>
    </div>
  );
}

function ScoreRing({ score, tone }: { score: number | null; tone: ProtectionResult["tone"] }) {
  const v = score ?? 0;
  const C = 2 * Math.PI * 34;
  return (
    <div className="relative size-24 shrink-0">
      <svg viewBox="0 0 80 80" className="size-24 -rotate-90" aria-hidden>
        <circle cx="40" cy="40" r="34" className="fill-none stroke-muted" strokeWidth="8" />
        {score != null && (
          <circle cx="40" cy="40" r="34" className={cn("fill-none", TONE_TEXT[tone])} stroke="currentColor" strokeWidth="8" strokeLinecap="round" strokeDasharray={`${(v / 100) * C} ${C}`} />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-bold tabular-nums">{score ?? "–"}</span>
        <span className="text-[10px] text-muted-foreground">/100</span>
      </div>
    </div>
  );
}

function ProtectionSummary({ r }: { r: ProtectionResult }) {
  const Icon = r.status === "Low" ? ShieldCheck : r.status === "Data Insufficient" ? CircleHelp : ShieldAlert;
  return (
    <Card className="space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-start gap-4">
        <ScoreRing score={r.score} tone={r.tone} />
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold">
              <Icon className={cn("size-4", TONE_TEXT[r.tone])} aria-hidden /> Investor Protection Score
            </h3>
            <InfoTip
              icon
              title="Cara membaca"
              body="Skor 100 poin: fundamental 30, risiko keuangan 20, informasi & korporasi 20, teknikal 15, likuiditas 10, valuasi 5. Makin tinggi makin terukur risikonya. Peringatan kritis mengalahkan skor; bila data < 50% lengkap, skor tidak ditampilkan."
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusChip tone={r.tone} className="px-2.5 py-1 text-sm">
              {r.statusLabel}
            </StatusChip>
            {r.band && <span className="text-xs text-muted-foreground">{r.band.label} — {r.band.guidance}</span>}
          </div>
          <p className="text-[13px] leading-relaxed text-foreground">{r.conclusion}</p>
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-5">
        <Stat label="Kelengkapan data" value={`${r.completeness}%`} tone={r.completeness >= 80 ? "good" : r.completeness >= 50 ? "warn" : "bad"} />
        <Stat label="Kritis" value={String(r.counts.CRITICAL)} tone={r.counts.CRITICAL ? "bad" : "neutral"} />
        <Stat label="Tinggi" value={String(r.counts.HIGH)} tone={r.counts.HIGH ? "bad" : "neutral"} />
        <Stat label="Sedang" value={String(r.counts.MEDIUM)} tone={r.counts.MEDIUM ? "warn" : "neutral"} />
        <Stat label="Data per" value={r.asOf ? formatDate(r.asOf) : "-"} tone="neutral" />
      </dl>

      {r.topRisks.length > 0 && (
        <div>
          <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Risiko terbesar</p>
          <ol className="mt-1 list-decimal space-y-0.5 pl-5 text-[13px]">
            {r.topRisks.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ol>
        </div>
      )}

      <div className="rounded-lg bg-muted/50 p-3">
        <p className="text-xs font-semibold text-foreground">Periksa sebelum mengambil keputusan</p>
        <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs leading-relaxed text-muted-foreground">
          {r.checks.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      </div>
    </Card>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone: ProtectionResult["tone"] }) {
  return (
    <div className="rounded-lg border px-2.5 py-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={cn("text-base font-bold tabular-nums", tone !== "neutral" && TONE_TEXT[tone])}>{value}</dd>
    </div>
  );
}

const PILLAR_STATUS: Record<"good" | "warn" | "bad" | "neutral", { label: string; Icon: typeof CheckCircle2 }> = {
  good: { label: "Aman", Icon: CheckCircle2 },
  warn: { label: "Waspada", Icon: TriangleAlert },
  bad: { label: "Berisiko", Icon: ShieldAlert },
  neutral: { label: "Data kurang", Icon: CircleHelp },
};

const pillarTone = (score: number | null) => (score == null ? "neutral" : score >= 70 ? "good" : score >= 45 ? "warn" : "bad");

/**
 * Chart risiko per pilar: bar horizontal 0–100 (makin panjang makin aman), garis bantu 45 & 70.
 * Warna status selalu disertai ikon + label; klik baris membuka tabel indikator (tampilan tabel).
 */
function PillarChart({ pillars }: { pillars: ProtectionPillar[] }) {
  return (
    <Card className="space-y-3 p-4 sm:p-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">Chart risiko per pilar</h3>
          <p className="text-xs text-muted-foreground">Skor 0–100, makin panjang makin aman. Klik baris untuk rincian indikator.</p>
        </div>
        <div className="flex gap-3 text-[11px] text-muted-foreground">
          {(["good", "warn", "bad"] as const).map((t) => {
            const { label, Icon } = PILLAR_STATUS[t];
            return (
              <span key={t} className="inline-flex items-center gap-1">
                <Icon className={cn("size-3", TONE_TEXT[t])} aria-hidden />
                {label} {t === "good" ? "≥ 70" : t === "warn" ? "45–69" : "< 45"}
              </span>
            );
          })}
        </div>
      </div>

      <div className="space-y-1">
        {pillars.map((p) => {
          const tone = pillarTone(p.score);
          const { label, Icon } = PILLAR_STATUS[tone];
          return (
            <details key={p.key} className="group rounded-lg">
              <summary
                title={`${p.label}: ${p.score == null ? "N/A" : `${p.score}/100`} · bobot ${p.weight} · data ${p.coverage}% lengkap`}
                className="grid cursor-pointer list-none grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 rounded-lg px-2 py-2 hover:bg-muted/50 sm:grid-cols-[minmax(0,13rem)_1fr_auto] [&::-webkit-details-marker]:hidden"
              >
                <span className="min-w-0">
                  <span className="block truncate text-[13px] font-medium">{p.label}</span>
                  <span className="block text-[11px] text-muted-foreground">
                    bobot {p.weight} · data {p.coverage}%
                  </span>
                </span>
                <span className="relative h-3 rounded-full bg-muted" aria-hidden>
                  <span className="absolute inset-y-0 left-[45%] w-px bg-border" />
                  <span className="absolute inset-y-0 left-[70%] w-px bg-border" />
                  {p.score != null && <span className={cn("absolute inset-y-0.5 left-0 rounded-r-[4px]", TONE_DOT[tone])} style={{ width: `${Math.max(2, p.score)}%` }} />}
                </span>
                <span className="flex w-28 items-center justify-end gap-1.5 text-right">
                  <Icon className={cn("size-3.5 shrink-0", TONE_TEXT[tone])} aria-hidden />
                  <span className="tabular-nums">
                    <span className="text-[13px] font-semibold">{p.score == null ? "N/A" : p.score}</span>
                    <span className="block text-[11px] leading-tight text-muted-foreground">{label}</span>
                  </span>
                </span>
              </summary>
              <IndicatorTable p={p} />
            </details>
          );
        })}
      </div>
      <div className="grid grid-cols-[minmax(0,9rem)_1fr_auto] gap-3 px-2 text-[10px] text-muted-foreground tabular-nums sm:grid-cols-[minmax(0,13rem)_1fr_auto]" aria-hidden>
        <span />
        <span className="relative h-3">
          <span className="absolute left-0">0</span>
          <span className="absolute left-[45%] -translate-x-1/2">45</span>
          <span className="absolute left-[70%] -translate-x-1/2">70</span>
          <span className="absolute right-0">100</span>
        </span>
        <span className="w-28" />
      </div>
    </Card>
  );
}

function IndicatorTable({ p }: { p: ProtectionPillar }) {
  return (
    <div className="mt-1 mb-2 overflow-x-auto rounded-lg border">
      <table className="w-full min-w-[560px] text-xs">
        <caption className="px-3 pt-2 text-left text-[11px] text-muted-foreground">{p.question}</caption>
        <thead className="bg-muted/40 text-left text-muted-foreground">
          <tr>
            <th className="px-3 py-2 font-medium">Indikator</th>
            <th className="px-3 py-2 font-medium">Nilai</th>
            <th className="px-3 py-2 font-medium">Pembanding</th>
            <th className="px-3 py-2 text-right font-medium">Skor</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {p.indicators.map((i) => (
            <tr key={i.key} className="align-top">
              <td className="px-3 py-2">
                <span className="font-medium text-foreground">{i.label}</span>
                <span className="block text-muted-foreground">{i.explanation}</span>
                <span className="block text-[11px] text-muted-foreground/80">
                  {i.source}
                  {i.asOf ? ` · ${formatDate(i.asOf)}` : ""}
                  {i.limitation ? ` · Keterbatasan: ${i.limitation}` : ""}
                </span>
              </td>
              <td className={cn("px-3 py-2 font-semibold tabular-nums", TONE_TEXT[i.tone])}>{i.value}</td>
              <td className="px-3 py-2 text-muted-foreground">{i.threshold}</td>
              <td className="px-3 py-2 text-right tabular-nums">{i.points == null ? (i.status === "NOT_APPLICABLE" ? "—" : "N/A") : `${i.points}/${i.weight}`}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const CERTAINTY: Record<CorporateItem["certainty"], { label: string; tone: ProtectionResult["tone"] }> = {
  verified: { label: "Terverifikasi", tone: "good" },
  computed: { label: "Dihitung dari data", tone: "warn" },
  not_checked: { label: "Belum diperiksa", tone: "neutral" },
};

function CorporateMonitor({ items: all }: { items: CorporateItem[] }) {
  // Topik yang belum diperiksa tidak ditampilkan (tetap tersedia untuk konteks Tanya AI).
  const items = all.filter((c) => c.state !== "not_checked");
  if (!items.length) return null;
  return (
    <Card className="space-y-3 p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold">
          <FileSearch className="size-4 text-primary" aria-hidden /> Informasi korporasi
        </h3>
        <InfoTip
          icon
          title="Tingkat kepastian"
          body="Terverifikasi = dari daftar/pengumuman resmi BEI. Dihitung dari data = indikasi dari harga/laporan, bukan pengumuman resmi. UMA bukan bukti pelanggaran; suspensi berarti saham tidak bisa dijual sementara."
        />
      </div>
      <ul className="divide-y text-xs">
        {items.map((c) => {
          const cert = CERTAINTY[c.certainty];
          return (
            <li key={c.key} className="flex flex-wrap items-start gap-x-3 gap-y-1 py-2">
              {c.state === "detected" ? (
                <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-warn" aria-label="Terdeteksi" />
              ) : c.state === "clear" ? (
                <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-up" aria-label="Tidak terdeteksi" />
              ) : (
                <CircleHelp className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-label="Belum diperiksa" />
              )}
              <span className="min-w-0 flex-1">
                <span className="font-medium text-foreground">{c.label}</span>
                <span className="block text-muted-foreground">{c.detail}</span>
                <span className="block text-[11px] text-muted-foreground/80">
                  {c.source}
                  {c.asOf ? ` · ${formatDate(c.asOf)}` : ""}
                </span>
              </span>
              <span className="flex items-center gap-2">
                <span className={cn("rounded px-1.5 py-0.5 text-[11px] font-medium", TONE_SOFT[cert.tone])}>{cert.label}</span>
                {c.url && (
                  <Link href={c.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 text-primary hover:underline">
                    BEI <ExternalLink className="size-3" aria-hidden />
                  </Link>
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function Explanation({ r }: { r: ProtectionResult }) {
  const e = r.explanation;
  const blocks: [string, string[]][] = [
    ["Fakta yang ditemukan", e.facts],
    ["Risiko utama", e.risks],
    ["Dampak potensial", e.impacts],
    ["Informasi yang belum tersedia", e.missing],
    ["Hal yang perlu dipantau", e.monitor],
    ["Sumber & tanggal", e.sources],
  ];
  return (
    <Card className="space-y-3 p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">Penjelasan untuk pemula</h3>
        <span className="text-[11px] text-muted-foreground">Disusun dari hasil hitung di atas · pertanyaan lanjutan: tombol Tanya AI</span>
      </div>
      <p className="text-[13px] leading-relaxed">{e.summary}</p>
      <div className="grid gap-3 @2xl:grid-cols-2">
        {blocks
          .filter(([, xs]) => xs.length)
          .map(([title, xs]) => (
            <div key={title}>
              <p className="text-xs font-semibold text-foreground">{title}</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs leading-relaxed text-muted-foreground">
                {xs.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </div>
          ))}
      </div>
    </Card>
  );
}

/** Kartu ringkas di sidebar: jawaban 30 detik — rendah/tinggi, jumlah peringatan, kelengkapan data. */
/**
 * verdictTone = warna Kesimpulan (verdict). Bila Kesimpulan merah tetapi kartu ini tidak, tampilkan penjelasan
 * agar pemula tidak bingung: kartu ini menilai perusahaannya, Kesimpulan juga menilai risiko memperdagangkan sahamnya.
 */
export function ProtectionSideCard({ result: r, ews, verdictTone }: { result: ProtectionResult; ews?: EwsResult | null; verdictTone?: Tone }) {
  const ewsTone = !ews?.level ? "neutral" : ews.level === "NORMAL" ? "good" : ews.level === "WATCH" ? "warn" : "bad";
  const differs = verdictTone === "bad" && r.tone !== "bad" && r.score != null;
  return (
    <Card className="space-y-3 p-4">
      <div className="space-y-0.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Proteksi Investor</h2>
          <a href="#analisis-proteksi" className="text-xs font-medium text-primary hover:underline">
            Rincian
          </a>
        </div>
        <p className="text-[11px] text-muted-foreground">Menilai kesehatan &amp; keterbukaan perusahaannya. Skor makin tinggi makin aman.</p>
      </div>
      <div className="flex items-center gap-3">
        <span className={cn("text-3xl font-bold tabular-nums", TONE_TEXT[r.tone])}>{r.score ?? "–"}</span>
        <div className="min-w-0">
          <StatusChip tone={r.tone}>{r.statusLabel}</StatusChip>
          <p className="mt-0.5 text-[11px] text-muted-foreground">Data {r.completeness}% lengkap</p>
        </div>
      </div>
      <div className="flex gap-1.5 text-[11px]">
        <span className={cn("rounded px-1.5 py-0.5 font-semibold", r.counts.CRITICAL ? TONE_SOFT.bad : TONE_SOFT.neutral)}>{r.counts.CRITICAL} kritis</span>
        <span className={cn("rounded px-1.5 py-0.5 font-semibold", r.counts.HIGH ? TONE_SOFT.bad : TONE_SOFT.neutral)}>{r.counts.HIGH} tinggi</span>
        <span className={cn("rounded px-1.5 py-0.5 font-semibold", r.counts.MEDIUM ? TONE_SOFT.warn : TONE_SOFT.neutral)}>{r.counts.MEDIUM} sedang</span>
      </div>
      {r.topRisks.length > 0 && (
        <ul className="list-disc space-y-0.5 pl-4 text-xs text-muted-foreground">
          {r.topRisks.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      )}
      {differs && (
        <p className="rounded-lg border border-warn/40 bg-warn-soft px-2.5 py-2 text-xs leading-relaxed">
          <span className="font-semibold">Kenapa berbeda dengan Kesimpulan?</span> Perusahaannya relatif sehat, tetapi sahamnya tetap berisiko
          diperdagangkan (lihat alasan di Kesimpulan). Untuk keputusan beli, ikuti Kesimpulan.
        </p>
      )}
      {ews && (
        <a href="#analisis-peringatan" className="flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs hover:bg-muted/50">
          <span className="text-muted-foreground">Peringatan dini (tekanan jual)</span>
          <span className={cn("font-semibold tabular-nums", TONE_TEXT[ewsTone])}>
            {ews.score ?? "–"}/100 · {ews.level ?? "Data kurang"}
          </span>
        </a>
      )}
    </Card>
  );
}
