import type { Regime } from "@/components/dashboard/MarketStats";
import { isHsc } from "./hsc";
import { antiFomo } from "./qls/antiFomo";
import { closePosition, getScreener } from "./screener";
import { analyzeStock, momentumSnapshot } from "./stockAnalysis";
import { isLikelySuspended } from "./suspension";
import type { Candle, Fundamentals, Stock } from "./types";

/**
 * EzySaham Daily Workflow (Point 1 & 2 — docs/DAILY_WORKFLOW.md):
 * 1. SORE — Market Screening: gabungkan Top Gainer, Top Momentum, Top Fundamental, Breakout Scanner, Pullback Scanner → Candidate Pool.
 * 2. SORE — Candidate Ranking: Eligibility Filter, Next Day Momentum Score, Risk Monitor, Probability/Setup Score → maks. 3 kandidat.
 */

export const WORKFLOW_SCANNERS = [
  { key: "gainer", label: "Top Gainer" },
  { key: "momentum", label: "Top Momentum" },
  { key: "fundamental", label: "Top Fundamental" },
  { key: "breakout", label: "Breakout Scanner" },
  { key: "pullback", label: "Pullback Scanner" },
] as const;

export type WorkflowScannerKey = (typeof WORKFLOW_SCANNERS)[number]["key"];

export interface PoolCandidate {
  stock: Stock;
  sources: WorkflowScannerKey[];
}

export interface CandidatePoolResult {
  counts: Record<WorkflowScannerKey, number>;
  pool: PoolCandidate[];
  totalUnique: number;
}

export interface RankedCandidate {
  symbol: string;
  name: string;
  sector: string;
  price: number;
  change: number;
  sources: WorkflowScannerKey[];
  setupType: "Breakout" | "Pullback" | "Momentum" | "Fundamental";
  eligible: boolean;
  eligibilityNotes: string[];
  /** Skor kesiapan momentum hari berikutnya (0–100) */
  nextDayMomentumScore: number;
  /** Skor risiko gabungan (0–100, makin tinggi makin berisiko) */
  riskScore: number;
  riskLevel: string;
  riskFlags: string[];
  /** Skor peluang setup berbasis aturan historis (0–100) — bukan jaminan profit */
  probabilityScore: number;
  /** Ringkasan alasan ranking dalam bahasa awam */
  summary: string;
  support: number | null;
  resistance: number | null;
}

export interface WorkflowRankingResult {
  regime: Regime;
  poolCounts: Record<WorkflowScannerKey, number>;
  totalPool: number;
  analyzedCount: number;
  eligibleCount: number;
  /** Maksimal 3 kandidat terbaik yang lolos Eligibility Filter */
  topCandidates: RankedCandidate[];
}

const MIN_ELIGIBLE_VALUE = 2_000_000_000; // Rp2 M agar eksekusi pagi tetap likuid

/** Point 1: Gabungkan 5 scanner sore menjadi Candidate Pool unik. */
export function buildCandidatePool(
  stocks: Stock[],
  opts: { perScannerLimit?: number; maxPoolSize?: number } = {},
): CandidatePoolResult {
  const perScannerLimit = opts.perScannerLimit ?? 8;
  const maxPoolSize = opts.maxPoolSize ?? 20;

  const counts = {
    gainer: 0,
    momentum: 0,
    fundamental: 0,
    breakout: 0,
    pullback: 0,
  } satisfies Record<WorkflowScannerKey, number>;

  const bySymbol = new Map<string, PoolCandidate>();

  for (const sc of WORKFLOW_SCANNERS) {
    const def = getScreener(sc.key);
    const list = def ? def.run(stocks) : [];
    counts[sc.key] = list.length;

    for (const stock of list.slice(0, perScannerLimit)) {
      const existing = bySymbol.get(stock.symbol);
      if (existing) {
        if (!existing.sources.includes(sc.key)) existing.sources.push(sc.key);
      } else {
        bySymbol.set(stock.symbol, { stock, sources: [sc.key] });
      }
    }
  }

  // Prioritaskan saham yang muncul di > 1 scanner dan bernilai transaksi besar
  const ordered = [...bySymbol.values()].sort(
    (a, b) => b.sources.length - a.sources.length || b.stock.value - a.stock.value,
  );

  return {
    counts,
    pool: ordered.slice(0, maxPoolSize),
    totalUnique: bySymbol.size,
  };
}

function clamp(v: number, min = 0, max = 100) {
  return Math.max(min, Math.min(max, Math.round(v)));
}

/** Hitung Next Day Momentum Score (0–100) dari penutupan harian + OHLCV (jika tersedia). */
export function computeNextDayMomentumScore(stock: Stock, candles: Candle[]): number {
  const closePos = closePosition(stock);
  const posPts = closePos >= 0.75 ? 25 : closePos >= 0.55 ? 16 : closePos >= 0.4 ? 8 : 2;

  const snap = candles.length >= 30 ? momentumSnapshot(candles) : null;
  let rvolPts = 8;
  if (snap?.rvol != null) {
    if (snap.rvol >= 1.5 && stock.change > 0) rvolPts = 20;
    else if (snap.rvol >= 1.1) rvolPts = 14;
    else if (snap.rvol >= 0.8) rvolPts = 9;
    else rvolPts = 4;
  } else if (stock.value >= 10e9 && stock.change > 0) {
    rvolPts = 15;
  }

  let emaPts = 10;
  if (snap?.ema8 != null && snap.ema18 != null) {
    if (stock.price > snap.ema8 && snap.ema8 > snap.ema18) emaPts = 25;
    else if (stock.price > snap.ema18) emaPts = 18;
    else if (snap.ema8 > snap.ema18 && Math.abs((stock.price - snap.ema18) / snap.ema18) <= 0.035) emaPts = 16;
    else emaPts = 5;
  } else if ((stock.returns.month ?? 0) > 0 && (stock.returns.week ?? 0) >= -3) {
    emaPts = 15;
  }

  let rsiPts = 8;
  if (snap?.rsi != null) {
    if (snap.rsi >= 50 && snap.rsi <= 70) rsiPts = 15;
    else if ((snap.rsi >= 42 && snap.rsi < 50) || (snap.rsi > 70 && snap.rsi <= 77)) rsiPts = 10;
    else rsiPts = 3;
  }

  const dayPts = stock.change >= 1 && stock.change <= 10 ? 8 : stock.change > 0 ? 5 : stock.change >= -2 ? 3 : 0;
  const weekPts = (stock.returns.week ?? 0) > 0 ? 7 : (stock.returns.week ?? 0) >= -5 ? 4 : 0;

  return clamp(posPts + rvolPts + emaPts + rsiPts + dayPts + weekPts);
}

/** Evaluasi satu kandidat untuk Candidate Ranking (Point 2). */
export function evaluateCandidate(input: {
  candidate: PoolCandidate;
  candles: Candle[];
  fundamentals: Fundamentals | null;
  regime: Regime;
  now?: Date;
}): RankedCandidate {
  const { candidate, candles, fundamentals, regime, now } = input;
  const { stock, sources } = candidate;

  const hasCandles = candles.length >= 30;
  const analysis = analyzeStock({ stock, fundamentals, candles, now });
  const snap = analysis.momentum.snapshot;
  const fomo = hasCandles ? antiFomo(candles) : null;

  // 1. Eligibility Filter
  const eligibilityNotes: string[] = [];
  if (stock.price < 50) eligibilityNotes.push("Harga < Rp50 (saham gocap).");
  if (isLikelySuspended(stock)) eligibilityNotes.push("Terindikasi tidak aktif / suspensi.");
  if (isHsc(stock.symbol)) eligibilityNotes.push("Masuk daftar HSC BEI (konsentrasi ekstrem).");

  const adv = snap.adv20 ?? stock.value;
  if (adv < MIN_ELIGIBLE_VALUE) {
    eligibilityNotes.push("Likuiditas rata-rata < Rp2 M/hari.");
  }
  if (fomo?.status === "HIGH FOMO RISK") {
    eligibilityNotes.push("Sudah terlalu jauh di atas EMA20 (High FOMO Risk).");
  } else if (!hasCandles && (stock.change >= 15 || (stock.returns.month ?? 0) > 40)) {
    eligibilityNotes.push("Kenaikan jangka pendek ekstrem; risiko kejar harga tinggi.");
  }
  if (analysis.risk.score != null && analysis.risk.score >= 75) {
    eligibilityNotes.push(`Risk Monitor sangat tinggi (${analysis.risk.score}/100).`);
  }

  const eligible = eligibilityNotes.length === 0;
  if (eligible) {
    eligibilityNotes.push("Lolos likuiditas, bukan HSC/suspensi, dan tidak dalam kondisi FOMO ekstrem.");
  }

  // 2. Next Day Momentum Score
  const nextDayMomentumScore = computeNextDayMomentumScore(stock, candles);

  // 3. Risk Monitor
  let riskScore = analysis.risk.score ?? 55;
  if (regime === "BEARISH") riskScore = clamp(riskScore + 10);
  else if (regime === "NEUTRAL") riskScore = clamp(riskScore + 3);

  const riskFlags = analysis.risk.items
    .filter((i) => (i.score ?? 0) >= 55)
    .map((i) => `${i.label} ${i.level.toLowerCase()}`);
  if (regime === "BEARISH") riskFlags.unshift("Pasar IHSG sedang Bearish");

  const riskLevel = riskScore < 35 ? "Rendah" : riskScore < 55 ? "Sedang" : riskScore < 75 ? "Tinggi" : "Sangat tinggi";

  // 4. Setup Confirmation & Probability Engine (Setup Fit 0–100)
  let setupType: RankedCandidate["setupType"] = "Momentum";
  if (sources.includes("breakout") || snap.breakout === "confirmed") setupType = "Breakout";
  else if (sources.includes("pullback")) setupType = "Pullback";
  else if (sources.includes("fundamental") && !sources.includes("gainer")) setupType = "Fundamental";

  let setupBonus = 50;
  if (snap.breakout === "confirmed") setupBonus += 30;
  else if (snap.breakout === "unconfirmed") setupBonus += 15;
  if (sources.length >= 2) setupBonus += 15;
  if (analysis.fundamental.score != null && analysis.fundamental.score >= 60) setupBonus += 10;
  setupBonus = clamp(setupBonus);

  const regimeScore = regime === "BULLISH" ? 100 : regime === "NEUTRAL" ? 60 : 25;
  const probabilityScore = clamp(
    nextDayMomentumScore * 0.45 + setupBonus * 0.25 + (100 - riskScore) * 0.2 + regimeScore * 0.1,
  );

  const sourceLabels = sources.map((k) => WORKFLOW_SCANNERS.find((w) => w.key === k)?.label ?? k).join(" + ");
  const summary = eligible
    ? `Kandidat ${setupType} (${sourceLabels}) · Momentum ${nextDayMomentumScore}/100 · Risiko ${riskLevel}.`
    : `Tidak lolos filter: ${eligibilityNotes[0]}`;

  return {
    symbol: stock.symbol,
    name: stock.name,
    sector: stock.sector,
    price: stock.price,
    change: stock.change,
    sources,
    setupType,
    eligible,
    eligibilityNotes,
    nextDayMomentumScore,
    riskScore,
    riskLevel,
    riskFlags: riskFlags.slice(0, 3),
    probabilityScore,
    summary,
    support: snap.support,
    resistance: snap.resistance,
  };
}

/** Point 2: Peringkat seluruh Candidate Pool dan pilih maksimal 3 kandidat terbaik yang lolos filter. */
export function rankCandidatePool(input: {
  poolResult: CandidatePoolResult;
  candlesBySymbol: Map<string, Candle[]>;
  fundamentalsBySymbol: Map<string, Fundamentals | null>;
  regime: Regime;
  maxCandidates?: number;
  now?: Date;
}): WorkflowRankingResult {
  const { poolResult, candlesBySymbol, fundamentalsBySymbol, regime, maxCandidates = 3, now } = input;

  const evaluated = poolResult.pool.map((candidate) =>
    evaluateCandidate({
      candidate,
      candles: candlesBySymbol.get(candidate.stock.symbol) ?? [],
      fundamentals: fundamentalsBySymbol.get(candidate.stock.symbol) ?? null,
      regime,
      now,
    }),
  );

  const eligibleList = evaluated
    .filter((c) => c.eligible)
    .sort(
      (a, b) =>
        b.probabilityScore - a.probabilityScore ||
        b.nextDayMomentumScore - a.nextDayMomentumScore ||
        a.riskScore - b.riskScore,
    );

  return {
    regime,
    poolCounts: poolResult.counts,
    totalPool: poolResult.totalUnique,
    analyzedCount: evaluated.length,
    eligibleCount: eligibleList.length,
    topCandidates: eligibleList.slice(0, maxCandidates),
  };
}
