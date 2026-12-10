import { accumulationQualityScore, type AqsResult } from "./aqs";
import { dividendTrap, type DividendTrapResult } from "./dividendTrap";
import { earlyWarning, type EwsResult } from "./ews";
import { priceCheck } from "./priceCheck";
import { investorProtection, type ProtectionResult } from "./protection";
import { analyzeQls } from "./qls";
import type { QlsResult } from "./qls/types";
import { analyzeStock, type StockAnalysis } from "./stockAnalysis";
import { stockReport } from "./stockReport";
import { styleGuide, type StyleGuide } from "./styleGuide";
import { detectSuspension, type Suspension } from "./suspension";
import { buildTradingPlan } from "./tradingPlan";
import type { Candle, Fundamentals, Stock } from "./types";
import { fairValues } from "./valuation";

/**
 * Satu jalur perhitungan Panduan per Gaya, dipakai halaman detail saham DAN screener "Layak per Gaya"
 * agar status di keduanya selalu sama. Seluruhnya dari data penutupan (EOD): harga Pasardana, candle
 * s.d. tanggal penutupan. Harga intraday tidak dipakai.
 *
 * `reuse` = hasil engine yang sudah dihitung pemanggil dengan input EOD yang sama (halaman detail),
 * supaya tidak dihitung dua kali.
 */
export interface GuidePipelineInput {
  /** Data penutupan Pasardana */
  stock: Stock;
  /** Seluruh saham (pembanding valuasi & kinerja sektor) */
  all: Stock[];
  /** Candle harian ±1 tahun */
  history: Candle[];
  /** Candle harian 5 tahun (reaksi harga di sekitar ex-date). Opsional: tanpa ini dipakai `history`. */
  history5y?: Candle[] | null;
  fundamentals: Fundamentals | null;
  /** Penutupan IHSG harian (komponen pasar Peringatan Dini) */
  ihsg?: { time: string; value: number }[] | null;
}

export interface GuidePipelineReuse {
  analysis?: StockAnalysis;
  qls?: QlsResult;
  aqs?: AqsResult;
  trap?: DividendTrapResult;
  suspension?: Suspension | null;
  protection?: ProtectionResult;
  ews?: EwsResult;
}

/** Candle s.d. tanggal penutupan Pasardana (buang candle sesi berjalan). */
export function eodOnly(candles: Candle[], lastDate: string | null | undefined) {
  const d = lastDate?.slice(0, 10);
  return d ? candles.filter((c) => c.time.slice(0, 10) <= d) : candles;
}

/** Rata-rata return 1 minggu emiten sesektor (min. 5 emiten aktif). */
export function sectorWeekReturn(stock: Stock, all: Stock[]) {
  const weeks = all
    .filter((x) => x.sector === stock.sector && x.symbol !== stock.symbol && x.value > 0)
    .map((x) => x.returns.week)
    .filter((w): w is number => w != null && Number.isFinite(w));
  return weeks.length >= 5 ? weeks.reduce((a, w) => a + w, 0) / weeks.length : null;
}

export function analyzeGuide(input: GuidePipelineInput, reuse: GuidePipelineReuse = {}): StyleGuide {
  const { stock, all, history, fundamentals } = input;
  const asOf = stock.lastDate;
  const eod = eodOnly(history, asOf);

  const analysis = reuse.analysis ?? analyzeStock({ stock, fundamentals, candles: history });
  const qls = reuse.qls ?? analyzeQls(stock, fundamentals, history, { asOf });
  const aqs = reuse.aqs ?? accumulationQualityScore({ candles: history, freeFloat: stock.freeFloat, asOf });
  const suspension = reuse.suspension !== undefined ? reuse.suspension : detectSuspension(stock, history);
  const valuation = fairValues(stock, all);
  const price = priceCheck(stock, valuation);
  const trap = reuse.trap ?? dividendTrap({ stock, fundamentals, candles: input.history5y?.length ? input.history5y : history, support: analysis.momentum.snapshot.support });
  const report = stockReport({ stock, fundamentals, analysis, price, valuation, trap, candles: history, suspension });
  const plan = buildTradingPlan({ stock, currentPrice: stock.price, analysis, qls, report, suspension, candles: history });
  const protection =
    reuse.protection ??
    investorProtection({ stock, fundamentals, analysis, candles: history, suspension, price, qls, aqsScore: aqs.score, nextExDate: trap.nextExEstimate });
  const ews =
    reuse.ews ??
    earlyWarning({
      candles: eod,
      market: {
        ihsg: input.ihsg ?? null,
        sectorWeek: sectorWeekReturn(stock, all),
        sectorName: stock.sector,
        protection: { critical: protection.counts.CRITICAL, high: protection.counts.HIGH },
      },
    });

  return styleGuide({
    stock,
    candles: eod,
    analysis,
    report,
    plan,
    price,
    ews,
    protection: { critical: protection.counts.CRITICAL, high: protection.counts.HIGH },
    suspension,
  });
}
