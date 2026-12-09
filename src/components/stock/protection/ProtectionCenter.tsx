import Link from "next/link";
import { CheckCircle2, CircleHelp, ExternalLink, FileSearch, ShieldAlert, ShieldCheck, TriangleAlert } from "lucide-react";
import type { CorporateItem, ProtectionPillar, ProtectionResult } from "@/lib/protection";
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

      <div className="space-y-2">
        <h3 className="text-sm font-semibold">Rincian risiko per pilar</h3>
        {r.pillars.map((p) => (
          <PillarDetails key={p.key} p={p} />
        ))}
      </div>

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

function PillarDetails({ p }: { p: ProtectionPillar }) {
  const tone = p.score == null ? "neutral" : p.score >= 70 ? "good" : p.score >= 45 ? "warn" : "bad";
  return (
    <details className="group rounded-xl border bg-card shadow-xs">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
        <span className={cn("size-2.5 shrink-0 rounded-full", TONE_DOT[tone])} aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">
            {p.label} <span className="font-normal text-muted-foreground">· bobot {p.weight}</span>
          </span>
          <span className="block text-xs text-muted-foreground">{p.question}</span>
        </span>
        <span className="text-right tabular-nums">
          <span className={cn("block text-sm font-bold", TONE_TEXT[tone])}>{p.score == null ? "N/A" : `${p.score}/100`}</span>
          <span className="block text-[11px] text-muted-foreground">data {p.coverage}%</span>
        </span>
      </summary>
      <div className="overflow-x-auto border-t">
        <table className="w-full min-w-[560px] text-xs">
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
    </details>
  );
}

const CERTAINTY: Record<CorporateItem["certainty"], { label: string; tone: ProtectionResult["tone"] }> = {
  verified: { label: "Terverifikasi", tone: "good" },
  computed: { label: "Dihitung dari data", tone: "warn" },
  not_checked: { label: "Belum diperiksa", tone: "neutral" },
};

function CorporateMonitor({ items }: { items: CorporateItem[] }) {
  return (
    <Card className="space-y-3 p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold">
          <FileSearch className="size-4 text-primary" aria-hidden /> Informasi korporasi
        </h3>
        <InfoTip
          icon
          title="Tingkat kepastian"
          body="Terverifikasi = dari daftar/pengumuman resmi BEI. Dihitung dari data = indikasi dari harga/laporan, bukan pengumuman resmi. Belum diperiksa = EzySaham belum punya sumber otomatis — buka tautan BEI. UMA bukan bukti pelanggaran; suspensi berarti saham tidak bisa dijual sementara."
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
export function ProtectionSideCard({ result: r }: { result: ProtectionResult }) {
  return (
    <Card className="space-y-3 p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Proteksi Investor</h2>
        <a href="#analisis-proteksi" className="text-xs font-medium text-primary hover:underline">
          Rincian
        </a>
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
    </Card>
  );
}
