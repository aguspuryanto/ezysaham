import "server-only";
import { fetchFundamentals, fetchHistory, fetchMarketIndex, fetchStocks } from "./api";
import { mapWithConcurrency } from "./concurrency";
import { prefilter } from "./qlsScreen";
import type { GuideLevel, GuideStatus, GuideStyleKey } from "./styleGuide";
import { analyzeGuide } from "./styleGuidePipeline";

/**
 * Screener "Layak per Gaya" (server) — Panduan per Gaya untuk seluruh saham likuid.
 * Jalur perhitungan sama persis dengan halaman detail (lib/styleGuidePipeline.ts).
 *
 * Pra-saring sama dengan screener QLS: transaksi hari itu ≥ Rp1 M dan tidak terindikasi suspensi.
 * Cache data sama dengan halaman detail & QLS: riwayat 1 tahun 1 jam, 5 tahun 6 jam, fundamental 6 jam.
 */
const HISTORY_REVALIDATE = 3600;
const HISTORY_5Y_REVALIDATE = 21600;
const CONCURRENCY = 6;

export interface StyleScreenCell {
  status: GuideStatus;
  headline: string;
  levels: GuideLevel[];
  watchLabel: string;
  watch: string | null;
  fitScore: number;
}

export interface StyleScreenRow {
  symbol: string;
  name: string;
  sector: string;
  price: number;
  change: number;
  value: number;
  marketCap: number;
  styles: Record<GuideStyleKey, StyleScreenCell>;
}

export interface StyleScreenResult {
  rows: StyleScreenRow[];
  universe: number;
  analyzed: number;
  failed: number;
  asOf: string | null;
}

export async function runStyleScreen(): Promise<StyleScreenResult> {
  const [stocks, ihsg] = await Promise.all([fetchStocks(), fetchMarketIndex("^JKSE", "IHSG", "6mo").catch(() => null)]);
  const { active, candidates } = prefilter(stocks);
  let failed = 0;
  const rows = await mapWithConcurrency(candidates, CONCURRENCY, async (s): Promise<StyleScreenRow | null> => {
    try {
      const [history, history5y, fundamentals] = await Promise.all([
        fetchHistory(s.symbol, "1y", HISTORY_REVALIDATE),
        fetchHistory(s.symbol, "5y", HISTORY_5Y_REVALIDATE).catch(() => []),
        fetchFundamentals(s.symbol).catch(() => null),
      ]);
      if (!history.length) {
        failed++;
        return null;
      }
      const guide = analyzeGuide({ stock: s, all: stocks, history, history5y, fundamentals, ihsg: ihsg?.points ?? null });
      const styles = Object.fromEntries(
        guide.items.map((it) => [it.key, { status: it.status, headline: it.headline, levels: it.levels, watchLabel: it.watchLabel, watch: it.watch, fitScore: it.fit.score }]),
      ) as Record<GuideStyleKey, StyleScreenCell>;
      return { symbol: s.symbol, name: s.name, sector: s.sector, price: s.price, change: s.change, value: s.value, marketCap: s.marketCap, styles };
    } catch {
      failed++;
      return null;
    }
  });
  const ok = rows.filter((r): r is StyleScreenRow => r != null);
  return {
    rows: ok,
    universe: active.length,
    analyzed: ok.length,
    failed,
    asOf: stocks.find((s) => s.lastDate)?.lastDate?.slice(0, 10) ?? null,
  };
}
