import type { QlsResult } from "./qls/types";
import { BREAKOUT_MAX_DIST_EMA20, stopLoss as calcStopLoss, targets as calcTargets } from "./qls/entry";
import { roundTick } from "./qls/technical";
import { tickSize } from "./entrySignal";
import type { StockAnalysis, Tone } from "./stockAnalysis";
import type { StockReport } from "./stockReport";
import type { Suspension } from "./suspension";
import type { Stock } from "./types";
import { formatPrice } from "./format";

/**
 * Trading Plan (Point 3 — docs/DAILY_WORKFLOW.md: MALAM — Trading Plan):
 * - Periksa chart & berita/katalis
 * - Periksa resistance terdekat
 * - Tentukan entry zone & maximum entry
 * - Hitung SL & TP (TP1/TP2/TP3) beserta invalidasi
 * - Sediakan input untuk Position Sizing (jumlah lot)
 * - Tetapkan status prioritas (Prioritas Utama / Pantau / Tunda)
 *
 * Semua angka bersifat simulasi perencanaan berbasis aturan EOD, BUKAN rekomendasi beli/jual.
 */

export type PlanPriority = "Prioritas Utama" | "Pantau / Tunggu" | "Tunda / Risiko Tinggi";
export type PriceVsPlan = "in_zone" | "acceptable" | "below_zone" | "above_max" | "unavailable";

export interface TradingPlanLevels {
  entryZoneLow: number;
  entryZoneHigh: number;
  recommendedEntry: number;
  maxEntry: number;
  stopLoss: number;
  stopLossPct: number;
  tp1: number;
  tp2: number;
  tp3: number;
  riskRewardTp1: number;
  riskRewardTp2: number;
}

export interface TradingPlan {
  symbol: string;
  priority: PlanPriority;
  priorityTone: Tone;
  priorityReason: string;
  setupLabel: string;
  priceStatus: PriceVsPlan;
  priceStatusText: string;
  /** Ringkasan cek pra-rencana: chart, berita/katalis, resistance */
  preChecks: {
    chart: { label: string; tone: Tone; detail: string };
    news: { label: string; tone: Tone; detail: string };
    resistance: { r1: number | null; r2: number | null; note: string };
    support: { s1: number | null; s2: number | null };
  };
  levels: TradingPlanLevels | null;
  invalidation: string[];
  blockers: string[];
  asOf: string | null;
}

export function buildTradingPlan(input: {
  stock: Stock;
  currentPrice?: number;
  analysis: StockAnalysis;
  qls: QlsResult;
  report: StockReport;
  suspension: Suspension | null;
}): TradingPlan {
  const { stock, analysis, qls, report, suspension } = input;
  const s = analysis.momentum.snapshot;
  const price = input.currentPrice ?? stock.price;
  const blockers: string[] = [];

  if (suspension) blockers.push("Saham berstatus tidak aktif / terindikasi suspensi.");
  if (analysis.verdict.verdict === "Avoid / High Risk") {
    blockers.push("Verdict saat ini Avoid / High Risk — risiko atau kualitas data belum mendukung.");
  }
  for (const b of qls.entry.blockers) {
    if (!blockers.includes(b)) blockers.push(b);
  }

  // 1. Pra-rencana: Chart, Berita/Katalis, Resistance
  const chartTone: Tone =
    report.technical.daily.tone === "good" && report.technical.weekly.tone !== "bad"
      ? "good"
      : report.technical.daily.tone === "bad"
        ? "bad"
        : "warn";
  const chartDetail = `Harian ${report.technical.daily.label}, Mingguan ${report.technical.weekly.label}${
    s.breakout && s.breakout !== "none" ? ` · status: ${s.breakout}` : ""
  }.`;

  const hasNegativeCatalyst = report.profile.catalysts.some((c) => c.tone === "bad") || Boolean(suspension);
  const newsDetail = suspension
    ? "Terindikasi suspensi/tidak ada transaksi — cek pengumuman resmi BEI."
    : report.profile.catalysts.length > 0
      ? report.profile.catalysts[0].text
      : "Tidak ada agenda dividen/lonjakan abnormal 3 bulan terakhir; cek keterbukaan informasi BEI.";

  const r1 = s.resistance;
  const r2 = s.resistance2;
  const resistanceNote =
    r1 != null && price > 0
      ? `Resistance terdekat di ${formatPrice(r1)} (${(((r1 - price) / price) * 100).toFixed(1).replace(".", ",")}% dari harga sekarang)${
          r2 != null ? `, berikutnya ${formatPrice(r2)}` : ""
        }.`
      : "Belum ada pivot resistance di atas harga sekarang; gunakan target berbasis rasio risiko (TP1–TP3).";

  // 2. Hitung Entry Zone, Maximum Entry, Stop Loss, TP1–TP3
  let levels: TradingPlanLevels | null = null;
  let setupLabel = "Referensi Teknikal";

  if (qls.entry.plan && s.atr14 != null) {
    const p = qls.entry.plan;
    setupLabel = p.strategy;
    const entryZoneLow = Math.min(p.zoneLow, p.entry);
    const entryZoneHigh = Math.max(p.zoneLow, p.entry);
    const recommendedEntry = p.entry;

    // Maximum entry: maks +2% di atas entry acuan, dan tidak melewati batas FOMO (+8% di atas EMA20)
    const ema20Cap = qls.fomo.tech?.ema20 != null ? qls.fomo.tech.ema20 * (1 + BREAKOUT_MAX_DIST_EMA20 / 100) : Infinity;
    const rawMax = Math.min(entryZoneHigh * 1.02, ema20Cap);
    const maxEntry = Math.max(entryZoneHigh, roundTick(rawMax, "down"));

    levels = makeLevels({
      entryZoneLow,
      entryZoneHigh,
      recommendedEntry,
      maxEntry,
      stopLoss: p.stopLoss,
      tp1: p.tp1,
      tp2: p.tp2,
      tp3: p.tp3,
    });
  } else if (s.price != null && s.atr14 != null && s.atr14 > 0) {
    // Fallback rencana referensi teknikal (dibulatkan ke fraksi BEI) agar user tetap melihat skenario S/R, SL & TP
    const atr = s.atr14;
    let rawLow: number;
    let rawHigh: number;
    let stopRef: number | null = s.support;

    if (s.breakout === "confirmed" || s.breakout === "unconfirmed") {
      setupLabel = "Breakout Setup (Referensi)";
      rawLow = s.high20 ?? s.price - 0.5 * atr;
      rawHigh = Math.min(s.price, rawLow + 0.5 * atr);
      stopRef = s.high20 ?? s.support;
    } else if (s.ema18 != null && s.price >= s.ema18 * 0.95) {
      setupLabel = "Pullback / Pantau EMA 18 (Referensi)";
      rawLow = Math.max(s.support ?? 0, s.ema18 - 0.5 * atr);
      rawHigh = Math.min(s.price, s.ema18 + 0.5 * atr);
      if (rawLow > rawHigh) rawLow = rawHigh - 0.5 * atr;
    } else {
      setupLabel = "Tunggu Pembalikan / Support (Referensi)";
      rawLow = s.support ?? s.price - 0.75 * atr;
      rawHigh = s.support != null ? s.support + 0.5 * atr : s.price;
    }

    const entryZoneLow = Math.max(tickSize(rawLow), roundTick(Math.min(rawLow, rawHigh), "down"));
    const entryZoneHigh = Math.max(entryZoneLow, roundTick(Math.max(rawLow, rawHigh), "nearest"));
    const recommendedEntry = entryZoneHigh;

    const ema18Cap = s.ema18 != null ? s.ema18 * 1.07 : Infinity;
    const rawMax = Math.min(entryZoneHigh + 0.5 * atr, entryZoneHigh * 1.025, ema18Cap);
    const maxEntry = Math.max(entryZoneHigh, roundTick(rawMax, "down"));

    const sl = calcStopLoss(recommendedEntry, stopRef, atr);
    if (sl < entryZoneLow) {
      const t = calcTargets(recommendedEntry, sl);
      levels = makeLevels({
        entryZoneLow,
        entryZoneHigh,
        recommendedEntry,
        maxEntry,
        stopLoss: sl,
        tp1: t.tp1,
        tp2: t.tp2,
        tp3: t.tp3,
      });
    }
  }

  // 3. Evaluasi posisi harga sekarang terhadap Entry Zone & Maximum Entry
  let priceStatus: PriceVsPlan = "unavailable";
  let priceStatusText = "Data historis belum cukup untuk menentukan Entry Zone dan Maximum Entry.";

  if (levels && price > 0) {
    if (price > levels.maxEntry) {
      priceStatus = "above_max";
      priceStatusText = `Harga saat ini (${formatPrice(price)}) sudah di atas Maximum Entry (${formatPrice(levels.maxEntry)}). Jangan kejar harga — tunggu koreksi ke Entry Zone.`;
    } else if (price >= levels.entryZoneLow && price <= levels.entryZoneHigh) {
      priceStatus = "in_zone";
      priceStatusText = `Harga saat ini (${formatPrice(price)}) berada di dalam Entry Zone (${formatPrice(levels.entryZoneLow)}–${formatPrice(levels.entryZoneHigh)}).`;
    } else if (price > levels.entryZoneHigh && price <= levels.maxEntry) {
      priceStatus = "acceptable";
      priceStatusText = `Harga saat ini (${formatPrice(price)}) sedikit di atas Entry Zone tetapi masih di bawah Maximum Entry (${formatPrice(levels.maxEntry)}).`;
    } else {
      priceStatus = "below_zone";
      priceStatusText = `Harga saat ini (${formatPrice(price)}) di bawah Entry Zone (${formatPrice(levels.entryZoneLow)}). Pastikan support & tren belum jebol sebelum masuk.`;
    }
  }

  // 4. Penetapan Prioritas
  let priority: PlanPriority;
  let priorityTone: Tone;
  let priorityReason: string;

  const isHighRisk = Boolean(suspension) || analysis.verdict.verdict === "Avoid / High Risk" || qls.verdict === "TIDAK LOLOS";
  const isActionableSetup =
    !isHighRisk &&
    levels != null &&
    (qls.verdict === "KANDIDAT ENTRY" || analysis.verdict.verdict === "Quality Uptrend") &&
    (priceStatus === "in_zone" || priceStatus === "acceptable");

  if (isHighRisk) {
    priority = "Tunda / Risiko Tinggi";
    priorityTone = "bad";
    priorityReason = blockers[0] ?? "Profil risiko atau kualitas/likuiditas belum memenuhi syarat Trading Plan.";
  } else if (isActionableSetup) {
    priority = "Prioritas Utama";
    priorityTone = "good";
    priorityReason = `Setup ${setupLabel} aktif, risiko terkendali, dan harga masih di bawah Maximum Entry.`;
  } else {
    priority = "Pantau / Tunggu";
    priorityTone = "warn";
    priorityReason =
      priceStatus === "above_max"
        ? "Harga sudah melampaui Maximum Entry — tunggu pullback agar rasio risiko tetap sehat."
        : blockers[0] ?? "Belum ada konfirmasi setup entry lengkap; pantau hingga harga & volume sesuai rencana.";
  }

  // 5. Invalidasi skenario
  const invalidation: string[] = [];
  if (levels) {
    invalidation.push(`Setup batal bila penutupan harian di bawah Stop Loss (${formatPrice(levels.stopLoss)}).`);
    invalidation.push(`Jangan eksekusi saat market open bila harga indikatif dibuka di atas Maximum Entry (${formatPrice(levels.maxEntry)}) atau langsung ARA.`);
  }
  for (const inv of analysis.verdict.invalidation.bullish) {
    if (!invalidation.includes(inv)) invalidation.push(inv);
  }

  return {
    symbol: stock.symbol,
    priority,
    priorityTone,
    priorityReason,
    setupLabel,
    priceStatus,
    priceStatusText,
    preChecks: {
      chart: { label: `${report.technical.daily.label} / ${report.technical.weekly.label}`, tone: chartTone, detail: chartDetail },
      news: { label: hasNegativeCatalyst ? "Perlu Cek Katalis" : "Tidak Ada Peringatan", tone: hasNegativeCatalyst ? "warn" : "neutral", detail: newsDetail },
      resistance: { r1, r2, note: resistanceNote },
      support: { s1: s.support, s2: s.support2 },
    },
    levels,
    invalidation: invalidation.slice(0, 4),
    blockers,
    asOf: s.asOf ?? stock.lastDate,
  };
}

function makeLevels(args: {
  entryZoneLow: number;
  entryZoneHigh: number;
  recommendedEntry: number;
  maxEntry: number;
  stopLoss: number;
  tp1: number;
  tp2: number;
  tp3: number;
}): TradingPlanLevels {
  const risk = Math.max(1, args.recommendedEntry - args.stopLoss);
  const stopLossPct = (risk / args.recommendedEntry) * 100;
  return {
    ...args,
    stopLossPct,
    riskRewardTp1: Math.round(((args.tp1 - args.recommendedEntry) / risk) * 10) / 10,
    riskRewardTp2: Math.round(((args.tp2 - args.recommendedEntry) / risk) * 10) / 10,
  };
}
