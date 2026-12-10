import { describe, expect, it } from "vitest";
import {
  buildDailyDigestNotification,
  buildPriceAlertNotification,
  buildVerdictChangeNotification,
  canSendNotification,
  detectVerdictChanges,
  isAlertTriggered,
  normalizePreferences,
} from "./engine";
import { buildVerdictSnapshot } from "./verdictSnapshot";
import type { Candle, Fundamentals, Stock } from "../types";
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  NOTIFICATION_DISCLAIMER,
  type NotificationItem,
  type PriceAlert,
  type VerdictSnapshot,
} from "./types";

const NOW = new Date("2026-12-03T03:00:00.000Z"); // 10:00 WIB

function makeAlert(over: Partial<PriceAlert> = {}): PriceAlert {
  return {
    id: "al_1",
    symbol: "BBCA",
    stockName: "Bank Central Asia Tbk",
    targetPrice: 10000,
    direction: "above",
    baselinePrice: 9500,
    note: "Pantau breakout area 10.000",
    status: "active",
    createdAt: "2026-12-01T02:00:00.000Z",
    ...over,
  };
}

function makeSnap(over: Partial<VerdictSnapshot> = {}): VerdictSnapshot {
  return {
    symbol: "BBRI",
    price: 4500,
    weekReturn: 1,
    fundamentalScore: 78,
    qualityScore: 80,
    valuationMargin: 18,
    technicalStatus: "Sideways",
    rsi: 52,
    riskLevel: "Rendah",
    overallLabel: "Kondisi Positif",
    capturedAt: "2026-12-01T09:00:00.000Z",
    ...over,
  };
}

describe("Price Alert evaluator", () => {
  it("memicu alarm 'above' saat harga >= target", () => {
    const alert = makeAlert({ direction: "above", targetPrice: 10000 });
    expect(isAlertTriggered(alert, 9975)).toBe(false);
    expect(isAlertTriggered(alert, 10000)).toBe(true);
    expect(isAlertTriggered(alert, 10150)).toBe(true);
  });

  it("memicu alarm 'below' saat harga <= target", () => {
    const alert = makeAlert({ direction: "below", targetPrice: 9000 });
    expect(isAlertTriggered(alert, 9025)).toBe(false);
    expect(isAlertTriggered(alert, 9000)).toBe(true);
    expect(isAlertTriggered(alert, 8800)).toBe(true);
  });

  it("mengabaikan alarm yang sudah terpicu atau dibatalkan", () => {
    expect(isAlertTriggered(makeAlert({ status: "triggered" }), 12000)).toBe(false);
    expect(isAlertTriggered(makeAlert({ status: "cancelled" }), 12000)).toBe(false);
  });

  it("menyertakan disclaimer wajib dan bahasa netral pada notifikasi alarm", () => {
    const ntf = buildPriceAlertNotification(makeAlert(), 10050, NOW);
    expect(ntf.disclaimer).toBe(NOTIFICATION_DISCLAIMER);
    expect(ntf.message).toContain("BBCA");
    expect(ntf.message).not.toMatch(/\bbeli sekarang\b|\bharus beli\b/i);
  });
});

describe("Verdict Change detector", () => {
  it("menjelaskan penurunan skor valuasi dalam bahasa awam saat harga naik 12% sepekan", () => {
    const prev = makeSnap({ valuationMargin: 18, price: 4500 });
    const next = makeSnap({
      price: 5040,
      weekReturn: 12,
      valuationMargin: 5,
      capturedAt: NOW.toISOString(),
    });
    const changes = detectVerdictChanges(prev, next);
    const valChange = changes.find((c) => c.category === "valuation");
    expect(valChange).toBeDefined();
    expect(valChange!.detail).toContain("Skor valuasi turun karena harga naik 12% dalam sepekan");

    const ntf = buildVerdictChangeNotification("BBRI", changes, NOW);
    expect(ntf.disclaimer).toBe(NOTIFICATION_DISCLAIMER);
    expect(ntf.type).toBe("verdict_change");
  });

  it("mendeteksi perubahan verdict utama, teknikal, fundamental, dan risiko", () => {
    const prev = makeSnap();
    const next = makeSnap({
      overallLabel: "Perlu Konfirmasi",
      fundamentalScore: 62,
      technicalStatus: "Tren turun",
      rsi: 42,
      riskLevel: "Sedang",
    });
    const changes = detectVerdictChanges(prev, next);
    expect(changes.map((c) => c.category)).toEqual(
      expect.arrayContaining(["verdict", "fundamental", "technical", "risk"]),
    );
  });

  it("snapshot beda versi (format lama vs baru) tidak dibandingkan", () => {
    const prev = makeSnap({ overallLabel: "Kondisi Positif", technicalStatus: "Sideways", riskLevel: "Rendah" });
    const next = makeSnap({ v: 2, overallLabel: "Quality Uptrend", technicalStatus: "Netral", riskLevel: "Risiko Rendah" });
    expect(detectVerdictChanges(prev, next)).toHaveLength(0);
    const changes = detectVerdictChanges(makeSnap({ v: 2, overallLabel: "Quality Uptrend" }), makeSnap({ v: 2, overallLabel: "Speculative Momentum" }));
    expect(changes.map((c) => c.category)).toContain("verdict");
  });

  it("tidak memicu notifikasi jika perubahan terlalu kecil", () => {
    const prev = makeSnap();
    const next = makeSnap({
      price: 4550,
      fundamentalScore: 76,
      valuationMargin: 16,
      rsi: 55,
    });
    expect(detectVerdictChanges(prev, next)).toHaveLength(0);
  });
});

describe("Rate limiting & preferences", () => {
  it("membatasi jumlah notifikasi harian sesuai maxDailyNotifications", () => {
    const prefs = normalizePreferences({ maxDailyNotifications: 2, cooldownMinutes: 30 });
    const existing: NotificationItem[] = [
      buildPriceAlertNotification(makeAlert({ id: "1", symbol: "BBCA" }), 10000, NOW),
      buildPriceAlertNotification(makeAlert({ id: "2", symbol: "BMRI" }), 6000, NOW),
    ];
    const check = canSendNotification({
      type: "price_alert",
      symbol: "TLKM",
      notifications: existing,
      prefs,
      now: NOW,
    });
    expect(check.allowed).toBe(false);
    expect(check.reason).toContain("Batas harian");
  });

  it("menerapkan cooldown untuk simbol & jenis notifikasi yang sama", () => {
    const prefs = normalizePreferences({ maxDailyNotifications: 10, cooldownMinutes: 60 });
    const existing = [
      buildVerdictChangeNotification(
        "BBCA",
        [{ category: "technical", headline: "Tren berubah", detail: "Detail" }],
        new Date(NOW.getTime() - 20 * 60_000),
      ),
    ];
    const blocked = canSendNotification({
      type: "verdict_change",
      symbol: "BBCA",
      notifications: existing,
      prefs,
      now: NOW,
    });
    expect(blocked.allowed).toBe(false);

    const otherSymbol = canSendNotification({
      type: "verdict_change",
      symbol: "BBRI",
      notifications: existing,
      prefs,
      now: NOW,
    });
    expect(otherSymbol.allowed).toBe(true);
  });

  it("membatasi ringkasan harian maksimal 1x per hari", () => {
    const prefs = DEFAULT_NOTIFICATION_PREFERENCES;
    const digest = buildDailyDigestNotification({
      marketSummary: {
        dateLabel: "3 Des 2026",
        ihsgPrice: 7250,
        ihsgChangePct: 0.45,
        advancers: 280,
        decliners: 210,
        unchanged: 110,
        summaryText: "IHSG menguat +0,45%.",
      },
      screenerProfile: "fundamental",
      picks: [{ symbol: "BBCA", name: "Bank Central Asia Tbk", price: 9800, change: 1.2, highlight: "Skor 82" }],
      triggeredAlerts: [],
      now: NOW,
    });
    expect(digest.disclaimer).toBe(NOTIFICATION_DISCLAIMER);

    const check = canSendNotification({
      type: "daily_digest",
      notifications: [digest],
      prefs,
      now: new Date(NOW.getTime() + 60 * 60_000),
    });
    expect(check.allowed).toBe(false);
  });

  it("melakukan normalisasi preferensi dengan batas aman", () => {
    const prefs = normalizePreferences({
      maxDailyNotifications: 999,
      cooldownMinutes: 1,
      digestHourWib: 30,
      screenerProfile: "dividend",
    });
    expect(prefs.maxDailyNotifications).toBe(DEFAULT_NOTIFICATION_PREFERENCES.maxDailyNotifications);
    expect(prefs.cooldownMinutes).toBe(DEFAULT_NOTIFICATION_PREFERENCES.cooldownMinutes);
    expect(prefs.digestHourWib).toBe(DEFAULT_NOTIFICATION_PREFERENCES.digestHourWib);
    expect(prefs.screenerProfile).toBe("dividend");
  });
});

describe("Verdict Snapshot builder", () => {
  it("membangun snapshot verdict dari analisis EzySaham tanpa error", () => {
    const s: Stock = {
      symbol: "TEST",
      name: "PT Test Sintetis Tbk",
      sector: "Keuangan",
      subSector: "Bank",
      industry: "Bank",
      price: 5000,
      prevClose: 4950,
      open: 4960,
      high: 5050,
      low: 4940,
      change: 1.01,
      changeValue: 50,
      volume: 10_000_000,
      value: 5e10,
      frequency: 5000,
      marketCap: 1e14,
      peRatio: 14,
      pbv: 2.1,
      roe: 18,
      beta: 1.0,
      freeFloat: 40,
      high52: 5500,
      low52: 4000,
      returns: { week: 2, month: 4, threeMonth: 8, sixMonth: 12, year: 18, ytd: 10 },
      lastDate: "2026-12-02",
    };
    const f: Fundamentals = {
      symbol: "TEST",
      dividendYield: 3.5,
      payoutRatio: 40,
      dividendPerShare: 175,
      dividendHistory: [],
      der: 400,
      currentRatio: null,
      netMargin: 25,
      revenueGrowth: 10,
      earningsGrowth: 12,
      source: "test",
      fetchedAt: null,
    };
    const cs: Candle[] = Array.from({ length: 70 }, (_, i) => ({
      time: new Date(Date.UTC(2026, 8, 1) + i * 86_400_000).toISOString().slice(0, 10),
      open: 4800 + i * 2,
      high: 4850 + i * 2,
      low: 4780 + i * 2,
      close: 4820 + i * 2,
      volume: 10_000_000,
    }));

    const snap = buildVerdictSnapshot({
      stock: s,
      closing: s,
      allStocks: [s],
      history: cs,
      fundamentals: f,
      now: NOW,
    });

    expect(snap.symbol).toBe("TEST");
    expect(snap.fundamentalScore).not.toBeNull();
    expect(snap.overallLabel.length).toBeGreaterThan(0);
    expect(snap.v).toBe(2);
    // Label verdict dari Stock Analysis Engine — sama dengan yang tampil di halaman detail.
    expect(["Quality Uptrend", "Quality Stock, Wait", "Speculative Momentum", "Potential Recovery", "Avoid / High Risk"]).toContain(snap.overallLabel);
    expect(snap.capturedAt).toBe(NOW.toISOString());
  });
});
