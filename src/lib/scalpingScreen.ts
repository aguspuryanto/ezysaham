import type { Stock } from "./types";
import { tickSize } from "./entrySignal";

/**
 * Kriteria screening harian sebelum pasar buka (scalping):
 * 1. Nilai transaksi minimal Rp10 M (Rp50 M+ = sangat likuid).
 * 2. Kenaikan harian 2%–10% (di atas 15% rawan aksi ambil untung).
 * 3. Harga di atas VWAP harian (VWAP = nilai transaksi ÷ volume lembar).
 * 4. Spread maks. 1–2 tick — butuh data bid/offer, tidak tersedia; dicek manual di aplikasi sekuritas.
 */
export const SCALP = {
  minValue: 10_000_000_000,
  highValue: 50_000_000_000,
  minChange: 2,
  maxChange: 10,
  avoidChange: 15,
  /** Perkiraan fee beli + jual sekuritas (%), untuk membandingkan biaya 1 tick. */
  feeRoundTrip: { min: 0.35, max: 0.45 },
} as const;

export interface ScalpCandidate {
  symbol: string;
  name: string;
  price: number;
  change: number;
  value: number;
  vwap: number;
  /** Jarak harga ke VWAP (%). */
  aboveVwapPct: number;
  /** Rp50 M+ */
  veryLiquid: boolean;
  tick: number;
  /** Ukuran 1 tick sebagai % harga. */
  tickPct: number;
}

export interface ScalpScreenResult {
  candidates: ScalpCandidate[];
  /** Jumlah saham yang lolos tiap kriteria (bertahap: 1 → 1+2 → 1+2+3). */
  passed: { value: number; change: number; vwap: number };
  /** Saham likuid yang sudah naik > 15% — sebaiknya tidak dikejar. */
  overextended: number;
  asOf: string | null;
}

/** VWAP harian dari data penutupan: nilai transaksi (Rp) ÷ volume (lembar). */
export function dailyVwap(s: Pick<Stock, "value" | "volume">): number | null {
  return s.volume > 0 && s.value > 0 ? s.value / s.volume : null;
}

export function scalpingScreen(stocks: Stock[], limit = 10): ScalpScreenResult {
  const liquid = stocks.filter((s) => s.price > 0 && s.value >= SCALP.minValue);
  const inRange = liquid.filter((s) => s.change >= SCALP.minChange && s.change <= SCALP.maxChange);
  const candidates: ScalpCandidate[] = [];
  for (const s of inRange) {
    const vwap = dailyVwap(s);
    if (vwap == null || s.price <= vwap) continue;
    const tick = tickSize(s.price);
    candidates.push({
      symbol: s.symbol,
      name: s.name,
      price: s.price,
      change: s.change,
      value: s.value,
      vwap,
      aboveVwapPct: (s.price / vwap - 1) * 100,
      veryLiquid: s.value >= SCALP.highValue,
      tick,
      tickPct: (tick / s.price) * 100,
    });
  }
  candidates.sort((a, b) => b.value - a.value);
  const asOf = stocks.reduce<string | null>((max, s) => (s.lastDate && (!max || s.lastDate > max) ? s.lastDate : max), null);
  return {
    candidates: candidates.slice(0, limit),
    passed: { value: liquid.length, change: inRange.length, vwap: candidates.length },
    overextended: liquid.filter((s) => s.change > SCALP.avoidChange).length,
    asOf,
  };
}

/**
 * Saham likuid harga di bawah Rp500: nilai transaksi & frekuensi tinggi pada penutupan terakhir, sehingga antrean
 * bid/offer umumnya ramai. Hanya saham yang bertransaksi di tanggal penutupan terbaru (bukan suspensi/usang).
 * Data antrean sendiri tidak tersedia — frekuensi dipakai sebagai pendekatan.
 */
export const LOW_PRICE = { maxPrice: 500, minValue: SCALP.minValue, minFrequency: 2000 } as const;

export interface LowPriceLiquid {
  symbol: string;
  name: string;
  price: number;
  change: number;
  value: number;
  frequency: number;
  tick: number;
  tickPct: number;
}

export function liquidLowPrice(stocks: Stock[], limit = 15): { items: LowPriceLiquid[]; total: number; asOf: string | null } {
  const asOf = stocks.reduce<string | null>((max, s) => (s.lastDate && (!max || s.lastDate > max) ? s.lastDate : max), null);
  const all = stocks
    .filter(
      (s) =>
        s.price > 0 &&
        s.price < LOW_PRICE.maxPrice &&
        s.value >= LOW_PRICE.minValue &&
        s.frequency >= LOW_PRICE.minFrequency &&
        (asOf == null || s.lastDate === asOf),
    )
    .sort((a, b) => b.value - a.value);
  const items = all.slice(0, limit).map((s) => {
    const tick = tickSize(s.price);
    return { symbol: s.symbol, name: s.name, price: s.price, change: s.change, value: s.value, frequency: s.frequency, tick, tickPct: (tick / s.price) * 100 };
  });
  return { items, total: all.length, asOf };
}
