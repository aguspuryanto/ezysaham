import { CircleCheck, ShieldCheck, TriangleAlert } from "lucide-react";
import type { StockVerdict } from "@/lib/stockVerdict";
import type { AqsResult } from "@/lib/aqs";
import type { EntrySignal } from "@/lib/entrySignal";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { InfoTip, TermTooltip } from "@/components/ui/TermTooltip";
import { TONE_BORDER, TONE_DOT, TONE_TEXT } from "./ui";

/**
 * Section 2: kesimpulan analisis EzySaham. Semua isi berasal dari analisis yang sudah ada
 * (lihat lib/stockVerdict.ts) — kartu ini hanya menyajikan, tidak menghitung skor baru.
 */
export function VerdictCard({
  verdict,
  signal,
  fundamentalScore,
  aqs,
  asOf,
  isLive,
}: {
  verdict: StockVerdict;
  signal: EntrySignal;
  fundamentalScore: number | null;
  aqs: AqsResult;
  asOf: string | null;
  isLive: boolean;
}) {
  const { overall } = verdict;
  return (
    <section aria-labelledby="verdict-title" className={cn("rounded-xl border border-l-4 bg-card p-4 shadow-xs sm:p-6", TONE_BORDER[overall.tone])}>
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 max-w-3xl space-y-1.5">
          <p className="flex items-center gap-1.5 text-xs font-medium tracking-wide text-muted-foreground uppercase">
            <ShieldCheck className="size-3.5 text-primary" aria-hidden /> EzySaham Verdict
            <InfoTip
              icon
              title="Cara verdict disusun"
              body="Gabungan analisis otomatis EzySaham: kualitas fundamental, valuasi terhadap harga wajar, tren teknikal, dan detektor anomali risiko. Ini kesimpulan sistem dari data, bukan rekomendasi investasi personal."
            />
          </p>
          <h2 id="verdict-title" className={cn("text-2xl font-bold tracking-tight", TONE_TEXT[overall.tone])}>
            {overall.label}
          </h2>
          <p className="text-[15px] leading-relaxed text-foreground">{verdict.summary}</p>
          <p className="text-[13px] leading-relaxed text-muted-foreground">{overall.reason}</p>
        </div>

        <dl className="flex shrink-0 gap-5 text-right tabular-nums">
          <Score label={<TermTooltip term="skor-fundamental">Skor fundamental</TermTooltip>} value={fundamentalScore} />
          <Score
            label={
              <InfoTip title="Skor kualitas" body="Persentase rasio keuangan yang lolos checklist kualitas (ROE, margin, pertumbuhan, utang, likuiditas). 0–100.">
                Skor kualitas
              </InfoTip>
            }
            value={signal.checks.length ? signal.quality : null}
          />
          <Score label={<TermTooltip term="aqs">AQS</TermTooltip>} value={aqs.score} />
        </dl>
      </div>

      <dl className="mt-5 grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border lg:grid-cols-4">
        {verdict.conditions.map((c) => (
          <div key={c.label} className="bg-card p-3">
            <dt className="text-xs text-muted-foreground">{c.label}</dt>
            <dd className="mt-0.5">
              <span className="flex items-center gap-1.5 text-sm font-semibold">
                <span className={cn("size-2 shrink-0 rounded-full", TONE_DOT[c.tone])} aria-hidden />
                {c.value}
              </span>
              <span className="mt-0.5 block text-xs text-muted-foreground">{c.detail}</span>
            </dd>
          </div>
        ))}
      </dl>

      <div className="mt-5 grid gap-5 md:grid-cols-2">
        <FactorList
          title="Faktor pendukung"
          items={verdict.positives}
          empty="Belum ada faktor pendukung yang menonjol dari data."
          icon={<CircleCheck className="mt-0.5 size-4 shrink-0 text-up" aria-hidden />}
        />
        <FactorList
          title="Perlu diwaspadai"
          items={verdict.risks}
          empty="Tidak ada risiko menonjol dari data yang tersedia."
          icon={<TriangleAlert className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden />}
        />
      </div>

      <p className="mt-5 border-t pt-3 text-xs leading-relaxed text-muted-foreground">
        Data penutupan per {formatDate(asOf)}
        {isLive ? " · harga intraday Yahoo Finance (tertunda ±10 mnt)" : ""} · Sumber: Pasardana & Yahoo Finance. Analisis otomatis
        sebagai bahan pertimbangan, bukan rekomendasi jual atau beli.
      </p>
    </section>
  );
}

function Score({ label, value }: { label: React.ReactNode; value: number | null }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-2xl font-bold">{value ?? <span className="text-base font-medium text-muted-foreground">—</span>}</dd>
    </div>
  );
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
              <span className="text-muted-foreground">{t}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-[13px] text-muted-foreground">{empty}</p>
      )}
    </div>
  );
}
