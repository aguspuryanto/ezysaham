/**
 * Unit test Stock Analysis Engine. Semua fixture di file ini adalah DATA SINTETIS (TEST), bukan data pasar.
 */
import { describe, expect, it } from "vitest";
import type { Candle, Fundamentals, Stock } from "../types";
import { analyzeStock, fundamentalEngine, momentumEngine, momentumSnapshot } from "./index";
import { aggregate, item } from "./score";
import { dividendYears } from "./fundamental";

const NOW = new Date("2026-12-01T00:00:00Z");

function day(i: number) {
  return new Date(Date.UTC(2025, 0, 1) + i * 86_400_000).toISOString().slice(0, 10);
}

function candles(closes: number[], volume: number | ((i: number) => number) = 10_000_000): Candle[] {
  return closes.map((c, i) => ({
    time: day(i),
    open: i ? closes[i - 1] : c,
    high: Math.max(c, i ? closes[i - 1] : c) * 1.01,
    low: Math.min(c, i ? closes[i - 1] : c) * 0.99,
    close: c,
    volume: typeof volume === "function" ? volume(i) : volume,
  }));
}

const up = (n: number, start = 1000, step = 0.004) => Array.from({ length: n }, (_, i) => start * (1 + step) ** i);
const down = (n: number, start = 1000, step = 0.004) => Array.from({ length: n }, (_, i) => start * (1 - step) ** i);

function stock(over: Partial<Stock> = {}): Stock {
  return {
    symbol: "TEST",
    name: "PT Test Sintetis Tbk",
    sector: "Barang Konsumen Primer",
    subSector: "-",
    industry: "-",
    price: 1000,
    prevClose: 1000,
    open: 1000,
    high: 1000,
    low: 1000,
    change: 0,
    changeValue: 0,
    volume: 1_000_000,
    value: 1e10,
    frequency: 1000,
    marketCap: 1e13,
    peRatio: 9,
    pbv: 0.9,
    roe: 20,
    beta: 1,
    freeFloat: 40,
    high52: 1100,
    low52: 800,
    returns: { week: 0, month: 0, threeMonth: 0, sixMonth: 0, year: 0, ytd: 0 },
    lastDate: null,
    ...over,
  };
}

function fund(over: Partial<Fundamentals> = {}): Fundamentals {
  return {
    symbol: "TEST",
    dividendYield: 4,
    payoutRatio: 50,
    dividendPerShare: 40,
    dividendHistory: [2022, 2023, 2024, 2025, 2026].map((y) => ({ date: `${y}-05-10`, amount: 40 })),
    der: 30,
    currentRatio: 2,
    netMargin: 18,
    revenueGrowth: 12,
    earningsGrowth: 20,
    operatingCashflow: 1e12,
    freeCashflow: 5e11,
    returnOnAssets: 10,
    mostRecentQuarter: "2026-09-30",
    source: "yahoo",
    fetchedAt: NOW.toISOString(),
    ...over,
  };
}

describe("score helpers", () => {
  it("menormalisasi skor terhadap bobot tersedia dan mengabaikan N/A", () => {
    const r = aggregate([item("a", "A", 10, 1, "", "", ""), item("b", "B", 10, null, "", "", "")]);
    expect(r.score).toBe(100);
    expect(r.coverage).toBe(50);
  });
  it("NOT_APPLICABLE tidak mengurangi cakupan", () => {
    const r = aggregate([item("a", "A", 10, 0.5, "", "", ""), item("b", "B", 10, 1, "", "", "", { status: "NOT_APPLICABLE" })]);
    expect(r.score).toBe(50);
    expect(r.coverage).toBe(100);
  });
});

describe("fundamentalEngine", () => {
  it("fundamental kuat → skor tinggi, cakupan penuh", () => {
    const r = fundamentalEngine(stock(), fund(), NOW);
    expect(r.score).toBeGreaterThanOrEqual(90);
    expect(r.coverage).toBe(100);
  });
  it("tanpa data Yahoo: hanya rasio Pasardana, sisanya N/A (bukan nol)", () => {
    const r = fundamentalEngine(stock(), null, NOW);
    expect(r.items.find((i) => i.key === "roa")!.status).toBe("N/A");
    expect(r.items.find((i) => i.key === "roa")!.value).toBe("N/A");
    expect(r.coverage).toBeLessThan(50);
    expect(r.label).toMatch(/data terbatas/);
  });
  it("bank: DER, current ratio & arus kas tidak dipakai", () => {
    const r = fundamentalEngine(stock({ sector: "Keuangan" }), fund({ der: 600, currentRatio: null }), NOW);
    for (const k of ["der", "currentRatio", "cashflow"]) expect(r.items.find((i) => i.key === k)!.status).toBe("NOT_APPLICABLE");
    expect(r.isFinancial).toBe(true);
  });
  it("tidak terpengaruh pergerakan harga (return)", () => {
    const a = fundamentalEngine(stock(), fund(), NOW);
    const b = fundamentalEngine(stock({ returns: { week: 30, month: 80, threeMonth: 120, sixMonth: 200, year: 300, ytd: 250 } }), fund(), NOW);
    expect(b.score).toBe(a.score);
  });
  it("rugi & arus kas negatif → skor lemah", () => {
    const r = fundamentalEngine(stock({ peRatio: -5, roe: -10, pbv: 3 }), fund({ earningsGrowth: -40, revenueGrowth: -10, netMargin: -5, operatingCashflow: -1, freeCashflow: -1, returnOnAssets: -3 }), NOW);
    expect(r.score!).toBeLessThan(35);
    expect(r.tone).toBe("bad");
  });
  it("menandai laporan usang", () => {
    const r = fundamentalEngine(stock(), fund({ mostRecentQuarter: "2025-12-31" }), NOW);
    expect(r.reportAgeDays!).toBeGreaterThan(200);
    expect(r.notes.some((n) => /berumur/.test(n.text))).toBe(true);
  });
  it("dividendYears menghitung tahun unik dalam 5 tahun", () => {
    expect(dividendYears([{ date: "2026-01-01", amount: 1 }, { date: "2026-06-01", amount: 1 }, { date: "2019-01-01", amount: 1 }], NOW)).toBe(1);
  });
});

describe("momentumEngine", () => {
  it("data < 30 bar → skor null", () => {
    const r = momentumEngine(candles(up(20)));
    expect(r.score).toBeNull();
    expect(r.items.every((i) => i.status === "N/A")).toBe(true);
  });
  it("tren naik panjang → skor kuat, EMA tersusun naik", () => {
    const r = momentumEngine(candles(up(260)));
    expect(r.score!).toBeGreaterThanOrEqual(60);
    expect(r.snapshot.ema8!).toBeGreaterThan(r.snapshot.ema18!);
    expect(r.snapshot.ema18!).toBeGreaterThan(r.snapshot.ema200!);
  });
  it("tren turun → skor lemah", () => {
    const r = momentumEngine(candles(down(260)));
    expect(r.score!).toBeLessThan(40);
  });
  it("EMA 200 N/A bila bar < 200", () => {
    const r = momentumEngine(candles(up(120)));
    expect(r.snapshot.ema200).toBeNull();
    expect(r.items.find((i) => i.key === "pxEma200")!.status).toBe("N/A");
  });
  it("breakout terkonfirmasi butuh volume ≥ 1,5× dan close di area atas", () => {
    const closes = [...Array(60).fill(1000), 1080];
    const c = candles(closes, (i) => (i === 60 ? 30_000_000 : 10_000_000));
    c[60] = { ...c[60], high: 1082, low: 1000 };
    expect(momentumSnapshot(c).breakout).toBe("confirmed");
    const weak = candles(closes);
    weak[60] = { ...weak[60], high: 1082, low: 1000 };
    expect(momentumSnapshot(weak).breakout).toBe("unconfirmed");
  });
  it("volume tinggi dicatat sebagai fakta, bukan akumulasi", () => {
    const closes = [...Array(60).fill(1000), 1010];
    const r = momentumEngine(candles(closes, (i) => (i === 60 ? 40_000_000 : 10_000_000)));
    const note = r.notes.find((n) => /Volume/.test(n.text))!;
    expect(note.kind).toBe("fakta");
    expect(note.text).toMatch(/bukan bukti akumulasi/);
  });
  it("mengabaikan candle setelah asOf (intraday berjalan)", () => {
    const c = candles(up(100));
    const r = momentumEngine(c, { asOf: c[89].time });
    expect(r.snapshot.asOf).toBe(c[89].time);
  });
});

describe("analyzeStock verdict", () => {
  it("fundamental kuat + tren naik → Quality Uptrend", () => {
    const a = analyzeStock({ stock: stock({ high52: 3000 }), fundamentals: fund(), candles: candles(up(260, 1000, 0.002)), now: new Date(`${day(262)}T00:00:00Z`) });
    expect(a.verdict.verdict).toBe("Quality Uptrend");
    expect(a.verdict.bullish.every((s) => s.kind === "hipotesis")).toBe(true);
  });
  it("fundamental kuat + tren turun → Quality Stock, Wait", () => {
    const a = analyzeStock({ stock: stock(), fundamentals: fund(), candles: candles(down(260, 1000, 0.002)), now: new Date(`${day(262)}T00:00:00Z`) });
    expect(a.verdict.verdict).toBe("Quality Stock, Wait");
  });
  it("fundamental lemah + momentum kuat → Speculative Momentum", () => {
    const a = analyzeStock({
      stock: stock({ peRatio: 30, roe: 6, pbv: 3 }),
      fundamentals: fund({ earningsGrowth: -5, revenueGrowth: 1, netMargin: 4, returnOnAssets: 2.5, der: 120, payoutRatio: null, dividendHistory: [] }),
      candles: candles(up(260, 1000, 0.002)),
      now: new Date(`${day(262)}T00:00:00Z`),
    });
    expect(a.fundamental.score!).toBeLessThan(60);
    expect(a.verdict.verdict).toBe("Speculative Momentum");
  });
  it("likuiditas sangat tipis → Avoid / High Risk", () => {
    const a = analyzeStock({ stock: stock(), fundamentals: fund(), candles: candles(up(260, 100, 0.002), 1000), now: new Date(`${day(262)}T00:00:00Z`) });
    expect(a.verdict.verdict).toBe("Avoid / High Risk");
  });
  it("menyertakan timestamp dan sumber data", () => {
    const c = candles(up(100));
    const a = analyzeStock({ stock: stock({ lastDate: c[99].time }), fundamentals: fund(), candles: c, now: NOW });
    expect(a.meta.priceAsOf).toBe(c[99].time);
    expect(a.meta.reportDate).toBe("2026-09-30");
    expect(a.meta.sources.length).toBeGreaterThan(0);
  });
});
