"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { ChevronDown, Info, RefreshCw, SlidersHorizontal } from "lucide-react";
import { HISTORY_RANGES, type Candle, type ChartRange, type HistoryRange, type IntradayRange, type IntradaySeries, type PeriodReturn } from "@/lib/types";
import { formatDate, formatNumber, formatPrice } from "@/lib/format";
import { CHEAP_RATIO, EXPENSIVE_RATIO } from "@/lib/priceCheck";
import { Badge, Skeleton } from "@/components/ui/misc";
import { cn } from "@/lib/utils";
import type { ChartCandle, ChartLevel, IndicatorPane } from "./CandlestickChart";
import { nearestLevels } from "@/lib/qls/technical";

// lightweight-charts membutuhkan DOM → muat hanya di browser
const CandlestickChart = dynamic(() => import("./CandlestickChart"), {
  ssr: false,
  loading: () => <Skeleton className="h-[420px] w-full" />,
});

const RANGES: { value: ChartRange; label: string; title?: string }[] = [
  { value: "1d", label: "1H", title: "Candle per menit, 1 hari bursa (tertunda ±10 mnt)" },
  { value: "5d", label: "5H", title: "Candle per 5 menit, 5 hari bursa (tertunda ±10 mnt)" },
  { value: "1mo", label: "1B", title: "Candle harian 1 bulan terakhir" },
  ...HISTORY_RANGES,
];

/** 1 bulan ≈ 22 hari bursa. Data diambil 3 bulan agar SMA & RSI sudah terbentuk di awal tampilan. */
const MONTH_BARS = 22;
const isIntradayRange = (r: ChartRange): r is IntradayRange => r === "1d" || r === "5d";
const fetchRange = (r: Exclude<ChartRange, IntradayRange>): HistoryRange => (r === "1mo" ? "3mo" : r);

const PANES: { value: IndicatorPane; label: string; help: string }[] = [
  { value: "rsi", label: "RSI", help: "RSI (14) mengukur kekuatan kenaikan vs penurunan. >70 jenuh beli (overbought), <30 jenuh jual (oversold)." },
  { value: "macd", label: "MACD", help: "MACD (12,26,9): garis biru memotong garis oranye ke atas = momentum naik (golden cross), ke bawah = melemah." },
  { value: "none", label: "Tanpa", help: "Sembunyikan panel indikator bawah." },
];

export interface ChartValuationLevels {
  /** Nilai wajar tengah (median metode); garis murah/mahal = ±10% (lib/priceCheck.ts) */
  fairMedian: number | null;
}

export function StockChartPanel({
  symbol,
  initialData,
  initialRange,
  initialIntraday,
  defaultRange,
  returns,
  valuationLevels,
}: {
  symbol: string;
  initialData: Candle[];
  initialRange: HistoryRange;
  /** Data intraday 1 hari yang sudah diambil di server (hindari loading saat chart dibuka di 1H). */
  initialIntraday?: IntradaySeries | null;
  /** Rentang yang tampil pertama kali; default = initialRange. */
  defaultRange?: ChartRange;
  /** Return per periode di bawah chart; periode yang punya `range` bisa diklik untuk mengganti chart. */
  returns?: PeriodReturn[];
  /** Estimasi area diskon/wajar/premium untuk overlay skenario visual pada grafik harga. */
  valuationLevels?: ChartValuationLevels;
}) {
  const [range, setRange] = useState<ChartRange>(defaultRange ?? initialRange);
  const [data, setData] = useState<Candle[]>(initialData);
  const [intraday, setIntraday] = useState<IntradaySeries | null>(initialIntraday ?? null);
  const intradayCache = useRef(new Map<IntradayRange, IntradaySeries>(initialIntraday ? [["1d", initialIntraday]] : []));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pane, setPane] = useState<IndicatorPane>("rsi");
  const [sma20, setSma20] = useState(true);
  const [sma50, setSma50] = useState(true);
  const [ema20, setEma20] = useState(false);
  const [ema50, setEma50] = useState(false);
  const [ema200, setEma200] = useState(false);
  const [showLevels, setShowLevels] = useState(false);
  const [showValuation, setShowValuation] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const cache = useRef(new Map<HistoryRange, Candle[]>([[initialRange, initialData]]));
  const isIntraday = isIntradayRange(range);

  useEffect(() => {
    setError(null);
    if (isIntradayRange(range)) {
      const cached = intradayCache.current.get(range);
      // Sembunyikan data rentang intraday lain agar tidak tampil sesaat dengan keterangan yang salah
      setIntraday(cached ?? null);
      if (cached) return;
    } else {
      const cached = cache.current.get(fetchRange(range));
      if (cached) {
        setData(cached);
        return;
      }
    }
    const ctrl = new AbortController();
    setLoading(true);
    const url = isIntradayRange(range)
      ? `/api/stocks/${symbol}/intraday?range=${range}`
      : `/api/stocks/${symbol}/history?range=${fetchRange(range)}`;
    fetch(url, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(isIntradayRange(range) ? "Data intraday tidak tersedia" : "Gagal memuat chart"))))
      .then((d) => {
        if (isIntradayRange(range)) {
          intradayCache.current.set(range, d as IntradaySeries);
          setIntraday(d as IntradaySeries);
        } else {
          cache.current.set(fetchRange(range), d as Candle[]);
          setData(d as Candle[]);
        }
      })
      .catch((e) => {
        if (e.name !== "AbortError") setError(e.message);
      })
      .finally(() => setLoading(false));
    return () => ctrl.abort();
  }, [range, symbol, attempt]);

  const paneDef = PANES.find((p) => p.value === pane);
  const hasValuation = Boolean(valuationLevels?.fairMedian && valuationLevels.fairMedian > 0);
  const activeCount = [sma20, sma50, ema20, ema50, ema200, showLevels, hasValuation && showValuation, pane !== "none"].filter(Boolean).length;
  // Support/resistance terdekat dari pivot harga + garis skenario area valuasi.
  // Intraday tampil dengan chart candlestick yang sama seperti rentang harian.
  const intradayCandles = useMemo<ChartCandle[]>(
    () =>
      intraday?.points.map((p) => ({
        time: p.time,
        open: p.open ?? p.value,
        high: p.high ?? p.value,
        low: p.low ?? p.value,
        close: p.value,
        volume: p.volume,
      })) ?? [],
    [intraday],
  );
  const levels = useMemo(() => {
    const out: ChartLevel[] = [];
    if (isIntraday && intraday?.prevClose)
      out.push({ price: intraday.prevClose, label: intraday.date === intraday.endDate ? "Penutupan kemarin" : "Penutupan sebelum periode", kind: "base" });
    if (showLevels && data.length >= 10) {
      // Support & resistance selalu dari candle harian (lebih bermakna daripada pivot per menit).
      const { support, resistance } = nearestLevels(data, data.at(-1)!.close);
      if (support != null) out.push({ price: support, label: "Support", kind: "support" });
      if (resistance != null) out.push({ price: resistance, label: "Resistance", kind: "resistance" });
    }
    // Sama dengan kartu "Murah atau Mahal?" (lib/priceCheck.ts): murah ≤ 90%, mahal > 110% nilai wajar.
    if (showValuation && valuationLevels?.fairMedian && valuationLevels.fairMedian > 0) {
      const fair = valuationLevels.fairMedian;
      out.push({ price: fair * EXPENSIVE_RATIO, label: "Batas mahal", kind: "premium" });
      out.push({ price: fair, label: "Nilai wajar", kind: "fair" });
      out.push({ price: fair * CHEAP_RATIO, label: "Batas murah", kind: "discount" });
    }
    return out.length ? out : undefined;
  }, [showLevels, showValuation, valuationLevels, data, isIntraday, intraday]);


  const overlays = [
    { key: "sma20", label: "SMA 20", color: "bg-amber-500", checked: sma20, toggle: () => setSma20((v) => !v) },
    { key: "sma50", label: "SMA 50", color: "bg-blue-500", checked: sma50, toggle: () => setSma50((v) => !v) },
    { key: "ema20", label: "EMA 20", color: "bg-pink-500", checked: ema20, toggle: () => setEma20((v) => !v) },
    { key: "ema50", label: "EMA 50", color: "bg-teal-500", checked: ema50, toggle: () => setEma50((v) => !v) },
    { key: "ema200", label: "EMA 200", color: "bg-slate-500", checked: ema200, toggle: () => setEma200((v) => !v) },
    { key: "levels", label: "Support & resistance", color: "bg-gradient-to-b from-down to-up", checked: showLevels, toggle: () => setShowLevels((v) => !v) },
    ...(hasValuation
      ? [{ key: "valuation", label: "Garis murah/wajar/mahal", color: "bg-up", checked: showValuation, toggle: () => setShowValuation((v) => !v) }]
      : []),
  ];
  const dayChange = intraday?.prevClose && intraday.price != null ? (intraday.price / intraday.prevClose - 1) * 100 : null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border bg-muted/50 p-0.5" role="group" aria-label="Rentang waktu">
          {RANGES.map((r) => (
            <button
              key={r.value}
              type="button"
              onClick={() => setRange(r.value)}
              aria-pressed={range === r.value}
              title={r.title}
              className={cn(
                "min-h-8 rounded-md px-3 text-xs font-semibold transition-colors",
                range === r.value ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {r.label}
            </button>
          ))}
        </div>
        <IndicatorMenu count={activeCount} overlays={overlays} pane={pane} onPane={setPane} />
      </div>

      {isIntraday && (
        <p className="text-xs text-muted-foreground">
          {intraday ? (
            <>
              {intraday.date === intraday.endDate
                ? `Candle per menit, sesi ${formatDate(intraday.date)} · penutupan sebelumnya ${formatPrice(intraday.prevClose)}`
                : `Candle per 5 menit, ${formatDate(intraday.date)} – ${formatDate(intraday.endDate)} · penutupan sebelum periode ${formatPrice(intraday.prevClose)}`}
              {dayChange != null && (
                <span className={cn("ml-1 font-semibold", dayChange >= 0 ? "text-up" : "text-down")}>
                  ({dayChange >= 0 ? "+" : ""}
                  {formatNumber(dayChange, 2)}%)
                </span>
              )}{" "}
              · tertunda ±10 mnt
            </>
          ) : (
            range === "5d" ? "Candle per 5 menit, 5 hari bursa terakhir." : "Candle per menit, sesi bursa terakhir."
          )}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground" aria-label="Indikator aktif">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-3 rounded-sm bg-up/40" aria-hidden /> Volume
        </span>
        {overlays
          .filter((o) => o.checked)
          .map((o) => (
            <span key={o.key} className="inline-flex items-center gap-1.5">
              <span className={cn("h-0.5 w-3 rounded", o.color)} aria-hidden /> {o.label}
            </span>
          ))}
        {pane !== "none" && <span>Panel bawah: {paneDef?.label}</span>}
      </div>

      <div className="relative">
        {(isIntraday ? intradayCandles.length > 0 : data.length > 0) ? (
          <CandlestickChart
            data={isIntraday ? intradayCandles : data}
            intraday={isIntraday}
            pane={pane}
            showSma20={sma20}
            showSma50={sma50}
            showEma20={ema20}
            showEma50={ema50}
            showEma200={ema200}
            levels={levels}
            visibleBars={range === "1mo" ? MONTH_BARS : undefined}
          />
        ) : (
          <div className="grid h-[420px] place-items-center rounded-lg bg-muted/40 text-sm text-muted-foreground">
            {loading ? "Memuat chart…" : isIntraday ? "Data intraday tidak tersedia." : "Data historis tidak tersedia."}
          </div>
        )}
        {loading && (isIntraday ? intraday : data.length > 0) && (
          <div className="absolute top-2 left-2 flex items-center gap-1.5 rounded-md bg-card/90 px-2 py-1 text-xs shadow">
            <RefreshCw className="size-3 animate-spin" /> Memuat…
          </div>
        )}
        {error && (
          <div role="alert" className="mt-2 flex flex-wrap items-center gap-2 text-sm text-down">
            {error}
            <button
              type="button"
              onClick={() => setAttempt((n) => n + 1)}
              className="inline-flex min-h-8 items-center gap-1 rounded-md border px-2 text-xs font-medium text-foreground hover:bg-muted"
            >
              <RefreshCw className="size-3" /> Coba lagi
            </button>
          </div>
        )}
      </div>

      {paneDef && pane !== "none" && (
        <p className="flex gap-2 text-xs text-muted-foreground">
          <Info className="mt-0.5 size-3.5 shrink-0" /> {paneDef.help}
        </p>
      )}


      {returns && returns.length > 0 && <ReturnsRow returns={returns} active={range} onSelect={setRange} />}
    </div>
  );
}

/** Baris return per periode (gaya TradingView). Periode dengan rentang chart bisa diklik. */
function ReturnsRow({ returns, active, onSelect }: { returns: PeriodReturn[]; active: ChartRange; onSelect: (r: ChartRange) => void }) {
  return (
    <div className="border-t pt-3">
      <ul className="grid grid-cols-3 gap-1 sm:grid-cols-5" aria-label="Return per periode">
        {returns.map((r) => {
          const tone = r.value == null ? "text-muted-foreground" : r.value > 0 ? "text-up" : r.value < 0 ? "text-down" : "text-foreground";
          const body = (
            <>
              <span className="block text-xs text-muted-foreground">{r.label}</span>
              <span className={cn("block text-sm font-semibold tabular-nums", tone)}>
                {r.value == null ? "—" : `${r.value > 0 ? "+" : ""}${formatNumber(r.value, 2)}%`}
              </span>
              {r.note && <span className="block text-[10px] text-muted-foreground">{r.note}</span>}
            </>
          );
          return (
            <li key={r.label}>
              {r.range ? (
                <button
                  type="button"
                  onClick={() => onSelect(r.range!)}
                  aria-pressed={active === r.range}
                  title={`Tampilkan chart ${r.label}`}
                  className={cn("w-full rounded-lg px-2 py-1.5 text-center transition-colors hover:bg-muted", active === r.range && "bg-muted")}
                >
                  {body}
                </button>
              ) : (
                <div className="px-2 py-1.5 text-center">{body}</div>
              )}
            </li>
          );
        })}
      </ul>
      <p className="pt-1.5 text-[11px] text-muted-foreground">Return harga, belum termasuk dividen. Klik periode bertanda untuk mengganti chart.</p>
    </div>
  );
}


/** Popover indikator: overlay di grafik harga dipisah dari osilator di panel bawah. */
function IndicatorMenu({
  count,
  overlays,
  pane,
  onPane,
}: {
  count: number;
  overlays: { key: string; label: string; color: string; checked: boolean; toggle: () => void }[];
  pane: IndicatorPane;
  onPane: (p: IndicatorPane) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium hover:bg-muted"
      >
        <SlidersHorizontal className="size-3.5" aria-hidden /> Indikator
        <span className="rounded bg-primary/10 px-1.5 text-primary tabular-nums">{count}</span>
        <ChevronDown className={cn("size-3.5 transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      {open && (
        <div role="dialog" aria-label="Pilih indikator" className="absolute right-0 z-30 mt-1.5 w-60 rounded-xl border bg-card p-3 text-sm shadow-lg">
          <fieldset>
            <legend className="mb-1 text-xs font-semibold text-muted-foreground">Overlay di grafik harga</legend>
            {overlays.map((o) => (
              <label key={o.key} className="flex min-h-9 cursor-pointer items-center gap-2">
                <input type="checkbox" checked={o.checked} onChange={o.toggle} className="accent-primary" />
                <span className={cn("h-0.5 w-3 rounded", o.color)} aria-hidden /> {o.label}
              </label>
            ))}
          </fieldset>
          <fieldset className="mt-2 border-t pt-2">
            <legend className="mb-1 pt-2 text-xs font-semibold text-muted-foreground">Osilator (panel bawah)</legend>
            {PANES.map((p) => (
              <label key={p.value} className="flex min-h-9 cursor-pointer items-center gap-2">
                <input type="radio" name="chart-pane" checked={pane === p.value} onChange={() => onPane(p.value)} className="accent-primary" />
                {p.value === "none" ? "Tanpa panel bawah" : p.label}
              </label>
            ))}
          </fieldset>
        </div>
      )}
    </div>
  );
}
