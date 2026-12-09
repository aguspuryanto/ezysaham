import { describe, expect, it } from "vitest";
import type { Stock } from "./types";
import { dailyVwap, liquidLowPrice, scalpingScreen } from "./scalpingScreen";

const M = 1_000_000_000;

function stock(symbol: string, o: { price: number; change: number; value: number; vwap: number }): Stock {
  return { symbol, name: symbol, price: o.price, change: o.change, value: o.value, volume: o.value / o.vwap, lastDate: "2026-12-08" } as Stock;
}

describe("scalpingScreen", () => {
  const stocks = [
    stock("AAAA", { price: 1000, change: 5, value: 60 * M, vwap: 980 }), // lolos, sangat likuid
    stock("BBBB", { price: 500, change: 3, value: 12 * M, vwap: 490 }), // lolos
    stock("CCCC", { price: 1000, change: 5, value: 5 * M, vwap: 950 }), // value kurang
    stock("DDDD", { price: 1000, change: 12, value: 30 * M, vwap: 950 }), // naik terlalu tinggi
    stock("EEEE", { price: 1000, change: 4, value: 30 * M, vwap: 1020 }), // di bawah VWAP
    stock("FFFF", { price: 1000, change: 18, value: 30 * M, vwap: 950 }), // > 15%: overextended
    stock("GGGG", { price: 1000, change: 1, value: 30 * M, vwap: 950 }), // naik < 2%
  ];

  it("menyaring bertahap: value → kenaikan → di atas VWAP, urut nilai transaksi", () => {
    const r = scalpingScreen(stocks);
    expect(r.candidates.map((c) => c.symbol)).toEqual(["AAAA", "BBBB"]);
    expect(r.passed).toEqual({ value: 6, change: 3, vwap: 2 });
    expect(r.overextended).toBe(1);
    expect(r.asOf).toBe("2026-12-08");
  });

  it("menghitung VWAP, jarak ke VWAP, likuiditas, dan ukuran tick", () => {
    const [a, b] = scalpingScreen(stocks).candidates;
    expect(a.vwap).toBeCloseTo(980);
    expect(a.aboveVwapPct).toBeCloseTo((1000 / 980 - 1) * 100);
    expect(a.veryLiquid).toBe(true);
    expect(b.veryLiquid).toBe(false);
    expect(a.tick).toBe(5);
    expect(a.tickPct).toBeCloseTo(0.5);
    expect(b.tick).toBe(5);
    expect(b.tickPct).toBeCloseTo(1);
  });

  it("VWAP tidak dihitung bila volume atau nilai nol", () => {
    expect(dailyVwap({ value: 0, volume: 100 })).toBeNull();
    expect(dailyVwap({ value: 100, volume: 0 })).toBeNull();
  });
});

describe("liquidLowPrice", () => {
  const mk = (symbol: string, price: number, value: number, frequency: number, lastDate = "2026-12-08") =>
    ({ symbol, name: symbol, price, change: 1, value, frequency, volume: value / price, lastDate }) as Stock;

  it("harga < 500, nilai & frekuensi cukup, tanggal penutupan terbaru; urut nilai transaksi", () => {
    const r = liquidLowPrice([
      mk("AAAA", 150, 20 * M, 5000),
      mk("BBBB", 480, 40 * M, 9000),
      mk("CCCC", 500, 90 * M, 9000), // harga tidak di bawah 500
      mk("DDDD", 200, 5 * M, 9000), // nilai kurang
      mk("EEEE", 200, 30 * M, 500), // frekuensi kurang
      mk("FFFF", 200, 30 * M, 9000, "2026-11-01"), // data usang / suspensi
    ]);
    expect(r.items.map((x) => x.symbol)).toEqual(["BBBB", "AAAA"]);
    expect(r.total).toBe(2);
    expect(r.items[1].tick).toBe(1);
    expect(r.items[0].tick).toBe(2);
    expect(r.items[1].tickPct).toBeCloseTo(100 / 150);
  });
});
