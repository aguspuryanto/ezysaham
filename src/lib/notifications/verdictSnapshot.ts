import { priceCheck } from "@/lib/priceCheck";
import { fundamentalScore } from "@/lib/screener";
import { analyzeStock, type StockAnalysis } from "@/lib/stockAnalysis";
import type { Candle, Fundamentals, Stock } from "@/lib/types";
import { fairValues } from "@/lib/valuation";
import type { VerdictSnapshot } from "./types";

/**
 * Versi isi snapshot. Naikkan bila arti/kosakata field berubah: detectVerdictChanges tidak
 * membandingkan snapshot beda versi, jadi perubahan format tidak memicu notifikasi palsu.
 * v2: semua field dari Stock Analysis Engine (verdict, momentum, risiko) — sama dengan halaman detail.
 */
export const SNAPSHOT_VERSION = 2;

/**
 * Snapshot verdict untuk notifikasi perubahan. SATU sumber untuk halaman detail saham dan
 * pemantau watchlist (/api/stocks/[symbol]/verdict-snapshot), agar label yang dibandingkan
 * selalu berasal dari engine yang sama dengan yang tampil di halaman.
 *
 * `analysis` boleh dikirim pemanggil yang sudah menghitungnya (EOD: data penutupan & candle 1 tahun).
 */
export function buildVerdictSnapshot(input: {
  /** Saham dengan harga terkini (boleh intraday) — untuk harga & valuasi */
  stock: Stock;
  /** Data penutupan Pasardana — untuk analisis */
  closing: Stock;
  allStocks: Stock[];
  history: Candle[];
  fundamentals: Fundamentals | null;
  analysis?: StockAnalysis;
  now?: Date;
}): VerdictSnapshot {
  const { stock, closing, allStocks, history, fundamentals, now = new Date() } = input;
  const analysis = input.analysis ?? analyzeStock({ stock: closing, fundamentals, candles: history });
  const price = priceCheck(stock, fairValues(stock, allStocks));
  const q = analysis.fundamental.score;

  return {
    v: SNAPSHOT_VERSION,
    symbol: stock.symbol,
    price: stock.price,
    weekReturn: stock.returns.week,
    fundamentalScore: fundamentalScore(stock),
    qualityScore: q == null ? null : Math.round(q),
    // Margin diskon: positif = harga di bawah nilai wajar.
    valuationMargin: price.diffPct == null ? null : -price.diffPct,
    technicalStatus: analysis.momentum.label,
    rsi: analysis.momentum.snapshot.rsi,
    riskLevel: analysis.risk.level,
    overallLabel: analysis.verdict.verdict,
    capturedAt: now.toISOString(),
  };
}
