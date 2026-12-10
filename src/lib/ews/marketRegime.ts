import { calcSMA } from "../indicators";
import type { Stock } from "../types";

/**
 * MARKET UNCERTAINTY REGIME — docs/EWS.md bagian 6.
 *
 * Lapisan pasar di atas Downside Risk Score per saham. Market Uncertainty Score 0–100 mengukur
 * KETIDAKPASTIAN pasar (makin tinggi makin tidak pasti), bukan probabilitas IHSG turun.
 * Fungsi murni atas penutupan harian (EOD). Komponen tanpa data dinonaktifkan dan skor
 * dinormalisasi atas bobot yang aktif.
 *
 * Bobot awal: Tren IHSG 30 · Breadth 20 · Volatilitas 15 · Rupiah 15 · Arus asing 15 · Yield SBN 5.
 */

export type MarketRegimeKey = "RISK-OFF" | "SIDEWAYS" | "RECOVERY";
export type RegimeComponentKey = "trend" | "breadth" | "volatility" | "rupiah" | "foreign" | "yield";

export const REGIME_WEIGHTS: Record<RegimeComponentKey, number> = {
  trend: 30,
  breadth: 20,
  volatility: 15,
  rupiah: 15,
  foreign: 15,
  yield: 5,
};

/** Ambang regime (dapat dikonfigurasi). RECOVERY juga mensyaratkan IHSG di atas SMA200. */
export const REGIME_THRESHOLDS = { riskOff: 60, recovery: 35 };

export interface RegimeGuidance {
  label: string;
  /** Rentang porsi saham edukatif (%), sisanya kas/instrumen pendapatan tetap */
  equityRange: [number, number];
  /** Risiko per transaksi default (% modal) */
  riskPerTrade: number;
  summary: string;
  focus: string[];
}

export const REGIME_GUIDANCE: Record<MarketRegimeKey, RegimeGuidance> = {
  "RISK-OFF": {
    label: "Risk-off · pasar tertekan",
    equityRange: [30, 50],
    riskPerTrade: 1,
    summary: "Tekanan pasar meluas. Porsi kas yang lebih besar memberi ruang saat harga turun lebih dalam.",
    focus: [
      "Saham defensif: utang rendah, arus kas positif, dividen konsisten, likuid.",
      "Pembelian bertahap dalam beberapa tahap kecil, bukan sekaligus.",
      "Batas rugi lebih ketat; average down hanya untuk fundamental yang tidak berubah.",
    ],
  },
  SIDEWAYS: {
    label: "Sideways · pasar belum punya arah",
    equityRange: [50, 70],
    riskPerTrade: 1.5,
    summary: "Pasar bergerak tanpa arah jelas. Kondisi ini cenderung menguntungkan yang selektif dan disiplin.",
    focus: [
      "Area support sebagai titik evaluasi, resistance sebagai titik ambil untung.",
      "Target keuntungan lebih pendek (±8–15%) daripada saat pasar tren naik.",
      "Saham dividen dengan fundamental sehat.",
    ],
  },
  RECOVERY: {
    label: "Recovery · pasar mulai pulih",
    equityRange: [70, 90],
    riskPerTrade: 2,
    summary: "IHSG kembali di atas SMA200 dan ketidakpastian mereda. Risiko pasar lebih rendah, tetapi tetap bertahap.",
    focus: [
      "Big cap siklikal (bank, konsumer, properti) biasanya pulih lebih awal.",
      "Penambahan posisi bertahap mengikuti konfirmasi tren.",
    ],
  },
};

export interface RegimeSignal {
  key: string;
  label: string;
  value: string;
  threshold: string;
  weight: number;
  /** Porsi risiko 0–1; null = data tidak tersedia */
  risk: number | null;
  points: number | null;
  active: boolean;
}

export interface RegimeComponent {
  key: RegimeComponentKey;
  label: string;
  weight: number;
  /** 0–100; null = nonaktif */
  score: number | null;
  enabled: boolean;
  note?: string;
  signals: RegimeSignal[];
}

type Series = { time: string; value: number }[] | null | undefined;

export interface BreadthInput {
  up: number;
  down: number;
  /** Jumlah saham aktif dengan return 1 bulan negatif & total yang punya data */
  monthNegative?: number | null;
  monthTotal?: number | null;
}

export interface MarketRegimeInput {
  /** Penutupan IHSG harian, urut naik. Minimal 200 hari untuk SMA200. */
  ihsg: Series;
  /** Kurs USD/IDR harian, urut naik */
  usdIdr?: Series;
  breadth?: BreadthInput | null;
  /** Belum ada sumber data: dibiarkan null → komponen nonaktif */
  foreignNet?: { day5: number; day20: number } | null;
  sbn10y?: Series;
}

export interface MarketRegimeResult {
  asOf: string | null;
  score: number | null;
  regime: MarketRegimeKey | null;
  guidance: RegimeGuidance | null;
  coverage: number;
  components: RegimeComponent[];
  findings: string[];
  ihsg: { last: number | null; sma20: number | null; sma50: number | null; sma200: number | null; aboveSma200: boolean | null };
  limitations: string[];
}

const isNum = (v: number | null | undefined): v is number => v != null && Number.isFinite(v);
const fmt = (v: number, d = 1) => v.toLocaleString("id-ID", { minimumFractionDigits: d, maximumFractionDigits: d });
const pct = (v: number, d = 1) => `${v > 0 ? "+" : ""}${fmt(v, d)}%`;
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

function sig(key: string, label: string, weight: number, risk: number | null, value: string, threshold: string): RegimeSignal {
  const r = risk == null ? null : Math.min(1, Math.max(0, risk));
  return { key, label, weight, risk: r, points: r == null ? null : Math.round(r * weight * 10) / 10, value: r == null ? "N/A" : value, threshold, active: r != null && r >= 0.5 };
}

function component(key: RegimeComponentKey, label: string, signals: RegimeSignal[], note?: string): RegimeComponent {
  const avail = signals.filter((s) => s.points != null);
  const w = avail.reduce((a, s) => a + s.weight, 0);
  const score = w ? Math.round((avail.reduce((a, s) => a + (s.points ?? 0), 0) / w) * 100) : null;
  return { key, label, weight: REGIME_WEIGHTS[key], score, enabled: score != null, note, signals };
}

/** Return harian (%) dari deret penutupan. */
function dailyReturns(closes: number[]) {
  return closes.slice(1).map((c, i) => ((c - closes[i]) / closes[i]) * 100);
}

/** Breadth 1 bulan dari daftar saham (saham aktif dengan return 1 bulan negatif). */
export function monthBreadth(stocks: Stock[]): { monthNegative: number; monthTotal: number } {
  const withData = stocks.filter((s) => s.volume > 0 && isNum(s.returns.month));
  return { monthNegative: withData.filter((s) => s.returns.month! < 0).length, monthTotal: withData.length };
}

export function marketUncertainty(input: MarketRegimeInput): MarketRegimeResult {
  const ihsg = (input.ihsg ?? []).filter((p) => isNum(p.value));
  const closes = ihsg.map((p) => p.value);
  const last = closes.at(-1) ?? null;
  const sma20 = calcSMA(closes, 20);
  const sma50 = calcSMA(closes, 50);
  const sma200 = calcSMA(closes, 200);
  const peak20 = closes.length >= 20 ? Math.max(...closes.slice(-20)) : null;
  const dd20 = isNum(peak20) && isNum(last) ? ((last - peak20) / peak20) * 100 : null;
  const below = (v: number | null) => (isNum(v) && isNum(last) ? (last < v ? 1 : 0) : null);

  // ── 1. Tren IHSG (30) ─────────────────────────────────────────────────
  const trend = component("trend", "Tren IHSG", [
    sig("sma20", "IHSG di bawah SMA20", 8, below(sma20), isNum(sma20) && isNum(last) ? `${pct(((last - sma20) / sma20) * 100)} vs SMA20` : "", "Di atas SMA20"),
    sig("sma20_50", "SMA20 di bawah SMA50", 8, isNum(sma20) && isNum(sma50) ? (sma20 < sma50 ? 1 : 0) : null, isNum(sma20) && isNum(sma50) ? `${pct(((sma20 - sma50) / sma50) * 100)}` : "", "SMA20 ≥ SMA50"),
    sig("sma200", "IHSG di bawah SMA200", 10, below(sma200), isNum(sma200) && isNum(last) ? `${pct(((last - sma200) / sma200) * 100)} vs SMA200` : "", "Di atas SMA200"),
    sig("drawdown", "Turun dari puncak 20 hari", 4, isNum(dd20) ? (dd20 <= -5 ? 1 : dd20 <= -3 ? 0.5 : 0) : null, isNum(dd20) ? pct(dd20) : "", "> −3%"),
  ]);

  // ── 2. Breadth (20) ───────────────────────────────────────────────────
  const b = input.breadth;
  const ratio = b && b.up + b.down > 0 ? (b.down ? b.up / b.down : 99) : null;
  const monthShare = b && isNum(b.monthNegative) && isNum(b.monthTotal) && b.monthTotal >= 50 ? (b.monthNegative / b.monthTotal) * 100 : null;
  const breadth = component("breadth", "Breadth pasar", [
    sig("advDecl", "Rasio saham naik/turun", 10, isNum(ratio) ? (ratio < 0.5 ? 1 : ratio < 0.8 ? 0.6 : ratio < 1 ? 0.3 : 0) : null, isNum(ratio) && b ? `${b.up} naik · ${b.down} turun (${fmt(Math.min(ratio, 99), 2)})` : "", "≥ 1,0"),
    sig("month", "Saham turun sebulan", 10, isNum(monthShare) ? (monthShare >= 65 ? 1 : monthShare >= 55 ? 0.5 : 0) : null, isNum(monthShare) ? `${fmt(monthShare, 0)}% saham aktif` : "", "< 55%"),
  ], "Hari ini memakai data penutupan Pasardana; saham turun sebulan menjadi proksi “mayoritas saham di bawah SMA50”.");

  // ── 3. Volatilitas (15) — dari penutupan (IHSG Yahoo tanpa high/low andal) ──
  const rets = dailyReturns(closes);
  const absNow = rets.length >= 14 ? avg(rets.slice(-14).map(Math.abs)) : null;
  const absOld = rets.length >= 34 ? avg(rets.slice(-34, -20).map(Math.abs)) : null;
  const volRatio = isNum(absNow) && isNum(absOld) && absOld > 0 ? absNow / absOld : null;
  const bigDays = rets.length >= 20 ? rets.slice(-20).filter((r) => Math.abs(r) >= 2).length : null;
  const volatility = component("volatility", "Volatilitas IHSG", [
    sig("volRise", "Volatilitas naik", 8, isNum(volRatio) ? (volRatio >= 1.5 ? 1 : volRatio >= 1.2 ? 0.5 : 0) : null, isNum(volRatio) && isNum(absNow) ? `Rata-rata gerak harian ${fmt(absNow, 2)}% (${fmt(volRatio, 2)}× 20 hari lalu)` : "", "< 1,2× 20 hari lalu"),
    sig("bigDays", "Hari bergerak ±2%", 7, isNum(bigDays) ? (bigDays >= 3 ? 1 : bigDays === 2 ? 0.5 : 0) : null, isNum(bigDays) ? `${bigDays} hari dalam 20 hari` : "", "< 2 hari"),
  ]);

  // ── 4. Rupiah (15) ────────────────────────────────────────────────────
  const fx = (input.usdIdr ?? []).filter((p) => isNum(p.value)).map((p) => p.value);
  const fx5 = fx.length >= 6 ? ((fx.at(-1)! - fx.at(-6)!) / fx.at(-6)!) * 100 : null;
  const fxSma50 = calcSMA(fx, 50);
  const rupiah = component("rupiah", "Rupiah", [
    sig("fx5", "USD/IDR naik sepekan", 8, isNum(fx5) ? (fx5 >= 1 ? 1 : fx5 >= 0.5 ? 0.5 : 0) : null, isNum(fx5) ? `${pct(fx5, 2)} (rupiah ${fx5 > 0 ? "melemah" : "menguat"})` : "", "< +0,5%"),
    sig("fxSma50", "USD/IDR di atas SMA50", 7, isNum(fxSma50) && fx.length ? (fx.at(-1)! > fxSma50 ? 1 : 0) : null, isNum(fxSma50) && fx.length ? `${Math.round(fx.at(-1)!).toLocaleString("id-ID")} vs SMA50 ${Math.round(fxSma50).toLocaleString("id-ID")}` : "", "Di bawah SMA50"),
  ]);

  // ── 5. Arus asing (15) & 6. Yield SBN (5) — belum ada sumber data ─────
  const f = input.foreignNet;
  const foreign = component("foreign", "Arus asing", [
    sig("foreign5", "Net jual asing 5 hari", 8, f ? (f.day5 < 0 ? 1 : 0) : null, f ? `Rp${fmt(f.day5 / 1e9, 0)} M` : "", "Net beli"),
    sig("foreign20", "Net jual asing 20 hari", 7, f ? (f.day20 < 0 ? 1 : 0) : null, f ? `Rp${fmt(f.day20 / 1e9, 0)} M` : "", "Net beli"),
  ], f ? undefined : "Sumber data EzySaham belum menyediakan foreign flow — komponen nonaktif.");
  const y = (input.sbn10y ?? []).filter((p) => isNum(p.value)).map((p) => p.value);
  const yChg = y.length >= 21 ? (y.at(-1)! - y.at(-21)!) * 100 : null; // bps
  const yieldC = component("yield", "Yield SBN 10 tahun", [
    sig("yield20", "Yield naik 20 hari", 5, isNum(yChg) ? (yChg >= 25 ? 1 : yChg >= 10 ? 0.5 : 0) : null, isNum(yChg) ? `${yChg > 0 ? "+" : ""}${Math.round(yChg)} bps` : "", "< +10 bps"),
  ], isNum(yChg) ? undefined : "Belum ada sumber data yield SBN — komponen nonaktif.");

  const components = [trend, breadth, volatility, rupiah, foreign, yieldC];
  const active = components.filter((c) => c.score != null);
  const wActive = active.reduce((a, c) => a + c.weight, 0);
  const totalW = components.reduce((a, c) => a + c.weight, 0);
  // Tanpa tren IHSG (minimal SMA50) skor tidak bermakna.
  const enough = isNum(sma50) && trend.enabled;
  const score = enough && wActive ? Math.round(active.reduce((a, c) => a + c.weight * (c.score ?? 0), 0) / wActive) : null;
  const aboveSma200 = isNum(sma200) && isNum(last) ? last > sma200 : null;
  const regime: MarketRegimeKey | null =
    score == null ? null : score >= REGIME_THRESHOLDS.riskOff ? "RISK-OFF" : score < REGIME_THRESHOLDS.recovery && aboveSma200 === true ? "RECOVERY" : "SIDEWAYS";

  const findings = components.flatMap((c) => c.signals.filter((s) => s.active).map((s) => `${s.label}: ${s.value}`));
  const limitations = [
    "Data EOD (penutupan harian), bukan pemantauan real-time.",
    ...components.filter((c) => !c.enabled).map((c) => c.note ?? `${c.label}: data tidak tersedia.`),
    ...(isNum(sma200) ? [] : ["Riwayat IHSG kurang dari 200 hari — SMA200 tidak dinilai dan regime RECOVERY tidak dapat ditetapkan."]),
    "Bobot dan ambang belum dikalibrasi dengan backtest regime (docs/EWS.md bagian 6F).",
    "Panduan porsi saham adalah rentang edukatif, bukan rekomendasi transaksi.",
  ];

  return {
    asOf: ihsg.at(-1)?.time.slice(0, 10) ?? null,
    score,
    regime,
    guidance: regime ? REGIME_GUIDANCE[regime] : null,
    coverage: Math.round((wActive / totalW) * 100),
    components,
    findings,
    ihsg: { last, sma20, sma50, sma200, aboveSma200 },
    limitations,
  };
}
