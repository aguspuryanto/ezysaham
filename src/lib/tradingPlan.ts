import type { QlsResult } from "./qls/types";
import { BREAKOUT_MAX_DIST_EMA20, stopLoss as calcStopLoss, targets as calcTargets } from "./qls/entry";
import { roundTick } from "./qls/technical";
import { tickSize } from "./entrySignal";
import type { StockAnalysis, Tone } from "./stockAnalysis";
import type { StockReport } from "./stockReport";
import type { Suspension } from "./suspension";
import type { Candle, Stock } from "./types";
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

/** Satu tahap pembelian bertahap. Tahap berikutnya hanya dijalankan bila kondisinya terpenuhi. */
export interface EntryStage {
  step: number;
  /** Harga acuan tahap ini (untuk simulasi) */
  price: number;
  condition: string;
  /** Porsi dari total lot rencana (0–1) */
  share: number;
}

/** Satu syarat average down / tambah posisi. ok: null = data tidak cukup. */
export interface AddCheck {
  label: string;
  ok: boolean | null;
  detail: string;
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
  /** Pembelian bertahap (3 tahap); kosong bila level belum bisa dihitung */
  stages: EntryStage[];
  /** Syarat menambah posisi (average down) — dicek dari data EOD */
  addChecks: AddCheck[];
  /** Ringkasan kelayakan menambah posisi */
  addVerdict: { tone: Tone; text: string };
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
  /** Candle harian (opsional) untuk cek higher low & candle pembalikan */
  candles?: Candle[];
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

  // 6. Pembelian bertahap & syarat menambah posisi (average down)
  const stages = levels ? buildStages(levels, r1, r2) : [];
  const addChecks = buildAddChecks({ analysis, price, candles: input.candles, stopLoss: levels?.stopLoss ?? null });
  const addVerdict = summarizeAddChecks(addChecks, isHighRisk);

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
    stages,
    addChecks,
    addVerdict,
    invalidation: invalidation.slice(0, 4),
    blockers,
    asOf: s.asOf ?? stock.lastDate,
  };
}

const pct = (v: number) => v.toFixed(1).replace(".", ",");

/**
 * Pembelian bertahap: jangan habiskan dana sekaligus di satu harga.
 * Tahap 1 di area beli (bila support bertahan & ada pembalikan), tahap 2 saat konfirmasi
 * (tembus resistance dengan volume), tahap 3 saat retest berhasil. Bila SL tersentuh, tahap berikutnya batal.
 */
function buildStages(lv: TradingPlanLevels, r1: number | null, r2: number | null): EntryStage[] {
  const zone = `${formatPrice(lv.entryZoneLow)}–${formatPrice(lv.entryZoneHigh)}`;
  const stage1: EntryStage = {
    step: 1,
    price: lv.recommendedEntry,
    condition: `Harga bertahan di area beli ${zone} dan muncul candle pembalikan (close dekat high, tidak tembus ${formatPrice(lv.stopLoss)}).`,
    share: 1 / 3,
  };
  // Resistance terdekat di atas area beli & di bawah TP2 dipakai sebagai konfirmasi; bila tidak ada, pakai TP1.
  const confirm = r1 != null && r1 > lv.entryZoneHigh && r1 < lv.tp2 ? r1 : lv.tp1;
  const confirmLabel = confirm === r1 ? "resistance" : "TP1";
  const stage2: EntryStage = {
    step: 2,
    price: confirm,
    condition: `Penutupan harian menembus ${formatPrice(confirm)} (${confirmLabel}) dengan volume ≥ 1,5× rata-rata.`,
    share: 1 / 3,
  };
  const next = r2 != null && r2 > confirm ? ` dan menuju ${formatPrice(r2)}` : "";
  const stage3: EntryStage = {
    step: 3,
    price: confirm,
    condition: `Retest ${formatPrice(confirm)} berhasil: turun menyentuh level itu lalu bertahan di atasnya${next} (membentuk higher low).`,
    share: 1 / 3,
  };
  return [stage1, stage2, stage3];
}

/** Syarat menambah posisi (average down) — dinilai dari data EOD. */
function buildAddChecks(args: { analysis: StockAnalysis; price: number; candles?: Candle[]; stopLoss: number | null }): AddCheck[] {
  const { analysis, price, candles, stopLoss } = args;
  const s = analysis.momentum.snapshot;
  const f = analysis.fundamental;
  const checks: AddCheck[] = [];

  checks.push({
    label: "Fundamental tidak memburuk",
    ok: f.score == null ? null : f.tone !== "bad",
    detail: f.score == null ? "Data laporan keuangan belum tersedia." : `Skor fundamental ${Math.round(f.score)}/100 (${f.label}).`,
  });

  const sup = s.support;
  if (sup != null && price > 0) {
    const dist = ((price - sup) / sup) * 100;
    checks.push({
      label: "Harga bertahan di area support",
      ok: dist >= 0 && dist <= 4,
      detail:
        dist < 0
          ? `Harga sudah di bawah support ${formatPrice(sup)} — support jebol, jangan menambah.`
          : `Support terdekat ${formatPrice(sup)}, harga ${pct(dist)}% di atasnya${dist > 4 ? " (masih jauh dari support)" : ""}.`,
    });
  } else {
    checks.push({ label: "Harga bertahan di area support", ok: null, detail: "Belum ada pivot support yang jelas." });
  }

  const last = candles?.at(-1);
  const prev = candles?.at(-2);
  if (last && prev) {
    const range = last.high - last.low;
    const body = Math.abs(last.close - last.open);
    const lowerWick = Math.min(last.open, last.close) - last.low;
    const hammer = range > 0 && lowerWick >= 2 * body && (last.close - last.low) / range >= 0.6;
    const engulf = last.close > last.open && prev.close < prev.open && last.close >= prev.open && last.open <= prev.close;
    checks.push({
      label: "Muncul candle pembalikan naik",
      ok: hammer || engulf,
      detail: hammer ? "Candle terakhir berekor bawah panjang (pola palu)." : engulf ? "Candle terakhir menelan candle merah sebelumnya (bullish engulfing)." : "Belum ada pola pembalikan pada candle terakhir.",
    });
  } else {
    checks.push({
      label: "Muncul candle pembalikan naik",
      ok: s.closePos == null ? null : s.closePos >= 0.6 && (s.ret1d ?? 0) >= 0,
      detail: s.closePos == null ? "Data candle belum cukup." : `Posisi penutupan ${Math.round(s.closePos * 100)}% dari rentang harian.`,
    });
  }

  checks.push({
    label: "Volume pembelian meningkat",
    ok: s.rvol == null ? null : s.rvol >= 1.2 && (s.ret1d ?? 0) > 0,
    detail: s.rvol == null ? "Data volume belum cukup." : `Volume ${pct(s.rvol)}× rata-rata 20 hari${(s.ret1d ?? 0) > 0 ? " pada hari naik" : (s.ret1d ?? 0) < 0 ? " pada hari turun" : ""}.`,
  });

  checks.push({
    label: "RSI mulai berbalik naik",
    ok: s.rsi == null || s.rsiPrev == null ? null : s.rsi > s.rsiPrev,
    detail: s.rsi == null ? "Data RSI belum cukup." : `RSI ${Math.round(s.rsi)}${s.rsiPrev != null ? ` (5 hari lalu ${Math.round(s.rsiPrev)})` : ""}.`,
  });

  if (candles && candles.length >= 20) {
    const lowA = Math.min(...candles.slice(-20, -10).map((c) => c.low));
    const lowB = Math.min(...candles.slice(-10).map((c) => c.low));
    checks.push({
      label: "Mulai membentuk higher low",
      ok: lowB > lowA,
      detail: `Low 10 hari terakhir ${formatPrice(lowB)} vs 10 hari sebelumnya ${formatPrice(lowA)}.`,
    });
  } else {
    checks.push({ label: "Mulai membentuk higher low", ok: null, detail: "Data candle belum cukup." });
  }

  if (stopLoss != null && price > 0 && price <= stopLoss) {
    checks.unshift({ label: "Di atas batas rugi rencana", ok: false, detail: `Harga sudah di/bawah stop loss ${formatPrice(stopLoss)} — rencana batal.` });
  }
  return checks;
}

function summarizeAddChecks(checks: AddCheck[], highRisk: boolean): { tone: Tone; text: string } {
  const known = checks.filter((c) => c.ok != null);
  const passed = known.filter((c) => c.ok).length;
  const failed = (prefix: string) => checks.some((c) => c.label.startsWith(prefix) && c.ok === false);
  const supportBroken = checks.some((c) => c.label.startsWith("Harga bertahan") && c.ok === false && c.detail.includes("jebol"));
  if (highRisk || failed("Di atas batas") || supportBroken) {
    return { tone: "bad", text: "Jangan menambah posisi: risiko tinggi atau support/stop loss sudah jebol." };
  }
  if (failed("Fundamental")) {
    return { tone: "bad", text: "Fundamental memburuk — menambah posisi hanya memperbesar risiko." };
  }
  if (known.length && passed >= Math.max(4, known.length - 1)) {
    return { tone: "good", text: `${passed} dari ${known.length} syarat terpenuhi — menambah bertahap (tahap 1 dulu) masih masuk akal.` };
  }
  return {
    tone: "warn",
    text:
      passed >= 2
        ? `Baru ${passed} dari ${known.length} syarat terpenuhi — siapkan rencana, tapi tunggu konfirmasi sebelum menambah.`
        : `Baru ${passed} dari ${known.length} syarat terpenuhi — belum ada tanda pembeli menguasai pasar. Tahan dulu dana tambahan.`,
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
