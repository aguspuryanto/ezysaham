import { ArrowDown, Briefcase, CircleCheck, Scale, ShieldAlert, ShieldCheck, TrendingUp, TriangleAlert, type LucideIcon } from "lucide-react";
import type { PriceCheck } from "@/lib/priceCheck";
import type { StockAnalysis, StockClass, Tone } from "@/lib/stockAnalysis";
import { formatDate, formatPercent, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { InfoTip } from "@/components/ui/TermTooltip";
import { TONE_BORDER, TONE_DOT, TONE_TEXT } from "./ui";

/**
 * Section 2: ringkasan EzySaham Verdict untuk investor pemula — satu kesimpulan dalam bahasa sehari-hari,
 * empat pilar sederhana, dan maksimal 3 hal baik + 3 hal yang perlu diwaspadai.
 * Rincian angka, skenario & sumber ada di tab "Skor & Skenario" (VerdictDetail).
 */

/** Terjemahan kelas verdict ke bahasa sehari-hari. */
export const PLAIN_VERDICT: Record<StockClass, string> = {
  "Quality Uptrend": "Bisnis bagus, harga sedang naik",
  "Quality Stock, Wait": "Bisnis bagus, harga belum mendukung",
  "Speculative Momentum": "Harga naik, tapi bisnis belum mendukung",
  "Potential Recovery": "Ada tanda pemulihan, belum pasti",
  "Avoid / High Risk": "Risiko tinggi",
};

export function VerdictCard({ analysis, price }: { analysis: StockAnalysis; price: PriceCheck }) {
  const { fundamental: F, momentum: M, risk: R, verdict: V, meta } = analysis;
  const { positives, cautions } = keyFactors(analysis);

  return (
    <section aria-labelledby="verdict-title" className={cn("space-y-5 rounded-xl border border-l-4 bg-card p-4 shadow-xs sm:p-6", TONE_BORDER[V.tone])}>
      {/* Kesimpulan */}
      <div className="space-y-2">
        <p className="flex items-center gap-1.5 text-xs font-medium tracking-wide text-muted-foreground uppercase">
          <ShieldCheck className="size-3.5 text-primary" aria-hidden /> Kesimpulan EzySaham
          <InfoTip
            icon
            title="Cara kesimpulan disusun"
            body="Kualitas bisnis dan tren harga dinilai terpisah, lalu digabung dengan tingkat risiko. Kenaikan harga tidak dianggap bisnis membaik, dan volume besar tidak dianggap bukti 'bandar masuk'. Ini kesimpulan sistem dari data, bukan rekomendasi jual atau beli."
          />
        </p>
        <h2 id="verdict-title" className={cn("text-2xl leading-tight font-bold tracking-tight sm:text-[28px]", TONE_TEXT[V.tone])}>
          {PLAIN_VERDICT[V.verdict]}
        </h2>
        <p className="text-xs text-muted-foreground">
          Kategori: <span className="font-medium text-foreground">{V.verdict}</span> · keyakinan data {V.confidence.toLowerCase()}
        </p>
        <p className="max-w-3xl text-[15px] leading-relaxed text-foreground">{V.investor}</p>
      </div>

      {/* 4 pilar */}
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Pillar icon={Briefcase} title="Kualitas bisnis" value={F.label} tone={F.tone} score={F.score} hint="Dari laba, pertumbuhan, utang, arus kas, dan dividen." />
        <Pillar icon={TrendingUp} title="Tren harga" value={M.label} tone={M.tone} score={M.score} hint="Arah harga 1 hari–1 bulan dan posisi terhadap rata-ratanya." />
        <Pillar
          icon={Scale}
          title="Harga saat ini"
          value={price.label}
          tone={price.tone}
          score={null}
          hint={
            price.diffPct == null
              ? "Nilai wajar tidak dapat dihitung."
              : `${formatPercent(Math.abs(price.diffPct), 0, false)} ${price.diffPct >= 0 ? "di atas" : "di bawah"} nilai wajar ${formatPrice(price.fair)}.`
          }
        />
        <Pillar icon={ShieldAlert} title="Tingkat risiko" value={R.level} tone={R.tone} score={R.score} invert hint="Dari likuiditas, ayunan harga, spekulasi, dan kelengkapan data." />
      </dl>

      {/* Hal baik & hati-hati */}
      <div className="grid gap-5 md:grid-cols-2">
        <FactorList title="Yang bagus" items={positives} empty="Belum ada hal yang menonjol dari data." icon={<CircleCheck className="mt-0.5 size-4 shrink-0 text-up" aria-hidden />} />
        <FactorList title="Perlu hati-hati" items={cautions} empty="Tidak ada risiko menonjol dari data yang tersedia." icon={<TriangleAlert className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden />} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3 text-xs text-muted-foreground">
        <p>
          Data per {formatDate(meta.priceAsOf)} · laporan keuangan s.d. {formatDate(meta.reportDate)} · Pasardana & Yahoo Finance. Bukan rekomendasi jual atau beli.
        </p>
        <a href="#analisis-skor" className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
          Lihat skor & skenario lengkap <ArrowDown className="size-3.5" aria-hidden />
        </a>
      </div>
    </section>
  );
}

function Pillar({ icon: Icon, title, value, tone, score, hint, invert }: { icon: LucideIcon; title: string; value: string; tone: Tone; score: number | null; hint: string; invert?: boolean }) {
  return (
    <div className="rounded-lg border bg-card p-3">
      <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon className="size-3.5" aria-hidden /> {title}
      </dt>
      <dd className="mt-1">
        <span className={cn("block text-base font-semibold", TONE_TEXT[tone])}>{value}</span>
        {score != null && (
          <span className="mt-1.5 flex items-center gap-2" title={`${score}/100${invert ? " — makin tinggi makin berisiko" : ""}`}>
            <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
              <span className={cn("block h-full rounded-full", TONE_DOT[tone])} style={{ width: `${score}%` }} />
            </span>
            <span className="text-[11px] text-muted-foreground tabular-nums">{score}</span>
          </span>
        )}
        <span className="mt-1.5 block text-[11px] leading-snug text-muted-foreground">{hint}</span>
      </dd>
    </div>
  );
}

/** Hal menonjol dari hasil engine: indikator berpoin ≥ 80% bobot & kategori risiko ≥ 55. */
function keyFactors(a: StockAnalysis): { positives: string[]; cautions: string[] } {
  const positives = [...a.fundamental.items, ...a.momentum.items]
    .filter((i) => i.status === "OK" && i.points != null && i.points >= i.weight * 0.8)
    .sort((x, y) => y.weight - x.weight)
    .slice(0, 3)
    .map((i) => `${i.label}: ${i.value}`);
  const cautions = a.risk.items
    .filter((r) => r.score != null && r.score >= 55)
    .sort((x, y) => y.score! - x.score!)
    .slice(0, 3)
    .map((r) => `${r.label.replace("Risiko ", "")} ${r.level.toLowerCase()} — ${(r.reasons.find((s) => s.kind === "fakta") ?? r.reasons[0])?.text ?? ""}`);
  return { positives, cautions };
}

function FactorList({ title, items, empty, icon }: { title: string; items: string[]; empty: string; icon: React.ReactNode }) {
  return (
    <div>
      <h3 className="text-sm font-semibold">{title}</h3>
      {items.length ? (
        <ul className="mt-2 space-y-1.5 text-[13px] leading-relaxed">
          {items.map((t) => (
            <li key={t} className="flex gap-2">
              {icon}
              <span className="text-foreground/85">{t}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-[13px] text-muted-foreground">{empty}</p>
      )}
    </div>
  );
}
