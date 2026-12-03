import type { Fundamentals, Stock } from "../types";
import { isFinancial } from "../entrySignal";
import { formatNumber, formatPercent } from "../format";
import { aggregate, isNum, item, ladder } from "./score";
import type { FundamentalResult, ScoreItem, Statement, Tone } from "./types";

/**
 * FUNDAMENTAL ENGINE — menilai kualitas bisnis dari laporan keuangan & rasio.
 * Sengaja TIDAK memakai pergerakan harga (return, tren, volume): kenaikan harga bukan bukti
 * perbaikan fundamental. Harga hanya masuk lewat PER & PBV (rasio valuasi).
 *
 * Bobot (total 100): pertumbuhan pendapatan 10, pertumbuhan laba 10, ROE 15, ROA 10, NPM 10,
 * DER 10, current ratio 5, PER 10, PBV 5, arus kas 10, kualitas dividen 5.
 * Emiten keuangan: DER, current ratio & arus kas operasi tidak dipakai (NOT_APPLICABLE).
 */

const SRC_PD = "Pasardana";
const SRC_YH = "Yahoo Finance";
/** Laporan lebih tua dari ini dianggap usang (kuartal + masa lapor). */
export const REPORT_STALE_DAYS = 200;

const pct = (v: number) => formatPercent(v, 1);
const pctPlain = (v: number) => formatPercent(v, 1, false);

/** YoY tahun terakhir dari data tahunan (fallback bila growth kuartalan tidak tersedia). */
function lastYearlyYoY(f: Fundamentals | null, key: "revenue" | "earnings"): { yoy: number; year: number } | null {
  const rows = (f?.yearly ?? []).filter((r) => isNum(r[key])).sort((a, b) => a.year - b.year);
  if (rows.length < 2) return null;
  const [prev, curr] = rows.slice(-2);
  const p = prev[key]!;
  const c = curr[key]!;
  if (p <= 0) return null; // persentase dari basis rugi menyesatkan
  return { yoy: ((c - p) / p) * 100, year: curr.year };
}

function growthItem(
  key: string,
  label: string,
  quarterly: number | null | undefined,
  f: Fundamentals | null,
  yearlyKey: "revenue" | "earnings",
  steps: [number, number][],
  criterion: string,
): ScoreItem {
  if (isNum(quarterly))
    return item(key, label, 10, ladder(quarterly, steps), `${pct(quarterly)} YoY`, criterion, SRC_YH, { note: "Pertumbuhan kuartal terakhir vs kuartal sama tahun lalu." });
  const y = lastYearlyYoY(f, yearlyKey);
  if (y) return item(key, label, 10, ladder(y.yoy, steps), `${pct(y.yoy)} (FY${y.year})`, criterion, SRC_YH, { note: "Data kuartalan tidak tersedia; memakai laporan tahunan." });
  return item(key, label, 10, null, "", criterion, SRC_YH);
}

/** Jumlah tahun kalender (dari 5 terakhir) yang ada pembagian dividen. */
export function dividendYears(history: { date: string; amount: number }[], now: Date): number {
  const y = now.getUTCFullYear();
  const years = new Set(history.filter((d) => d.amount > 0).map((d) => Number(d.date.slice(0, 4))));
  return [...years].filter((v) => v >= y - 4 && v <= y).length;
}

export function fundamentalEngine(stock: Stock, f: Fundamentals | null, now: Date = new Date()): FundamentalResult {
  const bank = isFinancial(stock);
  const items: ScoreItem[] = [];
  const notes: Statement[] = [];

  // 1. Pertumbuhan pendapatan & laba bersih
  items.push(growthItem("revenueGrowth", "Pertumbuhan pendapatan", f?.revenueGrowth, f, "revenue", [[10, 1], [5, 0.75], [0, 0.4]], "≥ 10% penuh · < 0% nol"));
  items.push(growthItem("earningsGrowth", "Pertumbuhan laba bersih", f?.earningsGrowth, f, "earnings", [[15, 1], [5, 0.75], [0, 0.4]], "≥ 15% penuh · < 0% nol"));

  // 2. Profitabilitas
  const roe = stock.roe;
  items.push(item("roe", "ROE", 15, isNum(roe) ? (roe <= 0 ? 0 : ladder(roe, [[15, 1], [10, 0.7], [5, 0.4]], 0.2)) : null, isNum(roe) ? pctPlain(roe) : "", "≥ 15% penuh", SRC_PD));
  const roa = f?.returnOnAssets;
  const roaSteps: [number, number][] = bank ? [[1.5, 1], [1, 0.7], [0.5, 0.4]] : [[8, 1], [5, 0.7], [2, 0.4]];
  items.push(
    item("roa", "ROA", 10, isNum(roa) ? (roa <= 0 ? 0 : ladder(roa, roaSteps, 0.2)) : null, isNum(roa) ? pctPlain(roa) : "", bank ? "≥ 1,5% penuh (bank)" : "≥ 8% penuh", SRC_YH),
  );
  const npm = f?.netMargin;
  items.push(item("npm", "Net profit margin (NPM)", 10, isNum(npm) ? (npm <= 0 ? 0 : ladder(npm, [[15, 1], [8, 0.7], [3, 0.4]], 0.2)) : null, isNum(npm) ? pctPlain(npm) : "", "≥ 15% penuh", SRC_YH));

  // 3. Struktur modal & likuiditas (tidak relevan untuk bank/lembaga keuangan)
  const der = f?.der;
  items.push(
    item("der", "DER", 10, isNum(der) ? (der < 0 ? 0 : der < 50 ? 1 : der < 100 ? 0.7 : der < 200 ? 0.3 : 0) : null, isNum(der) ? pctPlain(der) : "", "< 50% penuh · ≥ 200% nol", SRC_YH, {
      status: bank ? "NOT_APPLICABLE" : undefined,
      note: bank ? "Emiten keuangan: utang adalah bahan baku bisnis (dana pihak ketiga)." : undefined,
    }),
  );
  const cr = f?.currentRatio;
  items.push(
    item("currentRatio", "Current ratio", 5, isNum(cr) ? ladder(cr, [[1.5, 1], [1, 0.6]]) : null, isNum(cr) ? `${formatNumber(cr, 2)}×` : "", "≥ 1,5× penuh · < 1× nol", SRC_YH, {
      status: bank ? "NOT_APPLICABLE" : undefined,
    }),
  );

  // 4. Valuasi
  const per = stock.peRatio;
  items.push(
    item(
      "per",
      "PER",
      10,
      isNum(per) ? (per <= 0 ? 0 : per <= 10 ? 1 : per <= 15 ? 0.8 : per <= 25 ? 0.5 : per <= 40 ? 0.2 : 0) : null,
      isNum(per) ? (per <= 0 ? "Negatif (rugi)" : `${formatNumber(per, 1)}×`) : "",
      "≤ 10× penuh · rugi/> 40× nol",
      SRC_PD,
    ),
  );
  const pbv = stock.pbv;
  items.push(
    item("pbv", "PBV", 5, isNum(pbv) ? (pbv <= 0 ? 0 : pbv <= 1 ? 1 : pbv <= 2 ? 0.7 : pbv <= 4 ? 0.4 : 0.1) : null, isNum(pbv) ? `${formatNumber(pbv, 2)}×` : "", "≤ 1× penuh · ekuitas negatif nol", SRC_PD),
  );

  // 5. Arus kas
  const ocf = f?.operatingCashflow;
  const fcf = f?.freeCashflow;
  const cashValue = isNum(ocf) ? `OCF ${ocf > 0 ? "positif" : "negatif"}${isNum(fcf) ? ` · FCF ${fcf > 0 ? "positif" : "negatif"}` : " · FCF N/A"}` : "";
  items.push(
    item("cashflow", "Arus kas (OCF & FCF)", 10, isNum(ocf) ? (ocf <= 0 ? 0 : !isNum(fcf) ? 0.8 : fcf > 0 ? 1 : 0.6) : null, cashValue, "OCF & FCF positif penuh", SRC_YH, {
      status: bank ? "NOT_APPLICABLE" : undefined,
      note: bank ? "Arus kas operasi bank berfluktuasi mengikuti dana nasabah, tidak mencerminkan kualitas." : "Data TTM; riwayat multi-tahun tidak tersedia.",
    }),
  );

  // 6. Kualitas dividen: konsistensi 5 tahun + payout ratio sehat
  if (!f) items.push(item("dividend", "Kualitas dividen", 5, null, "", "Rutin 5/5 tahun & payout 20–80%", SRC_YH));
  else {
    const yrs = dividendYears(f.dividendHistory, now);
    const pr = f.payoutRatio;
    const consistency = yrs / 5;
    const payoutF = !isNum(pr) || pr <= 0 ? null : pr >= 20 && pr <= 80 ? 1 : pr > 100 ? 0 : 0.5;
    const frac = payoutF == null ? consistency : 0.6 * consistency + 0.4 * payoutF;
    items.push(
      item("dividend", "Kualitas dividen", 5, frac, `${yrs}/5 tahun${isNum(pr) && pr > 0 ? ` · payout ${pctPlain(pr)}` : ""}`, "Rutin 5/5 tahun & payout 20–80%", SRC_YH, {
        note: yrs === 0 ? "Tidak ada pembagian dividen tercatat dalam 5 tahun (atau data riwayat tidak tersedia)." : undefined,
      }),
    );
  }

  const { score, coverage } = aggregate(items);

  // Umur laporan
  const reportDate = f?.mostRecentQuarter ?? null;
  const reportAgeDays = reportDate ? Math.floor((now.getTime() - new Date(reportDate).getTime()) / 86_400_000) : null;

  // Catatan fakta (angka menonjol) & indikasi (tafsiran)
  const by = (k: string) => items.find((i) => i.key === k)!;
  for (const k of ["earningsGrowth", "revenueGrowth", "roe", "npm", "der", "cashflow"]) {
    const it = by(k);
    if (it.status === "OK") notes.push({ kind: "fakta", text: `${it.label}: ${it.value} (${it.source}).` });
  }
  if (isNum(per) && per <= 0) notes.push({ kind: "fakta", text: "PER negatif — perusahaan membukukan rugi pada periode terakhir." });
  const missing = items.filter((i) => i.status === "N/A").map((i) => i.label);
  if (missing.length) notes.push({ kind: "fakta", text: `Data tidak tersedia (tidak dihitung, bukan nol): ${missing.join(", ")}.` });
  if (reportAgeDays != null && reportAgeDays > REPORT_STALE_DAYS)
    notes.push({ kind: "indikasi", text: `Laporan terakhir berumur ${reportAgeDays} hari — kondisi terkini bisa sudah berbeda.` });

  const strong = items.filter((i) => i.status === "OK" && i.points != null && i.points >= i.weight * 0.7).length;
  const weak = items.filter((i) => i.status === "OK" && i.points != null && i.points <= i.weight * 0.2).length;
  if (score != null)
    notes.push({ kind: "indikasi", text: `${strong} indikator kuat dan ${weak} indikator lemah dari ${items.filter((i) => i.status === "OK").length} yang datanya tersedia.` });

  const { label, tone } = fundamentalLabel(score, coverage);
  return { score, coverage, label, tone, items, notes, reportDate, reportAgeDays, isFinancial: bank };
}

export function fundamentalLabel(score: number | null, coverage: number): { label: string; tone: Tone } {
  if (score == null) return { label: "Data tidak tersedia", tone: "neutral" };
  const base: { label: string; tone: Tone } =
    score >= 75 ? { label: "Sangat kuat", tone: "good" } : score >= 60 ? { label: "Kuat", tone: "good" } : score >= 45 ? { label: "Moderat", tone: "warn" } : { label: "Lemah", tone: "bad" };
  return coverage < 50 ? { label: `${base.label} (data terbatas)`, tone: base.tone === "good" ? "warn" : base.tone } : base;
}
