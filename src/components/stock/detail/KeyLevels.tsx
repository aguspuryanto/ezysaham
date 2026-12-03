import { formatPercent, formatPrice } from "@/lib/format";
import { InfoTip } from "@/components/ui/TermTooltip";

/** Support & resistance terdekat dari pivot harga harian (lib/qls/technical.ts → nearestLevels). */
export function KeyLevels({ price, support, resistance }: { price: number; support: number | null; resistance: number | null }) {
  if (support == null && resistance == null) return null;
  const rows = [
    resistance != null && { label: "Resistance — area penahan kenaikan", value: resistance, tone: "text-up" },
    support != null && { label: "Support — area penahan penurunan", value: support, tone: "text-down" },
  ].filter(Boolean) as { label: string; value: number; tone: string }[];
  return (
    <section className="rounded-xl border p-4">
      <h3 className="flex items-center gap-1.5 text-sm font-semibold">
        Level harga terdekat
        <InfoTip
          icon
          title="Support & resistance"
          body="Area harga yang sebelumnya sempat menahan pergerakan, diambil dari titik balik harga harian 6 bulan terakhir. Bukan jaminan — level bisa ditembus."
        />
      </h3>
      <dl className="mt-2 divide-y text-sm">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center justify-between gap-3 py-2">
            <dt className="text-muted-foreground">{r.label}</dt>
            <dd className="text-right tabular-nums">
              <span className="font-semibold">{formatPrice(r.value)}</span>
              <span className={`block text-xs ${r.tone}`}>{formatPercent(((r.value - price) / price) * 100, 1)} dari harga</span>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
