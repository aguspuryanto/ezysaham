import { describe, expect, it } from "vitest";
import type { Candle } from "../types";
import { autoRejectionLimits, backtestEws, earlyWarning, ewsCore, proximityLevel, ruleAt, type AutoRejectionRule } from "./index";

const day = (i: number) => new Date(Date.UTC(2026, 0, 1) + i * 86_400_000).toISOString().slice(0, 10);

function candles(closes: number[], vol: number | ((i: number) => number) = 10_000_000): Candle[] {
  return closes.map((c, i) => {
    const p = i ? closes[i - 1] : c;
    return { time: day(i), open: p, high: Math.max(c, p) * 1.005, low: Math.min(c, p) * 0.995, close: c, volume: typeof vol === "function" ? vol(i) : vol };
  });
}

const up = Array.from({ length: 220 }, (_, i) => Math.round(500 * 1.003 ** i));
// Naik lalu turun tajam di 15 hari terakhir dengan volume besar.
const crash = [...Array.from({ length: 200 }, (_, i) => Math.round(200 + i * 0.3)), ...Array.from({ length: 15 }, (_, i) => Math.round(266 * 0.985 ** (i + 1)))];

describe("ARB/ARA calculator", () => {
  it("memilih aturan berdasarkan tanggal & menandai belum terverifikasi", () => {
    expect(ruleAt("2024-01-02")!.id).toBe("simetris-2023");
    expect(ruleAt("2026-12-10")!.id).toBe("arb15-2025");
    expect(autoRejectionLimits(240, "2026-12-10")!.rule.verified).toBe(false);
    expect(ruleAt("2010-01-01")).toBeNull();
  });

  it("contoh BULL: acuan Rp240 dengan ARB 7% → 223,2 dibulatkan ke atas fraksi Rp2 = Rp224", () => {
    const rules: AutoRejectionRule[] = [
      { id: "t", name: "uji", boards: "-", effectiveFrom: "2026-10-01", effectiveTo: null, tiers: [{ min: 50, max: null, ara: 25, arb: 7 }], minPrice: 50, source: "uji", verified: true, note: "" },
    ];
    const l = autoRejectionLimits(240, "2026-12-10", rules)!;
    expect(l.arb).toBe(224);
    expect(l.ara).toBe(300);
  });

  it("ARA dibulatkan ke bawah, ARB tidak di bawah harga minimum papan", () => {
    const l = autoRejectionLimits(1235, "2026-12-10")!; // ARA 25% = 1543,75 → fraksi 5 → 1540
    expect(l.ara).toBe(1540);
    expect(autoRejectionLimits(55, "2026-12-10")!.arb).toBe(50);
  });

  it("level kedekatan", () => {
    expect(proximityLevel(0)).toBe("TOUCH");
    expect(proximityLevel(0.8)).toBe("DANGER");
    expect(proximityLevel(2.5)).toBe("WARNING");
    expect(proximityLevel(4.9)).toBe("WATCH");
    expect(proximityLevel(9)).toBe("AMAN");
  });
});

describe("Downside Risk Score", () => {
  it("tren naik sehat → NORMAL/WATCH, order book dinonaktifkan", () => {
    const r = earlyWarning({ candles: candles(up) });
    expect(r.score!).toBeLessThan(30);
    expect(r.level).toBe("NORMAL");
    expect(r.components.find((c) => c.key === "orderbook")!.enabled).toBe(false);
    expect(r.coverage).toBeLessThan(100);
  });

  it("penurunan beruntun dengan volume besar → minimal HIGH RISK, support jebol", () => {
    const cs = candles(crash, (i) => (i >= 200 ? 30_000_000 : 10_000_000));
    const r = earlyWarning({ candles: cs });
    expect(r.score!).toBeGreaterThanOrEqual(50);
    expect(["HIGH RISK", "DANGER", "EXTREME"]).toContain(r.level);
    expect(r.findings).toContain("Lower high & lower low");
    expect(r.support.state.startsWith("Breakdown") || r.support.state === "Gagal pulih").toBe(true);
    expect(r.exit.tone).not.toBe("good");
    expect(r.alerts.length).toBeGreaterThan(0);
  });

  it("riwayat status bebas look-ahead: skor hari lalu = skor dari data s.d. hari itu", () => {
    const cs = candles(crash, (i) => (i >= 200 ? 30_000_000 : 10_000_000));
    const r = earlyWarning({ candles: cs, historyDays: 5 });
    const third = r.history[2];
    const idx = cs.findIndex((c) => c.time === third.date);
    expect(third.score).toBe(ewsCore(cs.slice(0, idx + 1)).score);
  });

  it("alert di-dedup: tidak berulang tiap hari pada level yang sama", () => {
    const cs = candles(crash, (i) => (i >= 200 ? 30_000_000 : 10_000_000));
    const r = earlyWarning({ candles: cs, historyDays: 10 });
    const ids = r.alerts.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    const levelAlerts = r.alerts.filter((a) => ["WATCH", "HIGH RISK", "DANGER", "EXTREME"].includes(a.type));
    expect(levelAlerts.length).toBeLessThanOrEqual(4);
  });

  it("harga sesi berjalan dekat ARB → ARB WARNING", () => {
    const cs = candles(crash);
    const r = earlyWarning({ candles: cs, live: { price: 196, prevClose: 230, date: "2026-12-10" } }); // ARB 15% dari 230 = 195,5 → 196
    expect(r.arb.today!.limits.arb).toBe(196);
    expect(r.arb.today!.arbLevel).toBe("TOUCH");
    expect(r.alerts.some((a) => a.type === "ARB TOUCH")).toBe(true);
  });

  it("data < 30 hari → skor null", () => {
    expect(earlyWarning({ candles: candles(up.slice(0, 20)) }).score).toBeNull();
  });

  it("komponen pasar memakai data IHSG & peringatan proteksi", () => {
    const ihsg = Array.from({ length: 60 }, (_, i) => ({ time: day(160 + i), value: 7000 - i * 15 }));
    const r = earlyWarning({ candles: candles(up), market: { ihsg, sectorWeek: -4, protection: { critical: 1, high: 0 } } });
    const m = r.components.find((c) => c.key === "market")!;
    expect(m.score!).toBe(85); // proteksi 5 + IHSG di bawah SMA20 (5 hari −1,2%) 1,5 + sektor 2
  });
});

describe("Backtest", () => {
  it("menghitung precision/recall tanpa error", () => {
    const bt = backtestEws(candles(crash, (i) => (i >= 200 ? 30_000_000 : 10_000_000)));
    expect(bt.days).toBeGreaterThan(100);
    expect(bt.stats.length).toBe(12);
    for (const s of bt.stats) if (s.precision != null) expect(s.precision).toBeLessThanOrEqual(1);
  });
});
