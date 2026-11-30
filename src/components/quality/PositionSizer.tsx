"use client";
import { useId, useState } from "react";
import { Scale } from "lucide-react";
import { Input, Label } from "@/components/ui/misc";
import { InfoTip } from "@/components/ui/TermTooltip";
import { formatNumber, formatRupiah } from "@/lib/format";
import { positionSize } from "@/lib/qls/sizing";

/**
 * Simulasi position sizing: berapa lot agar kerugian saat menyentuh stop loss tidak melebihi
 * batas risiko per transaksi. Lot dibulatkan ke bawah; belum termasuk fee & slippage.
 */
export function PositionSizer({ entry, stop }: { entry: number; stop: number | null }) {
  const id = useId();
  const [capital, setCapital] = useState("10000000");
  const [risk, setRisk] = useState("2");
  const [entryS, setEntry] = useState(String(entry));
  const [stopS, setStop] = useState(stop != null ? String(stop) : "");

  const e = Number(entryS) || 0;
  const s = Number(stopS) || 0;
  const invalid = stopS !== "" && s >= e;
  const r = !invalid && stopS !== "" ? positionSize(Number(capital) || 0, Number(risk) || 0, e, s) : null;

  return (
    <div className="space-y-3 rounded-xl border bg-muted/40 p-4">
      <p className="flex items-center gap-2 text-sm font-semibold">
        <Scale className="size-4 text-primary" aria-hidden /> Position Sizing
        <InfoTip
          icon
          title="Cara menghitung"
          body="Batas risiko = modal × risiko per transaksi. Jumlah lot = batas risiko ÷ ((entry − stop loss) × 100), dibulatkan ke bawah dan tidak melebihi modal."
        />
      </p>
      <div className="grid grid-cols-2 gap-3">
        <Field id={`${id}-cap`} label="Modal (Rp)" value={capital} onChange={setCapital} />
        <Field id={`${id}-risk`} label="Risiko per transaksi (%)" value={risk} onChange={setRisk} step="0.5" />
        <Field id={`${id}-entry`} label="Harga entry" value={entryS} onChange={setEntry} />
        <Field id={`${id}-stop`} label="Stop loss" value={stopS} onChange={setStop} />
      </div>
      {invalid ? (
        <p className="text-sm text-down" role="alert">Stop loss harus di bawah harga entry.</p>
      ) : !r ? (
        <p className="text-sm text-muted-foreground">Isi stop loss untuk menghitung jumlah lot.</p>
      ) : (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
          <Row label="Batas risiko" value={formatRupiah(r.riskBudget)} />
          <Row label="Jumlah pembelian" value={`${formatNumber(r.lots, 0)} lot`} strong />
          <Row label="Nilai investasi" value={formatRupiah(r.value)} />
          <Row label="Estimasi kerugian di SL" value={formatRupiah(r.loss)} />
        </dl>
      )}
      {r?.cappedByCapital && <p className="text-xs text-warn">Dibatasi modal: jumlah lot tidak bisa melebihi dana yang tersedia.</p>}
      <p className="text-xs text-muted-foreground">1 lot = 100 saham. Belum termasuk fee broker & slippage. Jumlah lot dibulatkan ke bawah.</p>
    </div>
  );
}

function Field({ id, label, value, onChange, step }: { id: string; label: string; value: string; onChange: (v: string) => void; step?: string }) {
  return (
    <div className="space-y-1">
      <Label htmlFor={id} className="text-xs">{label}</Label>
      <Input id={id} type="number" inputMode="decimal" min={0} step={step} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={strong ? "text-lg font-bold tabular-nums" : "font-semibold tabular-nums"}>{value}</dd>
    </div>
  );
}
