import { describe, expect, it } from "vitest";
import { analyzeStock } from "../stockAnalysis";
import { priceCheck } from "../priceCheck";
import { fairValues } from "../valuation";
import type { Candle, Fundamentals, Stock } from "../types";
import { investorProtection, drawdownScenarios } from "./index";

const NOW = new Date("2026-12-08T00:00:00.000Z");
const day = (i: number) => new Date(Date.UTC(2025, 11, 1) + (i - 240) * 86_400_000 + 365 * 86_400_000).toISOString().slice(0, 10);

function candles(closes: number[], vol: number | ((i: number) => number) = 15_000_000): Candle[] {
  return closes.map((c, i) => {
    const p = i ? closes[i - 1] : c;
    return { time: day(i), open: p, high: Math.max(c, p) * 1.01, low: Math.min(c, p) * 0.99, close: c, volume: typeof vol === "function" ? vol(i) : vol };
  });
}

const up = Array.from({ length: 240 }, (_, i) => Math.round(700 * 1.0015 ** i));
const down = Array.from({ length: 240 }, (_, i) => Math.round(1400 * 0.997 ** i));

function stock(over: Partial<Stock> = {}): Stock {
  return {
    symbol: "TEST", name: "PT Test Tbk", sector: "Barang Konsumen Primer", subSector: "Makanan & Minuman", industry: "Makanan Olahan",
    price: 1000, prevClose: 990, open: 990, high: 1010, low: 985, change: 1, changeValue: 10, volume: 15_000_000, value: 15e9, frequency: 5000,
    marketCap: 20e12, peRatio: 10, pbv: 1.2, roe: 18, beta: 1, freeFloat: 35, high52: 1100, low52: 750,
    returns: { week: 1, month: 3, threeMonth: 8, sixMonth: 12, year: 20, ytd: 15 }, lastDate: day(239), ...over,
  };
}

function fund(over: Partial<Fundamentals> = {}): Fundamentals {
  return {
    symbol: "TEST", dividendYield: 3, payoutRatio: 40, dividendPerShare: 30, dividendHistory: [],
    der: 40, currentRatio: 2, netMargin: 15, revenueGrowth: 10, earningsGrowth: 14, operatingCashflow: 5e11, freeCashflow: 3e11,
    returnOnAssets: 10, mostRecentQuarter: "2026-09-30", lastFiscalYearEnd: "2025-12-31",
    yearly: [2021, 2022, 2023, 2024, 2025].map((y, i) => ({ year: y, revenue: 1e12 * 1.1 ** i, earnings: 1e11 * 1.1 ** i })),
    source: "test", fetchedAt: NOW.toISOString(), ...over,
  };
}

function run(opts: { s?: Partial<Stock>; f?: Partial<Fundamentals> | null; closes?: number[]; vol?: number | ((i: number) => number); suspension?: { idleDays: number; lastTraded: string } | null }) {
  const cs = candles(opts.closes ?? up, opts.vol);
  const s = stock({ price: cs.at(-1)!.close, ...opts.s });
  const f = opts.f === null ? null : fund(opts.f);
  const analysis = analyzeStock({ stock: s, fundamentals: f, candles: cs, now: NOW });
  const price = priceCheck(s, fairValues(s, [s]));
  return investorProtection({ stock: s, fundamentals: f, analysis, candles: cs, suspension: opts.suspension ?? null, price, now: NOW });
}

describe("Investor Protection System", () => {
  it("data lengkap & sehat → skor tinggi, status Low, tanpa peringatan kritis", () => {
    const r = run({});
    expect(r.completeness).toBeGreaterThanOrEqual(80);
    expect(r.score).toBeGreaterThanOrEqual(70);
    expect(r.status).toBe("Low");
    expect(r.counts.CRITICAL).toBe(0);
    expect(r.pillars.map((p) => p.weight).reduce((a, b) => a + b, 0)).toBe(100);
  });

  it("data fundamental tidak tersedia → Data Insufficient, skor tidak dikarang", () => {
    const r = run({ f: null });
    expect(r.status).toBe("Data Insufficient");
    expect(r.score).toBeNull();
    expect(r.pillars.find((p) => p.key === "fundamental")!.indicators.every((i) => i.status !== "OK" || i.key === "roe")).toBe(true);
  });

  it("data tidak lengkap tidak dihitung nol (N/A) dan menurunkan kelengkapan", () => {
    const full = run({});
    const partial = run({ f: { operatingCashflow: null, freeCashflow: null, der: null, currentRatio: null, returnOnAssets: null } });
    expect(partial.completeness).toBeLessThan(full.completeness);
    const ocf = partial.pillars.find((p) => p.key === "financial")!.indicators.find((i) => i.key === "ocf")!;
    expect(ocf.status).toBe("N/A");
    expect(ocf.points).toBeNull();
  });

  it("peringatan CRITICAL (suspensi) meng-override skor tinggi", () => {
    const r = run({ suspension: { idleDays: 12, lastTraded: "2026-11-01" } });
    expect(r.counts.CRITICAL).toBe(1);
    expect(r.status).toBe("Critical");
  });

  it("fundamental bagus tetapi tren buruk → bukan Low, dijelaskan di konsistensi", () => {
    const r = run({ closes: down, vol: (i) => (i % 3 === 0 ? 40_000_000 : 10_000_000), s: { returns: { week: -4, month: -12, threeMonth: -20, sixMonth: -30, year: -50, ytd: -45 } } });
    expect(r.alerts.some((a) => a.id === "belowSma20")).toBe(true);
    expect(r.pillars.find((p) => p.key === "technical")!.score!).toBeLessThan(50);
    expect(r.consistency[0]).toContain("Skor fundamental");
  });

  it("fundamental buruk tetapi harga naik → peringatan HIGH tetap muncul", () => {
    const r = run({ s: { peRatio: -5, roe: -8 }, f: { earningsGrowth: -60, netMargin: -5, operatingCashflow: -1e11, freeCashflow: -2e11, der: 320, yearly: [2023, 2024, 2025].map((y) => ({ year: y, revenue: 1e12, earnings: -1e10 })) } });
    expect(r.counts.HIGH).toBeGreaterThanOrEqual(3);
    expect(r.status).toBe("High");
  });

  it("ekuitas negatif + rugi → CRITICAL kelangsungan usaha", () => {
    const r = run({ s: { pbv: -0.5, peRatio: -3 }, f: { yearly: [2024, 2025].map((y) => ({ year: y, revenue: 1e12, earnings: -5e10 })) } });
    expect(r.alerts[0].id).toBe("goingConcern");
    expect(r.status).toBe("Critical");
  });

  it("laba nonrutin: laba melonjak tanpa pendapatan → HIGH", () => {
    const r = run({ f: { yearly: [{ year: 2024, revenue: 1e12, earnings: 1e11 }, { year: 2025, revenue: 1.05e12, earnings: 4e11 }] } });
    expect(r.alerts.some((a) => a.id === "nonRecurring")).toBe(true);
  });

  it("laporan keuangan kedaluwarsa → HIGH + monitor korporasi menandai", () => {
    const r = run({ f: { mostRecentQuarter: "2025-12-31" } });
    expect(r.alerts.some((a) => a.id === "staleReport")).toBe(true);
    expect(r.corporate.find((c) => c.key === "report")!.state).toBe("detected");
  });

  it("saham tidak likuid → peringatan likuiditas & skor pilar rendah", () => {
    const r = run({ vol: 200_000, s: { freeFloat: 6 } });
    expect(r.alerts.some((a) => a.id === "illiquid")).toBe(true);
    expect(r.pillars.find((p) => p.key === "liquidity")!.score!).toBeLessThanOrEqual(40);
  });

  it("data bertentangan antar sumber → Data Conflict", () => {
    const r = run({ s: { peRatio: 12 }, f: { yearly: [2024, 2025].map((y) => ({ year: y, revenue: 1e12, earnings: -1e10 })) } });
    expect(r.conflicts.length).toBeGreaterThan(0);
  });

  it("informasi yang belum ada sumbernya ditandai not_checked, bukan dianggap aman", () => {
    const r = run({});
    const audit = r.corporate.find((c) => c.key === "audit")!;
    expect(audit.state).toBe("not_checked");
    expect(audit.url).toContain("idx.co.id");
  });

  it("threshold DER per sektor: DER 150% wajar untuk properti, tidak untuk konsumer", () => {
    const der = (sector: string) => run({ s: { sector }, f: { der: 150 } }).pillars.find((p) => p.key === "financial")!.indicators.find((i) => i.key === "der")!.points!;
    expect(der("Properti & Real Estat")).toBeGreaterThan(der("Barang Konsumen Primer"));
    const bank = run({ s: { sector: "Keuangan", subSector: "Bank", industry: "Bank" } }).pillars.find((p) => p.key === "financial")!.indicators.find((i) => i.key === "der")!;
    expect(bank.status).toBe("NOT_APPLICABLE");
  });

  it("skenario penurunan posisi", () => {
    expect(drawdownScenarios(1_000_000).map((d) => d.loss)).toEqual([50_000, 100_000, 150_000, 200_000]);
  });
});
