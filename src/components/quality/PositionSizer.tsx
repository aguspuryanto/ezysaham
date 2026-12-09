"use client";
import { useId, useMemo, useState } from "react";
import { Briefcase, Scale } from "lucide-react";
import { Input, Label } from "@/components/ui/misc";
import { InfoTip } from "@/components/ui/TermTooltip";
import { formatAvg, formatNumber, formatPrice, formatRupiah } from "@/lib/format";
import { averageDown, LOT, positionSize, splitStages } from "@/lib/qls/sizing";
import { BUY_FEE_RATE, SELL_FEE_RATE } from "@/lib/fees";
import { usePortfolio } from "@/hooks/usePortfolio";
import { cn } from "@/lib/utils";

type Mode = "new" | "held";

export interface SizerStage {
  step: number;
  price: number;
}

/**
 * Position sizing dengan dua mode:
 * - Posisi baru: berapa lot agar kerugian di stop loss ≤ batas risiko, dibagi ke tahap pembelian.
 * - Sudah punya saham: simulasi average down/up — harga rata-rata baru dan hasil bila harga naik vs turun,
 *   dibanding tanpa tambahan. Otomatis dipilih (dan terisi) bila emiten ada di portofolio.
 * Lot dibulatkan ke bawah. Mode "Sudah punya saham" memperhitungkan fee beli 0,15% & jual 0,25%.
 */
export function PositionSizer({
  symbol,
  entry,
  stop,
  target,
  currentPrice,
  stages = [],
}: {
  symbol?: string;
  entry: number;
  stop: number | null;
  /** Simulasi harga jual skenario naik (mis. TP1) */
  target?: number;
  /** Harga sekarang — acuan harga beli tambahan */
  currentPrice?: number;
  stages?: SizerStage[];
}) {
  const id = useId();
  const { holdings, ready } = usePortfolio();

  // Gabungkan semua baris portofolio emiten ini (lembar & rata-rata tertimbang).
  const holding = useMemo(() => {
    if (!symbol || !ready) return null;
    const rows = holdings.filter((h) => h.symbol === symbol);
    const shares = rows.reduce((a, h) => a + h.shares, 0);
    if (!(shares > 0)) return null;
    const cost = rows.reduce((a, h) => a + h.shares * h.avgPrice, 0);
    return { lots: shares / LOT, avg: cost / shares };
  }, [holdings, ready, symbol]);

  // null = belum dipilih pengguna → ikuti portofolio.
  const [modeChoice, setMode] = useState<Mode | null>(null);
  const mode: Mode = modeChoice ?? (holding ? "held" : "new");

  const [capital, setCapital] = useState("1000000");
  const [risk, setRisk] = useState("2");
  const [entryS, setEntry] = useState(String(entry));
  const [stopS, setStop] = useState(stop != null ? String(stop) : "");

  const e = Number(entryS) || 0;
  const s = Number(stopS) || 0;
  const invalid = stopS !== "" && s >= e;
  const r = !invalid && stopS !== "" ? positionSize(Number(capital) || 0, Number(risk) || 0, e, s) : null;

  return (
    <div className="space-y-3 rounded-xl border bg-muted/40 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-semibold">
          <Scale className="size-4 text-primary" aria-hidden /> Position Sizing
          <InfoTip
            icon
            title="Cara menghitung"
            body="Posisi baru: batas risiko = modal × risiko per transaksi; jumlah lot = batas risiko ÷ ((entry − stop loss) × 100), dibulatkan ke bawah dan tidak melebihi modal. Sudah punya saham: rata-rata baru = (modal lama + pembelian tambahan termasuk fee) ÷ total lembar."
          />
        </p>
        <div role="tablist" aria-label="Mode position sizing" className="inline-flex rounded-lg border bg-background p-0.5 text-xs">
          {(
            [
              ["new", "Posisi baru"],
              ["held", "Sudah punya saham"],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={mode === k}
              onClick={() => setMode(k)}
              className={cn(
                "min-h-7 rounded-md px-2.5 font-medium transition-colors",
                mode === k ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Field id={`${id}-cap`} label="Modal (Rp)" value={capital} onChange={setCapital} />
        <Field id={`${id}-risk`} label="Risiko per transaksi (%)" value={risk} onChange={setRisk} step="0.5" />
      </div>

      {mode === "new" ? (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Field id={`${id}-entry`} label="Harga entry" value={entryS} onChange={setEntry} />
            <Field id={`${id}-stop`} label="Stop loss" value={stopS} onChange={setStop} />
          </div>
          {invalid ? (
            <p className="text-sm text-down" role="alert">Stop loss harus di bawah harga entry.</p>
          ) : !r ? (
            <p className="text-sm text-muted-foreground">Isi stop loss untuk menghitung jumlah lot.</p>
          ) : (
            <>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                <Row label="Batas risiko" value={formatRupiah(r.riskBudget)} />
                <Row label="Total pembelian (maks.)" value={`${formatNumber(r.lots, 0)} lot`} strong />
                <Row label="Nilai investasi" value={formatRupiah(r.value)} />
                <Row label="Estimasi kerugian di SL" value={formatRupiah(r.loss)} />
              </dl>
              {stages.length > 0 && r.lots > 0 && <StageSplit lots={r.lots} stages={stages} />}
            </>
          )}
          {r?.cappedByCapital && <p className="text-xs text-warn">Dibatasi modal: jumlah lot tidak bisa melebihi dana yang tersedia.</p>}
          <p className="text-xs text-muted-foreground">1 lot = 100 saham. Belum termasuk fee broker &amp; slippage. Jumlah lot dibulatkan ke bawah.</p>
        </>
      ) : (
        <HeldSimulator
          key={holding ? `${holding.lots}-${holding.avg}` : "manual"}
          id={id}
          holding={holding}
          addPrice={currentPrice ?? entry}
          upPrice={target ?? entry}
          downPrice={stop ?? 0}
          riskBudget={(Number(capital) || 0) * ((Number(risk) || 0) / 100)}
          stages={stages}
        />
      )}
    </div>
  );
}

/** Pembagian total lot ke tahap pembelian bertahap. */
function StageSplit({ lots, stages }: { lots: number; stages: SizerStage[] }) {
  const split = splitStages(lots, stages.length);
  return (
    <div className="rounded-lg border bg-background/60 p-2.5 text-xs">
      <p className="font-semibold text-foreground">Dibagi bertahap (jangan sekaligus)</p>
      <ul className="mt-1 space-y-0.5 tabular-nums text-muted-foreground">
        {stages.map((st, i) => (
          <li key={st.step} className="flex justify-between gap-2">
            <span>
              Tahap {st.step} · acuan {formatPrice(st.price)}
            </span>
            <span className="font-semibold text-foreground">{split[i]} lot</span>
          </li>
        ))}
      </ul>
      <p className="mt-1 text-muted-foreground">Tahap berikutnya hanya bila syaratnya terpenuhi; bila stop loss tersentuh, sisa tahap batal.</p>
    </div>
  );
}

function HeldSimulator({
  id,
  holding,
  addPrice,
  upPrice,
  downPrice,
  riskBudget,
  stages,
}: {
  id: string;
  holding: { lots: number; avg: number } | null;
  addPrice: number;
  upPrice: number;
  downPrice: number;
  riskBudget: number;
  stages: SizerStage[];
}) {
  const [heldS, setHeld] = useState(holding ? String(round2(holding.lots)) : "");
  const [avgS, setAvg] = useState(holding ? String(round2(holding.avg)) : "");
  const [addS, setAdd] = useState("5");
  const [priceS, setPrice] = useState(String(addPrice));
  const [upS, setUp] = useState(String(upPrice));
  const [downS, setDown] = useState(downPrice > 0 ? String(downPrice) : "");

  const base = {
    heldLots: Number(heldS) || 0,
    heldAvg: Number(avgS) || 0,
    addPrice: Number(priceS) || 0,
    upPrice: Number(upS) || 0,
    downPrice: Number(downS) || 0,
    buyFee: BUY_FEE_RATE,
    sellFee: SELL_FEE_RATE,
  };
  const addLots = Math.max(0, Math.floor(Number(addS) || 0));
  const r = averageDown({ ...base, addLots });
  // Rata-rata per tahap kumulatif (lot tambahan dibagi ke tahap pembelian).
  const split = splitStages(addLots, Math.max(1, stages.length || 3));
  const ladder = [0, ...split.map((_, i) => split.slice(0, i + 1).reduce((a, b) => a + b, 0))].filter((v, i, a) => a.indexOf(v) === i);

  return (
    <div className="space-y-3">
      {holding ? (
        <p className="flex items-center gap-1.5 rounded-lg bg-primary/10 px-2.5 py-1.5 text-xs text-primary">
          <Briefcase className="size-3.5 shrink-0" aria-hidden />
          Dari portofolio: {formatNumber(holding.lots, holding.lots % 1 ? 2 : 0)} lot, rata-rata {formatAvg(holding.avg)}.
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">Emiten ini belum ada di portofolio — isi kepemilikanmu secara manual.</p>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field id={`${id}-held`} label="Lot dimiliki" value={heldS} onChange={setHeld} />
        <Field id={`${id}-avg`} label="Harga rata-rata" value={avgS} onChange={setAvg} />
        <Field id={`${id}-add`} label="Tambahan (lot)" value={addS} onChange={setAdd} />
        <Field id={`${id}-addp`} label="Harga beli tambahan" value={priceS} onChange={setPrice} />
        <Field id={`${id}-up`} label="Jika naik ke" value={upS} onChange={setUp} />
        <Field id={`${id}-down`} label="Jika turun ke" value={downS} onChange={setDown} />
      </div>

      {!r ? (
        <p className="text-sm text-muted-foreground">Isi lot dimiliki, harga rata-rata, dan harga beli tambahan.</p>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
            <Row label="Rata-rata baru" value={`${formatAvg(r.newAvg)}`} strong />
            <Row label="Total kepemilikan" value={`${formatNumber(r.totalLots, r.totalLots % 1 ? 2 : 0)} lot`} />
            <Row label="Dana tambahan" value={formatRupiah(r.addCost)} />
            <Row label="Total modal" value={formatRupiah(r.totalCost)} />
          </dl>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <Scenario
              title={`Skenario naik → ${formatPrice(base.upPrice)}`}
              withAdd={r.up.with}
              withoutAdd={r.up.without}
              diff={r.extraGain}
              enabled={base.upPrice > 0}
            />
            <Scenario
              title={`Skenario turun → ${formatPrice(base.downPrice)}`}
              withAdd={r.down.with}
              withoutAdd={r.down.without}
              diff={r.extraLoss}
              enabled={base.downPrice > 0}
            />
          </div>

          {addLots > 0 && base.downPrice > 0 && base.downPrice < base.addPrice && (
            <p className={cn("rounded-lg px-2.5 py-1.5 text-xs", riskBudget > 0 && -r.down.with > riskBudget ? "bg-down-soft text-down" : "bg-muted text-muted-foreground")}>
              Menambah {addLots} lot memperbesar kerugian sebesar {formatRupiah(Math.abs(r.extraLoss))} bila harga turun ke {formatPrice(base.downPrice)}.
              {riskBudget > 0 && -r.down.with > riskBudget && ` Total kerugian melebihi batas risiko ${formatRupiah(riskBudget)} — kurangi tambahan atau tunggu konfirmasi.`}
            </p>
          )}

          {addLots > 0 && ladder.length > 2 && (
            <table className="w-full text-xs tabular-nums">
              <thead>
                <tr className="text-left text-muted-foreground">
                  <th className="py-1 font-medium">Tambahan</th>
                  <th className="py-1 text-right font-medium">Total lot</th>
                  <th className="py-1 text-right font-medium">Rata-rata</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {ladder.map((n) => {
                  const x = averageDown({ ...base, addLots: n })!;
                  return (
                    <tr key={n}>
                      <td className="py-1">{n === 0 ? "Tanpa tambahan" : `${n} lot`}</td>
                      <td className="py-1 text-right">{formatNumber(x.totalLots, x.totalLots % 1 ? 2 : 0)}</td>
                      <td className="py-1 text-right font-semibold">{formatAvg(x.newAvg)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </>
      )}
      <p className="text-xs text-muted-foreground">
        Average down memperbesar untung bila analisis benar, tetapi juga memperbesar rugi bila salah. Sudah termasuk estimasi fee beli 0,15% &amp; jual 0,25%; rata-rata
        portofolio dianggap sudah termasuk fee beli (seperti di aplikasi broker).
      </p>
    </div>
  );
}

function Scenario({ title, withAdd, withoutAdd, diff, enabled }: { title: string; withAdd: number; withoutAdd: number; diff: number; enabled: boolean }) {
  if (!enabled) return <div className="rounded-lg border bg-background/60 p-2.5 text-muted-foreground">{title}: isi harga.</div>;
  const tone = (v: number) => (v > 0 ? "text-up" : v < 0 ? "text-down" : "text-muted-foreground");
  const signed = (v: number) => `${v > 0 ? "+" : ""}${formatRupiah(Math.round(v))}`;
  return (
    <div className="space-y-1 rounded-lg border bg-background/60 p-2.5">
      <p className="font-semibold text-foreground">{title}</p>
      <p className="flex justify-between gap-2">
        <span className="text-muted-foreground">Dengan tambahan</span>
        <span className={cn("font-semibold tabular-nums", tone(withAdd))}>{signed(withAdd)}</span>
      </p>
      <p className="flex justify-between gap-2">
        <span className="text-muted-foreground">Tanpa tambahan</span>
        <span className={cn("tabular-nums", tone(withoutAdd))}>{signed(withoutAdd)}</span>
      </p>
      <p className="flex justify-between gap-2 border-t pt-1">
        <span className="text-muted-foreground">Selisih</span>
        <span className={cn("tabular-nums", tone(diff))}>{signed(diff)}</span>
      </p>
    </div>
  );
}

const round2 = (v: number) => Math.round(v * 100) / 100;

function Field({ id, label, value, onChange, step }: { id: string; label: string; value: string; onChange: (v: string) => void; step?: string }) {
  return (
    <div className="space-y-1">
      <Label htmlFor={id} className="text-xs">
        {label}
      </Label>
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
