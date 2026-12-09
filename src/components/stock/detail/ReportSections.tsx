import type { ReactNode } from "react";
import { ChevronDown, ExternalLink, LoaderCircle, Sparkles } from "lucide-react";
import type { EvidenceKind, StockClass } from "@/lib/stockAnalysis";
import type { Tone } from "@/lib/stockVerdict";
import type { PriceCheck } from "@/lib/priceCheck";
import type { ProfileAi } from "@/lib/ai/profileAi";
import type { Line, StockReport, StyleFit, TrendRead } from "@/lib/stockReport";
import { formatDate, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { InfoTip } from "@/components/ui/TermTooltip";
import { StatusChip, TONE_BORDER, TONE_DOT, TONE_TEXT } from "./ui";

/**
 * Kartu-kartu laporan analisis saham (docs/ANALISA_SAHAM_AI.md) — isi dari lib/stockReport.ts.
 * Komponen server tanpa state. Prinsip: tiap informasi tampil SEKALI, dengan teks sesingkat mungkin.
 */

const KIND_LABEL: Record<EvidenceKind, string> = { fakta: "Fakta", indikasi: "Indikasi", hipotesis: "Hipotesis" };
const KIND_STYLE: Record<EvidenceKind, string> = {
  fakta: "bg-muted text-foreground/80",
  indikasi: "bg-warn-soft text-warn",
  hipotesis: "border border-dashed text-muted-foreground",
};

function Kind({ kind }: { kind: EvidenceKind }) {
  return <span className={cn("mt-px shrink-0 rounded px-1.5 py-px text-[10px] font-semibold uppercase", KIND_STYLE[kind])}>{KIND_LABEL[kind]}</span>;
}

/** Label verdict (Stock Analysis Engine) dalam bahasa sehari-hari. */
const VERDICT_PLAIN: Record<StockClass, string> = {
  "Quality Uptrend": "Bisnis bagus & harga sedang naik",
  "Quality Stock, Wait": "Bisnis bagus, tunggu momen yang lebih baik",
  "Speculative Momentum": "Spekulatif — naik karena momentum",
  "Potential Recovery": "Berpotensi pulih, belum terbukti",
  "Avoid / High Risk": "Sebaiknya dihindari — risiko tinggi",
};

const HEALTH_LABEL: Record<Tone, string> = { good: "Sehat", warn: "Cukup", bad: "Lemah", neutral: "Data kurang" };
const TREND_LABEL: Record<TrendRead["label"], string> = { Uptrend: "Naik", Downtrend: "Turun", Sideways: "Mendatar", "Data kurang": "Data kurang" };

/**
 * Kartu kesimpulan di sidebar: verdict + 4 jawaban singkat + risiko utama. Legenda warna & label bukti di InfoTip.
 */
export function SummaryCard({ report, verdict, price }: { report: StockReport; verdict: { verdict: StockClass; tone: Tone }; price: PriceCheck }) {
  const best = report.conclusion.best;
  const rows: { q: string; a: string; tone: Tone }[] = [
    { q: "Keuangan", a: HEALTH_LABEL[report.fundamental.tone], tone: report.fundamental.tone },
    { q: "Harga", a: price.label, tone: price.tone },
    { q: "Tren harian", a: TREND_LABEL[report.technical.daily.label], tone: report.technical.daily.tone },
    { q: "Cocok untuk", a: best?.label ?? "Belum ada", tone: best?.tone ?? "neutral" },
  ];
  const risks = report.conclusion.risks.slice(0, 3);
  return (
    <Card className="space-y-4 p-4">
      <div className="space-y-1.5">
        <h2 className="flex items-center gap-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          Kesimpulan
          <InfoTip
            icon
            title="Cara membaca"
            body="Hijau = baik, kuning = perlu dicermati, merah = waspada. Label Fakta = angka dari data, Indikasi = tafsiran aturan (bisa keliru), Hipotesis = belum terjadi."
          />
        </h2>
        <StatusChip tone={verdict.tone} className="px-2.5 py-1 text-sm whitespace-normal">
          {VERDICT_PLAIN[verdict.verdict]}
        </StatusChip>
      </div>
      <dl className="divide-y text-[13px]">
        {rows.map((r) => (
          <div key={r.q} className="flex items-center justify-between gap-3 py-2">
            <dt className="text-muted-foreground">{r.q}</dt>
            <dd className={cn("flex items-center gap-1.5 text-right font-semibold", TONE_TEXT[r.tone])}>
              <span className={cn("size-2 rounded-full", TONE_DOT[r.tone])} aria-hidden />
              {r.a}
            </dd>
          </div>
        ))}
      </dl>
      {risks.length > 0 && (
        <div>
          <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Waspadai</h3>
          <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-foreground/85">
            {risks.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}

// ── 1 ──────────────────────────────────────────────────────────────────
/**
 * ai = ringkasan AI dari profil Yahoo (lib/ai/profileAi.ts); null = tidak tersedia → versi aturan dari klasifikasi BEI.
 * pending = AI sedang menyusun (fallback Suspense).
 */
export function ProfileCard({
  report,
  symbol,
  ai = null,
  yahooIndustry = null,
  pending = false,
}: {
  report: StockReport;
  symbol: string;
  ai?: ProfileAi | null;
  yahooIndustry?: string | null;
  pending?: boolean;
}) {
  const p = report.profile;
  const business = ai?.business ?? p.business;
  const drivers = ai?.drivers.length ? ai.drivers : p.drivers;
  return (
    <Card className="grid gap-6 p-4 sm:p-5 @xl:grid-cols-2">
      <div className="space-y-2 text-[13px]">
        <h3 className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          Bisnis
          {ai && (
            <span className="inline-flex items-center gap-1 rounded bg-violet-500/10 px-1.5 py-px text-[10px] font-semibold tracking-normal text-violet-600 normal-case dark:text-violet-400">
              <Sparkles className="size-3" aria-hidden /> Ringkasan AI
            </span>
          )}
        </h3>
        <p className="font-medium">{business}</p>
        {pending && (
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <LoaderCircle className="size-3.5 animate-spin" aria-hidden /> Menyusun ringkasan bisnis terkini…
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          Klasifikasi BEI: {p.sector}
          {(ai?.yahooIndustry ?? yahooIndustry) && <> · Yahoo Finance: {ai?.yahooIndustry ?? yahooIndustry}</>}
        </p>
        {ai?.differsFromIdx && (
          <p className="rounded-md bg-warn-soft px-2.5 py-1.5 text-xs text-warn">
            <span className="font-semibold">Bisnis terkini berbeda dari klasifikasi BEI.</span> {ai.idxNote ?? "Klasifikasi resmi bisa tertinggal dari bisnis terbaru emiten."}
          </p>
        )}
        {drivers.length > 0 && (
          <>
            <p className="flex items-center gap-1.5 pt-1 font-medium">
              Penggerak utama pendapatan
              <InfoTip icon title="Penggerak pendapatan" body="Faktor yang umumnya menggerakkan pendapatan di bisnis seperti ini (pengetahuan umum industri), bukan kutipan dari laporan emiten." />
            </p>
            <ul className="list-disc space-y-0.5 pl-4 text-foreground/85">
              {drivers.map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ul>
          </>
        )}
        {ai && <p className="text-[11px] text-muted-foreground">Diringkas AI dari deskripsi perusahaan di Yahoo Finance; bisa keliru — cek situs resmi emiten.</p>}
      </div>
      <div className="space-y-2 text-[13px]">
        <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Katalis & agenda (3 bulan)</h3>
        {p.catalysts.length ? (
          <ul className="space-y-2">
            {p.catalysts.map((c) => (
              <CatalystItem key={c.text} line={c} />
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">Tidak ada agenda terdeteksi.</p>
        )}
        <a
          href="https://www.idx.co.id/id/perusahaan-tercatat/keterbukaan-informasi/"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-0.5 pt-1 text-xs font-medium text-primary hover:underline"
        >
          Berita & keterbukaan informasi {symbol} di BEI <ExternalLink className="size-3" aria-hidden />
        </a>
      </div>
    </Card>
  );
}

function CatalystItem({ line }: { line: Line }) {
  return (
    <li className="flex items-start gap-2">
      <Kind kind={line.kind} />
      <span className={cn(line.tone === "bad" && "text-down")}>
        {line.date && <span className="font-medium">{formatDate(line.date)} · </span>}
        {line.text}
      </span>
    </li>
  );
}

// ── 2 ──────────────────────────────────────────────────────────────────
export function FundamentalSummaryCard({ report }: { report: StockReport }) {
  const f = report.fundamental;
  return (
    <Card className="min-w-0 space-y-3 p-4 sm:p-5">
      <p className="text-[13px] leading-relaxed">{f.summary}</p>
      <div className="overflow-x-auto">
        <table className="w-full text-[13px]">
          <thead className="text-xs text-muted-foreground">
            <tr className="text-left">
              <th className="py-1.5 pr-3 font-medium">Indikator</th>
              <th className="py-1.5 pr-3 text-right font-medium">Nilai</th>
              <th className="hidden py-1.5 pr-3 text-right font-medium sm:table-cell">Pembanding</th>
              <th className="py-1.5 font-medium">Artinya</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {f.rows.map((r) => (
              <tr key={r.label} className="align-top">
                <td className="py-2 pr-3 whitespace-nowrap">
                  <span className={cn("mr-1.5 inline-block size-1.5 rounded-full align-middle", TONE_DOT[r.tone])} aria-hidden />
                  {r.label}
                </td>
                <td className={cn("py-2 pr-3 text-right font-semibold whitespace-nowrap tabular-nums", r.tone !== "neutral" && TONE_TEXT[r.tone])}>{r.value}</td>
                <td className="hidden py-2 pr-3 text-right whitespace-nowrap text-muted-foreground tabular-nums sm:table-cell">{r.compare ?? "—"}</td>
                <td className="py-2 text-foreground/85">
                  {r.note}
                  {r.compare && <span className="block text-xs text-muted-foreground sm:hidden">{r.compare}</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {f.period && <p className="text-[11px] text-muted-foreground">Laporan keuangan: {f.period} (Yahoo Finance). PER, PBV, ROE: penutupan Pasardana.</p>}
    </Card>
  );
}

// ── 3 ──────────────────────────────────────────────────────────────────
export function TechnicalSideCard({ report, price }: { report: StockReport; price: number }) {
  const t = report.technical;
  return (
    <Card className="flex flex-col gap-4 p-4 text-[13px]">
      <div className="space-y-2">
        <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Tren harga</h3>
        {[
          { label: "Harian", r: t.daily },
          { label: "Mingguan", r: t.weekly },
        ].map(({ label, r }) => (
          <p key={label} title={r.text} className={cn("flex items-center justify-between gap-2 rounded-lg border border-l-4 px-2.5 py-2", TONE_BORDER[r.tone])}>
            <span className="font-medium">{label}</span>
            <span className={cn("text-xs font-semibold", TONE_TEXT[r.tone])}>{TREND_LABEL[r.label]}</span>
          </p>
        ))}
      </div>

      {t.levels.length > 0 && (
        <div className="space-y-1">
          <h3 className="flex items-center gap-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            Level penting
            <InfoTip
              icon
              title="Support & resistance"
              body="Teknikal = titik balik harga harian 6 bulan terakhir. Psikologis = angka bulat yang sering jadi patokan pelaku pasar. Bukan jaminan — level bisa ditembus."
            />
          </h3>
          <ul className="divide-y">
            {t.levels.map((l) => (
              <li key={`${l.label}-${l.value}`} className="flex items-center justify-between gap-2 py-1.5">
                <span>
                  <span className={l.kind === "resistance" ? "text-up" : "text-down"}>{l.kind === "resistance" ? "R" : "S"}</span> {l.label}
                </span>
                <span className="text-right tabular-nums">
                  <span className="font-semibold">{formatPrice(l.value)}</span>
                  <span className="ml-1.5 text-xs text-muted-foreground">
                    {(((l.value - price) / price) * 100).toLocaleString("id-ID", { maximumFractionDigits: 1, signDisplay: "always" })}%
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="space-y-1">
        <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase" title={t.liquidity.text}>Likuiditas</h3>
        <p className="flex items-center justify-between gap-2">
          <span className={cn("font-semibold", TONE_TEXT[t.liquidity.tone])}>{t.liquidity.label}</span>
          {t.liquidity.avgVolumeLots != null && (
            <span className="text-xs text-muted-foreground tabular-nums">±{Math.round(t.liquidity.avgVolumeLots).toLocaleString("id-ID")} lot/hari</span>
          )}
        </p>
      </div>
    </Card>
  );
}

// ── 4 ──────────────────────────────────────────────────────────────────
export function StyleFitCards({ styles }: { styles: StyleFit[] }) {
  return (
    <div className="grid gap-4 @2xl:grid-cols-3">
      {styles.map((s) => (
        <Card key={s.key} className={cn("space-y-3 border-l-4 p-4 text-[13px] sm:p-5", TONE_BORDER[s.tone])}>
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="font-semibold">{s.label}</h3>
              <p className="text-xs text-muted-foreground">{s.horizon}</p>
            </div>
            <StatusChip tone={s.tone}>{s.rating}</StatusChip>
          </div>
          <ul className="list-disc space-y-1 pl-4 text-foreground/85">
            {s.reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
          <p className="rounded-md bg-muted/60 px-2.5 py-1.5 text-xs">
            <span className="font-semibold">Risiko utama:</span> {s.risk}
          </p>
        </Card>
      ))}
    </div>
  );
}


/** Rincian untuk yang ingin mendalami — tertutup secara default agar halaman tetap ringkas bagi pemula. */
export function MoreDetails({ summary, hint, children }: { summary: string; hint?: string; children: ReactNode }) {
  return (
    <details className="group rounded-xl border bg-card shadow-xs">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 px-4 py-3 sm:px-5 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">{summary}</span>
          {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
        </span>
        <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="border-t p-4 sm:p-5">{children}</div>
    </details>
  );
}
