import type { Candle } from "../types";
import type { FomoResult, FomoStatus, Indicator, TechnicalSnapshot } from "./types";
import { atr, lastEma, nearestLevels, pctChange, rsiLast } from "./technical";

/**
 * LAYER 3 — Anti-FOMO Engine: mendeteksi saham yang naik terlalu tinggi sehingga berisiko
 * dibeli di pucuk. Mengukur risiko mengejar harga, BUKAN memprediksi pembalikan.
 *
 * FOMO Risk Score (0–100), komponen aditif:
 *   Jarak EMA20  : > 5% → 25, > 10% → 40
 *   RSI14        : 65–70 → 10, > 70 → 25, > 80 → 30
 *   RVOL         : > 3× → 10
 *   Naik 5 hari  : > 15% → 15   (sama dengan ambang FOMO Detector)
 *   Naik 20 hari : > 30% → 15
 */
export const MIN_BARS = 60;

const n1 = (v: number) => v.toFixed(1).replace(".", ",");
const pct = (v: number) => `${v >= 0 ? "+" : ""}${n1(v)}%`;

export function technicalSnapshot(candles: Candle[]): TechnicalSnapshot | null {
  if (candles.length < MIN_BARS) return null;
  const closes = candles.map((c) => c.close);
  const n = closes.length - 1;
  const close = closes[n];
  const ema20 = lastEma(closes, 20);
  const ema50 = lastEma(closes, 50);
  const ema200 = lastEma(closes, 200);
  const prevVols = candles.slice(-21, -1).map((c) => c.volume);
  const avgVol = prevVols.reduce((a, b) => a + b, 0) / prevVols.length;
  const levels = nearestLevels(candles, close);
  return {
    close,
    ema20,
    ema50,
    ema200,
    rsi14: rsiLast(closes),
    rvol: avgVol > 0 ? candles[n].volume / avgVol : null,
    atr14: atr(candles),
    distEma20: ema20 ? ((close - ema20) / ema20) * 100 : null,
    distEma50: ema50 ? ((close - ema50) / ema50) * 100 : null,
    change5d: pctChange(closes[n - 5], close),
    change20d: pctChange(closes[n - 20], close),
    support: levels.support,
    resistance: levels.resistance,
  };
}

/**
 * Skor lapisan Anti-FOMO untuk QLS = 100 − FOMO risk, dibatasi oleh kondisi tren: risiko FOMO
 * rendah belum berarti waktu masuk sehat. TREND WEAKENING maks. 40, WAIT PULLBACK maks. 80.
 */
export const FOMO_LAYER_CAP: Partial<Record<FomoStatus, number>> = { "TREND WEAKENING": 40, "WAIT PULLBACK": 80 };

export function fomoLayerScore(status: FomoStatus, risk: number | null): number | null {
  if (risk == null) return null;
  return Math.min(100 - risk, FOMO_LAYER_CAP[status] ?? 100);
}

export function fomoRiskScore(t: TechnicalSnapshot): number {
  let r = 0;
  if (t.distEma20 != null) r += t.distEma20 > 10 ? 40 : t.distEma20 > 5 ? 25 : 0;
  if (t.rsi14 != null) r += t.rsi14 > 80 ? 30 : t.rsi14 > 70 ? 25 : t.rsi14 >= 65 ? 10 : 0;
  if (t.rvol != null && t.rvol > 3) r += 10;
  if (t.change5d != null && t.change5d > 15) r += 15;
  if (t.change20d != null && t.change20d > 30) r += 15;
  return Math.min(100, r);
}

/** Status berurutan: risiko paling besar didahulukan. */
export function fomoStatus(t: TechnicalSnapshot): FomoStatus {
  if (t.distEma20 != null && t.distEma20 > 10) return "HIGH FOMO RISK";
  if (t.ema50 != null && t.close < t.ema50) return "TREND WEAKENING";
  if ((t.distEma20 != null && t.distEma20 > 5) || (t.rsi14 != null && t.rsi14 > 70)) return "EXTENDED";
  if (t.rsi14 != null && t.rsi14 >= 65) return "WAIT PULLBACK";
  const uptrend = t.ema20 != null && t.ema50 != null && t.close >= t.ema20 && t.ema20 > t.ema50;
  if (uptrend && t.rsi14 != null && t.rsi14 >= 50) return "HEALTHY TREND";
  // Di bawah EMA20 tapi masih di atas EMA50, atau momentum belum terbentuk: tunggu konfirmasi.
  return "WAIT PULLBACK";
}

export function antiFomo(candles: Candle[]): FomoResult {
  const t = technicalSnapshot(candles);
  if (!t) {
    return {
      status: "DATA TIDAK LENGKAP",
      risk: null,
      flags: [],
      indicators: [],
      reasons: [`Riwayat harga kurang dari ${MIN_BARS} hari bursa — analisis teknikal tidak dibuat.`],
      tech: null,
    };
  }
  const period = `Harian s/d ${candles.at(-1)!.time}`;
  const SRC = "Yahoo Finance (OHLCV harian)";
  const row = (key: string, label: string, value: number | null, fmt: (v: number) => string, criterion: string, method: string): Indicator => ({
    key, label, criterion, weight: 0, value: value == null ? "N/A" : fmt(value), points: null, status: value == null ? "N/A" : "OK", source: SRC, period, method,
    note: value == null ? "Data belum cukup untuk indikator ini." : undefined,
  });
  const price = (v: number) => v.toLocaleString("id-ID", { maximumFractionDigits: 0 });
  const indicators: Indicator[] = [
    row("ema20", "EMA20", t.ema20, price, "Harga di atas EMA20", "Exponential moving average 20 hari"),
    row("ema50", "EMA50", t.ema50, price, "EMA20 di atas EMA50", "Exponential moving average 50 hari"),
    row("ema200", "EMA200", t.ema200, price, "Tren jangka panjang", "Exponential moving average 200 hari (butuh ≥ 200 hari data)"),
    row("rsi14", "RSI14", t.rsi14, (v) => n1(v), "Ideal 50–65; > 70 peringatan", "RSI Wilder 14 hari"),
    row("rvol", "Relative volume", t.rvol, (v) => `${n1(v)}×`, "Ideal 1–2×", "Volume hari terakhir ÷ rata-rata 20 hari sebelumnya"),
    row("atr14", "ATR14", t.atr14, price, "Ukuran volatilitas", "Average True Range Wilder 14 hari"),
    row("distEma20", "Jarak dari EMA20", t.distEma20, pct, "Ideal 0–5%", "(Close − EMA20) ÷ EMA20 × 100"),
    row("distEma50", "Jarak dari EMA50", t.distEma50, pct, "Kekuatan tren", "(Close − EMA50) ÷ EMA50 × 100"),
    row("change5d", "Perubahan 5 hari", t.change5d, pct, "Deteksi kenaikan ekstrem (> 15%)", "(Close_t − Close_t−5) ÷ Close_t−5 × 100"),
    row("change20d", "Perubahan 20 hari", t.change20d, pct, "Deteksi kenaikan berlebihan (> 30%)", "(Close_t − Close_t−20) ÷ Close_t−20 × 100"),
  ];

  const flags: string[] = [];
  if (t.rsi14 != null && t.rsi14 > 70) flags.push("Overbought Warning");
  else if (t.rsi14 != null && t.rsi14 >= 65) flags.push("Caution");
  if (t.distEma20 != null && t.distEma20 > 10) flags.push("High FOMO Risk");
  else if (t.distEma20 != null && t.distEma20 > 5) flags.push("Extended");
  if (t.rvol != null && t.rvol > 3) flags.push("Abnormal Volume");
  if (t.ema50 != null && t.close < t.ema50) flags.push("Trend Weakening");

  const status = fomoStatus(t);
  const reasons: string[] = [];
  if (t.distEma20 != null) reasons.push(`Harga ${pct(t.distEma20)} dari EMA20${t.distEma20 > 10 ? " — sudah jauh, risiko mengejar harga tinggi" : t.distEma20 > 5 ? " — mulai menjauh" : ""}.`);
  if (t.rsi14 != null) reasons.push(`RSI14 ${n1(t.rsi14)}${t.rsi14 > 70 ? " — jenuh beli (bukan berarti harus dijual)" : t.rsi14 >= 65 ? " — mendekati jenuh beli" : t.rsi14 >= 50 ? " — momentum sehat" : " — momentum lemah"}.`);
  if (t.ema50 != null && t.close < t.ema50) reasons.push("Harga di bawah EMA50 — tren melemah.");
  if (t.ema200 == null) reasons.push("EMA200 belum dapat dihitung (riwayat < 200 hari).");
  if (t.rvol != null && t.rvol > 3) reasons.push(`Volume ${n1(t.rvol)}× rata-rata — cari katalisnya sebelum ikut.`);
  if (t.change5d != null && t.change5d > 15) reasons.push(`Naik ${pct(t.change5d)} dalam 5 hari.`);
  if (t.change20d != null && t.change20d > 30) reasons.push(`Naik ${pct(t.change20d)} dalam 20 hari.`);

  return { status, risk: fomoRiskScore(t), flags, indicators, reasons, tech: t };
}
