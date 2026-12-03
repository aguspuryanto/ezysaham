import type { Candle } from "../types";
import { emaSeries, rsiSeries } from "../indicators";
import { atr, nearestLevels, tradedValues } from "../qls/technical";
import { formatNumber, formatPercent, formatPrice } from "../format";
import { aggregate, isNum, item, ladder } from "./score";
import type { BreakoutStatus, MomentumResult, MomentumSnapshot, ScoreItem, Statement, Tone } from "./types";

/**
 * MOMENTUM ENGINE — menilai kekuatan pergerakan harga dari OHLCV harian (EOD).
 * Tidak memakai data fundamental. Momentum kuat bukan bukti bisnis membaik, dan
 * volume besar bukan bukti akumulasi (volume tidak menunjukkan siapa pembeli/penjual).
 *
 * Bobot (total 100): struktur EMA 35 (EMA200 = 15 dari 35), return 25, RSI 15,
 * relative volume 10, posisi vs VWAP 5, breakout 10. ATR & volatilitas tidak dinilai di sini
 * (masuk Risk Engine), support/resistance sebagai informasi & acuan skenario.
 */

const SRC = "Yahoo Finance (OHLCV harian)";
export const MIN_BARS = 30;
export const RVOL_HIGH = 1.5;

const ret = (closes: number[], back: number) => {
  const n = closes.length - 1;
  if (n - back < 0 || closes[n - back] <= 0) return null;
  return ((closes[n] - closes[n - back]) / closes[n - back]) * 100;
};

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/** Hitung semua angka momentum. candles sudah dipotong ke tanggal EOD. */
export function momentumSnapshot(candles: Candle[]): MomentumSnapshot {
  const c = candles.filter((x) => x.close > 0);
  const n = c.length - 1;
  const closes = c.map((x) => x.close);
  const last = c[n];
  const empty: MomentumSnapshot = {
    bars: c.length, asOf: last?.time ?? null, price: last?.close ?? null, ret1d: null, ret1w: null, ret1m: null,
    ema8: null, ema18: null, ema200: null, rsi: null, rsiPrev: null, rvol: null, vwap20: null, atr14: null, atrPct: null,
    volAnnual: null, support: null, resistance: null, support2: null, resistance2: null, high20: null, low20: null, closePos: null, breakout: null,
    adv20: null, zeroVolumeDays: 0, distributionDays: 0,
  };
  if (c.length < MIN_BARS) return empty;

  const price = last.close;
  const ema8 = emaSeries(closes, 8).at(-1) ?? null;
  const ema18 = emaSeries(closes, 18).at(-1) ?? null;
  const ema200 = c.length >= 200 ? (emaSeries(closes, 200).at(-1) ?? null) : null;
  const rsiS = rsiSeries(closes, 14);
  const rsi = rsiS[n] ?? null;
  const rsiPrev = rsiS[n - 5] ?? null;

  // Relative volume: volume hari terakhir ÷ rata-rata 20 hari SEBELUMNYA
  const prior = c.slice(-21, -1);
  const avgVol = avg(prior.map((x) => x.volume));
  const rvol = avgVol && avgVol > 0 ? last.volume / avgVol : null;

  // VWAP 20 hari (aproksimasi harian, bukan VWAP intraday)
  const w = c.slice(-20);
  const vSum = w.reduce((a, x) => a + x.volume, 0);
  const vwap20 = vSum > 0 ? w.reduce((a, x) => a + ((x.high + x.low + x.close) / 3) * x.volume, 0) / vSum : null;

  const atr14 = atr(c, 14);
  const atrPct = atr14 != null ? (atr14 / price) * 100 : null;

  const logs: number[] = [];
  for (let i = Math.max(1, c.length - 20); i < c.length; i++) logs.push(Math.log(c[i].close / c[i - 1].close));
  const mean = avg(logs) ?? 0;
  const sd = logs.length > 1 ? Math.sqrt(logs.reduce((a, x) => a + (x - mean) ** 2, 0) / (logs.length - 1)) : null;
  const volAnnual = sd != null ? sd * Math.sqrt(252) * 100 : null;

  const lv = nearestLevels(c, price);
  const above2 = lv.resistance == null ? [] : lv.highs.map((x) => x.price).filter((v) => v > lv.resistance! * 1.01);
  const below2 = lv.support == null ? [] : lv.lows.map((x) => x.price).filter((v) => v < lv.support! * 0.99);
  const resistance2 = above2.length ? Math.min(...above2) : null;
  const support2 = below2.length ? Math.max(...below2) : null;
  const high20 = Math.max(...prior.map((x) => x.high));
  const low20 = Math.min(...prior.map((x) => x.low));
  const range = last.high - last.low;
  const closePos = range > 0 ? (last.close - last.low) / range : null;

  let breakout: BreakoutStatus = "none";
  if (price > high20) {
    const confirmed = rvol != null && rvol >= RVOL_HIGH && (closePos ?? 0) >= 0.67 && ema18 != null && price > ema18;
    breakout = confirmed ? "confirmed" : "unconfirmed";
  } else if (price < low20) breakout = "breakdown";

  const vals = tradedValues(c, 20);
  const adv20 = vals.length ? vals.reduce((a, b) => a + b, 0) / 20 : null;
  const zeroVolumeDays = c.slice(-20).filter((x) => x.volume <= 0).length;

  let distributionDays = 0;
  for (let i = Math.max(21, c.length - 20); i < c.length; i++) {
    const base = avg(c.slice(i - 20, i).map((x) => x.volume));
    if (base && c[i].close < c[i - 1].close && c[i].volume >= base * RVOL_HIGH) distributionDays++;
  }

  return {
    bars: c.length, asOf: last.time, price,
    ret1d: ret(closes, 1), ret1w: ret(closes, 5), ret1m: ret(closes, 21),
    ema8, ema18, ema200, rsi, rsiPrev, rvol, vwap20, atr14, atrPct, volAnnual,
    support: lv.support, resistance: lv.resistance, support2, resistance2, high20, low20, closePos, breakout,
    adv20, zeroVolumeDays, distributionDays,
  };
}

const BREAKOUT_TEXT: Record<BreakoutStatus, string> = {
  confirmed: "Breakout terkonfirmasi",
  unconfirmed: "Breakout belum terkonfirmasi",
  none: "Tidak ada breakout",
  breakdown: "Breakdown (tembus low 20 hari)",
};

export function momentumEngine(candles: Candle[], opts: { asOf?: string | null } = {}): MomentumResult {
  const eod = opts.asOf ? candles.filter((c) => c.time <= opts.asOf!) : candles;
  const s = momentumSnapshot(eod);
  const items: ScoreItem[] = [];
  const notes: Statement[] = [];
  const p = s.price;
  const gt = (a: number | null, b: number | null) => (isNum(a) && isNum(b) ? (a > b ? 1 : 0) : null);
  const px = (v: number | null) => (isNum(v) ? formatPrice(v) : "");

  // Struktur EMA (35)
  items.push(item("pxEma8", "Harga vs EMA 8", 5, gt(p, s.ema8), `${px(p)} ${gt(p, s.ema8) ? ">" : "<"} ${px(s.ema8)}`, "Harga > EMA 8", SRC));
  items.push(item("ema8Ema18", "EMA 8 vs EMA 18", 10, gt(s.ema8, s.ema18), `${px(s.ema8)} ${gt(s.ema8, s.ema18) ? ">" : "<"} ${px(s.ema18)}`, "EMA 8 > EMA 18", SRC));
  items.push(item("pxEma18", "Harga vs EMA 18", 5, gt(p, s.ema18), `${px(p)} ${gt(p, s.ema18) ? ">" : "<"} ${px(s.ema18)}`, "Harga > EMA 18", SRC));
  items.push(
    item("pxEma200", "Harga vs EMA 200", 10, gt(p, s.ema200), `${px(p)} ${gt(p, s.ema200) ? ">" : "<"} ${px(s.ema200)}`, "Harga > EMA 200", SRC, {
      note: s.ema200 == null ? `Butuh ≥ 200 hari bursa; tersedia ${s.bars}.` : undefined,
    }),
  );
  items.push(item("ema18Ema200", "EMA 18 vs EMA 200", 5, gt(s.ema18, s.ema200), `${px(s.ema18)} ${gt(s.ema18, s.ema200) ? ">" : "<"} ${px(s.ema200)}`, "EMA 18 > EMA 200", SRC));

  // Return (25)
  const r = (v: number | null) => (isNum(v) ? formatPercent(v, 1) : "");
  items.push(item("ret1d", "Return harian", 5, isNum(s.ret1d) ? (s.ret1d > 0 ? 1 : s.ret1d === 0 ? 0.5 : 0) : null, r(s.ret1d), "> 0%", SRC));
  items.push(item("ret1w", "Return mingguan (5 hari)", 10, isNum(s.ret1w) ? ladder(s.ret1w, [[3, 1], [0.0001, 0.6], [-3, 0.3]]) : null, r(s.ret1w), "≥ 3% penuh", SRC));
  items.push(item("ret1m", "Return bulanan (21 hari)", 10, isNum(s.ret1m) ? ladder(s.ret1m, [[5, 1], [0.0001, 0.6], [-5, 0.3]]) : null, r(s.ret1m), "≥ 5% penuh", SRC));

  // RSI (15): zona 50–70 paling sehat; > 80 terlalu panas
  const rsiF = isNum(s.rsi) ? (s.rsi > 80 ? 0.3 : s.rsi >= 70 ? 0.6 : s.rsi >= 50 ? 1 : s.rsi >= 40 ? 0.5 : s.rsi >= 30 ? 0.2 : 0) : null;
  items.push(item("rsi", "RSI 14", 15, rsiF, isNum(s.rsi) ? formatNumber(s.rsi, 0) : "", "50–70 penuh · > 80 / < 30 rendah", SRC));

  // Relative volume (10): hanya konfirmasi arah, bukan bukti akumulasi
  const upDay = isNum(s.ret1d) && s.ret1d > 0;
  const rvolF = isNum(s.rvol) ? (s.rvol >= RVOL_HIGH ? (upDay ? 1 : 0) : 0.5) : null;
  items.push(
    item("rvol", "Relative volume", 10, rvolF, isNum(s.rvol) ? `${formatNumber(s.rvol, 2)}×` : "", "≥ 1,5× di hari naik penuh", SRC, {
      note: "Volume vs rata-rata 20 hari sebelumnya. Mengonfirmasi arah gerak, bukan bukti akumulasi.",
    }),
  );

  // VWAP 20 hari (5)
  items.push(
    item("vwap", "Harga vs VWAP 20 hari", 5, gt(p, s.vwap20), `${px(p)} ${gt(p, s.vwap20) ? ">" : "<"} ${px(s.vwap20)}`, "Harga > VWAP", SRC, {
      note: "Aproksimasi dari harga tipikal harian (H+L+C)/3 × volume — bukan VWAP intraday.",
    }),
  );

  // Breakout (10)
  const boF = s.breakout == null ? null : s.breakout === "confirmed" ? 1 : s.breakout === "unconfirmed" ? 0.6 : s.breakout === "none" ? 0.3 : 0;
  items.push(
    item("breakout", "Konfirmasi breakout", 10, boF, s.breakout ? BREAKOUT_TEXT[s.breakout] : "", "Close > high 20 hari + RVOL ≥ 1,5× + close di ⅓ atas + > EMA 18", SRC),
  );

  const { score, coverage } = aggregate(items);

  // Catatan
  if (s.bars < MIN_BARS) notes.push({ kind: "fakta", text: `Riwayat harga hanya ${s.bars} hari bursa (butuh ≥ ${MIN_BARS}); momentum tidak dinilai.` });
  else {
    const stack = [p, s.ema8, s.ema18, s.ema200];
    if (stack.every(isNum)) {
      if (p! > s.ema8! && s.ema8! > s.ema18! && s.ema18! > s.ema200!)
        notes.push({ kind: "indikasi", text: "Susunan harga > EMA 8 > EMA 18 > EMA 200 — struktur tren naik di semua horizon." });
      else if (p! < s.ema8! && s.ema8! < s.ema18! && s.ema18! < s.ema200!)
        notes.push({ kind: "indikasi", text: "Susunan harga < EMA 8 < EMA 18 < EMA 200 — struktur tren turun di semua horizon." });
    }
    notes.push({ kind: "fakta", text: `Return 1 hari ${r(s.ret1d) || "N/A"}, 5 hari ${r(s.ret1w) || "N/A"}, 21 hari ${r(s.ret1m) || "N/A"}.` });
    if (isNum(s.rvol) && s.rvol >= RVOL_HIGH)
      notes.push({
        kind: "fakta",
        text: `Volume ${formatNumber(s.rvol, 1)}× rata-rata 20 hari. Ini aktivitas transaksi tinggi — bukan bukti akumulasi, karena setiap transaksi punya pembeli dan penjual.`,
      });
    if (s.breakout === "unconfirmed") notes.push({ kind: "indikasi", text: "Harga menembus high 20 hari, tetapi syarat konfirmasi (volume, posisi close, EMA 18) belum lengkap." });
    if (s.breakout === "breakdown") notes.push({ kind: "indikasi", text: "Harga menembus low 20 hari — tekanan jual dominan dalam jangka pendek." });
    if (isNum(s.rsi) && s.rsi > 80) notes.push({ kind: "indikasi", text: `RSI ${formatNumber(s.rsi, 0)} — sangat jenuh beli; risiko koreksi tajam meningkat.` });
    if (s.ema200 == null) notes.push({ kind: "fakta", text: `EMA 200 tidak tersedia: riwayat ${s.bars} hari bursa (butuh ≥ 200).` });
  }

  const { label, tone } = momentumLabel(score);
  return { score, coverage, label, tone, items, notes, snapshot: s };
}

export function momentumLabel(score: number | null): { label: string; tone: Tone } {
  if (score == null) return { label: "Data tidak tersedia", tone: "neutral" };
  if (score >= 70) return { label: "Kuat", tone: "good" };
  if (score >= 55) return { label: "Positif", tone: "good" };
  if (score >= 40) return { label: "Netral", tone: "warn" };
  return { label: "Lemah", tone: "bad" };
}
