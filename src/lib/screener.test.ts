import { describe, expect, it } from "vitest";
import { MOMENTUM_MIN_VALUE, SCREENERS, riskFlags } from "./screener";
import type { Stock } from "./types";

function stock(p: Partial<Stock> & { week?: number | null; month?: number | null } = {}): Stock {
  const { week = 2, month = 5, ...rest } = p;
  return {
    symbol: "TEST", name: "Test", sector: "-", subSector: "-", industry: "-",
    price: 1000, prevClose: 950, open: 950, high: 1000, low: 950,
    change: 5, changeValue: 50, volume: 1e7, value: 10e9, frequency: 1000,
    marketCap: 5e12, peRatio: 12, pbv: 1.5, roe: 15, beta: 1, freeFloat: 30,
    high52: 1200, low52: 800,
    returns: { week, month, threeMonth: null, sixMonth: null, year: null, ytd: null },
    lastDate: "2026-12-11",
    ...rest,
  } as Stock;
}

describe("riskFlags", () => {
  it("saham normal tidak diberi label", () => {
    expect(riskFlags(stock())).toEqual({ gorengan: [], fomo: [] });
  });

  it("menandai kapitalisasi kecil dan free float tipis sebagai gorengan", () => {
    expect(riskFlags(stock({ marketCap: 90e9 })).gorengan).toHaveLength(1);
    expect(riskFlags(stock({ freeFloat: 7.6 })).gorengan[0]).toContain("7,6%");
  });

  it("kenaikan ≥50% sebulan hanya gorengan bila laba tidak mendukung", () => {
    expect(riskFlags(stock({ month: 60, peRatio: 12 })).gorengan).toEqual([]);
    expect(riskFlags(stock({ month: 60, peRatio: -5 })).gorengan).toHaveLength(1);
    expect(riskFlags(stock({ month: 60, peRatio: 233 })).gorengan).toHaveLength(1);
  });

  it("menandai FOMO dari kenaikan harian, sepekan, atau sebulan", () => {
    expect(riskFlags(stock({ change: 34.8 })).fomo).toHaveLength(1);
    expect(riskFlags(stock({ week: 30, month: 70 })).fomo).toHaveLength(2);
    expect(riskFlags(stock({ change: 10, week: 13, month: 9 })).fomo).toEqual([]);
  });
});

describe("Top Momentum", () => {
  const run = SCREENERS.find((s) => s.key === "momentum")!.run;

  it("menolak saham di bawah batas nilai transaksi walau di atas median", () => {
    const thin = Array.from({ length: 9 }, (_, i) => stock({ symbol: `T${i}`, value: 1e8, change: 0 }));
    const rows = run([
      ...thin,
      stock({ symbol: "SEPI", value: MOMENTUM_MIN_VALUE - 1 }),
      stock({ symbol: "RAMAI", value: MOMENTUM_MIN_VALUE }),
    ]);
    expect(rows.map((s) => s.symbol)).toEqual(["RAMAI"]);
  });
});
