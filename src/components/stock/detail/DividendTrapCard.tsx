import type { DividendTrapResult, EvidenceKind } from "@/lib/dividendTrap";
import type { Tone } from "@/lib/stockVerdict";
import { formatDate, formatNumber, formatPercent } from "@/lib/format";
import { InfoTip } from "@/components/ui/TermTooltip";
import { cn } from "@/lib/utils";
import { StatusChip, TONE_BORDER, TONE_TEXT } from "./ui";

const KIND_LABEL: Record<EvidenceKind, string> = { fakta: "Fakta", indikasi: "Indikasi", hipotesis: "Hipotesis" };
const KIND_STYLE: Record<EvidenceKind, string> = {
  fakta: "bg-muted text-foreground/80",
  indikasi: "bg-warn-soft text-warn",
  hipotesis: "border border-dashed text-muted-foreground",
};

/**
 * "Jebakan Dividen?" — hasil lib/dividendTrap.ts (docs/DIVIDEN_TRAP.md) untuk investor pemula:
 * kesimpulan cepat → riwayat ex-date → temuan → strategi & batas risiko.
 * Kesehatan dividen (DPR/yield) dan laba & arus kas tetap dinilai di engine, tampil lewat kesimpulan & temuan.
 */
export function DividendTrapCard({ trap, symbol }: { trap: DividendTrapResult; symbol: string }) {
  if (!trap.available) return null;
  const { fundamental: fu, exDates: ex } = trap;
  return (
    <section aria-labelledby="dividend-trap-title" className="space-y-4 rounded-xl border p-4">
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 id="dividend-trap-title" className="flex items-center gap-1.5 text-sm font-semibold">
            Jebakan dividen atau layak dikoleksi?
            <InfoTip
              icon
              title="Apa itu jebakan dividen?"
              body="Saham yang yield dividennya terlihat menggoda, tetapi dividennya tidak berkelanjutan (laba turun, dibayar dari utang) atau harganya jatuh lebih dalam dari dividen yang diterima."
            />
          </h3>
          {trap.risk && <StatusChip tone={trap.tone}>{trap.riskLabel}</StatusChip>}
        </div>
        <p className="text-[13px] leading-relaxed">{trap.summary}</p>
        <p className="text-xs text-muted-foreground">Kelengkapan data: {trap.confidence}</p>
      </header>

      <div>
        <Check
          title="Riwayat ex-date"
          label={ex.events.length ? `${ex.recoveredCount}/${ex.events.length} pulih` : "Tidak tersedia"}
          tone={ex.tone}
          tip="Ex-date = hari pertama saham diperdagangkan TANPA hak dividen. Pembeli di hari itu tidak dapat dividen, sehingga harga biasanya turun kira-kira sebesar dividennya. Cum date = hari terakhir untuk membeli agar dapat dividen."
        >
          <p>{ex.text}</p>
          {ex.events.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs tabular-nums">
                <thead className="text-muted-foreground">
                  <tr className="text-left">
                    <th className="py-1 font-medium">Ex-date</th>
                    <th className="py-1 text-right font-medium">Dividen</th>
                    <th className="py-1 text-right font-medium">Harga</th>
                    <th className="py-1 text-right font-medium">Pulih</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {ex.events.slice(0, 6).map((e) => (
                    <tr key={e.date}>
                      <td className="py-1">{formatDate(e.date)}</td>
                      <td className="py-1 text-right">{formatNumber(e.yieldPct, 1)}%</td>
                      <td className={cn("py-1 text-right", e.dropPct < 0 ? "text-down" : "text-up")}>{formatPercent(e.dropPct, 1)}</td>
                      <td className="py-1 text-right">{e.recoveryDays === 0 ? "hari itu" : e.recoveryDays != null ? `${e.recoveryDays} hari` : <span className="text-muted-foreground">belum</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-1 text-[11px] text-muted-foreground">Dividen = % dari harga cum · Harga = perubahan di hari ex-date · Pulih = hari bursa sampai kembali ke harga cum.</p>
            </div>
          )}
        </Check>
      </div>

      {trap.flags.length > 0 && (
        <div>
          <h4 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Temuan</h4>
          <ul className="mt-1.5 space-y-1.5 text-[13px]">
            {trap.flags.map((f) => (
              <li key={f.text} className="flex items-start gap-2">
                <span className={cn("mt-px shrink-0 rounded px-1.5 py-px text-[10px] font-semibold uppercase", KIND_STYLE[f.kind])}>{KIND_LABEL[f.kind]}</span>
                <span className={cn(f.tone === "bad" && "text-down")}>{f.text}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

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

      <footer className="space-y-0.5 text-[11px] leading-relaxed text-muted-foreground">
        {fu.period && <p>Laporan keuangan: {fu.period}.</p>}
        <p>Sumber: {trap.sources.join(" · ")}.</p>
        <p>Analisis berbasis aturan dari data historis, bukan rekomendasi beli/jual. Kinerja dividen masa lalu tidak menjamin dividen berikutnya.</p>
      </footer>
    </section>
  );
}

function Check({ title, label, tone, tip, children }: { title: string; label: string; tone: Tone; tip: string; children: React.ReactNode }) {
  return (
    <div className={cn("space-y-2 rounded-lg border border-l-4 p-3 text-[13px] leading-relaxed", TONE_BORDER[tone])}>
      <div className="flex items-start justify-between gap-2">
        <h4 className="flex items-center gap-1 font-semibold">
          {title}
          <InfoTip icon title={title} body={tip} />
        </h4>
        <span className={cn("shrink-0 text-xs font-semibold", TONE_TEXT[tone])}>{label}</span>
      </div>
      {children}
    </div>
  );
}
