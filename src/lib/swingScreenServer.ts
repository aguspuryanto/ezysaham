import "server-only";
import { fetchHistory, fetchMarketIndex, fetchStocks } from "./api";
import { mapWithConcurrency } from "./concurrency";
import { analyzeSwing, swingMarket, swingUniverse, type SwingMarket, type SwingSetup } from "./swingScreen";

/**
 * Screening Swing 10% (server) atas saham Top Gainer ∪ Top Momentum, lalu riwayat harga 6 bulan per saham —
 * cache 1 jam (data EOD), sama dengan screener QLS.
 */
const HISTORY_REVALIDATE = 3600;
const CONCURRENCY = 6;

export interface SwingScreenResult {
  rows: SwingSetup[];
  market: SwingMarket | null;
  /** Saham aktif diperdagangkan */
  universe: number;
  /** Saham Top Gainer ∪ Top Momentum yang berhasil dianalisis */
  analyzed: number;
  failed: number;
  asOf: string | null;
}

export async function runSwingScreen(): Promise<SwingScreenResult> {
  const [stocks, ihsg] = await Promise.all([fetchStocks(), fetchMarketIndex("^JKSE", "IHSG", "6mo").catch(() => null)]);
  const asOf = stocks.find((s) => s.lastDate)?.lastDate?.slice(0, 10) ?? null;
  const candidates = swingUniverse(stocks);
  let failed = 0;
  const rows = await mapWithConcurrency(candidates, CONCURRENCY, async ({ stock: s, sources }): Promise<SwingSetup | null> => {
    try {
      const history = await fetchHistory(s.symbol, "6mo", HISTORY_REVALIDATE);
      if (!history.length) {
        failed++;
        return null;
      }
      const r = analyzeSwing(s, history, asOf);
      return r && { ...r, sources };
    } catch {
      failed++;
      return null;
    }
  });
  // IHSG juga EOD agar sejalan dengan data penutupan saham.
  const ihsgCloses = (ihsg?.points ?? []).filter((p) => !asOf || p.time <= asOf).map((p) => p.value);
  const ok = rows.filter((r): r is SwingSetup => r != null);
  return {
    rows: ok,
    market: swingMarket(ihsgCloses, stocks),
    universe: stocks.filter((s) => s.value > 0).length,
    analyzed: ok.length,
    failed,
    asOf,
  };
}
