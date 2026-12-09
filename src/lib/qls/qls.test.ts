/**
 * Unit test QLS. Semua fixture di file ini adalah DATA SINTETIS (TEST), bukan data pasar.
 */
import { describe, expect, it } from "vitest";
import type { Candle, Fundamentals, Stock } from "../types";
import { atr, lastEma, median, pivots, roundTick, tradedValues } from "./technical";
import { qualityCategory, qualityFilter } from "./quality";
import { liquidityFilter } from "./liquidity";
import { antiFomo, fomoLayerScore, fomoRiskScore, fomoStatus } from "./antiFomo";
import { entryFinder, stopLoss, targets } from "./entry";
import { analyzeQls, qlsCategory } from "./index";
import type { TechnicalSnapshot } from "./types";
import { averageDown, positionSize, splitStages } from "./sizing";

// ── Fixture TEST ──────────────────────────────────────────────────────────
const NOW = new Date("2026-11-30T00:00:00Z");

function day(i: number) {
  return new Date(Date.UTC(2025, 0, 1) + i * 86_400_000).toISOString().slice(0, 10);
}

/** Candle TEST dari deret harga penutupan; range high-low ±1%. */
function candles(closes: number[], volume: number | ((i: number) => number) = 1_000_000): Candle[] {
  return closes.map((c, i) => ({
    time: day(i),
    open: i ? closes[i - 1] : c,
    high: Math.max(c, i ? closes[i - 1] : c) * 1.01,
    low: Math.min(c, i ? closes[i - 1] : c) * 0.99,
    close: c,
    volume: typeof volume === "function" ? volume(i) : volume,
  }));
}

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
    peRatio: 12,
    pbv: 1.5,
    roe: 18,
    beta: 1,
    freeFloat: 40,
    high52: 1100,
    low52: 800,
    returns: { week: 0, month: 0, threeMonth: 0, sixMonth: 0, year: 0, ytd: 0 },
    lastDate: "2026-11-27",
    ...over,
  };
}

function fundamentals(over: Partial<Fundamentals> = {}): Fundamentals {
  return {
    symbol: "TEST",
    dividendYield: 3,
    payoutRatio: 40,
    dividendPerShare: 30,
    dividendHistory: [],
    der: 50,
    currentRatio: 2,
    netMargin: 15,
    revenueGrowth: 8,
    earningsGrowth: 10,
    operatingCashflow: 5e11,
    trailingEps: 85,
    mostRecentQuarter: "2026-09-30",
    lastFiscalYearEnd: "2025-12-31",
    heldInsiders: 55,
    yearly: [
      { year: 2022, revenue: 1000, earnings: 100 },
      { year: 2023, revenue: 1100, earnings: 115 },
      { year: 2024, revenue: 1200, earnings: 130 },
      { year: 2025, revenue: 1300, earnings: 145 },
    ],
    source: "test",
    fetchedAt: null,
    ...over,
  };
}

const flat = (n: number, price = 1000) => Array.from({ length: n }, () => price);
/** Tren naik pelan: +0,2% per hari. */
const gentleUp = (n: number, start = 800) => Array.from({ length: n }, (_, i) => Math.round(start * 1.002 ** i));

// ── Rumus teknikal ────────────────────────────────────────────────────────
describe("technical", () => {
  it("EMA deret konstan = konstanta; null bila data kurang", () => {
    expect(lastEma(flat(50), 20)).toBeCloseTo(1000);
    expect(lastEma(flat(10), 20)).toBeNull();
  });

  it("ATR candle dengan rentang tetap = rentang tersebut", () => {
    const cs: Candle[] = Array.from({ length: 30 }, (_, i) => ({ time: day(i), open: 100, high: 105, low: 95, close: 100, volume: 1 }));
    expect(atr(cs, 14)).toBeCloseTo(10);
    expect(atr(cs.slice(0, 10), 14)).toBeNull();
  });

  it("ADV20 menghitung hari tanpa transaksi sebagai 0; median tahan outlier", () => {
    const cs = candles(flat(20, 100), (i) => (i % 2 ? 0 : 1000));
    const v = tradedValues(cs, 20);
    expect(v.filter((x) => x === 0)).toHaveLength(10);
    expect(v.reduce((a, b) => a + b, 0) / 20).toBe(50_000);
    expect(median([1, 2, 3, 1000])).toBe(2.5);
  });

  it("pivot high/low terdeteksi tanpa look-ahead", () => {
    const closes = [10, 11, 12, 15, 12, 11, 10, 9, 6, 9, 10, 11, 12];
    const { highs, lows } = pivots(candles(closes), 3, 120);
    expect(highs.map((p) => p.index)).toContain(3);
    expect(lows.map((p) => p.index)).toContain(8);
    // Bar 3 terakhir belum punya 3 bar sesudahnya → tidak boleh dinilai
    expect(highs.every((p) => p.index <= closes.length - 4)).toBe(true);
  });

  it("pembulatan fraksi harga BEI", () => {
    expect(roundTick(199.6)).toBe(200);
    expect(roundTick(3456, "down")).toBe(3450);
    expect(roundTick(3451, "up")).toBe(3460);
    expect(roundTick(6012, "nearest")).toBe(6000);
  });
});

// ── Layer 1: Quality ──────────────────────────────────────────────────────
describe("Quality Filter", () => {
  it("fundamental sehat → skor tinggi, status OK", () => {
    const q = qualityFilter(stock(), fundamentals(), NOW);
    expect(q.status).toBe("OK");
    expect(q.score).toBeGreaterThanOrEqual(80);
    expect(q.category).toBe("Excellent Quality");
  });

  it("data kosong tidak dihitung sebagai nol (skor dinormalisasi)", () => {
    const q = qualityFilter(stock(), fundamentals({ operatingCashflow: null, trailingEps: null }), NOW);
    const ocf = q.indicators.find((i) => i.key === "ocf")!;
    expect(ocf.status).toBe("N/A");
    expect(ocf.points).toBeNull();
    expect(q.score).toBeGreaterThanOrEqual(80);
  });

  it("opini audit selalu N/A (tidak tersedia di sumber)", () => {
    const q = qualityFilter(stock(), fundamentals(), NOW);
    expect(q.indicators.find((i) => i.key === "audit")!.status).toBe("N/A");
  });

  it("ekuitas negatif → GATE FAIL", () => {
    const q = qualityFilter(stock({ pbv: -0.5 }), fundamentals(), NOW);
    expect(q.status).toBe("GATE FAIL");
  });

  it("laporan usang atau tidak ada → UNVERIFIED", () => {
    expect(qualityFilter(stock(), fundamentals({ mostRecentQuarter: "2025-09-30" }), NOW).status).toBe("UNVERIFIED");
    expect(qualityFilter(stock(), null, NOW).status).toBe("UNVERIFIED");
  });

  it("bank: OCF & DER tidak relevan, bukan penalti", () => {
    const q = qualityFilter(stock({ sector: "Keuangan", industry: "Bank" }), fundamentals({ der: 600, operatingCashflow: -1 }), NOW);
    expect(q.indicators.find((i) => i.key === "der")!.status).toBe("NOT_APPLICABLE");
    expect(q.indicators.find((i) => i.key === "ocf")!.status).toBe("NOT_APPLICABLE");
    expect(q.gates.some((g) => /Arus kas/.test(g))).toBe(false);
  });

  it("OCF negatif nonkeuangan → penalti & dicatat", () => {
    const q = qualityFilter(stock(), fundamentals({ operatingCashflow: -1e9 }), NOW);
    expect(q.indicators.find((i) => i.key === "ocf")!.points).toBe(0);
    expect(q.gates.some((g) => /Arus kas operasi negatif/.test(g))).toBe(true);
  });

  it("kategori sesuai ambang", () => {
    expect(qualityCategory(80)).toBe("Excellent Quality");
    expect(qualityCategory(65)).toBe("Good Quality");
    expect(qualityCategory(50)).toBe("Moderate Quality");
    expect(qualityCategory(49)).toBe("Poor Quality");
  });
});

// ── Layer 2: Liquidity & Integrity ────────────────────────────────────────
describe("Liquidity & Integrity Filter", () => {
  // 1000 × 15 jt lembar = Rp15 M per hari
  const liquid = candles(flat(60), 15_000_000);

  it("ADV & median tinggi, free float cukup → PASS", () => {
    const l = liquidityFilter(stock(), liquid, fundamentals());
    expect(l.status).toBe("PASS");
    expect(l.adv20).toBe(15e9);
  });

  it("spread tidak dikarang: N/A dan tidak dihitung", () => {
    const sp = liquidityFilter(stock(), liquid, fundamentals()).indicators.find((i) => i.key === "spread")!;
    expect(sp.status).toBe("N/A");
    expect(sp.points).toBeNull();
  });

  it("ADV20 < Rp10 M → REJECT", () => {
    const l = liquidityFilter(stock(), candles(flat(60), 2_000_000), fundamentals());
    expect(l.status).toBe("REJECT");
  });

  it("free float tidak tersedia → tidak boleh PASS", () => {
    const l = liquidityFilter(stock({ freeFloat: null }), liquid, fundamentals());
    expect(l.status).toBe("REVIEW");
    expect(l.indicators.find((i) => i.key === "freeFloat")!.status).toBe("UNVERIFIED");
  });

  it("indikasi suspensi aktif → REJECT", () => {
    const halted = candles(flat(60), (i) => (i < 50 ? 15_000_000 : 0));
    const l = liquidityFilter(stock({ volume: 0, frequency: 0 }), halted, fundamentals());
    expect(l.status).toBe("REJECT");
  });

  it("saham HSC → REJECT (konsentrasi ekstrem resmi BEI)", () => {
    const l = liquidityFilter(stock({ symbol: "ARTA" }), liquid, fundamentals());
    expect(l.status).toBe("REJECT");
  });

  it("lonjakan volume berulang → REVIEW", () => {
    const spiky = candles(flat(60), (i) => (i === 50 || i === 55 ? 80_000_000 : 15_000_000));
    expect(liquidityFilter(stock(), spiky, fundamentals()).status).toBe("REVIEW");
  });
});

// ── Layer 3: Anti-FOMO ────────────────────────────────────────────────────
const snap = (over: Partial<TechnicalSnapshot>): TechnicalSnapshot => ({
  close: 1000, ema20: 980, ema50: 950, ema200: 900, rsi14: 58, rvol: 1.2, atr14: 20,
  distEma20: 2, distEma50: 5, change5d: 2, change20d: 5, support: 950, resistance: 1100, ...over,
});

describe("Anti-FOMO Engine", () => {
  it("status sesuai urutan risiko", () => {
    expect(fomoStatus(snap({}))).toBe("HEALTHY TREND");
    expect(fomoStatus(snap({ rsi14: 67 }))).toBe("WAIT PULLBACK");
    expect(fomoStatus(snap({ rsi14: 74 }))).toBe("EXTENDED");
    expect(fomoStatus(snap({ distEma20: 7 }))).toBe("EXTENDED");
    expect(fomoStatus(snap({ distEma20: 12 }))).toBe("HIGH FOMO RISK");
    expect(fomoStatus(snap({ close: 940, ema50: 950 }))).toBe("TREND WEAKENING");
  });

  it("FOMO risk score aditif & dibatasi 100", () => {
    expect(fomoRiskScore(snap({}))).toBe(0);
    expect(fomoRiskScore(snap({ distEma20: 12, rsi14: 85, rvol: 4, change5d: 20, change20d: 40 }))).toBe(100);
    expect(fomoRiskScore(snap({ distEma20: 6, rsi14: 72 }))).toBe(50);
  });

  it("skor lapisan dibatasi tren: tren melemah tidak dianggap waktu masuk ideal", () => {
    expect(fomoLayerScore("HEALTHY TREND", 0)).toBe(100);
    expect(fomoLayerScore("TREND WEAKENING", 0)).toBe(40);
    expect(fomoLayerScore("WAIT PULLBACK", 10)).toBe(80);
    expect(fomoLayerScore("EXTENDED", 50)).toBe(50);
    expect(fomoLayerScore("DATA TIDAK LENGKAP", null)).toBeNull();
  });

  it("kenaikan parabolik → HIGH FOMO RISK", () => {
    const closes = [...flat(80), ...Array.from({ length: 10 }, (_, i) => Math.round(1000 * 1.04 ** (i + 1)))];
    expect(antiFomo(candles(closes)).status).toBe("HIGH FOMO RISK");
  });

  it("riwayat < 60 hari → DATA TIDAK LENGKAP, tanpa snapshot", () => {
    const r = antiFomo(candles(flat(30)));
    expect(r.status).toBe("DATA TIDAK LENGKAP");
    expect(r.tech).toBeNull();
  });
});

// ── Layer 4: Entry Finder ─────────────────────────────────────────────────
describe("Entry Finder", () => {
  it("TP = entry + 1,5/2/3 × risk", () => {
    const t = targets(1000, 950);
    expect(t).toEqual({ risk: 50, tp1: 1075, tp2: 1100, tp3: 1150 });
  });

  it("stop loss = min(support − 0,25 ATR, entry − 1,5 ATR), dibulatkan ke bawah", () => {
    expect(stopLoss(1000, 980, 20)).toBe(970); // entry − 1,5×20 = 970 < 980 − 5
    expect(stopLoss(1000, 950, 20)).toBe(945); // 950 − 5 = 945 < 970
  });

  it("tidak membuat entry bila liquidity bukan PASS", () => {
    const cs = candles(gentleUp(250), 15_000_000);
    const q = qualityFilter(stock(), fundamentals(), NOW);
    const l = liquidityFilter(stock(), candles(flat(60), 2_000_000), fundamentals());
    const e = entryFinder(cs, q, l, antiFomo(cs));
    expect(e.eligible).toBe(false);
    expect(e.plan).toBeNull();
    expect(e.blockers.some((b) => /Liquidity/.test(b))).toBe(true);
  });

  it("data teknikal tidak lengkap → tidak ada entry price", () => {
    const cs = candles(flat(30), 15_000_000);
    const e = entryFinder(cs, qualityFilter(stock(), fundamentals(), NOW), liquidityFilter(stock(), cs, fundamentals()), antiFomo(cs));
    expect(e.plan).toBeNull();
    expect(e.score).toBeNull();
  });
});

// ── QLS & hard gate ───────────────────────────────────────────────────────
describe("QLS", () => {
  it("kategori sesuai ambang", () => {
    expect(qlsCategory(85)).toBe("Premium Candidate");
    expect(qlsCategory(75)).toBe("Quality Candidate");
    expect(qlsCategory(65)).toBe("Watchlist");
    expect(qlsCategory(64)).toBe("Not Qualified");
  });

  it("Liquidity REJECT mengalahkan skor: tidak pernah KANDIDAT ENTRY", () => {
    const r = analyzeQls(stock(), fundamentals(), candles(gentleUp(250), 1_000), { now: NOW });
    expect(r.liquidity.status).toBe("REJECT");
    expect(r.verdict).toBe("TIDAK LOLOS");
    expect(r.entry.plan).toBeNull();
  });

  it("HIGH FOMO RISK → maksimal TUNGGU", () => {
    const closes = [...gentleUp(240), ...Array.from({ length: 10 }, (_, i) => Math.round(gentleUp(240).at(-1)! * 1.04 ** (i + 1)))];
    const r = analyzeQls(stock(), fundamentals(), candles(closes, 20_000_000), { now: NOW });
    expect(r.fomo.status).toBe("HIGH FOMO RISK");
    expect(r.verdict).toBe("TUNGGU");
    expect(r.entry.plan).toBeNull();
  });

  it("fundamental tidak lengkap → partialData", () => {
    const r = analyzeQls(stock(), null, candles(gentleUp(250), 20_000_000), { now: NOW });
    expect(r.partialData).toBe(true);
  });

  it("asOf membuang candle setelah tanggal EOD (tanpa look-ahead)", () => {
    const cs = candles(gentleUp(250), 20_000_000);
    const cut = cs[199].time;
    const r = analyzeQls(stock(), fundamentals(), cs, { asOf: cut, now: NOW });
    expect(r.asOf).toBe(cut);
    expect(analyzeQls(stock(), fundamentals(), cs.slice(0, 200), { now: NOW }).qls).toBe(r.qls);
  });
});

// ── Position sizing ───────────────────────────────────────────────────────
describe("Position sizing", () => {
  it("contoh dokumen: modal Rp1 jt, risiko 2%, entry 500, SL 470 → 6 lot", () => {
    expect(positionSize(1_000_000, 2, 500, 470)).toEqual({ riskBudget: 20_000, lots: 6, cappedByCapital: false, value: 300_000, loss: 18_000 });
  });

  it("dibatasi modal bila stop sangat sempit", () => {
    const r = positionSize(1_000_000, 2, 500, 499)!;
    expect(r.lots).toBe(20); // modal hanya cukup 20 lot
    expect(r.cappedByCapital).toBe(true);
  });

  it("stop ≥ entry atau modal 0 → null", () => {
    expect(positionSize(1_000_000, 2, 500, 500)).toBeNull();
    expect(positionSize(0, 2, 500, 470)).toBeNull();
  });
});

describe("Average down", () => {
  it("contoh PSAB: 26 lot avg 406 + 10 lot di 396 → avg 403,22; naik ke 432 vs turun ke 360", () => {
    const r = averageDown({ heldLots: 26, heldAvg: 406, addLots: 10, addPrice: 396, upPrice: 432, downPrice: 360 })!;
    expect(r.totalLots).toBe(36);
    expect(r.totalCost).toBe(1_451_600);
    expect(r.newAvg).toBeCloseTo(403.22, 2);
    expect(r.up.with).toBe(103_600);
    expect(r.down.with).toBe(-155_600);
    expect(r.down.without).toBe(-119_600);
    expect(r.extraLoss).toBe(-36_000);
  });

  it("fee beli menaikkan avg baru", () => {
    const r = averageDown({ heldLots: 26, heldAvg: 406, addLots: 10, addPrice: 396, upPrice: 432, downPrice: 360, buyFee: 0.0015, sellFee: 0.0025 })!;
    expect(r.newAvg).toBeGreaterThan(403.22);
    expect(r.breakEven).toBeGreaterThan(r.newAvg);
  });

  it("splitStages membagi lot rata, sisa ke tahap awal", () => {
    expect(splitStages(10)).toEqual([4, 3, 3]);
    expect(splitStages(2)).toEqual([1, 1, 0]);
    expect(splitStages(0)).toEqual([0, 0, 0]);
  });
});
