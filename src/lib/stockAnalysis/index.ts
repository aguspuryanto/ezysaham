import type { Candle, Fundamentals, Stock } from "../types";
import { fundamentalEngine } from "./fundamental";
import { momentumEngine } from "./momentum";
import { riskEngine } from "./risk";
import { verdictEngine } from "./verdict";
import type { StockAnalysis } from "./types";

/**
 * EzySaham Stock Analysis Engine: Fundamental · Momentum · Risk → Final Verdict.
 * Fundamental dan momentum dinilai TERPISAH — kenaikan harga tidak dipakai sebagai bukti
 * perbaikan fundamental, dan volume besar tidak dipakai sebagai bukti akumulasi.
 * Spesifikasi: docs/FUNDAMENTAL_MOMENTUM.md.
 */

export * from "./types";
export { fundamentalEngine } from "./fundamental";
export { momentumEngine, momentumSnapshot } from "./momentum";
export { riskEngine } from "./risk";
export { verdictEngine, CLASS_INFO } from "./verdict";

export function analyzeStock(input: {
  /** Data penutupan (EOD) Pasardana — bukan harga intraday */
  stock: Stock;
  fundamentals: Fundamentals | null;
  /** OHLCV harian; candle setelah stock.lastDate (intraday berjalan) diabaikan */
  candles: Candle[];
  now?: Date;
}): StockAnalysis {
  const { stock, fundamentals, candles } = input;
  const now = input.now ?? new Date();
  const fundamental = fundamentalEngine(stock, fundamentals, now);
  const momentum = momentumEngine(candles, { asOf: stock.lastDate });
  const risk = riskEngine({ stock, fundamentals, fundamental, momentum, now });
  const verdict = verdictEngine({ stock, fundamentals, fundamental, momentum, risk });

  return {
    fundamental,
    momentum,
    risk,
    verdict,
    meta: {
      generatedAt: now.toISOString(),
      priceAsOf: momentum.snapshot.asOf,
      closeAsOf: stock.lastDate,
      reportDate: fundamental.reportDate,
      fundamentalsFetchedAt: fundamentals?.fetchedAt ?? null,
      sources: [
        { label: "Pasardana", detail: "Harga penutupan, PER, PBV, ROE, beta, free float, kapitalisasi" },
        { label: "Yahoo Finance", detail: "Laporan keuangan (growth, ROA, NPM, DER, current ratio, arus kas, dividen) & OHLCV harian" },
        { label: "Perhitungan EzySaham", detail: "EMA, RSI, ATR, VWAP 20 hari (aproksimasi), support/resistance pivot, skor & verdict" },
      ],
    },
  };
}
