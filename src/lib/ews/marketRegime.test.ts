import { describe, expect, it } from "vitest";
import { marketUncertainty, monthBreadth } from "./marketRegime";
import type { Stock } from "../types";

const day = (i: number) => new Date(Date.UTC(2025, 0, 1) + i * 86_400_000).toISOString().slice(0, 10);
const series = (values: number[]) => values.map((value, i) => ({ time: day(i), value }));

// Naik stabil 250 hari.
const bull = Array.from({ length: 250 }, (_, i) => 6000 * 1.001 ** i);
// Naik 220 hari lalu jatuh 30 hari dengan gerak harian besar.
const crash = [
  ...Array.from({ length: 220 }, (_, i) => 6000 * 1.001 ** i),
  ...Array.from({ length: 30 }, (_, i) => 7480 * 0.99 ** (i + 1) * (i % 2 ? 0.985 : 1.01)),
];
const fxFlat = Array.from({ length: 250 }, () => 16000);
const fxUp = Array.from({ length: 250 }, (_, i) => 15500 + i * 4);

describe("Market Uncertainty Regime", () => {
  it("pasar naik stabil, breadth sehat, rupiah stabil → RECOVERY", () => {
    const r = marketUncertainty({ ihsg: series(bull), usdIdr: series(fxFlat), breadth: { up: 400, down: 200, monthNegative: 150, monthTotal: 600 } });
    expect(r.score).not.toBeNull();
    expect(r.score!).toBeLessThan(35);
    expect(r.ihsg.aboveSma200).toBe(true);
    expect(r.regime).toBe("RECOVERY");
    expect(r.guidance!.equityRange).toEqual([70, 90]);
  });

  it("IHSG jatuh, breadth lemah, rupiah melemah → RISK-OFF", () => {
    const r = marketUncertainty({ ihsg: series(crash), usdIdr: series(fxUp), breadth: { up: 100, down: 450, monthNegative: 480, monthTotal: 600 } });
    expect(r.score!).toBeGreaterThanOrEqual(60);
    expect(r.regime).toBe("RISK-OFF");
    expect(r.findings.some((f) => f.startsWith("IHSG di bawah SMA20"))).toBe(true);
    expect(r.guidance!.riskPerTrade).toBe(1);
  });

  it("arus asing & yield nonaktif, skor dinormalisasi atas bobot aktif", () => {
    const r = marketUncertainty({ ihsg: series(bull), usdIdr: series(fxFlat), breadth: { up: 300, down: 300 } });
    const foreign = r.components.find((c) => c.key === "foreign")!;
    expect(foreign.enabled).toBe(false);
    expect(r.components.find((c) => c.key === "yield")!.enabled).toBe(false);
    expect(r.coverage).toBe(80);
    expect(r.limitations.some((l) => l.includes("foreign flow"))).toBe(true);
  });

  it("skor tetap dihitung tanpa USD/IDR, tetapi tanpa SMA200 tidak pernah RECOVERY", () => {
    const short = bull.slice(-120);
    const r = marketUncertainty({ ihsg: series(short) });
    expect(r.score).not.toBeNull();
    expect(r.ihsg.sma200).toBeNull();
    expect(r.regime).toBe("SIDEWAYS");
  });

  it("data IHSG kurang dari 50 hari → tidak ada skor", () => {
    const r = marketUncertainty({ ihsg: series(bull.slice(0, 30)) });
    expect(r.score).toBeNull();
    expect(r.regime).toBeNull();
  });

  it("monthBreadth hanya menghitung saham aktif dengan data", () => {
    const s = (month: number | null, volume = 1): Stock => ({ volume, returns: { month } }) as unknown as Stock;
    expect(monthBreadth([s(-2), s(3), s(null), s(-1, 0)])).toEqual({ monthNegative: 1, monthTotal: 2 });
  });
});
