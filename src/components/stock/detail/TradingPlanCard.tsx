import { Ban, Target } from "lucide-react";
import type { EntrySignal } from "@/lib/entrySignal";
import type { StrategyFit } from "@/lib/strategyFit";
import { formatNumber, formatPercent, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { InfoTip, TermTooltip } from "@/components/ui/TermTooltip";
import { StrategyFitBadges } from "../StrategyFitBadges";
import { EmptyState, SectionHeading } from "./ui";

/**
 * Section 5: skenario harga berbasis valuasi dari entrySignal.plan (area diskon 10%, harga ideal
 * diskon 25%, target = median harga wajar, batas tinjau ulang −15%). Tidak ada level baru;
 * rasio potensi : risiko hanya aritmetika dari level tersebut.
 */
export function TradingPlanCard({
  signal,
  price,
  fits,
  invalidation,
}: {
  signal: EntrySignal;
  price: number;
  fits: StrategyFit[];
  invalidation: string[];
}) {
  const plan = signal.plan;
  return (
    <Card className="flex flex-col gap-4 p-4 sm:p-5">
      <SectionHeading
        icon={Target}
        title="Skenario Harga"
        description="Berbasis harga wajar, bukan sinyal transaksi."
        right={
          <InfoTip
            icon
            title="Asal angka skenario"
            body="Area diskon = harga wajar −10%, harga ideal = −25%, target = median harga wajar (Graham, PER & PBV sektor). Batas tinjau ulang = −15% dari tahap cicil terakhir. Semua dibulatkan ke fraksi harga BEI."
          />
        }
      />

      {plan ? (
        <PlanBody plan={plan} price={price} />
      ) : (
        <EmptyState icon={Ban} title="Skenario belum dapat disusun">
          Harga wajar tidak bisa dihitung karena laba atau ekuitas negatif, sehingga area harga berbasis valuasi tidak tersedia.
        </EmptyState>
      )}

      {invalidation.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold">Kapan analisis ini tidak berlaku</h3>
          <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[13px] text-muted-foreground">
            {plan && <li>Harga menembus batas tinjau ulang {formatPrice(plan.reviewPrice)}.</li>}
            {invalidation.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </div>
      )}

      {fits.length > 0 && (
        <div className="border-t pt-3">
          <h3 className="mb-2 text-sm font-semibold">Kecocokan gaya investasi</h3>
          <StrategyFitBadges fits={fits} />
        </div>
      )}

      <p className="mt-auto text-xs text-muted-foreground">
        Support & resistance teknikal belum tersedia di EzySaham. Sesuaikan dengan profil risiko Anda sendiri.
      </p>
    </Card>
  );
}

function PlanBody({ plan, price }: { plan: NonNullable<EntrySignal["plan"]>; price: number }) {
  const entry = plan.tranches[0].price;
  const reward = plan.target - entry;
  const risk = entry - plan.reviewPrice;
  const rr = reward > 0 && risk > 0 ? reward / risk : null;
  const inZone = price <= plan.zoneHigh;
  const toZone = ((price - plan.zoneHigh) / price) * 100;

  return (
    <>
      <div className={cn("rounded-lg px-3 py-2 text-[13px]", inZone ? "bg-up-soft text-up" : "bg-muted text-muted-foreground")}>
        {inZone
          ? `Harga ${formatPrice(price)} sudah di area diskon valuasi.`
          : `Harga ${formatPrice(price)} masih ${formatPercent(toZone, 1, false)} di atas area diskon valuasi.`}
      </div>

      <dl className="divide-y text-sm">
        <Row label="Area diskon valuasi" value={`≤ ${formatPrice(plan.zoneHigh)}`} />
        <Row label="Harga ideal (diskon 25%)" value={formatPrice(plan.idealPrice)} />
        <Row
          label={<TermTooltip term="harga-wajar">Target (median harga wajar)</TermTooltip>}
          value={formatPrice(plan.target)}
          sub={formatPercent(plan.upside, 1)}
          subTone={plan.upside >= 0 ? "text-up" : "text-down"}
        />
        <Row label="Batas tinjau ulang" value={formatPrice(plan.reviewPrice)} sub={`−${formatPercent((risk / entry) * 100, 1, false)} dari tahap 1`} subTone="text-down" />
        {rr != null && (
          <Row
            label={
              <InfoTip title="Rasio risiko : potensi" body="Untuk setiap Rp1 potensi turun (harga tahap 1 sampai batas tinjau ulang), berapa rupiah potensi naiknya (sampai target). 1 : 2 atau lebih berarti potensi naik ≥ 2× potensi turun; di bawah 1 berarti risikonya lebih besar.">
                Risiko : potensi
              </InfoTip>
            }
            value={`1 : ${formatNumber(rr, 1)}`}
          />
        )}
      </dl>

      <div>
        <h3 className="text-sm font-semibold">Rencana cicil 3 tahap</h3>
        <ol className="mt-2 grid grid-cols-3 gap-2 text-center">
          {plan.tranches.map((t, i) => (
            <li key={i} className="rounded-lg border p-2">
              <p className="text-xs text-muted-foreground">Tahap {i + 1}</p>
              <p className="font-semibold tabular-nums">{formatPrice(t.price)}</p>
              <p className="text-xs text-muted-foreground">{t.portion}% dana</p>
            </li>
          ))}
        </ol>
      </div>
    </>
  );
}

function Row({ label, value, sub, subTone }: { label: React.ReactNode; value: string; sub?: string; subTone?: string }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right tabular-nums">
        <span className="font-semibold">{value}</span>
        {sub && <span className={cn("block text-xs", subTone)}>{sub}</span>}
      </dd>
    </div>
  );
}
