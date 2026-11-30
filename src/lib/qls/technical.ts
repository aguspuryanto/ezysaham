import type { Candle } from "../types";
import { emaSeries, rsiSeries } from "../indicators";
import { tickSize } from "../entrySignal";

/** Perhitungan teknikal deterministik untuk QLS. Aman dipakai di server maupun client. */

/** EMA terakhir; null bila data kurang dari periode. */
export function lastEma(closes: number[], period: number): number | null {
  return emaSeries(closes, period).at(-1) ?? null;
}

/** ATR (Average True Range) dengan smoothing Wilder. null bila data < period + 1. */
export function atr(candles: Candle[], period = 14): number | null {
  if (candles.length < period + 1) return null;
  const tr: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    const c = candles[i];
    const prev = candles[i - 1].close;
    tr.push(Math.max(c.high - c.low, Math.abs(c.high - prev), Math.abs(c.low - prev)));
  }
  let value = tr.slice(0, period).reduce((a, b) => a + b, 0) / period;
  for (let i = period; i < tr.length; i++) value = (value * (period - 1) + tr[i]) / period;
  return value;
}

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/**
 * Nilai transaksi 20 hari terakhir (close × volume). Hari tanpa transaksi dihitung 0,
 * sesuai rumus ADV20 = Σ Value ÷ 20.
 */
export function tradedValues(candles: Candle[], days = 20): number[] {
  return candles.slice(-days).map((c) => (c.volume > 0 && c.close > 0 ? c.close * c.volume : 0));
}

export interface Pivot {
  index: number;
  price: number;
}

/**
 * Pivot (fractal): high/low tertinggi/terendah dibanding `span` bar di kiri & kanan.
 * Hanya bar yang sudah punya `span` bar sesudahnya yang dinilai (tanpa look-ahead).
 */
export function pivots(candles: Candle[], span = 3, lookback = 120): { highs: Pivot[]; lows: Pivot[] } {
  const highs: Pivot[] = [];
  const lows: Pivot[] = [];
  const start = Math.max(span, candles.length - lookback);
  for (let i = start; i < candles.length - span; i++) {
    let isHigh = true;
    let isLow = true;
    for (let k = 1; k <= span; k++) {
      if (candles[i].high <= candles[i - k].high || candles[i].high < candles[i + k].high) isHigh = false;
      if (candles[i].low >= candles[i - k].low || candles[i].low > candles[i + k].low) isLow = false;
    }
    if (isHigh) highs.push({ index: i, price: candles[i].high });
    if (isLow) lows.push({ index: i, price: candles[i].low });
  }
  return { highs, lows };
}

/** Support terdekat di bawah harga & resistance terdekat di atas harga, dari pivot. */
export function nearestLevels(candles: Candle[], price: number, span = 3, lookback = 120) {
  const { highs, lows } = pivots(candles, span, lookback);
  const below = lows.map((p) => p.price).filter((p) => p < price);
  const above = highs.map((p) => p.price).filter((p) => p > price);
  return {
    support: below.length ? Math.max(...below) : null,
    resistance: above.length ? Math.min(...above) : null,
    highs,
    lows,
  };
}

/** Pembulatan ke fraksi harga BEI: down untuk stop loss, up/nearest untuk target & entry. */
export function roundTick(price: number, mode: "down" | "up" | "nearest" = "nearest"): number {
  const t = tickSize(price);
  const f = mode === "down" ? Math.floor : mode === "up" ? Math.ceil : Math.round;
  return Math.max(t, f(price / t) * t);
}

export function rsiLast(closes: number[], period = 14): number | null {
  return rsiSeries(closes, period).at(-1) ?? null;
}

export const pctChange = (from: number | undefined, to: number) => (from && from > 0 ? ((to - from) / from) * 100 : null);
