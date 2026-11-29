import Link from "next/link";
import { ChevronDown, CircleAlert, CircleCheck, Info, ScanSearch, Sparkles, TriangleAlert } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/misc";
import { TermTooltip } from "@/components/ui/TermTooltip";
import type { BedahSection, PointTone } from "@/lib/bedahData";
import type { BedahResult } from "@/lib/bedahAi";
import type { TermId } from "@/lib/glossary";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ShareActions } from "./ShareActions";

const TONE: Record<PointTone, { icon: typeof Info; className: string; label: string }> = {
  danger: { icon: TriangleAlert, className: "text-down", label: "Risiko tinggi" },
  warn: { icon: CircleAlert, className: "text-warn", label: "Perlu diperhatikan" },
  // Biru netral, bukan hijau primary: hijau di aplikasi ini berarti "baik/naik".
  info: { icon: Info, className: "text-sky-600 dark:text-sky-400", label: "Informasi" },
  good: { icon: CircleCheck, className: "text-up", label: "Tidak ada masalah" },
};

/** Versi teks polos untuk disalin / dibagikan ke media sosial. */
function toPlainText(symbol: string, sections: BedahSection[], asOf: string | null) {
  const body = sections
    .map((sec, i) => [`${i + 1}. ${sec.title}`, ...sec.points.map((p) => `• ${p.lead ? `${p.lead}: ` : ""}${p.text}`)].join("\n"))
    .join("\n\n");
  return `Bedah Data ${symbol} — EzySaham\nData per ${formatDate(asOf)}\n\n${body}\n\nBahan belajar, bukan rekomendasi jual/beli.`;
}

/** Narasi edukatif (AI atau aturan): kontradiksi data, fundamental vs harga, dan sinyal risiko. */
export function BedahDataCard({ symbol, result, asOf }: { symbol: string; result: BedahResult; asOf: string | null }) {
  const sections: BedahSection[] = result.sections;
  const ai = result.source === "ai";
  // Istilah dari semua bagian digabung jadi satu baris di bawah kartu
  const terms: TermId[] = [...new Set(sections.flatMap((s) => s.terms))];
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2 text-base">
          <ScanSearch className="size-4 text-primary" /> Analisis Mendalam · Bedah Data {symbol}
          {ai && (
            <span className="inline-flex items-center gap-1 rounded-md bg-violet-500/10 px-1.5 py-0.5 text-xs font-medium text-violet-600 dark:text-violet-400">
              <Sparkles className="size-3" aria-hidden /> AI
            </span>
          )}
        </CardTitle>
        <p className="mt-1 text-xs text-muted-foreground">
          Penjelasan naratif: data yang janggal, apakah harga sejalan dengan kinerja, dan sinyal risiko. Buka bagian yang ingin dibaca.
        </p>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="divide-y rounded-xl border">
          {sections.map((sec, i) => (
            <details key={sec.key} open={i === 0} className="group">
              <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-semibold [&::-webkit-details-marker]:hidden">
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-muted text-xs tabular-nums">{i + 1}</span>
                <span id={`bedah-${sec.key}`} className="flex-1">{sec.title}</span>
                <span className="text-xs font-normal text-muted-foreground">{sec.points.length} poin</span>
                <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
              </summary>
              <ul className="space-y-2 px-4 pb-4" aria-labelledby={`bedah-${sec.key}`}>
                {sec.points.map((p) => {
                  const t = TONE[p.tone];
                  const Icon = t.icon;
                  return (
                    <li key={p.text} className="flex gap-2.5 text-sm leading-relaxed">
                      <Icon className={cn("mt-0.5 size-4 shrink-0", t.className)} aria-label={t.label} />
                      <p className="text-muted-foreground">
                        {p.lead && <span className={cn("font-semibold", t.className)}>{p.lead}: </span>}
                        {p.text}
                      </p>
                    </li>
                  );
                })}
              </ul>
            </details>
          ))}
        </div>
        <ShareActions
          title={`Bedah Data ${symbol} — EzySaham`}
          text={toPlainText(symbol, sections, asOf)}
          teaser={`Bedah Data ${symbol} di EzySaham: data yang janggal, harga vs kinerja, dan sinyal risiko yang perlu diwaspadai.`}
          path={`/stock/${symbol}`}
        />
        <p className="border-t pt-3 text-[11px] leading-relaxed text-muted-foreground">
          {ai ? (
            <>
              Ditulis AI ({result.model}) dari data per {formatDate(asOf)}, lalu diperiksa otomatis agar tidak berisi ajakan jual/beli. AI bisa
              keliru, jadi cocokkan dengan angka di atas.
            </>
          ) : (
            <>Disusun otomatis dari data per {formatDate(asOf)} dengan aturan tetap, bukan oleh analis.</>
          )}{" "}
          Ini bahan belajar, bukan rekomendasi jual/beli. Istilah lain ada di{" "}
          <Link href="/glosarium" className="font-medium text-primary hover:underline">glosarium</Link>.
        </p>
        {terms.length > 0 && (
          <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
            <span>Pelajari:</span>
            {terms.map((id) => (
              <TermTooltip key={id} term={id} />
            ))}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

export function BedahDataSkeleton({ symbol }: { symbol: string }) {
  return (
    <Card aria-busy="true">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ScanSearch className="size-4 text-primary" /> Analisis Mendalam · Bedah Data {symbol}
        </CardTitle>
        <p className="mt-1 text-xs text-muted-foreground">Menyusun narasi dari data terbaru…</p>
      </CardHeader>
      <CardContent className="space-y-5">
        {[0, 1, 2].map((i) => (
          <div key={i} className="space-y-2">
            <Skeleton className="h-4 w-56" />
            <Skeleton className="h-3.5 w-full" />
            <Skeleton className="h-3.5 w-11/12" />
            <Skeleton className="h-3.5 w-4/5" />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
