import type { Candle, Stock } from "./types";
import { calcRSI, calcSMA } from "./indicators";
import { BUY_FEE_RATE, SELL_FEE_RATE } from "./fees";
import { isHsc } from "./hsc";
import { isLikelySuspended } from "./suspension";
import { SCREENERS, riskFlags } from "./screener";

/**
 * Screening Swing 10%: saham dengan ruang naik ±10% dalam 1–4 minggu, untuk modal kecil.
 * Murni (tanpa I/O) — dipakai tab screener (lib/swingScreenServer.ts) dan scripts/swing-screen.ts.
 *
 * Semesta: Top Gainer (50 kenaikan tertinggi) ∪ Top Momentum — lihat swingUniverse.
 *
 * Kriteria LOLOS (yang gagal tetap ditampilkan beserta alasannya):
 *  - nilai transaksi ≥ Rp5 M, bukan HSC, tidak berlabel Gorengan? atau FOMO
 *  - tren naik: harga > SMA20 > SMA50
 *  - ATR14 2,5–5,5% (cukup bergerak untuk +10%, tidak terlalu liar), RSI14 < 70
 *  - ruang ke resistance 120 hari ≥ 10%, atau sedang menembusnya (≥ 98% dari resistance)
 *  - stop-loss di bawah swing low 10 hari, dibatasi 1–2× ATR, maksimal 6%
 *  - target +10,5% (≈ +10% bersih setelah fee), dibatasi resistance; R:R ≥ 2
 * Bahan belajar, bukan rekomendasi beli/jual.
 */

export const SWING_MIN_VALUE = 5e9;
export const SWING_MIN_PRICE = 50;
export const SWING_ATR_MIN = 2.5;
export const SWING_ATR_MAX = 5.5;
export const SWING_RSI_MAX = 70;
export const SWING_MIN_ROOM = 10; // %
export const SWING_MAX_STOP = 6; // %
export const SWING_TARGET = 0.105; // +10,5% kotor ≈ +10% bersih
export const SWING_MIN_RR = 2;
const RES_LOOKBACK = 120; // hari bursa
const SWING_LOW_LOOKBACK = 10;
const MIN_BARS = 60;

/** Fraksi harga BEI. */
export function idxTick(p: number) {
  return p < 200 ? 1 : p < 500 ? 2 : p < 2000 ? 5 : p < 5000 ? 10 : 25;
}
const floorTick = (p: number) => Math.floor(p / idxTick(p)) * idxTick(p);

/** Jumlah Top Gainer (kenaikan tertinggi) yang ikut dianalisis. */
export const SWING_GAINER_LIMIT = 50;

export type SwingSource = "gainer" | "momentum";

/**
 * Semesta screening: Top Gainer (naik hari ini, 50 teratas) ∪ Top Momentum — aturan screener yang sama.
 * Saham suspensi dan harga < Rp50 dikeluarkan. Urutan: sesuai daftar sumber.
 */
export function swingUniverse(stocks: Stock[]): { stock: Stock; sources: SwingSource[] }[] {
  const run = (key: SwingSource) => SCREENERS.find((d) => d.key === key)!.run(stocks);
  const gainers = run("gainer").filter((s) => s.change > 0).slice(0, SWING_GAINER_LIMIT);
  const momentum = run("momentum");
  const map = new Map<string, { stock: Stock; sources: SwingSource[] }>();
  for (const [src, list] of [["gainer", gainers], ["momentum", momentum]] as const) {
    for (const s of list) {
      if (s.price < SWING_MIN_PRICE || isLikelySuspended(s)) continue;
      const e = map.get(s.symbol);
      if (e) e.sources.push(src);
      else map.set(s.symbol, { stock: s, sources: [src] });
    }
  }
  return [...map.values()];
}

/** Kriteria risiko dari data snapshot (tanpa riwayat harga). */
function riskFails(s: Stock): string[] {
  const out: string[] = [];
  if (s.value < SWING_MIN_VALUE) out.push(`Nilai transaksi di bawah Rp5 M`);
  if (isHsc(s.symbol)) out.push("Saham HSC (kepemilikan sangat terkonsentrasi)");
  const flags = riskFlags(s);
  if (flags.gorengan.length) out.push(`Berciri gorengan (${flags.gorengan.join("; ")})`);
  if (flags.fomo.length) out.push(`Rawan FOMO (${flags.fomo.join("; ")})`);
  return out;
}

export interface SwingSetup {
  symbol: string;
  name: string;
  sector: string;
  price: number;
  change: number;
  value: number;
  /** Daftar asal (Top Gainer / Top Momentum); diisi pemanggil */
  sources?: SwingSource[];
  atrPct: number;
  rsi: number | null;
  /** % jarak ke resistance 120 hari (negatif = sudah di atasnya) */
  room: number;
  breakout: boolean;
  /** Volume terakhir ÷ rata-rata 20 hari */
  rvol: number;
  stop: number;
  stopPct: number;
  target: number;
  targetPct: number;
  rr: number;
  /** Kriteria yang gagal; kosong = lolos */
  fails: string[];
}

const fmt = (n: number, d = 1) => n.toFixed(d).replace(".", ",");

/** Nilai satu saham. candles = EOD urut naik (bar setelah tanggal penutupan diabaikan). null = riwayat kurang. */
export function analyzeSwing(stock: Stock, candles: Candle[], asOf?: string | null): SwingSetup | null {
  const day = asOf?.slice(0, 10);
  const bars = day ? candles.filter((c) => c.time <= day) : candles;
  if (bars.length < MIN_BARS) return null;
  const closes = bars.map((b) => b.close);
  const price = stock.price || closes[closes.length - 1];
  const s20 = calcSMA(closes, 20);
  const s50 = calcSMA(closes, 50);

  const recent = bars.slice(-15);
  const trs = recent.slice(1).map((b, i) => Math.max(b.high - b.low, Math.abs(b.high - recent[i].close), Math.abs(b.low - recent[i].close)));
  const atr = trs.reduce((a, v) => a + v, 0) / trs.length;
  const atrPct = (atr / price) * 100;
  const rsi = calcRSI(closes);
  const res = Math.max(...bars.slice(-(RES_LOOKBACK + 1), -1).map((b) => b.high));
  const room = ((res - price) / price) * 100;
  const breakout = price >= res * 0.98;
  const vol20 = calcSMA(bars.slice(0, -1).map((b) => b.volume), 20) ?? 0;
  const rvol = vol20 > 0 ? bars[bars.length - 1].volume / vol20 : 0;

  const fails: string[] = riskFails(stock);
  if (!(s20 != null && s50 != null && price > s20 && price > s50 && s20 > s50)) fails.push("Belum tren naik");
  if (atrPct < SWING_ATR_MIN) fails.push(`Gerak terlalu lambat (ATR ${fmt(atrPct)}%)`);
  else if (atrPct > SWING_ATR_MAX) fails.push(`Gerak terlalu liar (ATR ${fmt(atrPct)}%)`);
  if (rsi != null && rsi >= SWING_RSI_MAX) fails.push(`Sudah jenuh beli (RSI ${rsi.toFixed(0)})`);
  if (!(breakout || room >= SWING_MIN_ROOM)) fails.push(`Ruang ke resistance hanya ${fmt(room)}%`);

  // Stop di bawah swing low 10 hari, dibatasi 1–2× ATR dari harga
  const swingLow = Math.min(...bars.slice(-SWING_LOW_LOOKBACK).map((b) => b.low));
  const stop = floorTick(Math.min(price - atr, Math.max(price - 2 * atr, swingLow - idxTick(swingLow))));
  const stopPct = ((price - stop) / price) * 100;
  if (stopPct > SWING_MAX_STOP) fails.push(`Stop-loss terlalu jauh (${fmt(stopPct)}%)`);
  const target = floorTick(breakout ? price * (1 + SWING_TARGET) : Math.min(price * (1 + SWING_TARGET), res * 0.99));
  const rr = (target - price) / (price - stop);
  if (rr < SWING_MIN_RR) fails.push(`Untung:rugi hanya ${fmt(rr)}:1`);

  return {
    symbol: stock.symbol,
    name: stock.name,
    sector: stock.sector,
    price,
    change: stock.change,
    value: stock.value,
    atrPct,
    rsi,
    room,
    breakout,
    rvol,
    stop,
    stopPct,
    target,
    targetPct: ((target - price) / price) * 100,
    rr,
    fails,
  };
}

/** Jumlah lot & hasil dalam rupiah (fee beli & jual ikut dihitung) untuk modal tertentu. */
export function swingPosition(setup: Pick<SwingSetup, "price" | "stop" | "target">, capital: number) {
  const lots = Math.floor(capital / (setup.price * 100 * (1 + BUY_FEE_RATE)));
  const shares = lots * 100;
  const cost = setup.price * shares * (1 + BUY_FEE_RATE);
  return {
    lots,
    cost,
    gain: lots ? setup.target * shares * (1 - SELL_FEE_RATE) - cost : 0,
    loss: lots ? setup.stop * shares * (1 - SELL_FEE_RATE) - cost : 0,
  };
}

export interface SwingMarket {
  close: number;
  changePct: number;
  sma20: number | null;
  sma50: number | null;
  /** IHSG di atas SMA20 — syarat minimum agar setup swing punya peluang */
  supportive: boolean;
  advancers: number;
  decliners: number;
}

/** Kondisi pasar dari penutupan IHSG (urut naik) dan breadth hari terakhir. */
export function swingMarket(ihsgCloses: number[], stocks: Stock[]): SwingMarket | null {
  if (ihsgCloses.length < 2) return null;
  const close = ihsgCloses[ihsgCloses.length - 1];
  const sma20 = calcSMA(ihsgCloses, 20);
  const active = stocks.filter((s) => s.value > 0);
  return {
    close,
    changePct: (close / ihsgCloses[ihsgCloses.length - 2] - 1) * 100,
    sma20,
    sma50: calcSMA(ihsgCloses, 50),
    supportive: sma20 != null && close > sma20,
    advancers: active.filter((s) => s.change > 0).length,
    decliners: active.filter((s) => s.change < 0).length,
  };
}
