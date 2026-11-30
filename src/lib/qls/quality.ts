import type { Fundamentals, Stock } from "../types";
import { isFinancial } from "../entrySignal";
import type { DataStatus, Indicator, QualityCategory, QualityResult } from "./types";

/**
 * LAYER 1 — Quality Filter. Apakah perusahaan layak jadi kandidat sebelum melihat teknikal.
 * Bobot sesuai docs/LIQUIDITY_QA.md. Indikator tanpa data TIDAK dihitung (bukan nol);
 * indikator yang tidak relevan untuk sektor keuangan ditandai NOT_APPLICABLE.
 */

/** Laporan kuartal lebih tua dari ini dianggap usang → UNVERIFIED. */
export const REPORT_MAX_AGE_DAYS = 200;

const SRC_PD = "Pasardana";
const SRC_YH = "Yahoo Finance";
const fmtPct = (v: number, d = 1) => `${v.toFixed(d).replace(".", ",")}%`;

function ind(
  key: string,
  label: string,
  criterion: string,
  weight: number,
  value: string,
  points: number | null,
  status: DataStatus,
  source: string,
  period: string,
  method: string,
  note?: string,
): Indicator {
  return { key, label, criterion, weight, value, points: status === "OK" ? points : null, status, source, period, method, note };
}

export function qualityCategory(score: number): QualityCategory {
  if (score >= 80) return "Excellent Quality";
  if (score >= 65) return "Good Quality";
  if (score >= 50) return "Moderate Quality";
  return "Poor Quality";
}

export function qualityFilter(stock: Stock, f: Fundamentals | null, now: Date = new Date()): QualityResult {
  const bank = isFinancial(stock);
  const yearly = (f?.yearly ?? []).filter((y) => y.earnings != null);
  const years = yearly.map((y) => y.year);
  const yrPeriod = years.length ? `Tahunan ${years[0]}–${years.at(-1)}` : "Tahunan";
  const ttm = f?.mostRecentQuarter ? `TTM s/d ${f.mostRecentQuarter}` : "TTM";
  const NA = (key: string, label: string, criterion: string, weight: number, source: string, period: string, method: string, note: string) =>
    ind(key, label, criterion, weight, "N/A", null, "N/A", source, period, method, note);
  const NOT = (key: string, label: string, criterion: string, weight: number, source: string, method: string) =>
    ind(key, label, criterion, weight, "Tidak relevan", null, "NOT_APPLICABLE", source, "-", method, "Tidak dipakai untuk bank & lembaga keuangan.");

  const list: Indicator[] = [];

  // 1. ROE ≥ 10% (15)
  list.push(
    stock.roe == null
      ? NA("roe", "ROE", "≥ 10%", 15, SRC_PD, "TTM", "Laba bersih ÷ ekuitas", "ROE tidak tersedia.")
      : ind("roe", "ROE", "≥ 10%", 15, fmtPct(stock.roe), stock.roe >= 10 ? 15 : stock.roe >= 5 ? 7.5 : 0, "OK", SRC_PD, "TTM", "Laba bersih ÷ ekuitas; 5–10% = setengah poin"),
  );

  // 2. Pertumbuhan laba bersih positif 3 tahun (15)
  if (yearly.length >= 3) {
    const changes = yearly.slice(1).map((y, i) => y.earnings! > yearly[i].earnings!);
    const up = changes.filter(Boolean).length;
    list.push(
      ind("earnings3y", "Pertumbuhan laba bersih", "Naik tiap tahun (3 tahun)", 15, `${up}/${changes.length} tahun naik`, (15 * up) / changes.length, "OK", SRC_YH, yrPeriod, "Laba bersih tahun t vs t−1"),
    );
  } else {
    list.push(NA("earnings3y", "Pertumbuhan laba bersih", "Naik tiap tahun (3 tahun)", 15, SRC_YH, yrPeriod, "Laba bersih tahun t vs t−1", "Riwayat laba tahunan < 3 tahun."));
  }

  // 3. Arus kas operasi positif (15) — tidak relevan untuk bank
  if (bank) list.push(NOT("ocf", "Arus kas operasi", "Positif", 15, SRC_YH, "Arus kas operasi TTM"));
  else if (f?.operatingCashflow == null)
    list.push(NA("ocf", "Arus kas operasi", "Positif", 15, SRC_YH, ttm, "Arus kas operasi TTM", "Arus kas operasi tidak tersedia."));
  else
    list.push(
      ind("ocf", "Arus kas operasi", "Positif", 15, f.operatingCashflow > 0 ? "Positif" : "Negatif", f.operatingCashflow > 0 ? 15 : 0, "OK", SRC_YH, ttm, "Arus kas operasi TTM", "Hanya data TTM; riwayat beberapa tahun tidak tersedia."),
    );

  // 4. DER ≤ 1x (10) — tidak relevan untuk bank
  if (bank) list.push(NOT("der", "DER", "≤ 1x", 10, SRC_YH, "Total utang ÷ ekuitas"));
  else if (f?.der == null) list.push(NA("der", "DER", "≤ 1x", 10, SRC_YH, "Kuartal terakhir", "Total utang ÷ ekuitas", "DER tidak tersedia."));
  else
    list.push(
      ind("der", "DER", "≤ 1x", 10, `${(f.der / 100).toFixed(2).replace(".", ",")}x`, f.der <= 100 ? 10 : f.der <= 200 ? 5 : 0, "OK", SRC_YH, "Kuartal terakhir", "Total utang ÷ ekuitas; 1–2x = setengah poin"),
    );

  // 5. Net profit margin stabil/meningkat (10)
  const margins = yearly.filter((y) => y.revenue != null && y.revenue > 0).map((y) => ({ year: y.year, m: (y.earnings! / y.revenue!) * 100 }));
  if (margins.length >= 2) {
    const last = margins.at(-1)!.m;
    const prior = margins.slice(0, -1).reduce((a, x) => a + x.m, 0) / (margins.length - 1);
    const pts = last <= 0 ? 0 : prior <= 0 || last >= prior * 0.9 ? 10 : last >= prior * 0.75 ? 5 : 0;
    list.push(ind("npm", "Net profit margin", "Stabil/meningkat", 10, `${fmtPct(last)} (rata-rata sebelumnya ${fmtPct(prior)})`, pts, "OK", SRC_YH, yrPeriod, "Margin tahun terakhir vs rata-rata tahun sebelumnya; turun ≤ 10% dianggap stabil"));
  } else {
    list.push(NA("npm", "Net profit margin", "Stabil/meningkat", 10, SRC_YH, yrPeriod, "Margin tahun terakhir vs rata-rata tahun sebelumnya", "Pendapatan tahunan < 2 tahun."));
  }

  // 6. Pertumbuhan pendapatan positif (10)
  const revs = yearly.filter((y) => y.revenue != null && y.revenue > 0);
  const revGrowth = revs.length >= 2 ? (revs.at(-1)!.revenue! / revs.at(-2)!.revenue! - 1) * 100 : (f?.revenueGrowth ?? null);
  list.push(
    revGrowth == null
      ? NA("revenue", "Pertumbuhan pendapatan", "Positif", 10, SRC_YH, yrPeriod, "Pendapatan tahun terakhir vs sebelumnya", "Pendapatan tidak tersedia.")
      : ind("revenue", "Pertumbuhan pendapatan", "Positif", 10, fmtPct(revGrowth), revGrowth > 0 ? 10 : revGrowth >= -5 ? 5 : 0, "OK", SRC_YH, revs.length >= 2 ? `${revs.at(-2)!.year}→${revs.at(-1)!.year}` : "YoY kuartal", "Pendapatan tahun terakhir vs sebelumnya; turun ≤ 5% = setengah poin"),
  );

  // 7. EPS stabil/meningkat (10)
  const eps = f?.trailingEps ?? null;
  const epsGrowth = f?.earningsGrowth ?? null;
  list.push(
    eps == null
      ? NA("eps", "EPS", "Positif & tidak menurun", 10, SRC_YH, ttm, "EPS TTM + pertumbuhan laba YoY kuartal", "EPS tidak tersedia.")
      : ind(
          "eps",
          "EPS",
          "Positif & tidak menurun",
          10,
          `${eps.toLocaleString("id-ID", { maximumFractionDigits: 2 })}${epsGrowth != null ? ` (laba YoY ${fmtPct(epsGrowth)})` : ""}`,
          eps <= 0 ? 0 : epsGrowth == null || epsGrowth >= 0 ? 10 : 5,
          "OK",
          SRC_YH,
          ttm,
          "EPS TTM positif; menurun bila pertumbuhan laba YoY kuartal negatif",
        ),
  );

  // 8. Kualitas audit (10) — tidak tersedia di sumber data
  list.push(NA("audit", "Opini audit", "Tidak ada opini bermasalah", 10, "-", "-", "Opini auditor atas laporan tahunan", "Data opini audit tidak tersedia di sumber EzySaham."));

  // 9. Konsistensi laba (5): koefisien variasi laba tahunan
  if (yearly.length >= 3) {
    const e = yearly.map((y) => y.earnings!);
    const mean = e.reduce((a, b) => a + b, 0) / e.length;
    const sd = Math.sqrt(e.reduce((a, b) => a + (b - mean) ** 2, 0) / e.length);
    const cv = mean > 0 ? sd / mean : Infinity;
    const anyLoss = e.some((x) => x <= 0);
    list.push(
      ind("consistency", "Konsistensi laba", "Tidak terlalu fluktuatif", 5, anyLoss ? "Ada tahun rugi" : `CV ${cv.toFixed(2).replace(".", ",")}`, anyLoss ? 0 : cv <= 0.35 ? 5 : cv <= 0.6 ? 2.5 : 0, "OK", SRC_YH, yrPeriod, "Koefisien variasi laba tahunan (simpangan baku ÷ rata-rata); ≤ 0,35 stabil"),
    );
  } else {
    list.push(NA("consistency", "Konsistensi laba", "Tidak terlalu fluktuatif", 5, SRC_YH, yrPeriod, "Koefisien variasi laba tahunan", "Riwayat laba tahunan < 3 tahun."));
  }

  const relevant = list.filter((i) => i.status !== "NOT_APPLICABLE");
  const scored = relevant.filter((i) => i.status === "OK");
  const relevantWeight = relevant.reduce((a, i) => a + i.weight, 0);
  const availWeight = scored.reduce((a, i) => a + i.weight, 0);
  const score = availWeight ? Math.round((scored.reduce((a, i) => a + (i.points ?? 0), 0) / availWeight) * 100) : null;
  const coverage = relevantWeight ? Math.round((availWeight / relevantWeight) * 100) : 0;

  // ── Hard gates ──
  const gates: string[] = [];
  const reportDate = f?.mostRecentQuarter ?? null;
  const ageDays = reportDate ? (now.getTime() - new Date(reportDate).getTime()) / 86_400_000 : null;
  let unverified = false;
  if (!f || (!reportDate && !yearly.length)) {
    unverified = true;
    gates.push("Laporan keuangan tidak tersedia — status UNVERIFIED.");
  } else if (ageDays != null && ageDays > REPORT_MAX_AGE_DAYS) {
    unverified = true;
    gates.push(`Laporan kuartal terakhir ${reportDate} sudah ${Math.floor(ageDays)} hari — terlalu usang, status UNVERIFIED.`);
  }
  const negativeEquity = stock.pbv != null && stock.pbv < 0;
  if (negativeEquity) gates.push("Ekuitas negatif — tidak lolos sebagai kandidat investasi berkualitas.");
  if (!bank && f?.operatingCashflow != null && f.operatingCashflow <= 0)
    gates.push("Arus kas operasi negatif — laba belum didukung kas (penalti; riwayat berulang tidak dapat diverifikasi).");

  const status = negativeEquity ? "GATE FAIL" : unverified ? "UNVERIFIED" : coverage < 70 ? "PARTIAL DATA" : "OK";
  const reasons = [
    ...gates,
    ...scored
      .filter((i) => (i.points ?? 0) < i.weight)
      .map((i) => `${i.label}: ${i.value} (kriteria ${i.criterion}, ${formatPoints(i.points)}/${i.weight} poin).`),
    ...scored.filter((i) => i.points === i.weight).map((i) => `${i.label} memenuhi kriteria (${i.value}).`),
  ];

  return {
    score,
    coverage,
    indicators: list,
    reasons,
    category: score == null ? null : qualityCategory(score),
    status,
    gates,
    reportDate,
    fiscalYearEnd: f?.lastFiscalYearEnd ?? null,
  };
}

const formatPoints = (p: number | null) => (p == null ? "-" : Number.isInteger(p) ? String(p) : p.toFixed(1).replace(".", ","));
