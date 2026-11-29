"use client";
import { useId, useState } from "react";
import { Calculator } from "lucide-react";
import { Input, Label } from "@/components/ui/misc";
import { InfoTip } from "@/components/ui/TermTooltip";
import { formatNumber, formatRupiah } from "@/lib/format";
import { LOT_SIZE } from "@/hooks/usePortfolio";
import { cn } from "@/lib/utils";

/** PPh final dividen untuk WP orang pribadi dalam negeri. */
const DIVIDEND_TAX = 0.1;

/**
 * Estimasi dividen dari DPS 12 bulan terakhir (TTM). Asumsi DPS berulang sama persis —
 * dividen tahun depan bisa naik, turun, atau tidak dibagikan sama sekali.
 */
export function DividendCalculator({ dps, price }: { dps: number; price: number }) {
  const id = useId();
  const [lots, setLots] = useState("10");
  const [buy, setBuy] = useState(String(Math.round(price)));
  const [taxFree, setTaxFree] = useState(false);

  const shares = Math.max(0, Math.floor(Number(lots) || 0)) * LOT_SIZE;
  const buyPrice = Math.max(0, Number(buy) || 0);
  const cost = shares * buyPrice;
  const gross = shares * dps;
  const tax = taxFree ? 0 : gross * DIVIDEND_TAX;
  const net = gross - tax;
  const yoc = cost > 0 ? (net / cost) * 100 : null;

  return (
    <div className="space-y-3 rounded-xl border bg-muted/40 p-3.5">
      <p className="flex items-center gap-2 text-sm font-semibold">
        <Calculator className="size-4 text-warn" /> Kalkulator Dividen
        <InfoTip
          icon
          title="Kalkulator dividen"
          body={`Estimasi = jumlah lembar × DPS 12 bulan terakhir (Rp${formatNumber(dps, dps % 1 ? 2 : 0)}). Dividen tidak dijamin: bisa naik, turun, atau tidak dibagikan tahun depan.`}
        />
      </p>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <Label htmlFor={`${id}-lot`} className="text-xs">Jumlah lot</Label>
          <Input id={`${id}-lot`} type="number" inputMode="numeric" min={1} step={1} value={lots} onChange={(e) => setLots(e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`${id}-price`} className="text-xs">Harga beli</Label>
          <Input id={`${id}-price`} type="number" inputMode="decimal" min={1} value={buy} onChange={(e) => setBuy(e.target.value)} />
        </div>
      </div>

      <label className="flex items-center gap-2 text-xs text-muted-foreground">
        <input type="checkbox" checked={taxFree} onChange={(e) => setTaxFree(e.target.checked)} className="accent-primary" />
        Bebas pajak dividen
        <InfoTip
          icon
          title="Pajak dividen"
          body="Dividen untuk investor perorangan dalam negeri dikenai PPh final 10%, dipotong langsung oleh emiten. Bisa dibebaskan bila dividen diinvestasikan kembali di Indonesia sesuai ketentuan UU HPP."
        />
      </label>

      <dl className="space-y-1.5 text-sm">
        <Row label="Modal" value={formatRupiah(cost)} />
        <Row label="Dividen kotor / tahun" value={formatRupiah(gross)} />
        {!taxFree && <Row label="Pajak 10%" value={`−${formatRupiah(tax)}`} muted />}
        <Row label="Dividen bersih / tahun" value={formatRupiah(net)} strong />
        <Row label="≈ per bulan" value={formatRupiah(net / 12)} muted />
        <Row
          label={
            <InfoTip title="Yield on cost" body="Dividen bersih per tahun dibagi modal. Membeli di harga lebih rendah membuat yield on cost lebih tinggi.">
              Yield on cost
            </InfoTip>
          }
          value={yoc == null ? "-" : `${formatNumber(yoc, 2)}%`}
          strong
        />
      </dl>
    </div>
  );
}

function Row({ label, value, strong, muted }: { label: React.ReactNode; value: string; strong?: boolean; muted?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={cn("tabular-nums", strong && "font-semibold text-up", muted && "text-muted-foreground")}>{value}</dd>
    </div>
  );
}
