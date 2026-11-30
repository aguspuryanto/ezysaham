import type { Candle, Fundamentals, Stock } from "../types";
import type { QlsCategory, QlsResult, QlsRow, QlsVerdict } from "./types";
import { qualityFilter } from "./quality";
import { liquidityFilter } from "./liquidity";
import { antiFomo, fomoLayerScore } from "./antiFomo";
import { entryFinder } from "./entry";

export * from "./types";
export { qualityFilter } from "./quality";
export { liquidityFilter } from "./liquidity";
export { antiFomo, technicalSnapshot } from "./antiFomo";
export { entryFinder } from "./entry";

/**
 * EzySaham Quality Liquidity Score (QLS): Quality 30% · Liquidity & Integrity 30% ·
 * Anti-FOMO 20% (100 − FOMO risk, dibatasi status tren) · Technical Entry Quality 20%.
 * QLS adalah skor kualitas kandidat, BUKAN probabilitas keuntungan. Hard gate mengalahkan skor.
 */
export const QLS_WEIGHTS = { quality: 30, liquidity: 30, fomo: 20, entry: 20 } as const;
export const QLS_VERSION = "1.0";

export function qlsCategory(score: number): QlsCategory {
  if (score >= 85) return "Premium Candidate";
  if (score >= 75) return "Quality Candidate";
  if (score >= 65) return "Watchlist";
  return "Not Qualified";
}

export function analyzeQls(
  stock: Stock,
  fundamentals: Fundamentals | null,
  allCandles: Candle[],
  opts: { asOf?: string | null; now?: Date } = {},
): QlsResult {
  // EOD saja: buang candle setelah tanggal penutupan (mis. candle intraday hari ini).
  const cutoff = opts.asOf && /^\d{4}-\d{2}-\d{2}/.test(opts.asOf) ? opts.asOf.slice(0, 10) : null;
  const candles = cutoff ? allCandles.filter((c) => c.time <= cutoff) : allCandles;

  const quality = qualityFilter(stock, fundamentals, opts.now);
  const liquidity = liquidityFilter(stock, candles, fundamentals);
  const fomo = antiFomo(candles);
  const entry = entryFinder(candles, quality, liquidity, fomo);

  const breakdown = [
    { key: "quality" as const, label: "Quality", weight: QLS_WEIGHTS.quality, score: quality.score },
    { key: "liquidity" as const, label: "Liquidity & Integrity", weight: QLS_WEIGHTS.liquidity, score: liquidity.score },
    { key: "fomo" as const, label: "Anti-FOMO", weight: QLS_WEIGHTS.fomo, score: fomoLayerScore(fomo.status, fomo.risk) },
    { key: "entry" as const, label: "Technical Entry Quality", weight: QLS_WEIGHTS.entry, score: entry.score },
  ];
  const avail = breakdown.filter((b) => b.score != null);
  const totalW = avail.reduce((a, b) => a + b.weight, 0);
  const qls = totalW ? Math.round(avail.reduce((a, b) => a + b.score! * b.weight, 0) / totalW) : null;
  const partialData = avail.length < breakdown.length || quality.status === "PARTIAL DATA" || quality.status === "UNVERIFIED";

  // Hard gate selalu didahulukan atas skor.
  let verdict: QlsVerdict;
  let verdictReason: string;
  if (liquidity.status === "REJECT") {
    verdict = "TIDAK LOLOS";
    verdictReason = `Liquidity & Integrity REJECT: ${liquidity.gates[0] ?? "kriteria wajib tidak terpenuhi"}`;
  } else if (quality.status === "GATE FAIL") {
    verdict = "TIDAK LOLOS";
    verdictReason = `Quality gate: ${quality.gates[0]}`;
  } else if (fomo.status === "HIGH FOMO RISK") {
    verdict = "TUNGGU";
    verdictReason = "Risiko FOMO tinggi — maksimal TUNGGU sampai harga kembali dekat EMA20.";
  } else if (entry.plan) {
    verdict = "KANDIDAT ENTRY";
    verdictReason = `Semua lapisan lolos dan ada setup ${entry.plan.strategy}.`;
  } else if (qls != null && qls >= 65) {
    verdict = "PANTAU";
    verdictReason = entry.blockers[0] ?? entry.notes[0] ?? "Skor memadai, tetapi belum ada setup entry yang lengkap.";
  } else {
    verdict = "TIDAK LOLOS";
    verdictReason = `QLS ${qls ?? "N/A"} di bawah 65${partialData ? " (sebagian data tidak tersedia)" : ""}.`;
  }

  return {
    symbol: stock.symbol,
    asOf: candles.at(-1)?.time ?? null,
    qls,
    category: qls == null ? null : qlsCategory(qls),
    verdict,
    verdictReason,
    partialData,
    breakdown,
    quality,
    liquidity,
    fomo,
    entry,
  };
}

export function toQlsRow(stock: Stock, r: QlsResult): QlsRow {
  const p = r.entry.plan;
  return {
    symbol: stock.symbol,
    name: stock.name,
    sector: stock.sector,
    price: stock.price,
    qls: r.qls,
    category: r.category,
    verdict: r.verdict,
    partialData: r.partialData,
    quality: { score: r.quality.score, status: r.quality.status, category: r.quality.category },
    liquidity: { score: r.liquidity.score, status: r.liquidity.status, adv20: r.liquidity.adv20 },
    fomo: { status: r.fomo.status, risk: r.fomo.risk },
    entry: { score: r.entry.score, strategy: p?.strategy ?? null, entry: p?.entry ?? null, rr: p ? "1 : 1,5 / 2 / 3" : null },
  };
}
