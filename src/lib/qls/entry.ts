import type { Candle } from "../types";
import type { EntryPlan, EntryResult, EntryStrategy, FomoResult, LiquidityResult, QualityResult, StrategyCheck, TechnicalSnapshot } from "./types";
import { pivots, roundTick } from "./technical";

/**
 * LAYER 4 — Entry Finder. Hanya berjalan bila Quality ≥ 65, Liquidity PASS, Anti-FOMO bukan
 * HIGH FOMO RISK, dan data teknikal lengkap. Tiga setup: Pullback, Breakout, Support Rebound.
 *
 * Stop loss = min(Support − 0,25×ATR, Entry − 1,5×ATR), dibulatkan ke bawah sesuai fraksi BEI.
 * TP1/TP2/TP3 = Entry + 1,5/2/3 × Risk. Bila stop > 10% dari entry, entry tidak dipaksakan.
 */
export const QUALITY_MIN = 65;
export const MAX_STOP_PCT = 10;
export const BREAKOUT_MAX_DIST_EMA20 = 8;
const ATR_BUFFER = 0.25;
const ATR_STOP = 1.5;

const fmt = (v: number) => v.toLocaleString("id-ID", { maximumFractionDigits: 0 });

interface Setup {
  check: StrategyCheck;
  /** Level acuan stop (support / resistance yang ditembus) */
  level: number | null;
  zoneLow: number | null;
  reason: string;
  invalidation: string;
}

function makeCheck(strategy: EntryStrategy, conditions: { label: string; met: boolean }[]): StrategyCheck {
  return { strategy, conditions, score: Math.round((conditions.filter((c) => c.met).length / conditions.length) * 100) };
}

export function stopLoss(entry: number, level: number | null, atrValue: number): number {
  const byAtr = entry - ATR_STOP * atrValue;
  const bySupport = level != null ? level - ATR_BUFFER * atrValue : byAtr;
  return roundTick(Math.min(bySupport, byAtr), "down");
}

export function targets(entry: number, sl: number) {
  const risk = entry - sl;
  return {
    risk,
    tp1: roundTick(entry + 1.5 * risk, "nearest"),
    tp2: roundTick(entry + 2 * risk, "nearest"),
    tp3: roundTick(entry + 3 * risk, "nearest"),
  };
}

function setups(candles: Candle[], t: TechnicalSnapshot, qualityScore: number | null): Setup[] {
  const n = candles.length - 1;
  const last = candles[n];
  const prev = candles[n - 1];
  const vol = (from: number, to: number) => {
    const xs = candles.slice(from, to).map((c) => c.volume);
    return xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
  };
  const bullish = last.close > last.open && last.close > prev.close;

  // A. Pullback ke EMA20/EMA50
  const nearEma =
    (t.distEma20 != null && Math.abs(t.distEma20) <= 3) || (t.distEma50 != null && Math.abs(t.distEma50) <= 3);
  const pullback: Setup = {
    check: makeCheck("Pullback Entry", [
      { label: "Tren naik: EMA20 > EMA50 & harga di atas EMA50", met: t.ema20 != null && t.ema50 != null && t.ema20 > t.ema50 && t.close > t.ema50 },
      { label: "Harga dekat EMA20 atau EMA50 (≤ 3%)", met: nearEma },
      { label: "Volume 3 hari koreksi < rata-rata 10 hari sebelumnya", met: vol(n - 2, n + 1) < vol(n - 12, n - 2) },
      { label: "RSI14 ≥ 45", met: t.rsi14 != null && t.rsi14 >= 45 },
      { label: "Candle bullish (tutup > buka & > kemarin)", met: bullish },
      { label: "Support masih valid (harga di atas support)", met: t.support != null && t.close > t.support },
    ]),
    level: t.support ?? (t.ema50 != null && t.ema50 < t.close ? t.ema50 : null),
    zoneLow: t.atr14 != null ? t.close - 0.5 * t.atr14 : null,
    reason: `Koreksi sehat ke area EMA20 (${t.ema20 != null ? fmt(t.ema20) : "-"})/EMA50 (${t.ema50 != null ? fmt(t.ema50) : "-"}) dalam tren naik, volume koreksi mengecil, dan muncul candle bullish.`,
    invalidation: `Penutupan di bawah EMA50 (${t.ema50 != null ? fmt(t.ema50) : "-"}) — tren naik batal.`,
  };

  // B. Breakout resistance (pivot high 60 hari terakhir yang baru ditembus)
  const { highs, lows } = pivots(candles, 3, 120);
  const broken = highs.filter((p) => p.index >= n - 60 && prev.close <= p.price && p.price < last.close).map((p) => p.price);
  const r = broken.length ? Math.max(...broken) : null;
  const breakout: Setup = {
    check: makeCheck("Breakout Entry", [
      { label: "Menembus resistance (tutup kemarin ≤ R < tutup hari ini)", met: r != null },
      { label: "Tren tidak rusak: harga di atas EMA50", met: t.ema50 != null && last.close > t.ema50 },
      { label: "Volume ≥ 1,5× rata-rata 20 hari", met: t.rvol != null && t.rvol >= 1.5 },
      { label: "Penutupan di atas resistance", met: r != null && last.close > r },
      { label: `Jarak dari EMA20 ≤ ${BREAKOUT_MAX_DIST_EMA20}%`, met: t.distEma20 != null && t.distEma20 <= BREAKOUT_MAX_DIST_EMA20 },
      { label: "Candle bullish", met: bullish },
    ]),
    level: r,
    zoneLow: r,
    reason: r != null ? `Menembus resistance ${fmt(r)} dengan volume ${t.rvol != null ? t.rvol.toFixed(1).replace(".", ",") : "-"}× rata-rata.` : "Tidak ada resistance yang baru ditembus.",
    invalidation: r != null ? `Harga kembali menutup di bawah resistance ${fmt(r)} (false breakout).` : "",
  };

  // C. Support rebound
  const supportsNear = lows.map((p) => p.price).filter((p) => p <= last.close && last.low <= p * 1.02);
  const s = supportsNear.length ? Math.max(...supportsNear) : null;
  const range = last.high - last.low;
  const body = Math.abs(last.close - last.open);
  const lowerWick = Math.min(last.open, last.close) - last.low;
  const trendRef = t.ema200 ?? t.ema50;
  const rebound: Setup = {
    check: makeCheck("Support Rebound", [
      { label: "Harga menyentuh area support (≤ 2%)", met: s != null },
      { label: "Penolakan turun: ekor bawah ≥ badan, tutup di separuh atas", met: range > 0 && lowerWick >= body && last.close >= last.low + range / 2 },
      { label: "Volume ≥ rata-rata 20 hari", met: t.rvol != null && t.rvol >= 1 },
      { label: `Tren tidak rusak: harga di atas ${t.ema200 != null ? "EMA200" : "EMA50"}`, met: trendRef != null && last.close > trendRef },
      { label: `Fundamental layak (Quality ≥ ${QUALITY_MIN})`, met: qualityScore != null && qualityScore >= QUALITY_MIN },
    ]),
    level: s,
    zoneLow: s,
    reason: s != null ? `Memantul dari support ${fmt(s)} dengan penolakan harga turun dan volume meningkat.` : "Harga tidak sedang di area support.",
    invalidation: s != null ? `Support ${fmt(s)} jebol (penutupan di bawahnya).` : "",
  };

  return [pullback, breakout, rebound];
}

export function entryFinder(
  candles: Candle[],
  quality: QualityResult,
  liquidity: LiquidityResult,
  fomo: FomoResult,
): EntryResult {
  const t = fomo.tech;
  const blockers: string[] = [];
  if (quality.score == null || quality.score < QUALITY_MIN) blockers.push(`Quality ${quality.score ?? "N/A"} < ${QUALITY_MIN}.`);
  if (quality.status === "UNVERIFIED" || quality.status === "GATE FAIL") blockers.push(`Quality berstatus ${quality.status}.`);
  if (liquidity.status !== "PASS") blockers.push(`Liquidity & Integrity berstatus ${liquidity.status}.`);
  if (fomo.status === "HIGH FOMO RISK") blockers.push("Anti-FOMO: HIGH FOMO RISK.");
  if (!t || t.atr14 == null) blockers.push("Data teknikal tidak lengkap — Entry Price tidak dibuat.");

  if (!t) return { eligible: false, blockers, checks: [], score: null, plan: null, notes: [] };

  const list = setups(candles, t, quality.score);
  const checks = list.map((x) => x.check);
  const score = Math.max(...checks.map((c) => c.score));
  const notes: string[] = [];
  let plan: EntryPlan | null = null;

  if (!blockers.length) {
    for (const x of list) {
      if (x.check.score < 100) continue;
      const entry = roundTick(t.close, "nearest");
      const sl = stopLoss(entry, x.level, t.atr14!);
      const { risk, tp1, tp2, tp3 } = targets(entry, sl);
      const riskPct = (risk / entry) * 100;
      if (risk <= 0 || riskPct > MAX_STOP_PCT) {
        notes.push(`${x.check.strategy}: stop loss ${riskPct.toFixed(1).replace(".", ",")}% dari entry (> ${MAX_STOP_PCT}%) — entry tidak dipaksakan.`);
        continue;
      }
      plan = {
        strategy: x.check.strategy,
        zoneLow: roundTick(Math.min(entry, x.zoneLow ?? entry), "up"),
        zoneHigh: entry,
        entry,
        stopLoss: sl,
        tp1,
        tp2,
        tp3,
        risk,
        riskPct,
        reason: x.reason,
        invalidation: [`Penutupan di bawah stop loss ${fmt(sl)}.`, x.invalidation, "Status Liquidity berubah REJECT atau Anti-FOMO menjadi HIGH FOMO RISK."].filter(Boolean),
      };
      break;
    }
    if (!plan && !notes.length) notes.push("Belum ada setup yang semua syaratnya terpenuhi — tunggu konfirmasi, jangan memaksakan entry.");
  }

  return { eligible: !blockers.length, blockers, checks, score, plan, notes };
}
