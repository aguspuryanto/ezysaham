import { describe, expect, it } from "vitest";
import { entrySignal } from "./entrySignal";
import {
  FUNDAMENTAL_DISCLAIMER,
  buildIndustryComparisons,
  describeValuationZone,
  prepareYearlyFinancials,
  summarizeFundamentalsPlainLanguage,
} from "./fundamentalInsights";
import type { Fundamentals, Stock } from "./types";
import type { PeerMultiples } from "./valuation";

function makeStock(over: Partial<Stock> = {}): Stock {
  return {
    symbol: "ASII",
    name: "Astra International Tbk",
    sector: "Perindustrian",
    subSector: "Perdagangan",
    industry: "Otomotif",
    price: 5000,
    prevClose: 4950,
    open: 4960,
    high: 5050,
    low: 4940,
    change: 1,
    changeValue: 50,
    volume: 10_000_000,
    value: 5e10,
    frequency: 3000,
    marketCap: 2e14,
    peRatio: 7.5,
    pbv: 1.0,
    roe: 16,
    beta: 0.9,
    freeFloat: 49,
    high52: 5600,
    low52: 4300,
    returns: { week: 1, month: 2, threeMonth: 5, sixMonth: 8, year: 10, ytd: 4 },
    lastDate: "2026-12-02",
    ...over,
  };
}

function makeFundamentals(over: Partial<Fundamentals> = {}): Fundamentals {
  return {
    symbol: "ASII",
    dividendYield: 6,
    payoutRatio: 45,
    dividendPerShare: 300,
    dividendHistory: [],
    der: 45,
    currentRatio: 1.8,
    netMargin: 11,
    revenueGrowth: 8,
    earningsGrowth: 12,
    yearly: [
      { year: 2022, revenue: 300e12, earnings: 28e12 },
      { year: 2023, revenue: 316e12, earnings: 33.8e12 },
      { year: 2024, revenue: 330e12, earnings: 35e12 },
      { year: 2025, revenue: 356.4e12, earnings: 39.2e12 },
    ],
    financialCurrency: "IDR",
    source: "test",
    fetchedAt: null,
    ...over,
  };
}

const PEERS: PeerMultiples = {
  group: "Otomotif",
  level: "industri",
  count: 12,
  per: 12,
  pbv: 1.6,
  roe: 11,
};

describe("prepareYearlyFinancials", () => {
  it("menghitung perubahan YoY dan ringkasan bahasa awam", () => {
    const rows = prepareYearlyFinancials(makeFundamentals().yearly);
    expect(rows).toHaveLength(4);
    expect(rows[3].year).toBe(2025);
    expect(rows[3].earningsYoY).toBeCloseTo(12, 1);
    expect(rows[3].earningsSummary).toBe("Laba naik 12% dari tahun lalu.");
    expect(rows[3].revenueSummary).toBe("Pendapatan naik 8% dari tahun lalu.");
  });

  it("menangani perubahan dari rugi ke untung tanpa angka persentase menyesatkan", () => {
    const rows = prepareYearlyFinancials([
      { year: 2024, revenue: 100e9, earnings: -10e9 },
      { year: 2025, revenue: 120e9, earnings: 15e9 },
    ]);
    expect(rows[1].earningsYoY).toBeNull();
    expect(rows[1].earningsSummary).toContain("berbalik positif");
  });
});

describe("buildIndustryComparisons", () => {
  it("memberi label jelas saat PBV/PER lebih murah & ROE lebih tinggi dari rata-rata industri", () => {
    const comp = buildIndustryComparisons({
      stock: makeStock({ pbv: 1.0, peRatio: 7.5, roe: 16 }),
      fundamentals: makeFundamentals({ der: 45 }),
      peers: PEERS,
    });
    expect(comp.find((c) => c.key === "pbv")?.statusLabel).toBe("Lebih murah dari rata-rata industri");
    expect(comp.find((c) => c.key === "per")?.statusLabel).toBe("Lebih murah dari rata-rata industri");
    expect(comp.find((c) => c.key === "roe")?.statusLabel).toBe("Lebih tinggi dari rata-rata industri");
    expect(comp.find((c) => c.key === "der")?.statusLabel).toBe("Utang lebih rendah dari batas aman");
  });

  it("menandai PBV/PER lebih mahal saat di atas median industri dan menjelaskan risiko rugi", () => {
    const mahal = buildIndustryComparisons({
      stock: makeStock({ pbv: 2.5, peRatio: 18 }),
      fundamentals: makeFundamentals(),
      peers: PEERS,
    });
    expect(mahal.find((c) => c.key === "pbv")?.statusLabel).toBe("Lebih mahal dari rata-rata industri");
    expect(mahal.find((c) => c.key === "per")?.statusLabel).toBe("Lebih mahal dari rata-rata industri");

    const rugi = buildIndustryComparisons({
      stock: makeStock({ peRatio: -5, pbv: -0.5 }),
      fundamentals: makeFundamentals(),
      peers: PEERS,
    });
    expect(rugi.find((c) => c.key === "per")?.statusLabel).toBe("Perusahaan merugi");
    expect(rugi.find((c) => c.key === "pbv")?.statusLabel).toBe("Ekuitas negatif");
  });
});

describe("summarizeFundamentalsPlainLanguage & describeValuationZone", () => {
  it("menyusun 5 poin ringkasan bahasa awam termasuk risiko value trap", () => {
    const s = makeStock();
    const f = makeFundamentals({ earningsGrowth: -15 });
    const signal = entrySignal(s, f, 7000, null);
    const points = summarizeFundamentalsPlainLanguage({
      stock: s,
      fundamentals: f,
      peers: PEERS,
      signal,
    });
    expect(points).toHaveLength(5);
    expect(points.map((p) => p.topic)).toEqual(["Profitabilitas", "Utang", "Pertumbuhan", "Valuasi", "Risiko"]);
    expect(points[4].text).toContain("value trap");
    expect(FUNDAMENTAL_DISCLAIMER).toContain("bukan satu-satunya dasar keputusan");
  });

  it("menjelaskan area diskon dan premium tanpa istilah undervalued/overvalued telanjang", () => {
    const disc = describeValuationZone({ price: 4000, fairMedian: 6000 });
    expect(disc.status).toBe("deep_discount");
    expect(disc.explanation).not.toMatch(/\b(undervalued|overvalued)\b/i);

    const prem = describeValuationZone({ price: 7500, fairMedian: 6000 });
    expect(prem.status).toBe("premium");
    expect(prem.explanation).toContain("lebih mahal");
    expect(prem.explanation).not.toMatch(/\b(undervalued|overvalued)\b/i);
  });
});
