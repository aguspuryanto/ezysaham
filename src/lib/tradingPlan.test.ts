import { describe, expect, it } from "vitest";
import { analyzeQls } from "./qls";
import { analyzeStock } from "./stockAnalysis";
import { stockReport } from "./stockReport";
import { priceCheck } from "./priceCheck";
import { fairValues } from "./valuation";
import { dividendTrap } from "./dividendTrap";
import { buildTradingPlan } from "./tradingPlan";
import type { Candle, Fundamentals, Stock } from "./types";

const NOW = new Date("2026-12-08T00:00:00.000Z");

function day(i: number) {
  return new Date(Date.UTC(2025, 0, 1) + i * 86_400_000).toISOString().slice(0, 10);
}

function makeCandles(closes: number[], vol = 15_000_000): Candle[] {
  return closes.map((c, i) => ({
    time: day(i),
    open: i ? closes[i - 1] : c,
    high: Math.max(c, i ? closes[i - 1] : c) * 1.01,
    low: Math.min(c, i ? closes[i - 1] : c) * 0.99,
    close: c,
    volume: vol,
  }));
}

function makeStock(over: Partial<Stock> = {}): Stock {
  return {
    symbol: "TEST",
    name: "PT Test Sintetis Tbk",
    sector: "Barang Konsumen Primer",
    subSector: "Makanan & Minuman",
    industry: "Makanan Olahan",
    price: 1000,
    prevClose: 980,
    open: 985,
    high: 1010,
    low: 980,
    change: 2.0,
    changeValue: 20,
    volume: 15_000_000,
    value: 15e9,
    frequency: 5000,
    marketCap: 20e12,
    peRatio: 10,
    pbv: 1.2,
    roe: 18,
    beta: 1,
    freeFloat: 35,
    high52: 1100,
    low52: 750,
    returns: { week: 2, month: 5, threeMonth: 12, sixMonth: 18, year: 25, ytd: 15 },
    lastDate: "2026-09-10",
    ...over,
  };
}

function makeFund(over: Partial<Fundamentals> = {}): Fundamentals {
  return {
    symbol: "TEST",
    dividendYield: 3,
    payoutRatio: 40,
    dividendPerShare: 30,
    dividendHistory: [2022, 2023, 2024, 2025, 2026].map((y) => ({ date: `${y}-05-10`, amount: 30 })),
    der: 40,
    currentRatio: 2,
    netMargin: 15,
    revenueGrowth: 10,
    earningsGrowth: 14,
    operatingCashflow: 5e11,
    freeCashflow: 3e11,
    returnOnAssets: 10,
    mostRecentQuarter: "2026-09-30",
    lastFiscalYearEnd: "2025-12-31",
    source: "test",
    fetchedAt: NOW.toISOString(),
    ...over,
  };
}

describe("buildTradingPlan", () => {
  it("menyusun Entry Zone, Maximum Entry, Stop Loss, dan TP1–TP3 dengan urutan harga yang valid", () => {
    const closes = Array.from({ length: 240 }, (_, i) => Math.round(700 * 1.0015 ** i));
    const lastClose = closes.at(-1)!;
    const cs = makeCandles(closes);
    const s = makeStock({ price: lastClose, lastDate: cs.at(-1)!.time });
    const f = makeFund();
    const val = fairValues(s, [s]);
    const analysis = analyzeStock({ stock: s, fundamentals: f, candles: cs, now: NOW });
    const qls = analyzeQls(s, f, cs, { asOf: s.lastDate, now: NOW });
    const trap = dividendTrap({ stock: s, fundamentals: f, candles: cs, support: analysis.momentum.snapshot.support });
    const report = stockReport({
      stock: s,
      fundamentals: f,
      analysis,
      price: priceCheck(s, val),
      valuation: val,
      trap,
      candles: cs,
      suspension: null,
    });

    const plan = buildTradingPlan({ stock: s, analysis, qls, report, suspension: null });
    expect(plan.levels).not.toBeNull();
    const lv = plan.levels!;
    expect(lv.stopLoss).toBeLessThan(lv.entryZoneLow);
    expect(lv.entryZoneLow).toBeLessThanOrEqual(lv.entryZoneHigh);
    expect(lv.entryZoneHigh).toBeLessThanOrEqual(lv.maxEntry);
    expect(lv.tp1).toBeGreaterThan(lv.recommendedEntry);
    expect(lv.tp2).toBeGreaterThan(lv.tp1);
    expect(lv.tp3).toBeGreaterThan(lv.tp2);
    expect(plan.invalidation.length).toBeGreaterThan(0);
  });

  it("menandai Tunda / Risiko Tinggi jika saham terindikasi suspensi atau likuiditas rendah", () => {
    const closes = Array.from({ length: 120 }, () => 100);
    const cs = makeCandles(closes, 100);
    const s = makeStock({ price: 100, value: 10_000, lastDate: cs.at(-1)!.time });
    const f = makeFund();
    const val = fairValues(s, [s]);
    const analysis = analyzeStock({ stock: s, fundamentals: f, candles: cs, now: NOW });
    const qls = analyzeQls(s, f, cs, { asOf: s.lastDate, now: NOW });
    const trap = dividendTrap({ stock: s, fundamentals: f, candles: cs, support: analysis.momentum.snapshot.support });
    const report = stockReport({
      stock: s,
      fundamentals: f,
      analysis,
      price: priceCheck(s, val),
      valuation: val,
      trap,
      candles: cs,
      suspension: { idleDays: 10, lastTraded: "2026-08-01" },
    });

    const plan = buildTradingPlan({
      stock: s,
      analysis,
      qls,
      report,
      suspension: { idleDays: 10, lastTraded: "2026-08-01" },
    });
    expect(plan.priority).toBe("Tunda / Risiko Tinggi");
    expect(plan.priorityTone).toBe("bad");
  });
});

describe("buildTradingPlan — beli bertahap & syarat average down", () => {
  it("membuat 3 tahap beli dan checklist syarat menambah posisi", () => {
    const closes = Array.from({ length: 240 }, (_, i) => Math.round(700 * 1.0015 ** i));
    const cs = makeCandles(closes);
    const s = makeStock({ price: closes.at(-1)!, lastDate: cs.at(-1)!.time });
    const f = makeFund();
    const val = fairValues(s, [s]);
    const analysis = analyzeStock({ stock: s, fundamentals: f, candles: cs, now: NOW });
    const qls = analyzeQls(s, f, cs, { asOf: s.lastDate, now: NOW });
    const trap = dividendTrap({ stock: s, fundamentals: f, candles: cs, support: analysis.momentum.snapshot.support });
    const report = stockReport({ stock: s, fundamentals: f, analysis, price: priceCheck(s, val), valuation: val, trap, candles: cs, suspension: null });

    const plan = buildTradingPlan({ stock: s, analysis, qls, report, suspension: null, candles: cs });
    expect(plan.stages).toHaveLength(3);
    expect(plan.stages[0].price).toBe(plan.levels!.recommendedEntry);
    expect(plan.stages[1].price).toBeGreaterThan(plan.levels!.entryZoneHigh);
    expect(plan.addChecks.length).toBeGreaterThanOrEqual(6);
    expect(plan.addChecks.find((c) => c.label.includes("higher low"))?.ok).toBe(true);
    expect(["good", "warn", "bad"]).toContain(plan.addVerdict.tone);
  });
});
