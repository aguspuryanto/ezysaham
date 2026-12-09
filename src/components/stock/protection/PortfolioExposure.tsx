"use client";
import { useMemo } from "react";
import Link from "next/link";
import { Briefcase } from "lucide-react";
import { usePortfolio } from "@/hooks/usePortfolio";
import { useStockList } from "@/hooks/useStockList";
import { drawdownScenarios } from "@/lib/protection";
import { SELL_FEE_RATE } from "@/lib/fees";
import { formatAvg, formatNumber, formatPercent, formatPrice, formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";

/**
 * Portfolio Risk Monitor untuk satu emiten: nilai posisi, untung/rugi belum terealisasi,
 * konsentrasi per emiten & sektor, dan kerugian bila harga turun 5–20% atau menyentuh level invalidasi.
 * Data portofolio dari usePortfolio (localStorage tamu / Supabase saat login).
 */
export function PortfolioExposure({ symbol, sector, price, stopLoss }: { symbol: string; sector: string; price: number; stopLoss: number | null }) {
  const { holdings, ready } = usePortfolio();
  const owned = ready && holdings.some((h) => h.symbol === symbol);
  const { data: list } = useStockList({ enabled: owned });

  const x = useMemo(() => {
    if (!owned) return null;
    const rows = holdings.filter((h) => h.symbol === symbol);
    const shares = rows.reduce((a, h) => a + h.shares, 0);
    const cost = rows.reduce((a, h) => a + h.shares * h.avgPrice, 0);
    const value = shares * price;
    const byStock = new Map((list ?? []).map((s) => [s.symbol, s]));
    const mkt = (sym: string, sh: number, avg: number) => sh * (byStock.get(sym)?.price ?? (sym === symbol ? price : avg));
    const total = holdings.reduce((a, h) => a + mkt(h.symbol, h.shares, h.avgPrice), 0);
    const sectorValue = holdings
      .filter((h) => (h.symbol === symbol ? sector : byStock.get(h.symbol)?.sector) === sector)
      .reduce((a, h) => a + mkt(h.symbol, h.shares, h.avgPrice), 0);
    const pl = value * (1 - SELL_FEE_RATE) - cost;
    return {
      lots: shares / 100,
      avg: cost / shares,
      cost,
      value,
      pl,
      plPct: cost ? (pl / cost) * 100 : 0,
      weight: total ? (value / total) * 100 : 100,
      sectorWeight: total && list ? (sectorValue / total) * 100 : null,
      atStop: stopLoss != null ? shares * stopLoss * (1 - SELL_FEE_RATE) - cost : null,
    };
  }, [owned, holdings, symbol, price, list, sector, stopLoss]);

  if (!ready) return null;

  if (!x) {
    return (
      <Card className="flex items-start gap-2 p-4 text-xs text-muted-foreground sm:p-5">
        <Briefcase className="mt-0.5 size-4 shrink-0" aria-hidden />
        <p>
          {symbol} belum ada di <Link href="/portfolio" className="text-primary hover:underline">portofolio</Link>. Bila kamu memilikinya, tambahkan agar EzySaham bisa
          menghitung eksposur dan potensi kerugianmu.
        </p>
      </Card>
    );
  }

  const tone = (v: number) => (v > 0 ? "text-up" : v < 0 ? "text-down" : "text-muted-foreground");
  return (
    <Card className="space-y-3 p-4 sm:p-5">
      <h3 className="flex items-center gap-1.5 text-sm font-semibold">
        <Briefcase className="size-4 text-primary" aria-hidden /> Eksposur portofolio kamu
      </h3>
      <dl className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
        <Cell label="Kepemilikan" value={`${formatNumber(x.lots, x.lots % 1 ? 2 : 0)} lot · avg ${formatAvg(x.avg)}`} />
        <Cell label="Nilai sekarang" value={formatRupiah(x.value)} />
        <Cell label="Untung/rugi belum terealisasi" value={`${formatRupiah(Math.round(x.pl))} (${formatPercent(x.plPct, 1)})`} cls={tone(x.pl)} />
        <Cell label="Porsi di portofolio" value={`${formatNumber(x.weight, 1)}%`} cls={x.weight > 10 ? "text-warn" : undefined} />
        <Cell label={`Porsi sektor ${sector}`} value={x.sectorWeight == null ? "-" : `${formatNumber(x.sectorWeight, 1)}%`} cls={x.sectorWeight != null && x.sectorWeight > 30 ? "text-warn" : undefined} />
        <Cell label={stopLoss != null ? `Bila turun ke invalidasi ${formatPrice(stopLoss)}` : "Level invalidasi"} value={x.atStop == null ? "-" : formatRupiah(Math.round(x.atStop))} cls={x.atStop == null ? undefined : tone(x.atStop)} />
      </dl>
      <div>
        <p className="text-xs font-semibold text-foreground">Bila harga turun dari sekarang</p>
        <div className="mt-1 grid grid-cols-4 gap-2 text-center text-xs tabular-nums">
          {drawdownScenarios(x.value).map((d) => (
            <div key={d.dropPct} className="rounded-lg border px-1 py-1.5">
              <p className="text-muted-foreground">−{d.dropPct}%</p>
              <p className="font-semibold text-down">−{formatRupiah(Math.round(d.loss), true)}</p>
            </div>
          ))}
        </div>
      </div>
      {x.weight > 10 && <p className="text-xs text-warn">Porsi emiten ini di atas 10% portofolio — batas awal yang disarankan untuk pemula 5–10%.</p>}
      <p className="text-[11px] text-muted-foreground">
        Jangan menambah posisi hanya karena harga lebih rendah dari harga beli rata-rata. Porsi dihitung dari nilai pasar terkini; sudah termasuk estimasi fee jual 0,25%.
      </p>
    </Card>
  );
}

function Cell({ label, value, cls }: { label: string; value: string; cls?: string }) {
  return (
    <div className="rounded-lg border px-2.5 py-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={cn("font-semibold tabular-nums", cls)}>{value}</dd>
    </div>
  );
}
