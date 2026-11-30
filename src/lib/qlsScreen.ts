import "server-only";
import type { Stock } from "./types";
import { fetchFundamentals, fetchHistory, fetchStocks } from "./api";
import { mapWithConcurrency } from "./concurrency";
import { isLikelySuspended } from "./suspension";
import { analyzeQls, toQlsRow, type QlsRow } from "./qls";

/**
 * Screening QLS seluruh saham (server). Agar tidak membebani Yahoo, saham dipra-saring dengan data
 * Pasardana: hanya saham yang hari ini bertransaksi ≥ Rp1 M dan tidak terindikasi suspensi yang
 * dianalisis penuh (riwayat 1 tahun + fundamental). Sisanya tidak mungkin lolos ambang ADV20
 * Rp10 M secara wajar dan dicatat sebagai "tidak lolos pra-saring".
 *
 * Cache: riwayat harga 1 jam (data EOD), fundamental 6 jam — screening berikutnya cepat.
 */
export const PREFILTER_MIN_VALUE = 1e9;
const HISTORY_REVALIDATE = 3600;
const CONCURRENCY = 6;

export interface QlsScreenResult {
  rows: QlsRow[];
  /** Saham aktif diperdagangkan di Pasardana */
  universe: number;
  /** Lolos pra-saring & dianalisis penuh */
  analyzed: number;
  /** Gagal dimuat dari sumber data */
  failed: number;
  asOf: string | null;
}

export function prefilter(stocks: Stock[]) {
  const active = stocks.filter((s) => s.price > 0 && !isLikelySuspended(s));
  const candidates = active.filter((s) => s.value >= PREFILTER_MIN_VALUE && !isLikelySuspended(s));
  return { active, candidates };
}

export async function runQlsScreen(): Promise<QlsScreenResult> {
  const stocks = await fetchStocks();
  const { active, candidates } = prefilter(stocks);
  let failed = 0;
  const rows = await mapWithConcurrency(candidates, CONCURRENCY, async (s) => {
    try {
      const [history, f] = await Promise.all([fetchHistory(s.symbol, "1y", HISTORY_REVALIDATE), fetchFundamentals(s.symbol).catch(() => null)]);
      if (!history.length) {
        failed++;
        return null;
      }
      return toQlsRow(s, analyzeQls(s, f, history, { asOf: s.lastDate }));
    } catch {
      failed++;
      return null;
    }
  });
  const ok = rows.filter((r): r is QlsRow => r != null);
  return {
    rows: ok,
    universe: active.length,
    analyzed: ok.length,
    failed,
    asOf: stocks.find((s) => s.lastDate)?.lastDate?.slice(0, 10) ?? null,
  };
}
