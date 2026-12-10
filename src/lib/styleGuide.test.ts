import { describe, expect, it } from "vitest";
import { setupName, styleGuide, type StyleGuideInput } from "./styleGuide";
import type { StyleFit } from "./stockReport";

const fit = (key: StyleFit["key"], rating: StyleFit["rating"] = "Sangat Cocok", score = 80): StyleFit =>
  ({ key, label: key, horizon: "", rating, tone: "good", score, reasons: [`alasan ${key}`], risk: "" }) as StyleFit;

const levels = { entryZoneLow: 960, entryZoneHigh: 1000, recommendedEntry: 1000, maxEntry: 1020, stopLoss: 940, stopLossPct: 6, tp1: 1090, tp2: 1150, tp3: 1200, riskRewardTp1: 1.5, riskRewardTp2: 2.5 };

function base(over: Partial<StyleGuideInput> = {}): StyleGuideInput {
  return {
    // Ditutup +4% di atas VWAP (nilai/volume = 980), transaksi Rp50 M.
    stock: { symbol: "TEST", price: 1000, change: 4, value: 50e9, volume: 50e9 / 980, lastDate: "2026-12-10" } as StyleGuideInput["stock"],
    candles: [{ time: "2026-12-10", open: 965, high: 1010, low: 960, close: 1000, volume: 1 }],
    analysis: {
      verdict: { verdict: "Quality Uptrend" },
      fundamental: { tone: "good", score: 75, label: "Kuat" },
      momentum: { snapshot: { atr14: 30 } },
    } as unknown as StyleGuideInput["analysis"],
    report: { styles: [fit("scalping"), fit("swing"), fit("investasi")] } as unknown as StyleGuideInput["report"],
    plan: { priority: "Prioritas Utama", priorityReason: "", setupLabel: "Pullback", priceStatus: "in_zone", priceStatusText: "", levels, blockers: [], invalidation: ["Batal di bawah 940"] } as unknown as StyleGuideInput["plan"],
    price: { status: "wajar", label: "Wajar", tone: "warn", price: 1000, fair: 1050, cheapBelow: 945, diffPct: -4.8 } as StyleGuideInput["price"],
    ews: { level: "NORMAL", score: 20 } as StyleGuideInput["ews"],
    protection: { critical: 0, high: 0 },
    suspension: null,
    ...over,
  };
}
const status = (g: ReturnType<typeof styleGuide>) => g.items.map((i) => i.status);

describe("Panduan per gaya", () => {
  it("semua syarat terpenuhi → ketiga gaya layak dipertimbangkan, dengan angka kunci", () => {
    const g = styleGuide(base());
    expect(status(g)).toEqual(["Layak dipertimbangkan", "Layak dipertimbangkan", "Layak dipertimbangkan"]);
    const intra = g.items[0];
    // Pemicu = high 1010 + 1 → dibulatkan ke fraksi 5 = 1015; batas rugi tidak lebih dari 1× ATR di bawah pemicu.
    expect(intra.levels[0].value).toContain("1.015");
    expect(g.eligible.map((i) => i.key)).toEqual(["intraday", "swing", "investasi"]);
  });

  it("peringatan kritis Proteksi Investor → semua tidak cocok", () => {
    expect(status(styleGuide(base({ protection: { critical: 1, high: 0 } })))).toEqual(["Tidak cocok", "Tidak cocok", "Tidak cocok"]);
  });

  it("EWS HIGH RISK → intraday & swing tunggu, jangka panjang tetap layak (cicil)", () => {
    const g = styleGuide(base({ ews: { level: "HIGH RISK", score: 55 } as StyleGuideInput["ews"] }));
    expect(status(g)).toEqual(["Tunggu", "Tunggu", "Layak dipertimbangkan"]);
    expect(g.items[2].note).toContain("tahap kecil");
  });

  it("diskon ≥ 50% dari nilai wajar → jangka panjang tunggu (cek value trap)", () => {
    const g = styleGuide(base({ price: { ...base().price, status: "murah", label: "Murah", price: 240, fair: 877, diffPct: -72.6 } }));
    expect(g.items[2].status).toBe("Tunggu");
    expect(g.items[2].watchLabel).toBe("Cek dulu");
  });

  it("EWS DANGER → jangka panjang juga tunggu", () => {
    expect(styleGuide(base({ ews: { level: "DANGER", score: 75 } as StyleGuideInput["ews"] })).items[2].status).toBe("Tunggu");
  });

  it("harga di atas maks. entry → swing tunggu dengan zona yang ditunggu", () => {
    const g = styleGuide(base({ plan: { ...base().plan, priceStatus: "above_max" } }));
    expect(g.items[1].status).toBe("Tunggu");
    expect(g.items[1].watch).toContain("960");
  });

  it("harga mahal → jangka panjang tunggu sampai mendekati nilai wajar", () => {
    const g = styleGuide(base({ price: { ...base().price, status: "mahal", label: "Mahal", diffPct: 25 } }));
    expect(g.items[2].status).toBe("Tunggu");
    expect(g.items[2].watch).toContain("1.050");
  });

  it("tidak ada momentum penutupan → intraday tunggu", () => {
    const g = styleGuide(base({ stock: { ...base().stock, change: 0.5 } }));
    expect(g.items[0].status).toBe("Tunggu");
  });

  it("kecocokan kurang & fundamental lemah → tidak cocok", () => {
    const g = styleGuide(
      base({
        report: { styles: [fit("scalping", "Kurang Cocok", 20), fit("swing", "Kurang Cocok", 20), fit("investasi")] } as unknown as StyleGuideInput["report"],
        analysis: { ...base().analysis, fundamental: { tone: "bad", score: 30, label: "Lemah" } } as unknown as StyleGuideInput["analysis"],
      }),
    );
    expect(status(g)).toEqual(["Tidak cocok", "Tidak cocok", "Tidak cocok"]);
  });

  it("verdict Avoid → semua tidak cocok", () => {
    const g = styleGuide(base({ analysis: { ...base().analysis, verdict: { verdict: "Avoid / High Risk" } } as unknown as StyleGuideInput["analysis"] }));
    expect(g.eligible).toHaveLength(0);
  });

  it("nama setup dirapikan untuk kalimat", () => {
    expect(setupName("Pullback / Pantau EMA 18 (Referensi)")).toBe("pullback ke EMA18");
    expect(setupName("Breakout Setup (Referensi)")).toBe("breakout");
    expect(setupName("Pullback Entry")).toBe("pullback entry");
  });
});
