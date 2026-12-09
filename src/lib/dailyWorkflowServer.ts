import "server-only";
import type { Regime } from "@/components/dashboard/MarketStats";
import { fetchFundamentals, fetchHistory } from "./api";
import { mapWithConcurrency } from "./concurrency";
import { buildCandidatePool, rankCandidatePool, type WorkflowRankingResult } from "./dailyWorkflow";
import type { Candle, Fundamentals, Stock } from "./types";

const HISTORY_REVALIDATE = 3600;
const CONCURRENCY = 6;

/**
 * Jalankan Point 1 (Market Screening → Candidate Pool) & Point 2 (Candidate Ranking → maks. 3 kandidat)
 * pada server dengan cache 1 jam untuk OHLCV harian agar tidak membebani sumber data.
 */
export async function runDailyWorkflowRanking(stocks: Stock[], regime: Regime): Promise<WorkflowRankingResult> {
  const poolResult = buildCandidatePool(stocks, { perScannerLimit: 6, maxPoolSize: 15 });
  const candlesBySymbol = new Map<string, Candle[]>();
  const fundamentalsBySymbol = new Map<string, Fundamentals | null>();

  await mapWithConcurrency(poolResult.pool, CONCURRENCY, async ({ stock }) => {
    const [candles, fund] = await Promise.all([
      fetchHistory(stock.symbol, "1y", HISTORY_REVALIDATE).catch(() => []),
      fetchFundamentals(stock.symbol).catch(() => null),
    ]);
    candlesBySymbol.set(stock.symbol, candles);
    fundamentalsBySymbol.set(stock.symbol, fund);
  });

  return rankCandidatePool({
    poolResult,
    candlesBySymbol,
    fundamentalsBySymbol,
    regime,
    maxCandidates: 3,
  });
}
