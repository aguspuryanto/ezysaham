import type { ReactNode } from "react";
import { ChevronDown, Compass } from "lucide-react";
import { INTRADAY_NOTE, type StyleGuide, type StyleGuideItem } from "@/lib/styleGuide";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { InfoTip } from "@/components/ui/TermTooltip";
import { StatusChip, TONE_TEXT } from "./ui";

/**
 * Panduan per Gaya (lib/styleGuide.ts) — ringkas: satu kartu, tiga kolom (Intraday · Swing · Jangka Panjang).
 * Tiap kolom: status, satu kalimat alasan, maks. 3 angka kunci, dan satu baris yang ditunggu / batas rencana.
 * `details` (rincian skor, risiko & skenario) dilipat di bawah.
 */
export function StyleGuideCard({ guide, details }: { guide: StyleGuide; details?: ReactNode }) {
  return (
    <Card className="overflow-hidden p-0">
      <div className="flex flex-wrap items-baseline justify-between gap-2 px-4 pt-4 sm:px-5">
        <h2 className="flex items-center gap-1.5 text-sm font-semibold">
          <Compass className="size-4 text-primary" aria-hidden /> Panduan per gaya
          <InfoTip
            icon
            title="Cara membaca"
            body={`Layak dipertimbangkan = karakter saham cocok dan kondisinya mendukung sekarang. Tunggu = cocok, tetapi harga atau momennya belum pas. Tidak cocok = karakter atau risikonya tidak sesuai gaya ini. ${INTRADAY_NOTE} Bukan rekomendasi beli/jual.`}
          />
        </h2>
        {guide.asOf && <p className="text-xs text-muted-foreground">Data penutupan {formatDate(guide.asOf)}</p>}
      </div>

      <div className="grid divide-y px-4 sm:px-5 @3xl:grid-cols-3 @3xl:divide-x @3xl:divide-y-0">
        {guide.items.map((it) => (
          <GuideColumn key={it.key} it={it} />
        ))}
      </div>

      {details && (
        <details className="group border-t">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-2.5 text-xs font-medium text-muted-foreground hover:text-foreground sm:px-5 [&::-webkit-details-marker]:hidden">
            Rincian skor, risiko &amp; skenario
            <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden />
          </summary>
          <div className="border-t px-4 py-4 sm:px-5">{details}</div>
        </details>
      )}
    </Card>
  );
}

function GuideColumn({ it }: { it: StyleGuideItem }) {
  const showNote = it.note && it.status === "Layak dipertimbangkan";
  return (
    <div className="space-y-2 py-4 @3xl:px-4 @3xl:first:pl-0 @3xl:last:pr-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">
          {it.label} <span className="text-[11px] font-normal text-muted-foreground">· {it.horizon}</span>
        </h3>
        <StatusChip tone={it.tone}>{it.status}</StatusChip>
      </div>
      <p className="text-[13px] leading-snug">{it.headline}</p>
      {it.levels.length > 0 && (
        <dl className="space-y-0.5 text-xs">
          {it.levels.map((l) => (
            <div key={l.label} className="flex items-baseline justify-between gap-3">
              <dt className="text-muted-foreground">{l.label}</dt>
              <dd className={cn("text-right font-semibold tabular-nums", l.tone && TONE_TEXT[l.tone])}>{l.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {it.watch && (
        <p className="text-xs text-muted-foreground">
          <span className="font-semibold text-foreground">{it.watchLabel}:</span> {it.watch}
        </p>
      )}
      {showNote && <p className="text-[11px] text-muted-foreground">{it.note}</p>}
    </div>
  );
}
