/** Unit test laporan analisis saham (docs/ANALISA_SAHAM_AI.md). Fixture DATA SINTETIS (TEST). */
import { describe, expect, it } from "vitest";
import type { Candle } from "./types";
import { psychLevels, tickSize, weeklyCloses, weeklyTrend } from "./stockReport";

function daily(closes: number[]): Candle[] {
  const start = Date.UTC(2025, 0, 6); // Senin
  const out: Candle[] = [];
  let day = 0;
  for (const c of closes) {
    // lewati Sabtu/Minggu
    while ([0, 6].includes(new Date(start + day * 86_400_000).getUTCDay())) day++;
    out.push({ time: new Date(start + day * 86_400_000).toISOString().slice(0, 10), open: c, high: c, low: c, close: c, volume: 1e6 });
    day++;
  }
  return out;
}

describe("weekly", () => {
  it("mengambil penutupan hari bursa terakhir tiap minggu", () => {
    const w = weeklyCloses(daily([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]));
    expect(w).toEqual([5, 10]);
  });
  it("uptrend / downtrend / sideways", () => {
    const n = 200;
    expect(weeklyTrend(daily(Array.from({ length: n }, (_, i) => 1000 * 1.003 ** i))).label).toBe("Uptrend");
    expect(weeklyTrend(daily(Array.from({ length: n }, (_, i) => 1000 * 0.997 ** i))).label).toBe("Downtrend");
    expect(weeklyTrend(daily(Array.from({ length: n }, (_, i) => 1000 + (i % 10 < 5 ? 20 : -20)))).label).toBe("Sideways");
    expect(weeklyTrend(daily([1, 2, 3])).label).toBe("Data kurang");
  });
});

describe("psychLevels & tickSize", () => {
  it("angka bulat terdekat", () => {
    expect(psychLevels(3160)).toEqual({ below: 3000, above: 3500 });
    expect(psychLevels(24950)).toEqual({ below: 20000, above: 25000 });
    expect(psychLevels(1665)).toEqual({ below: 1500, above: 2000 });
    expect(psychLevels(3000)).toEqual({ below: 2500, above: 3500 });
  });
  it("fraksi harga BEI", () => {
    expect(tickSize(150)).toBe(1);
    expect(tickSize(300)).toBe(2);
    expect(tickSize(1500)).toBe(5);
    expect(tickSize(3000)).toBe(10);
    expect(tickSize(9000)).toBe(25);
  });
});
