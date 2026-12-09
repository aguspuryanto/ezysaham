import { describe, expect, it } from "vitest";
import type { Candle, Fundamentals, Stock } from "./types";
import { buildCandidatePool, rankCandidatePool } from "./dailyWorkflow";
import { getScreener } from "./screener";

const NOW = new Date("2026-12-08T09:00:00.000Z");

function day(i: number) {
  return new Date(Date.UTC(2025, 8, 1) + i * 86_400_000).toISOString().slice(0, 10);
}

function makeCandles(closes: number[], vol = 10_000_000): Candle[] {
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
    symbol: "BBCA",
    name: "Bank Central Asia Tbk",
    sector: "Keuangan",
    subSector: "Bank",
    industry: "Bank",
    price: 10000,
    prevClose: 9700,
    open: 9700,
    high: 10050,
    low: 9650,
    change: 3.1,
    changeValue: 300,
    volume: 20_000_000,
    value: 200e9,
    frequency: 12000,
    marketCap: 1200e12,
    peRatio: 18,
    pbv: 4.2,
    roe: 21,
    beta: 0.9,
    freeFloat: 42,
    high52: 10500,
    low52: 8500,
    returns: { week: 4, month: 6, threeMonth: 12, sixMonth: 15, year: 18, ytd: 10 },
    lastDate: "2026-12-08",
    ...over,
  };
}

function makeFund(over: Partial<Fundamentals> = {}): Fundamentals {
  return {
    symbol: "BBCA",
    dividendYield: 2.8,
    payoutRatio: 50,
    dividendPerShare: 280,
    dividendHistory: [],
    der: 400,
    currentRatio: null,
    netMargin: 35,
    revenueGrowth: 10,
    earningsGrowth: 12,
    source: "test",
    fetchedAt: NOW.toISOString(),
    ...over,
  };
}

describe("Breakout & Pullback scanners", () => {
  it("Breakout Scanner mendeteksi saham likuid yang menguat mendekati high52", () => {
    const brk = makeStock({ symbol: "BRK1", price: 10300, high: 10350, low: 9800, high52: 10400, change: 4.5 });
    const weak = makeStock({ symbol: "WEAK", price: 7000, high52: 10400, change: -1 });
    const res = getScreener("breakout")!.run([brk, weak]);
    expect(res.map((s) => s.symbol)).toContain("BRK1");
    expect(res.map((s) => s.symbol)).not.toContain("WEAK");
  });

  it("Pullback Scanner mendeteksi saham uptrend 3 bulan yang terkoreksi sehat sepekan", () => {
    const pb = makeStock({
      symbol: "PBL1",
      price: 5000,
      high: 5050,
      low: 4900,
      change: 0.5,
      returns: { week: -3.5, month: 6, threeMonth: 18, sixMonth: 25, year: 30, ytd: 20 },
    });
    const res = getScreener("pullback")!.run([pb]);
    expect(res.map((s) => s.symbol)).toEqual(["PBL1"]);
  });
});

describe("Daily Workflow Point 1 & 2", () => {
  it("menggabungkan 5 scanner menjadi Candidate Pool lalu memilih maks. 3 kandidat eligible", () => {
    const stocks = [
      makeStock({ symbol: "AAA", change: 5, value: 150e9, high52: 10200 }),
      makeStock({ symbol: "BBB", change: 3.8, value: 100e9, peRatio: 12, roe: 20, high52: 10200 }),
      makeStock({
        symbol: "CCC",
        change: 1.8,
        value: 80e9,
        high52: 10400,
        returns: { week: -2.5, month: 5, threeMonth: 15, sixMonth: 20, year: 20, ytd: 12 },
      }),
      makeStock({ symbol: "DDD", change: 6, value: 50e9, high52: 10200 }),
      // HSC atau tidak likuid harus gugur di Eligibility Filter
      makeStock({ symbol: "ARTA", change: 8, value: 40e9, high52: 10200 }),
      makeStock({ symbol: "ILLQ", change: 9, value: 300_000_000, high52: 10200 }),
    ];

    const poolResult = buildCandidatePool(stocks);
    expect(poolResult.totalUnique).toBeGreaterThanOrEqual(4);

    const candlesBySymbol = new Map<string, Candle[]>();
    const fundsBySymbol = new Map<string, Fundamentals | null>();
    const trendCloses = Array.from({ length: 120 }, (_, i) => Math.round(9000 * 1.001 ** i));
    for (const s of stocks) {
      candlesBySymbol.set(s.symbol, makeCandles(trendCloses, s.symbol === "ILLQ" ? 100 : 10_000_000));
      fundsBySymbol.set(s.symbol, makeFund({ symbol: s.symbol }));
    }

    const ranking = rankCandidatePool({
      poolResult,
      candlesBySymbol,
      fundamentalsBySymbol: fundsBySymbol,
      regime: "BULLISH",
      now: NOW,
    });

    expect(ranking.topCandidates.length).toBeLessThanOrEqual(3);
    expect(ranking.topCandidates.length).toBeGreaterThan(0);
    expect(ranking.topCandidates.every((c) => c.eligible)).toBe(true);
    expect(ranking.topCandidates.map((c) => c.symbol)).not.toContain("ARTA");
    expect(ranking.topCandidates.map((c) => c.symbol)).not.toContain("ILLQ");
  });
});
