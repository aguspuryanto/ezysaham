import { describe, expect, it } from "vitest";
import { analyzeSwing, idxTick, swingMarket, swingPosition, swingUniverse } from "./swingScreen";
import type { Candle, Stock } from "./types";

function stock(p: Partial<Stock> = {}): Stock {
  return {
    symbol: "TEST", name: "Test", sector: "Keuangan", subSector: "-", industry: "-",
    price: 1000, prevClose: 990, open: 990, high: 1005, low: 985,
    change: 1, changeValue: 10, volume: 1e7, value: 10e9, frequency: 1000,
    marketCap: 5e12, peRatio: 12, pbv: 1.5, roe: 15, beta: 1, freeFloat: 30,
    high52: 1300, low52: 800,
    returns: { week: 2, month: 5, threeMonth: null, sixMonth: null, year: null, ytd: null },
    lastDate: "2026-12-11",
    ...p,
  } as Stock;
}

/**
 * Tren naik pelan dengan ayunan harian ±3%, lalu satu puncak lama (resistance) jauh di atas harga.
 * n bar, harga akhir ≈ end.
 */
function uptrend(n = 120, end = 1000, peak = 1200): Candle[] {
  const start = end * 0.8;
  return Array.from({ length: n }, (_, i) => {
    // Naik-turun ±1,5% di sekitar garis tren agar RSI realistis (bukan 100)
    const close = (start + ((end - start) * i) / (n - 1)) * (i === n - 1 ? 1 : 1 + (i % 2 ? 0.015 : -0.015));
    const high = i === 10 ? peak : close * 1.015;
    const day = new Date(Date.UTC(2026, 5, 1) + i * 86_400_000).toISOString().slice(0, 10);
    return { time: day, open: close, high, low: close * 0.985, close, volume: 1e6 };
  });
}

describe("swingUniverse", () => {
  it("mengambil Top Gainer ∪ Top Momentum dan mencatat asalnya", () => {
    const flat = Array.from({ length: 10 }, (_, i) => stock({ symbol: `F${i}`, change: 0, value: 1e8 }));
    const list = swingUniverse([
      ...flat,
      stock({ symbol: "GAIN", change: 2, value: 2e9 }), // gainer saja (naik < 3%)
      stock({ symbol: "BOTH", change: 5, value: 10e9 }), // gainer + momentum
      stock({ symbol: "TURUN", change: -2, value: 10e9 }),
    ]);
    const by = Object.fromEntries(list.map((x) => [x.stock.symbol, x.sources]));
    expect(by.GAIN).toEqual(["gainer"]);
    expect(by.BOTH).toEqual(["gainer", "momentum"]);
    expect(by.TURUN).toBeUndefined();
  });
});

describe("analyzeSwing", () => {
  it("tren naik dengan ruang ke resistance → lolos, stop & target sesuai fraksi harga", () => {
    const r = analyzeSwing(stock({ price: 1000 }), uptrend())!;
    expect(r.fails).toEqual([]);
    expect(r.stop).toBeLessThan(1000);
    expect(r.stopPct).toBeLessThanOrEqual(6);
    expect(r.target % idxTick(r.target)).toBe(0);
    expect(r.rr).toBeGreaterThanOrEqual(2);
  });

  it("saham berisiko tetap dianalisis tetapi tidak lolos", () => {
    const r = analyzeSwing(stock({ price: 1000, change: 20, value: 2e9 }), uptrend())!;
    expect(r.fails.some((f) => /Rawan FOMO/.test(f))).toBe(true);
    expect(r.fails.some((f) => /Rp5 M/.test(f))).toBe(true);
  });

  it("tren turun → gagal kriteria tren", () => {
    const down = uptrend().map((c, i, a) => ({ ...a[a.length - 1 - i], time: c.time }));
    const r = analyzeSwing(stock({ price: down[down.length - 1].close }), down)!;
    expect(r.fails.some((f) => /tren naik/i.test(f))).toBe(true);
  });

  it("mengabaikan candle setelah tanggal penutupan dan butuh ≥ 60 bar", () => {
    expect(analyzeSwing(stock(), uptrend(50))).toBeNull();
    const bars = uptrend(120);
    const cut = bars[99].time;
    expect(analyzeSwing(stock(), bars, cut)).not.toBeNull();
    expect(analyzeSwing(stock(), bars.slice(0, 70), bars[40].time)).toBeNull();
  });
});

describe("swingPosition", () => {
  it("menghitung lot dan untung/rugi termasuk fee", () => {
    const p = swingPosition({ price: 5900, stop: 5725, target: 6500 }, 1_000_000);
    expect(p.lots).toBe(1);
    expect(Math.round(p.gain / 1000)).toBe(57);
    expect(Math.round(p.loss / 1000)).toBe(-20);
    expect(swingPosition({ price: 17000, stop: 16000, target: 18000 }, 1_000_000).lots).toBe(0);
  });
});

describe("swingMarket", () => {
  it("pasar mendukung bila IHSG di atas SMA20", () => {
    const rising = Array.from({ length: 60 }, (_, i) => 5000 + i * 5);
    const falling = [...rising].reverse();
    expect(swingMarket(rising, [stock()])!.supportive).toBe(true);
    expect(swingMarket(falling, [stock()])!.supportive).toBe(false);
  });
});
