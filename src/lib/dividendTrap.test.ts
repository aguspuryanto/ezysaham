/** Unit test cek jebakan dividen. Semua fixture adalah DATA SINTETIS (TEST), bukan data pasar. */
import { describe, expect, it } from "vitest";
import type { Candle, Fundamentals, Stock } from "./types";
import { dividendTrap, estimateNextExDate, exDateHistory } from "./dividendTrap";

const NOW = new Date("2026-12-01T00:00:00Z");

const stock = (over: Partial<Stock> = {}): Stock =>
  ({
    symbol: "TEST",
    name: "PT Test Sintetis Tbk",
    sector: "Energi",
    subSector: "-",
    industry: "-",
    price: 1000,
    marketCap: 1000 * 1e9, // 1 miliar lembar
    returns: { week: 0, month: 0, threeMonth: 0, sixMonth: 0, year: 0, ytd: 0 },
    lastDate: "2026-11-30",
  }) as Stock;

const fund = (over: Partial<Fundamentals> = {}): Fundamentals => ({
  symbol: "TEST",
  dividendYield: null,
  payoutRatio: 50,
  dividendPerShare: null,
  dividendHistory: [
    { date: "2026-05-10", amount: 50 },
    { date: "2025-05-10", amount: 45 },
    { date: "2024-05-10", amount: 40 },
  ],
  der: 40,
  currentRatio: 2,
  netMargin: 15,
  revenueGrowth: 5,
  earningsGrowth: 5,
  operatingCashflow: 200e9,
  freeCashflow: 150e9, // 3× dividen setahun (50 × 1 M lembar = 50 M)
  trailingEps: 100,
  mostRecentQuarter: "2026-09-30",
  lastFiscalYearEnd: "2025-12-31",
  yearly: [
    { year: 2023, revenue: 1000e9, earnings: 80e9 },
    { year: 2024, revenue: 1050e9, earnings: 90e9 },
    { year: 2025, revenue: 1100e9, earnings: 100e9 },
  ],
  financialCurrency: "IDR",
  source: "test",
  fetchedAt: null,
  ...over,
});

/** Candle harian sintetis: harga datar 1000, turun `drop` di ex-date lalu pulih setelah `recover` hari. */
function candles(exDates: string[], drop = 50, recover = 5): Candle[] {
  const out: Candle[] = [];
  const start = Date.UTC(2024, 0, 1);
  let low = 0;
  for (let i = 0; i < 1060; i++) {
    const time = new Date(start + i * 86_400_000).toISOString().slice(0, 10);
    if (exDates.includes(time)) low = recover + 1;
    const close = low > 0 ? (low === 1 ? 1000 : 1000 - drop) : 1000;
    if (low > 0) low--;
    out.push({ time, open: close, high: close, low: close, close, volume: 1e6 });
  }
  return out;
}

describe("dividendTrap", () => {
  it("dividen sehat → risiko rendah", () => {
    const r = dividendTrap({ stock: stock(), fundamentals: fund(), candles: candles(["2026-05-10", "2025-05-10", "2024-05-10"]), now: NOW });
    expect(r.available).toBe(true);
    expect(r.risk).toBe("rendah");
    expect(r.health.yieldPct).toBeCloseTo(5);
    expect(r.fundamental.cashLabel).toBe("Dari kas bisnis");
    expect(r.exDates.events).toHaveLength(3);
  });

  it("DPR > 100%, laba turun beruntun, kas bebas kurang + utang → risiko tinggi", () => {
    const r = dividendTrap({
      stock: stock(),
      fundamentals: fund({
        payoutRatio: 140,
        der: 180,
        freeCashflow: 10e9,
        yearly: [
          { year: 2023, revenue: 1000e9, earnings: 120e9 },
          { year: 2024, revenue: 950e9, earnings: 80e9 },
          { year: 2025, revenue: 900e9, earnings: 40e9 },
        ],
      }),
      candles: [],
      now: NOW,
    });
    expect(r.risk).toBe("tinggi");
    expect(r.health.payoutLabel).toBe("Dipaksakan");
    expect(r.flags.some((f) => f.kind === "indikasi" && /utang/.test(f.text))).toBe(true);
    expect(r.strategy.approach).toMatch(/Jangan membeli/);
  });

  it("dividen dibayar saat rugi → fakta & risiko naik", () => {
    const r = dividendTrap({ stock: stock(), fundamentals: fund({ payoutRatio: null, trailingEps: -5 }), candles: [], now: NOW });
    expect(r.health.payoutLabel).toBe("Dibayar saat rugi");
    expect(r.risk).not.toBe("rendah");
  });

  it("DPR kosong dihitung dari DPS ÷ EPS", () => {
    const r = dividendTrap({ stock: stock(), fundamentals: fund({ payoutRatio: null }), candles: [], now: NOW });
    expect(r.health.payoutSource).toBe("dihitung");
    expect(r.health.payoutPct).toBeCloseTo(50);
  });

  it("laporan USD → perbandingan kas vs dividen dilewati, tidak dikarang", () => {
    const r = dividendTrap({ stock: stock(), fundamentals: fund({ financialCurrency: "USD", freeCashflow: 1 }), candles: [], now: NOW });
    expect(r.fundamental.cashLabel).toBe("Arus kas positif");
    expect(r.fundamental.cashText).toMatch(/USD/);
  });

  it("tanpa riwayat dividen → tidak tersedia", () => {
    const r = dividendTrap({ stock: stock(), fundamentals: fund({ dividendHistory: [] }), candles: [], now: NOW });
    expect(r.available).toBe(false);
  });

  it("lonjakan laba tanpa kenaikan pendapatan → hipotesis one-off", () => {
    const r = dividendTrap({
      stock: stock(),
      fundamentals: fund({
        yearly: [
          { year: 2023, revenue: 1000e9, earnings: 50e9 },
          { year: 2024, revenue: 1000e9, earnings: 50e9 },
          { year: 2025, revenue: 1020e9, earnings: 120e9 },
        ],
      }),
      candles: [],
      now: NOW,
    });
    expect(r.flags.some((f) => f.kind === "hipotesis" && /one-off/.test(f.text))).toBe(true);
  });
});

describe("exDateHistory", () => {
  it("mengukur penurunan & hari pulih", () => {
    const s = exDateHistory([{ date: "2025-05-10", amount: 50 }], candles(["2025-05-10"], 50, 5));
    expect(s.events[0].dropPct).toBeCloseTo(-5);
    expect(s.events[0].yieldPct).toBeCloseTo(5);
    expect(s.events[0].recoveryDays).toBe(5);
  });
  it("belum pulih → null", () => {
    const s = exDateHistory([{ date: "2025-05-10", amount: 50 }], candles(["2025-05-10"], 50, 5000));
    expect(s.events[0].recoveryDays).toBeNull();
    expect(s.tone).not.toBe("good");
  });
});

describe("estimateNextExDate", () => {
  it("menggeser pembagian 12 bulan terakhir setahun ke depan", () => {
    expect(estimateNextExDate([{ date: "2026-05-10", amount: 50 }], NOW)).toBe("2027-05-10");
    expect(estimateNextExDate([{ date: "2023-05-10", amount: 50 }], NOW)).toBeNull();
  });
});
