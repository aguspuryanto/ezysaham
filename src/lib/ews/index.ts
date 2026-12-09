import type { Candle } from "../types";
import { calcSMA, emaSeries, macdSeries, rsiSeries } from "../indicators";
import { autoRejectionLimits, proximityLevel, type AutoRejectionLimits, type LimitLevel } from "./autoRejection";

export * from "./autoRejection";

/**
 * EZYSAHAM EARLY WARNING SYSTEM (EWS) — docs/EWS.md.
 *
 * Mengukur TEKANAN RISIKO penurunan dari data terukur. Bukan probabilitas turun/ARB, bukan sinyal jual.
 * Fungsi murni atas candle harian (EOD): hasil pada tanggal t hanya memakai data ≤ t, sehingga riwayat
 * status & backtest bebas look-ahead.
 *
 * Downside Risk Score 0–100 (makin tinggi makin berisiko), bobot awal dapat dikonfigurasi:
 * Price Action & Trend 25 · Volume & Selling Pressure 20 · Order Book 20 · Momentum 15 ·
 * Support & Volatility 10 · News & Market 10. Komponen tanpa data (order book selalu, karena
 * EzySaham tidak punya data bid/offer) dinonaktifkan dan skor dinormalisasi atas bobot yang tersedia.
 */

export type EwsComponentKey = "price" | "volume" | "orderbook" | "momentum" | "support" | "market";
export type EwsLevel = "NORMAL" | "WATCH" | "HIGH RISK" | "DANGER" | "EXTREME";
export type SupportState = "Aman" | "Mendekati support" | "Uji support" | "Breakdown" | "Breakdown terkonfirmasi" | "Gagal pulih";

export const EWS_WEIGHTS: Record<EwsComponentKey, number> = {
  price: 25,
  volume: 20,
  orderbook: 20,
  momentum: 15,
  support: 10,
  market: 10,
};

export const EWS_LEVELS: { min: number; level: EwsLevel; meaning: string }[] = [
  { min: 85, level: "EXTREME", meaning: "Kondisi ekstrem — risiko mendekati ARB perlu diperhatikan." },
  { min: 70, level: "DANGER", meaning: "Risiko breakdown tinggi." },
  { min: 50, level: "HIGH RISK", meaning: "Tekanan jual meningkat." },
  { min: 30, level: "WATCH", meaning: "Mulai ada tanda pelemahan." },
  { min: 0, level: "NORMAL", meaning: "Belum ada tekanan jual signifikan." },
];

export function ewsLevel(score: number) {
  return EWS_LEVELS.find((l) => score >= l.min)!;
}

export interface EwsSignal {
  key: string;
  label: string;
  /** Nilai aktual siap tampil */
  value: string;
  threshold: string;
  weight: number;
  /** Porsi risiko 0–1; null = data tidak tersedia */
  risk: number | null;
  points: number | null;
  /** Temuan aktif (risk ≥ 0,5) */
  active: boolean;
  /** Penjelasan sederhana bila aktif */
  explanation: string;
}

export interface EwsComponent {
  key: EwsComponentKey;
  label: string;
  weight: number;
  /** 0–100 dalam komponen; null = dinonaktifkan/tidak ada data */
  score: number | null;
  enabled: boolean;
  note?: string;
  signals: EwsSignal[];
}

export interface EwsMarketInput {
  /** Penutupan IHSG harian (urut naik) */
  ihsg?: { time: string; value: number }[] | null;
  /** Rata-rata return 1 minggu emiten sesektor (%) */
  sectorWeek?: number | null;
  sectorName?: string | null;
  /** Jumlah peringatan Investor Protection */
  protection?: { critical: number; high: number } | null;
}

export interface ArbView {
  /** Sesi yang dinilai */
  session: "hari ini" | "sesi berikutnya";
  price: number;
  limits: AutoRejectionLimits;
  distanceArbPct: number;
  distanceAraPct: number;
  arbLevel: LimitLevel;
  araLevel: LimitLevel;
  /** ATR harian ≥ jarak ke ARB → ARB berada dalam ayunan harian normal */
  withinAtr: boolean;
  verified: boolean;
}

export interface EwsSnapshot {
  date: string;
  close: number;
  score: number | null;
  level: EwsLevel | null;
}

export interface EwsAlert {
  /** Kunci dedup: jenis + tanggal */
  id: string;
  type: "WATCH" | "HIGH RISK" | "DANGER" | "EXTREME" | "ARB WARNING" | "ARB TOUCH" | "RECOVERY" | "BULLISH REVERSAL";
  date: string;
  price: number;
  score: number | null;
  cause: string;
  supporting: string[];
}

export interface EwsResult {
  asOf: string | null;
  /** Mode data yang dipakai */
  mode: "EOD";
  score: number | null;
  level: EwsLevel | null;
  levelMeaning: string;
  coverage: number;
  components: EwsComponent[];
  findings: string[];
  support: { state: SupportState; level: number | null; distancePct: number | null; prevDayLow: number | null; prevWeekLow: number | null; confirmedByVolume: boolean };
  arb: { today: ArbView | null; next: ArbView | null };
  ara: { level: LimitLevel | null; healthy: boolean | null; note: string };
  exit: { label: string; tone: "good" | "warn" | "bad"; reasons: string[] };
  guidance: { holder: string; buyer: string };
  history: EwsSnapshot[];
  alerts: EwsAlert[];
  monitor: string[];
  limitations: string[];
}

const isNum = (v: number | null | undefined): v is number => v != null && Number.isFinite(v);
const fmt = (v: number, d = 1) => v.toLocaleString("id-ID", { minimumFractionDigits: d, maximumFractionDigits: d });
const rp = (v: number) => `Rp${Math.round(v).toLocaleString("id-ID")}`;
const pct = (v: number, d = 1) => `${v > 0 ? "+" : ""}${fmt(v, d)}%`;

function sig(key: string, label: string, weight: number, risk: number | null, value: string, threshold: string, explanation: string): EwsSignal {
  const r = risk == null ? null : Math.min(1, Math.max(0, risk));
  return { key, label, weight, risk: r, points: r == null ? null : Math.round(r * weight * 10) / 10, value: r == null ? "N/A" : value, threshold, active: r != null && r >= 0.5, explanation };
}

function component(key: EwsComponentKey, label: string, signals: EwsSignal[], note?: string): EwsComponent {
  const avail = signals.filter((s) => s.points != null);
  const w = avail.reduce((a, s) => a + s.weight, 0);
  const score = w ? Math.round((avail.reduce((a, s) => a + (s.points ?? 0), 0) / w) * 100) : null;
  return { key, label, weight: EWS_WEIGHTS[key], score, enabled: score != null, note, signals };
}

function atrSeries(c: Candle[], period = 14): number | null {
  if (c.length <= period) return null;
  const trs = c.slice(-period).map((b, i, arr) => {
    const prevClose = i ? arr[i - 1].close : c[c.length - period - 1].close;
    return Math.max(b.high - b.low, Math.abs(b.high - prevClose), Math.abs(b.low - prevClose));
  });
  return trs.reduce((a, b) => a + b, 0) / period;
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/** Skor EWS untuk candle terakhir. Tanpa riwayat/alert — dipakai juga oleh backtest. */
export function ewsCore(candles: Candle[], market: EwsMarketInput = {}) {
  const c = candles;
  const n = c.length;
  const last = c[n - 1];
  const prev = c[n - 2];
  const closes = c.map((b) => b.close);
  const vols = c.map((b) => b.volume);
  const price = last?.close ?? 0;
  const enough = n >= 30;

  const ema8 = emaSeries(closes, 8);
  const ema18 = emaSeries(closes, 18);
  const e8 = ema8[n - 1];
  const e18 = ema18[n - 1];
  const sma20 = calcSMA(closes, 20);
  const sma50 = calcSMA(closes, 50);
  const sma200 = calcSMA(closes, 200);
  const rsiS = rsiSeries(closes, 14);
  const rsi = rsiS[n - 1];
  const rsiPrev = rsiS[n - 6];
  const macd = macdSeries(closes);
  const atr = atrSeries(c, 14);
  const atrOld = n > 34 ? atrSeries(c.slice(0, n - 20), 14) : null;
  const vol20 = avg(vols.slice(-21, -1));
  const rvol = vol20 && vol20 > 0 ? last.volume / vol20 : null;
  const dayChg = prev ? ((price - prev.close) / prev.close) * 100 : null;
  const range = last ? last.high - last.low : 0;
  const closePos = range > 0 ? (last.close - last.low) / range : null;

  // ── 1. Price action & trend (25) ───────────────────────────────────────
  const hiA = n >= 20 ? Math.max(...c.slice(-20, -10).map((b) => b.high)) : null;
  const hiB = n >= 20 ? Math.max(...c.slice(-10).map((b) => b.high)) : null;
  const loA = n >= 20 ? Math.min(...c.slice(-20, -10).map((b) => b.low)) : null;
  const loB = n >= 20 ? Math.min(...c.slice(-10).map((b) => b.low)) : null;
  const lowerHigh = isNum(hiA) && isNum(hiB) && hiB < hiA;
  const lowerLow = isNum(loA) && isNum(loB) && loB < loA;
  const body = last ? Math.abs(last.close - last.open) : 0;
  const upperWick = last ? last.high - Math.max(last.open, last.close) : 0;
  const engulf = Boolean(last && prev && last.close < last.open && prev.close > prev.open && last.open >= prev.close && last.close <= prev.open);
  const longUpper = range > 0 && upperWick >= 2 * body && upperWick / range >= 0.5;
  const strongBear = Boolean(last && range > 0 && last.close < last.open && body / range >= 0.7 && isNum(atr) && range >= atr);
  let downStreak = 0;
  for (let i = n - 1; i > 0 && c[i].close < c[i - 1].close; i--) downStreak++;
  const gapDown = Boolean(last && prev && last.open < prev.low);
  const crossIdx = (() => {
    for (let i = n - 1; i >= Math.max(1, n - 5); i--) {
      const a = ema8[i], b = ema18[i], pa = ema8[i - 1], pb = ema18[i - 1];
      if (isNum(a) && isNum(b) && isNum(pa) && isNum(pb) && a < b && pa >= pb) return i;
    }
    return -1;
  })();
  const peak10 = n >= 10 ? Math.max(...c.slice(-10).map((b) => b.high)) : null;
  const fromPeak = isNum(peak10) && peak10 > 0 ? ((price - peak10) / peak10) * 100 : null;
  const belowMa = [sma20, sma50, sma200].filter(isNum);
  const belowCount = belowMa.filter((m) => price < m).length;

  const priceC = component("price", "Price action & tren", [
    sig("structure", "Lower high & lower low", 5, n >= 20 ? (lowerHigh && lowerLow ? 1 : lowerHigh || lowerLow ? 0.5 : 0) : null, `${lowerHigh ? "lower high" : "high bertahan"}, ${lowerLow ? "lower low" : "low bertahan"}`, "10 hari terakhir vs 10 hari sebelumnya", "Puncak dan dasar harga makin rendah — pola tren turun."),
    sig("candle", "Candle bearish kuat", 3, last ? (engulf || strongBear ? 1 : longUpper ? 0.6 : 0) : null, engulf ? "Bearish engulfing" : strongBear ? "Candle merah panjang" : longUpper ? "Ekor atas panjang" : "Tidak ada", "Engulfing / badan merah ≥ ATR / ekor atas panjang", engulf ? "Penjual menelan seluruh kenaikan hari sebelumnya." : longUpper ? "Harga sempat naik lalu ditolak — penjual masuk di harga atas." : "Penjual menguasai sesi dengan tegas."),
    sig("streak", "Penutupan turun beruntun", 3, n > 3 ? (downStreak >= 3 ? 1 : downStreak === 2 ? 0.5 : 0) : null, `${downStreak} hari`, "≥ 3 hari", "Harga ditutup lebih rendah beberapa hari berturut-turut."),
    sig("gap", "Gap down", 2, prev ? (gapDown ? 1 : 0) : null, gapDown ? `Buka ${rp(last.open)} < low kemarin ${rp(prev.low)}` : "Tidak ada", "Buka di bawah low kemarin", "Harga dibuka langsung di bawah rentang hari sebelumnya — tekanan jual sejak pembukaan."),
    sig("ema", "Harga di bawah EMA8/EMA18", 4, isNum(e8) && isNum(e18) ? (price < e8 && price < e18 ? 1 : price < e8 ? 0.5 : 0) : null, isNum(e8) && isNum(e18) ? `${rp(price)} vs EMA8 ${rp(e8)} · EMA18 ${rp(e18)}` : "", "Di atas EMA8 & EMA18", "Harga di bawah rata-rata jangka pendek — momentum jangka pendek melemah."),
    sig("cross", "EMA8 di bawah EMA18", 3, isNum(e8) && isNum(e18) ? (crossIdx >= 0 ? 1 : e8 < e18 ? 0.7 : 0) : null, crossIdx >= 0 ? `Baru menyilang turun ${c[crossIdx].time}` : isNum(e8) && isNum(e18) && e8 < e18 ? "EMA8 < EMA18" : "EMA8 ≥ EMA18", "EMA8 ≥ EMA18", "Rata-rata cepat berada di bawah rata-rata lambat — risiko tren meningkat."),
    sig("fromPeak", "Turun dari puncak 10 hari", 3, isNum(fromPeak) ? (fromPeak <= -8 ? 1 : fromPeak <= -5 ? 0.6 : fromPeak <= -3 ? 0.3 : 0) : null, isNum(fromPeak) ? `${pct(fromPeak)} dari ${rp(peak10!)}` : "", "> −3%", "Harga gagal bertahan dekat puncak terbaru dan terus menjauh ke bawah."),
    sig("sma", "Harga di bawah SMA20/50/200", 2, belowMa.length ? belowCount / belowMa.length : null, `di bawah ${belowCount} dari ${belowMa.length} SMA`, "Di atas semua SMA", "Harga di bawah rata-rata jangka menengah/panjang."),
  ]);

  // ── 2. Volume & selling pressure (20) ──────────────────────────────────
  const last20 = c.slice(-20);
  const distDays = vol20 ? last20.filter((b, i, arr) => i > 0 && b.close < arr[i - 1].close && b.volume >= 1.5 * vol20).length : null;
  const last5 = c.slice(-6);
  let downVal = 0;
  let upVal = 0;
  for (let i = 1; i < last5.length; i++) {
    const v = last5[i].close * last5[i].volume;
    if (last5[i].close < last5[i - 1].close) downVal += v;
    else if (last5[i].close > last5[i - 1].close) upVal += v;
  }
  const valRatio = upVal > 0 ? downVal / upVal : downVal > 0 ? 3 : null;
  const volumeC = component("volume", "Volume & tekanan jual", [
    sig("downVol", "Turun dengan volume tinggi", 7, isNum(rvol) && isNum(dayChg) ? (dayChg < 0 && rvol >= 1.5 ? 1 : dayChg < 0 && rvol >= 1.2 ? 0.6 : 0) : null, isNum(rvol) && isNum(dayChg) ? `${pct(dayChg)} · volume ${fmt(rvol, 2)}× rata-rata` : "", "Turun & RVOL ≥ 1,5×", "Harga turun saat volume di atas rata-rata — tekanan jual perlu diperhatikan (bukan bukti siapa yang menjual)."),
    sig("distribution", "Hari distribusi (20 hari)", 5, isNum(distDays) ? (distDays >= 5 ? 1 : distDays >= 3 ? 0.6 : distDays === 2 ? 0.3 : 0) : null, `${distDays ?? "-"} hari`, "≤ 1 hari", "Beberapa hari turun dengan volume ≥ 1,5× rata-rata."),
    sig("closePos", "Penutupan dekat low", 4, isNum(closePos) ? (closePos <= 0.25 ? 1 : closePos <= 0.4 ? 0.5 : 0) : null, isNum(closePos) ? `${Math.round(closePos * 100)}% dari rentang harian` : "", "> 40% dari rentang", "Harga ditutup di dekat titik terendah hari itu — penjual bertahan sampai penutupan."),
    sig("weakRally", "Naik dengan volume lemah", 2, isNum(rvol) && isNum(dayChg) ? (dayChg > 0 && rvol < 0.7 ? 1 : 0) : null, isNum(rvol) && isNum(dayChg) ? `${pct(dayChg)} · volume ${fmt(rvol, 2)}×` : "", "Kenaikan didukung volume", "Kenaikan tanpa volume — berpotensi tidak kuat."),
    sig("valueSkew", "Nilai transaksi hari turun vs naik (5 hari)", 2, isNum(valRatio) ? (valRatio >= 1.5 ? 1 : valRatio >= 1.1 ? 0.5 : 0) : null, isNum(valRatio) ? `${fmt(valRatio, 2)}×` : "", "< 1,1×", "Uang yang berpindah di hari turun lebih besar daripada di hari naik."),
  ]);

  // ── 3. Order book (20) — tidak tersedia ───────────────────────────────
  const orderbookC = component(
    "orderbook",
    "Order book (bid/offer)",
    [sig("imbalance", "Bid/Ask imbalance", 20, null, "", "(Bid − Ask) ÷ (Bid + Ask)", "")],
    "Dinonaktifkan: EzySaham belum memiliki data antrean bid/offer. Skor dinormalisasi tanpa komponen ini.",
  );

  // ── 4. Momentum & volatilitas (15) ─────────────────────────────────────
  const m = macd.macd[n - 1];
  const s = macd.signal[n - 1];
  const macdCross = (() => {
    for (let i = n - 1; i >= Math.max(1, n - 5); i--) {
      const a = macd.macd[i], b = macd.signal[i], pa = macd.macd[i - 1], pb = macd.signal[i - 1];
      if (isNum(a) && isNum(b) && isNum(pa) && isNum(pb) && a < b && pa >= pb) return true;
    }
    return false;
  })();
  const sd20 = (() => {
    const xs = closes.slice(-20);
    const mu = avg(xs);
    if (xs.length < 20 || mu == null) return null;
    return Math.sqrt(xs.reduce((a, x) => a + (x - mu) ** 2, 0) / xs.length);
  })();
  const lowerBand = isNum(sma20) && isNum(sd20) ? sma20 - 2 * sd20 : null;
  const atrRatio = isNum(atr) && isNum(atrOld) && atrOld > 0 ? atr / atrOld : null;
  const distSma20 = isNum(sma20) ? ((price - sma20) / sma20) * 100 : null;
  const momentumC = component("momentum", "Momentum & volatilitas", [
    sig("rsi", "RSI 14 melemah", 4, isNum(rsi) ? (rsi < 30 ? 0.8 : rsi < 40 && isNum(rsiPrev) && rsi < rsiPrev ? 1 : rsi < 50 && isNum(rsiPrev) && rsi < rsiPrev ? 0.5 : 0) : null, isNum(rsi) ? `${Math.round(rsi)}${isNum(rsiPrev) ? ` (5 hari lalu ${Math.round(rsiPrev)})` : ""}` : "", "≥ 50 atau naik", "Momentum melemah; pembeli belum dominan."),
    sig("macd", "MACD bearish", 4, isNum(m) && isNum(s) ? (macdCross ? 1 : m < s ? (m < 0 ? 0.8 : 0.5) : 0) : null, isNum(m) && isNum(s) ? (macdCross ? "Baru menyilang turun" : m < s ? "MACD < signal" : "MACD ≥ signal") : "", "MACD ≥ signal", "Momentum harian berbalik turun."),
    sig("bollinger", "Tembus Bollinger bawah", 3, isNum(lowerBand) ? (price < lowerBand ? 1 : 0) : null, isNum(lowerBand) ? `Band bawah ${rp(lowerBand)}` : "", "Di atas band bawah", "Harga keluar dari rentang normal 20 hari ke bawah — penurunan di luar kebiasaan."),
    sig("atrExp", "Volatilitas meningkat", 2, isNum(atrRatio) ? (atrRatio >= 1.5 ? 1 : atrRatio >= 1.2 ? 0.5 : 0) : null, isNum(atrRatio) ? `ATR ${fmt(atrRatio, 2)}× 20 hari lalu` : "", "< 1,2×", "Ayunan harga harian membesar — risiko rugi cepat meningkat."),
    sig("stretch", "Terlalu jauh dari SMA20", 2, isNum(distSma20) ? (distSma20 >= 15 || distSma20 <= -10 ? 1 : distSma20 >= 10 ? 0.5 : 0) : null, isNum(distSma20) ? `${pct(distSma20)} dari SMA20` : "", "−10% … +10%", distSma20 != null && distSma20 > 0 ? "Harga naik terlalu jauh di atas rata-rata — rawan koreksi tajam." : "Harga jatuh jauh di bawah rata-rata — penurunan abnormal."),
  ]);

  // ── 5. Support & volatilitas (10) ──────────────────────────────────────
  const prior = c.slice(-22, -1);
  const swingLow = prior.length >= 10 ? Math.min(...prior.map((b) => b.low)) : null;
  const prevDayLow = prev?.low ?? null;
  const prevWeekLow = n >= 7 ? Math.min(...c.slice(-6, -1).map((b) => b.low)) : null;
  const confirmedByVolume = isNum(rvol) && rvol >= 1.2;
  let supportState: SupportState = "Aman";
  let supportLevel: number | null = swingLow;
  // Breakdown dalam 5 hari terakhir terhadap swing low sebelumnya, lalu gagal kembali di atasnya.
  const recentBreak = (() => {
    for (let k = 1; k <= 5 && n - k - 22 >= 0; k++) {
      const ref = Math.min(...c.slice(n - k - 22, n - k - 1).map((b) => b.low));
      if (c[n - k].close < ref) return ref;
    }
    return null;
  })();
  if (isNum(swingLow)) {
    const d = ((price - swingLow) / swingLow) * 100;
    if (price < swingLow) supportState = confirmedByVolume ? "Breakdown terkonfirmasi" : "Breakdown";
    else if (d <= 2) supportState = "Uji support";
    else if (d <= 5) supportState = "Mendekati support";
  }
  if (supportState === "Aman" || supportState === "Mendekati support" || supportState === "Uji support") {
    if (isNum(recentBreak) && price < recentBreak) {
      supportState = "Gagal pulih";
      supportLevel = recentBreak;
    }
  }
  const supportDist = isNum(supportLevel) && supportLevel > 0 ? ((price - supportLevel) / supportLevel) * 100 : null;
  const high20Prior = n >= 25 ? Math.max(...c.slice(-25, -5).map((b) => b.high)) : null;
  const brokeOut = isNum(high20Prior) && c.slice(-5).some((b) => b.close > high20Prior);
  const failedBreakout = brokeOut && isNum(high20Prior) && price < high20Prior;
  const SUPPORT_RISK: Record<SupportState, number> = { Aman: 0, "Mendekati support": 0.2, "Uji support": 0.4, Breakdown: 0.7, "Breakdown terkonfirmasi": 1, "Gagal pulih": 0.9 };
  const supportC = component("support", "Support & breakdown", [
    sig("support", "Status support", 6, isNum(swingLow) ? SUPPORT_RISK[supportState] : null, isNum(supportLevel) ? `${supportState} · ${rp(supportLevel)}` : supportState, "Di atas support (swing low 20 hari)", supportState.startsWith("Breakdown") ? "Harga menembus dasar 20 hari — area pembeli sebelumnya tidak bertahan." : supportState === "Gagal pulih" ? "Sempat jebol, upaya kembali ke atas support gagal." : "Harga mendekati area support."),
    sig("prevLow", "Tutup di bawah low kemarin", 2, isNum(prevDayLow) ? (price < prevDayLow ? 1 : 0) : null, isNum(prevDayLow) ? `Low kemarin ${rp(prevDayLow)}` : "", "Close ≥ low kemarin", "Penutupan lebih rendah dari titik terendah kemarin."),
    sig("failedBreakout", "Breakout gagal", 2, isNum(high20Prior) ? (failedBreakout ? 1 : 0) : null, failedBreakout ? `Kembali di bawah ${rp(high20Prior!)}` : "Tidak ada", "Bertahan di atas level breakout", "Harga sempat menembus resistance lalu jatuh lagi di bawahnya."),
  ]);

  // ── 6. News & market (10) ──────────────────────────────────────────────
  const ihsg = market.ihsg?.filter((p) => !last || p.time.slice(0, 10) <= last.time.slice(0, 10)) ?? null;
  const ihsgCloses = ihsg?.map((p) => p.value) ?? [];
  const ihsgSma20 = ihsgCloses.length >= 20 ? calcSMA(ihsgCloses, 20) : null;
  const ihsg5 = ihsgCloses.length >= 6 ? ((ihsgCloses.at(-1)! - ihsgCloses.at(-6)!) / ihsgCloses.at(-6)!) * 100 : null;
  const ihsgLast = ihsgCloses.at(-1) ?? null;
  const pr = market.protection;
  const marketC = component("market", "Berita & kondisi pasar", [
    sig("protection", "Peringatan Proteksi Investor", 5, pr ? (pr.critical > 0 ? 1 : pr.high >= 2 ? 0.7 : pr.high === 1 ? 0.4 : 0) : null, pr ? `${pr.critical} kritis · ${pr.high} tinggi` : "", "Tidak ada peringatan kritis/tinggi", "Ada peringatan fundamental/informasi dari Investor Protection Center."),
    sig("ihsg", "IHSG melemah", 3, isNum(ihsgSma20) && isNum(ihsgLast) ? (ihsgLast < ihsgSma20 && isNum(ihsg5) && ihsg5 <= -2 ? 1 : ihsgLast < ihsgSma20 ? 0.5 : 0) : null, isNum(ihsg5) ? `IHSG 5 hari ${pct(ihsg5)}${isNum(ihsgSma20) && isNum(ihsgLast) && ihsgLast < ihsgSma20 ? ", di bawah SMA20" : ""}` : "", "Di atas SMA20", "Pasar secara umum melemah — tekanan jual bisa meluas."),
    sig("sector", "Sektor melemah", 2, isNum(market.sectorWeek) ? (market.sectorWeek <= -3 ? 1 : market.sectorWeek <= -1.5 ? 0.5 : 0) : null, isNum(market.sectorWeek) ? `${market.sectorName ?? "Sektor"} ${pct(market.sectorWeek)} sepekan` : "", "> −1,5% sepekan", "Saham-saham sesektor ikut turun."),
  ]);

  const components = [priceC, volumeC, orderbookC, momentumC, supportC, marketC];
  const active = components.filter((x) => x.score != null);
  const wActive = active.reduce((a, x) => a + x.weight, 0);
  const totalW = components.reduce((a, x) => a + x.weight, 0);
  const score = enough && wActive ? Math.round(active.reduce((a, x) => a + x.weight * (x.score ?? 0), 0) / wActive) : null;
  return {
    score,
    coverage: Math.round((wActive / totalW) * 100),
    components,
    price,
    atr,
    rvol,
    dayChg,
    rsi,
    e8,
    e18,
    supportState,
    supportLevel,
    supportDist,
    prevDayLow,
    prevWeekLow,
    confirmedByVolume,
    lowerHigh,
    lowerLow,
    distSma20,
    loB,
    loA,
  };
}

function arbView(session: ArbView["session"], reference: number, price: number, date: string, atr: number | null): ArbView | null {
  const limits = autoRejectionLimits(reference, date);
  if (!limits || !(price > 0)) return null;
  const distanceArbPct = ((price - limits.arb) / price) * 100;
  const distanceAraPct = ((limits.ara - price) / price) * 100;
  return {
    session,
    price,
    limits,
    distanceArbPct,
    distanceAraPct,
    arbLevel: proximityLevel(distanceArbPct),
    araLevel: proximityLevel(distanceAraPct),
    withinAtr: isNum(atr) ? atr >= price - limits.arb : false,
    verified: limits.rule.verified,
  };
}

const LEVEL_RANK: Record<EwsLevel, number> = { NORMAL: 0, WATCH: 1, "HIGH RISK": 2, DANGER: 3, EXTREME: 4 };

export interface EarlyWarningInput {
  candles: Candle[];
  market?: EwsMarketInput;
  /** Harga terkini (mis. tertunda Yahoo) & penutupan kemarin untuk sesi hari ini; opsional */
  live?: { price: number; prevClose: number; date: string } | null;
  /** Jumlah hari riwayat status yang dihitung ulang */
  historyDays?: number;
}

export function earlyWarning(input: EarlyWarningInput): EwsResult {
  const candles = input.candles;
  const market = input.market ?? {};
  const core = ewsCore(candles, market);
  const last = candles.at(-1);
  const asOf = last?.time.slice(0, 10) ?? null;
  const lv = core.score == null ? null : ewsLevel(core.score);

  // Riwayat status (tanpa komponen pasar/berita agar tiap hari sebanding & bebas look-ahead).
  const days = Math.min(input.historyDays ?? 10, Math.max(0, candles.length - 30));
  const history: EwsSnapshot[] = [];
  for (let k = days - 1; k >= 0; k--) {
    const slice = candles.slice(0, candles.length - k);
    const r = k === 0 ? core : ewsCore(slice, {});
    const sc = k === 0 ? core.score : r.score;
    history.push({ date: slice.at(-1)!.time.slice(0, 10), close: slice.at(-1)!.close, score: sc, level: sc == null ? null : ewsLevel(sc).level });
  }

  // Alert dengan dedup: hanya saat level naik (atau pemulihan/pembalikan), bukan setiap hari.
  const alerts: EwsAlert[] = [];
  for (let i = 0; i < history.length; i++) {
    const h = history[i];
    const p = history[i - 1];
    if (!h.level || h.score == null) continue;
    const rank = LEVEL_RANK[h.level];
    const prevRank = p?.level ? LEVEL_RANK[p.level] : 0;
    if (rank > prevRank && rank >= 1) {
      alerts.push({ id: `${h.level}:${h.date}`, type: h.level as EwsAlert["type"], date: h.date, price: h.close, score: h.score, cause: ewsLevel(h.score).meaning, supporting: [] });
    } else if (p?.score != null && p.score >= 50 && h.score < 50 && p.score - h.score >= 15) {
      alerts.push({ id: `RECOVERY:${h.date}`, type: "RECOVERY", date: h.date, price: h.close, score: h.score, cause: "Tekanan jual mulai mereda.", supporting: [] });
    }
  }
  const findings = core.components.flatMap((x) => x.signals.filter((s) => s.active).sort((a, b) => b.weight * (b.risk ?? 0) - a.weight * (a.risk ?? 0)).map((s) => s.label));
  const latestAlert = alerts.at(-1);
  if (latestAlert && latestAlert.date === asOf) latestAlert.supporting = findings.slice(0, 5);

  // Bullish reversal: higher low + close di atas EMA8 + volume, setelah fase tekanan.
  const hadPressure = history.slice(0, -1).some((h) => (h.score ?? 0) >= 50);
  if (last && hadPressure && !core.lowerLow && isNum(core.e8) && core.price > core.e8 && (core.rvol ?? 0) >= 1.2 && (core.dayChg ?? 0) > 0) {
    alerts.push({ id: `BULLISH REVERSAL:${asOf}`, type: "BULLISH REVERSAL", date: asOf!, price: core.price, score: core.score, cause: "Indikasi pembalikan: dasar harga tidak lebih rendah, harga kembali di atas EMA8 dengan volume.", supporting: [] });
  }

  // ARB/ARA: sesi berikutnya (acuan = close terakhir) dan sesi hari ini bila ada harga terkini.
  const next = last ? arbView("sesi berikutnya", last.close, last.close, asOf!, core.atr) : null;
  const today = input.live && input.live.prevClose > 0 ? arbView("hari ini", input.live.prevClose, input.live.price, input.live.date, core.atr) : null;
  const arbRef = today ?? null;
  if (arbRef && (arbRef.arbLevel === "TOUCH" || arbRef.arbLevel === "DANGER" || arbRef.arbLevel === "WARNING")) {
    alerts.push({
      id: `${arbRef.arbLevel === "TOUCH" ? "ARB TOUCH" : "ARB WARNING"}:${input.live!.date.slice(0, 10)}`,
      type: arbRef.arbLevel === "TOUCH" ? "ARB TOUCH" : "ARB WARNING",
      date: input.live!.date.slice(0, 10),
      price: arbRef.price,
      score: core.score,
      cause: arbRef.arbLevel === "TOUCH" ? "Harga menyentuh batas ARB." : `Harga ${fmt(arbRef.distanceArbPct)}% di atas batas ARB.`,
      supporting: findings.slice(0, 3),
    });
  }

  // ARA: bedakan breakout sehat dengan kenaikan terlalu cepat.
  const araView = today ?? null;
  const healthyUp = (core.rvol ?? 0) >= 1.5 && isNum(core.distSma20) && core.distSma20 < 15 && (core.rsi ?? 0) < 80;
  const ara = araView
    ? {
        level: araView.araLevel,
        healthy: araView.araLevel === "AMAN" ? null : healthyUp,
        note: araView.araLevel === "AMAN" ? "Harga jauh dari batas ARA." : healthyUp ? "Mendekati ARA dengan volume kuat dan belum terlalu jauh dari rata-rata." : "Mendekati ARA tetapi sudah terlalu jauh dari rata-rata / RSI sangat tinggi — risiko pembalikan tajam.",
      }
    : { level: null, healthy: null, note: "Butuh harga sesi berjalan untuk menilai jarak ke ARA." };

  // Early Exit Warning — bukan perintah jual.
  const reasons: string[] = [];
  const nearArb = arbRef && arbRef.arbLevel !== "AMAN";
  if (isNum(core.e8) && core.price < core.e8) reasons.push("Harga di bawah EMA8 — waspada.");
  if (isNum(core.e8) && isNum(core.e18) && core.e8 < core.e18) reasons.push("EMA8 di bawah EMA18 — risiko tren meningkat.");
  if (core.supportState.startsWith("Breakdown") && core.confirmedByVolume) reasons.push("Support jebol dengan volume tinggi — peringatan kuat.");
  if (nearArb && (core.score ?? 0) >= 70) reasons.push("Mendekati ARB dengan tekanan jual tinggi — peringatan ARB.");
  const exitTone: EwsResult["exit"]["tone"] = reasons.length >= 3 || nearArb ? "bad" : reasons.length ? "warn" : "good";
  const exit = {
    label: exitTone === "bad" ? "Peringatan kuat" : exitTone === "warn" ? "Waspada" : "Belum ada peringatan keluar",
    tone: exitTone,
    reasons,
  };

  const score = core.score;
  const holder =
    score == null
      ? "Data harga belum cukup untuk menilai tekanan jual."
      : score >= 70
        ? "Risiko mempertahankan posisi meningkat. Evaluasi apakah alasan membeli masih valid dan apakah batas rugimu sudah tersentuh. Jangan menunggu harga kembali ke harga beli sebagai satu-satunya alasan bertahan."
        : score >= 50
          ? "Tekanan jual meningkat. Hindari menambah posisi; pastikan batas rugi sudah ditentukan."
          : score >= 30
            ? "Mulai ada tanda pelemahan. Pantau support dan EMA pada sesi berikutnya."
            : "Belum ada tekanan jual berarti. Tetap disiplin pada rencana dan batas rugi.";
  const buyer =
    score == null
      ? "Data harga belum cukup."
      : score >= 50
        ? "Hindari membuka posisi baru sampai tekanan jual mereda dan support kembali bertahan."
        : score >= 30
          ? "Tunggu konfirmasi (harga kembali di atas EMA8/EMA18 dengan volume) sebelum masuk."
          : "Tekanan jual rendah; tetap cek fundamental, valuasi, dan informasi terbaru sebelum membeli.";

  const monitor = [
    ...(isNum(core.supportLevel) ? [`Support ${rp(core.supportLevel)} — penutupan di bawahnya dengan volume tinggi menguatkan breakdown.`] : []),
    ...(isNum(core.prevDayLow) ? [`Low hari terakhir ${rp(core.prevDayLow)}.`] : []),
    ...(isNum(core.e8) ? [`EMA8 ${rp(core.e8)} — kembali di atasnya menjadi tanda awal tekanan mereda.`] : []),
    ...(next ? [`Batas ARB sesi berikutnya ±${rp(next.limits.arb)} (${next.verified ? "aturan terverifikasi" : "aturan belum terverifikasi"}).`] : []),
  ];

  return {
    asOf,
    mode: "EOD",
    score,
    level: lv?.level ?? null,
    levelMeaning: lv?.meaning ?? "Data harga belum cukup (minimal 30 hari bursa).",
    coverage: core.coverage,
    components: core.components,
    findings,
    support: {
      state: core.supportState,
      level: core.supportLevel,
      distancePct: core.supportDist,
      prevDayLow: core.prevDayLow,
      prevWeekLow: core.prevWeekLow,
      confirmedByVolume: core.confirmedByVolume,
    },
    arb: { today, next },
    ara,
    exit,
    guidance: { holder, buyer },
    history,
    alerts: alerts.reverse(),
    monitor,
    limitations: [
      "Mode EOD: dihitung dari candle harian setelah penutupan; bukan pemantauan real-time.",
      "Order book (bid/offer), transaksi per menit, bid withdrawal, dan transaksi besar di bid belum tersedia — komponen order book dinonaktifkan.",
      "Harga sesi berjalan dari Yahoo tertunda ±10 menit; jarak ke ARB/ARA hari ini hanya perkiraan.",
      "Batas ARA/ARB dihitung dari tabel aturan EzySaham; papan perdagangan (mis. Pemantauan Khusus) tidak diketahui dan diasumsikan Papan Utama/Pengembangan.",
      "Skor adalah ukuran tekanan risiko, bukan probabilitas turun atau ARB. Bobot belum dikalibrasi penuh dengan backtest.",
    ],
  };
}

/**
 * Backtest sederhana tanpa look-ahead: untuk setiap hari t, skor dihitung dari candle ≤ t,
 * lalu diukur penurunan maksimum (low terendah) dalam `horizon` hari bursa berikutnya.
 */
export function backtestEws(candles: Candle[], opts: { horizon?: number; thresholds?: number[]; drops?: number[]; warmup?: number } = {}) {
  const horizon = opts.horizon ?? 5;
  const thresholds = opts.thresholds ?? [30, 50, 70];
  const drops = opts.drops ?? [3, 5, 7, 10];
  const warmup = opts.warmup ?? 60;
  const rows: { date: string; score: number; fwdDrop: number; lead: number | null }[] = [];
  for (let t = warmup; t < candles.length - horizon; t++) {
    const { score } = ewsCore(candles.slice(0, t + 1));
    if (score == null) continue;
    const close = candles[t].close;
    let minLow = Infinity;
    let minIdx = -1;
    for (let k = 1; k <= horizon; k++) {
      if (candles[t + k].low < minLow) {
        minLow = candles[t + k].low;
        minIdx = k;
      }
    }
    rows.push({ date: candles[t].time.slice(0, 10), score, fwdDrop: ((close - minLow) / close) * 100, lead: minIdx });
  }
  const stats = thresholds.flatMap((th) =>
    drops.map((d) => {
      const alerts = rows.filter((r) => r.score >= th);
      const events = rows.filter((r) => r.fwdDrop >= d);
      const tp = alerts.filter((r) => r.fwdDrop >= d).length;
      const fp = alerts.length - tp;
      const negatives = rows.length - events.length;
      return {
        threshold: th,
        drop: d,
        alerts: alerts.length,
        events: events.length,
        precision: alerts.length ? tp / alerts.length : null,
        recall: events.length ? tp / events.length : null,
        falsePositiveRate: negatives ? fp / negatives : null,
        baseRate: rows.length ? events.length / rows.length : null,
        avgLead: tp ? alerts.filter((r) => r.fwdDrop >= d).reduce((a, r) => a + (r.lead ?? 0), 0) / tp : null,
      };
    }),
  );
  return { days: rows.length, rows, stats };
}
