import { accumulationQualityScore } from "@/lib/aqs";
import { anomalyRules, avgTradedValue, type AnomalyContext } from "@/lib/anomaly";
import { bedahContext } from "@/lib/bedahData";
import { entrySignal } from "@/lib/entrySignal";
import { fomoDetector } from "@/lib/fomoDetector";
import { summarizeTechnicals } from "@/lib/indicators";
import { phaseFlag } from "@/lib/phaseFlag";
import { fundamentalScore } from "@/lib/screener";
import { stockVerdict } from "@/lib/stockVerdict";
import type { Candle, Fundamentals, Stock } from "@/lib/types";
import { fairValues } from "@/lib/valuation";
import type { VerdictSnapshot } from "./types";

/**
 * Hitung snapshot verdict dan 4 pilar skor dari data analisis EzySaham yang sudah ada,
 * tanpa membuat ambang/rumus baru.
 */
export function buildVerdictSnapshot(input: {
  stock: Stock;
  closing: Stock;
  allStocks: Stock[];
  history: Candle[];
  fundamentals: Fundamentals | null;
  now?: Date;
}): VerdictSnapshot {
  const { stock, closing, allStocks, history, fundamentals, now = new Date() } = input;
  const tech = summarizeTechnicals(history);
  const fScore = fundamentalScore(stock);
  const valuation = fairValues(stock, allStocks);
  const signal = entrySignal(stock, fundamentals, valuation.median, tech);
  const flag = phaseFlag(stock, fundamentals, history);
  const fomo = fomoDetector(stock, history, signal);
  const aqs = accumulationQualityScore({ candles: history, freeFloat: stock.freeFloat, asOf: closing.lastDate });
  const bedahCtx = bedahContext(stock, allStocks, history);
  const anomalyCtx: AnomalyContext = {
    ...bedahCtx,
    peers: valuation.peers,
    fairMedian: valuation.median,
    avgValue20: avgTradedValue(history),
  };
  const anomaly = anomalyRules(closing, fundamentals, anomalyCtx);
  const verdict = stockVerdict({ signal, tech, flag, fomo, aqs, report: anomaly });

  const technicalCond = verdict.conditions.find((c) => c.label === "Teknikal");
  const riskCond = verdict.conditions.find((c) => c.label === "Risiko");

  return {
    symbol: stock.symbol,
    price: stock.price,
    weekReturn: stock.returns.week,
    fundamentalScore: fScore,
    qualityScore: signal.checks.length ? signal.quality : null,
    valuationMargin: signal.marginOfSafety,
    technicalStatus: technicalCond?.value ?? "Data kurang",
    rsi: tech?.rsi ?? null,
    riskLevel: riskCond?.value ?? "Sedang",
    overallLabel: verdict.overall.label,
    capturedAt: now.toISOString(),
  };
}
