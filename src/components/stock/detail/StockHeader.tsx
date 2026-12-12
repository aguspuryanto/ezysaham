import Link from "next/link";
import { Clock, TriangleAlert } from "lucide-react";
import type { Stock } from "@/lib/types";
import type { CapTier, RiskFlags } from "@/lib/screener";
import type { Suspension } from "@/lib/suspension";
import { sectorHref } from "@/lib/screener";
import { isHsc } from "@/lib/hsc";
import { formatCompact, formatDate, formatPercent, formatPrice, formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/misc";
import { TermTooltip } from "@/components/ui/TermTooltip";
import { MarketStatus } from "@/components/dashboard/MarketStatus";
import { WatchlistButton } from "@/components/watchlist/WatchlistButton";
import { AddToPortfolioButton } from "@/components/portfolio/AddToPortfolioButton";
import { PriceAlertButton } from "@/components/stock/detail/PriceAlertButton";

/** Data penutupan lebih tua dari ini (hari kalender) ditandai usang — sama dengan detektor anomali. */
const STALE_DAYS = 6;

/** Section 1: identitas saham, harga, dan aktivitas transaksi hari ini. */
export function StockHeader({
  stock,
  tier,
  suspension,
  isLive,
  risk,
}: {
  stock: Stock;
  tier: CapTier | null;
  suspension: Suspension | null;
  isLive: boolean;
  /** Label Gorengan?/FOMO (riskFlags) — sama dengan tabel screener */
  risk?: RiskFlags;
}) {
  const gorengan = risk?.gorengan ?? [];
  const fomo = risk?.fomo ?? [];
  const ageDays = stock.lastDate ? (Date.now() - new Date(stock.lastDate).getTime()) / 86_400_000 : null;
  const stale = ageDays != null && ageDays > STALE_DAYS;
  // Sub-sektor & industri, tanpa pengulangan (mis. "Bank · Bank")
  const sub = [...new Set([stock.subSector, stock.industry].filter((x) => x && x !== stock.sector))];
  const dir = stock.changeValue > 0 ? "text-up" : stock.changeValue < 0 ? "text-down" : "text-muted-foreground";

  return (
    <section aria-labelledby="stock-title" className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 id="stock-title" className="text-2xl font-bold tracking-tight">
              {stock.symbol}
            </h1>
            <Link href={sectorHref(stock.sector)} title={`Lihat semua saham sektor ${stock.sector}`}>
              <Badge variant="outline" className="hover:border-primary/50 hover:text-foreground">
                {stock.sector}
              </Badge>
            </Link>
            {tier && <Badge title={tier.note}>{tier.label}</Badge>}
            {isHsc(stock.symbol) && (
              <Badge variant="warn">
                <TermTooltip term="hsc" className="no-underline">HSC</TermTooltip>
              </Badge>
            )}
            {suspension && (
              <Badge
                variant="down"
                title={`${
                  suspension.idleDays == null
                    ? "Tidak ada transaksi dan harga tidak bergerak selama ≥ 1 bulan"
                    : `Tidak ada transaksi selama ${suspension.idleDays} hari bursa`
                }${suspension.lastTraded ? ` (transaksi terakhir ${formatDate(suspension.lastTraded)})` : ""}. Kemungkinan sedang disuspensi BEI — cek pengumuman resmi di idx.co.id.`}
              >
                Suspended
              </Badge>
            )}
            {gorengan.length > 0 && (
              <Badge variant="down" title={`Berciri saham gorengan: ${gorengan.join("; ")}. Bukan bukti manipulasi, tetapi risikonya tinggi untuk pemula.`}>
                <TermTooltip term="saham-gorengan" className="no-underline">Gorengan?</TermTooltip>
              </Badge>
            )}
            {fomo.length > 0 && (
              <Badge variant="warn" title={`Rawan FOMO: ${fomo.join("; ")}. Kenaikan secepat ini sering diikuti koreksi tajam.`}>
                <TermTooltip term="fomo" className="no-underline">FOMO</TermTooltip>
              </Badge>
            )}
          </div>
          <p className="text-sm text-foreground">{stock.name}</p>
          {sub.length > 0 && <p className="text-xs text-muted-foreground">{sub.join(" · ")}</p>}
          {(gorengan.length > 0 || fomo.length > 0) && (
            <p role="note" className="flex max-w-2xl gap-1.5 pt-1 text-xs text-warn">
              <TriangleAlert className="mt-px size-3.5 shrink-0" aria-hidden />
              <span>
                {gorengan.length > 0 && (
                  <>
                    <strong className="font-semibold text-down">Berciri gorengan:</strong> {gorengan.join("; ")}.{" "}
                  </>
                )}
                {fomo.length > 0 && (
                  <>
                    <strong className="font-semibold">Rawan FOMO:</strong> {fomo.join("; ")}.{" "}
                  </>
                )}
                Jangan mengejar harga; cek penyebab kenaikan di keterbukaan informasi BEI.
              </span>
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <WatchlistButton symbol={stock.symbol} />
          <PriceAlertButton symbol={stock.symbol} stockName={stock.name} currentPrice={stock.price} />
          <AddToPortfolioButton symbol={stock.symbol} price={stock.price} />
        </div>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="text-4xl font-bold tracking-tight tabular-nums">{formatPrice(stock.price)}</span>
            <span className={cn("text-base font-semibold tabular-nums", dir)}>
              {stock.changeValue > 0 ? "+" : ""}
              {formatPrice(stock.changeValue)} ({formatPercent(stock.change)})
            </span>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <MarketStatus delayed={isLive} />
            <span className="inline-flex items-center gap-1">
              <Clock className="size-3.5" aria-hidden /> Penutupan per {formatDate(stock.lastDate)}
            </span>
            {stale && (
              <Badge variant="warn" title="Data penutupan lebih dari 6 hari. Saham mungkin jarang ditransaksikan atau disuspensi.">
                Data mungkin usang
              </Badge>
            )}
          </div>
        </div>

        <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-4">
          <Stat label="Volume" value={`${formatCompact(stock.volume / 100)} lot`} />
          <Stat label={<TermTooltip term="nilai-transaksi">Nilai</TermTooltip>} value={formatRupiah(stock.value, true)} />
          <Stat label="Frekuensi" value={`${formatCompact(stock.frequency)}×`} />
          <Stat label={<TermTooltip term="kapitalisasi">Kap. pasar</TermTooltip>} value={formatRupiah(stock.marketCap, true)} />
        </dl>
      </div>

      <details className="group text-xs text-muted-foreground">
        <summary className="inline-flex cursor-pointer list-none items-center gap-1 font-medium hover:text-foreground [&::-webkit-details-marker]:hidden">
          Rentang harga hari ini <span className="transition-transform group-open:rotate-90" aria-hidden>›</span>
        </summary>
        <dl className="mt-2 flex flex-wrap gap-x-6 gap-y-1 tabular-nums">
          {[
            ["Open", stock.open],
            ["High", stock.high],
            ["Low", stock.low],
            ["Prev close", stock.prevClose],
          ].map(([k, v]) => (
            <div key={k as string} className="flex gap-1.5">
              <dt>{k}</dt>
              <dd className="font-semibold text-foreground">{formatPrice(v as number)}</dd>
            </div>
          ))}
        </dl>
      </details>
    </section>
  );
}

function Stat({ label, value }: { label: React.ReactNode; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-semibold tabular-nums">{value}</dd>
    </div>
  );
}
