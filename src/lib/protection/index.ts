import type { Candle, Fundamentals, Stock } from "../types";
import type { StockAnalysis } from "../stockAnalysis";
import type { PriceCheck } from "../priceCheck";
import type { Suspension } from "../suspension";
import type { QlsResult } from "../qls/types";
import { isFinancial } from "../entrySignal";
import { isHsc, HSC_ANNOUNCEMENT } from "../hsc";
import { calcSMA } from "../indicators";
import { REPORT_STALE_DAYS } from "../stockAnalysis/fundamental";
import { formatNumber, formatPercent, formatPrice, formatRupiah } from "../format";
import type {
  AlertLevel,
  CorporateItem,
  IndicatorStatus,
  PillarKey,
  ProtectionAlert,
  ProtectionIndicator,
  ProtectionPillar,
  ProtectionResult,
  ProtectionSource,
  ProtectionStatus,
  Tone,
} from "./types";

export * from "./types";

/**
 * EZYSAHAM INVESTOR PROTECTION SYSTEM (EIPS) — docs/INVESTOR_PROTECTION.md.
 *
 * Bukan mesin prediksi harga atau sinyal beli/jual. Menjawab: seberapa besar risiko yang teridentifikasi,
 * apa tanda bahayanya, seberapa lengkap datanya, dan apa yang perlu diperiksa sebelum memutuskan.
 *
 * Skor 100 poin = Fundamental 30 · Risiko keuangan 20 · Informasi & korporasi 20 · Teknikal 15 ·
 * Likuiditas & volatilitas 10 · Valuasi 5. Data yang tidak tersedia TIDAK dihitung nol: skor pilar
 * dinormalisasi atas bobot yang tersedia, lalu skor akhir ditarik ke 50 sebanding kekurangan data
 * (agar saham dengan data sedikit tidak otomatis bernilai tinggi).
 *
 * Aturan pengaman: peringatan CRITICAL → status Critical tanpa memandang skor;
 * kelengkapan < 50% atau data fundamental kosong → Data Insufficient (skor tidak ditampilkan).
 */

export const PILLAR_WEIGHTS: Record<PillarKey, number> = {
  fundamental: 30,
  financial: 20,
  information: 20,
  technical: 15,
  liquidity: 10,
  valuation: 5,
};

/** Kelengkapan minimum agar skor ditampilkan. */
export const MIN_COMPLETENESS = 50;
/** Kelengkapan di atas ini tidak lagi menarik skor ke 50. */
const FULL_CONFIDENCE = 80;

export const IDX_DISCLOSURE_URL = "https://www.idx.co.id/id/perusahaan-tercatat/keterbukaan-informasi/";
export const idxProfileUrl = (symbol: string) => `https://www.idx.co.id/id/perusahaan-tercatat/profil-perusahaan-tercatat/${symbol}`;

const SRC_PD = "Pasardana (data penutupan)";
const SRC_YH = "Yahoo Finance (laporan keuangan)";
const SRC_EOD = "Candle harian EOD";
const SRC_SYS = "Perhitungan EzySaham";

const isNum = (v: number | null | undefined): v is number => v != null && Number.isFinite(v);
/** Huruf pertama kecil saja (singkatan seperti SMA20/HSC tetap). */
const lc = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const pct = (v: number, d = 1) => formatPercent(v, d, false);
const spct = (v: number, d = 1) => formatPercent(v, d, true);

function toneOf(fraction: number | null): Tone {
  if (fraction == null) return "neutral";
  return fraction >= 0.7 ? "good" : fraction >= 0.4 ? "warn" : "bad";
}

function ind(
  key: string,
  label: string,
  weight: number,
  fraction: number | null,
  value: string,
  threshold: string,
  explanation: string,
  source: string,
  asOf: string | null,
  opts: { status?: IndicatorStatus; limitation?: string } = {},
): ProtectionIndicator {
  const status: IndicatorStatus = opts.status ?? (fraction == null ? "N/A" : "OK");
  const f = status === "OK" && fraction != null ? clamp01(fraction) : null;
  return {
    key,
    label,
    weight,
    points: f == null ? null : Math.round(f * weight * 10) / 10,
    value: status === "OK" ? value : status === "NOT_APPLICABLE" ? "Tidak dipakai" : "N/A",
    threshold,
    status,
    tone: status === "OK" ? toneOf(f) : "neutral",
    explanation: status === "N/A" ? "Data tidak tersedia — tidak dihitung (bukan nol)." : explanation,
    source,
    asOf,
    limitation: opts.limitation,
  };
}

function pillar(key: PillarKey, label: string, question: string, indicators: ProtectionIndicator[]): ProtectionPillar {
  const relevant = indicators.filter((i) => i.status !== "NOT_APPLICABLE");
  const avail = relevant.filter((i) => i.status === "OK" && i.points != null);
  const wRel = relevant.reduce((a, i) => a + i.weight, 0);
  const wAvail = avail.reduce((a, i) => a + i.weight, 0);
  const coverage = wRel ? Math.round((wAvail / wRel) * 100) : 0;
  const score = wAvail ? Math.round((avail.reduce((a, i) => a + (i.points ?? 0), 0) / wAvail) * 100) : null;
  return { key, label, question, weight: PILLAR_WEIGHTS[key], score, coverage, indicators };
}

/** Sektor padat modal: DER wajar lebih tinggi. */
const capitalIntensive = (s: Pick<Stock, "sector">) => /properti|real estat|infrastruktur|transportasi/i.test(s.sector);

function band(score: number): { label: string; guidance: string } {
  if (score >= 85) return { label: "Risiko terukur", guidance: "Layak masuk daftar penelitian lebih lanjut." };
  if (score >= 70) return { label: "Cukup baik", guidance: "Periksa peringatan dan harga sebelum memutuskan." };
  if (score >= 55) return { label: "Waspada", guidance: "Jangan terburu-buru menambah posisi." };
  if (score >= 40) return { label: "Risiko tinggi", guidance: "Hindari posisi baru sampai masalahnya jelas." };
  return { label: "Risiko sangat tinggi", guidance: "Prioritaskan perlindungan modal." };
}

const STATUS_INFO: Record<ProtectionStatus, { label: string; tone: Tone }> = {
  Low: { label: "Risiko rendah", tone: "good" },
  Moderate: { label: "Risiko sedang", tone: "warn" },
  High: { label: "Risiko tinggi", tone: "bad" },
  Critical: { label: "Risiko kritis", tone: "bad" },
  "Data Insufficient": { label: "Data belum cukup", tone: "neutral" },
};

/** YoY laba/pendapatan tahunan terakhir dan rasio laba/pendapatan dua tahun terakhir. */
function yearlyStats(f: Fundamentals | null) {
  const rows = (f?.yearly ?? []).filter((r) => isNum(r.earnings)).sort((a, b) => a.year - b.year);
  const last = rows.at(-1) ?? null;
  const prev = rows.at(-2) ?? null;
  let earningsJump: number | null = null;
  let revenueJump: number | null = null;
  if (last && prev && isNum(prev.earnings) && prev.earnings > 0 && isNum(last.earnings)) {
    earningsJump = ((last.earnings - prev.earnings) / prev.earnings) * 100;
    if (isNum(prev.revenue) && prev.revenue > 0 && isNum(last.revenue)) revenueJump = ((last.revenue - prev.revenue) / prev.revenue) * 100;
  }
  const margin = (r: typeof last) => (r && isNum(r.revenue) && r.revenue > 0 && isNum(r.earnings) ? (r.earnings / r.revenue) * 100 : null);
  return {
    rows,
    last,
    positiveYears: rows.filter((r) => (r.earnings ?? 0) > 0).length,
    earningsJump,
    revenueJump,
    marginLast: margin(last),
    marginPrev: margin(prev),
  };
}

export interface ProtectionInput {
  stock: Stock;
  fundamentals: Fundamentals | null;
  analysis: StockAnalysis;
  candles: Candle[];
  suspension: Suspension | null;
  price?: PriceCheck | null;
  qls?: QlsResult | null;
  /** Skor Accumulation Quality (opsional, untuk penjelasan konsistensi) */
  aqsScore?: number | null;
  /** Estimasi ex-date berikutnya (hipotesis dari pola tahun lalu) */
  nextExDate?: string | null;
  now?: Date;
}

export function investorProtection(input: ProtectionInput): ProtectionResult {
  const { stock, fundamentals: f, analysis, suspension } = input;
  const now = input.now ?? new Date();
  const bank = isFinancial(stock);
  const closeAsOf = stock.lastDate?.slice(0, 10) ?? null;
  // EOD saja: abaikan candle intraday setelah tanggal penutupan Pasardana.
  const candles = closeAsOf ? input.candles.filter((c) => c.time.slice(0, 10) <= closeAsOf) : input.candles;
  const priceAsOf = candles.at(-1)?.time.slice(0, 10) ?? closeAsOf;
  const reportDate = analysis.fundamental.reportDate;
  const reportAge = analysis.fundamental.reportAgeDays;
  const finAsOf = reportDate ?? f?.fetchedAt?.slice(0, 10) ?? null;
  const s = analysis.momentum.snapshot;
  const y = yearlyStats(f);

  // ── A. Kesehatan fundamental (30) ─────────────────────────────────────
  const rg = f?.revenueGrowth;
  const eg = f?.earningsGrowth;
  const npm = f?.netMargin;
  const roe = stock.roe;
  const roa = f?.returnOnAssets;
  const ocf = f?.operatingCashflow;
  const fcf = f?.freeCashflow;
  const latestEarnings = y.last?.earnings ?? null;
  const profitable = isNum(latestEarnings) ? latestEarnings > 0 : isNum(stock.peRatio) ? stock.peRatio > 0 : null;

  const fundamental = pillar("fundamental", "Kesehatan fundamental", "Apakah bisnisnya sehat?", [
    ind("revenueGrowth", "Pertumbuhan pendapatan", 5, isNum(rg) ? (rg >= 10 ? 1 : rg >= 0 ? 0.6 : rg >= -10 ? 0.3 : 0) : null, isNum(rg) ? `${spct(rg)} YoY` : "", "≥ 10% sehat · < −10% buruk", isNum(rg) && rg < 0 ? "Pendapatan menyusut — cek apakah karena siklus industri atau kehilangan pasar." : "Pendapatan bertumbuh atau stabil.", SRC_YH, finAsOf),
    ind("earningsGrowth", "Pertumbuhan laba bersih", 5, isNum(eg) ? (eg >= 10 ? 1 : eg >= 0 ? 0.6 : eg >= -20 ? 0.3 : 0) : null, isNum(eg) ? `${spct(eg)} YoY` : "", "≥ 10% sehat · < −20% buruk", isNum(eg) && eg < -20 ? "Laba turun tajam dibanding tahun lalu." : "Laba tumbuh atau stabil. Ingat: laba naik belum tentu berasal dari bisnis inti.", SRC_YH, finAsOf),
    ind("netMargin", "Margin laba bersih", 5, isNum(npm) ? (npm <= 0 ? 0 : npm >= 10 ? 1 : npm >= 5 ? 0.7 : 0.4) : null, isNum(npm) ? pct(npm) : "", "≥ 10% sehat · ≤ 0% rugi", isNum(npm) && npm <= 0 ? "Perusahaan merugi pada periode terakhir." : "Porsi pendapatan yang tersisa menjadi laba.", SRC_YH, finAsOf),
    ind("roe", "ROE", 4, isNum(roe) ? (roe <= 0 ? 0 : roe >= 15 ? 1 : roe >= 8 ? 0.7 : 0.4) : null, isNum(roe) ? pct(roe) : "", "≥ 15% sehat · ≤ 0% buruk", "Seberapa efisien modal pemegang saham menghasilkan laba.", SRC_PD, closeAsOf),
    ind("roa", "ROA", 3, isNum(roa) ? (roa <= 0 ? 0 : roa >= (bank ? 1.5 : 8) ? 1 : roa >= (bank ? 1 : 4) ? 0.7 : 0.4) : null, isNum(roa) ? pct(roa) : "", bank ? "≥ 1,5% sehat (bank)" : "≥ 8% sehat", "Seberapa efisien seluruh aset menghasilkan laba.", SRC_YH, finAsOf),
    ind(
      "earningsQuality",
      "Kualitas laba (laba vs arus kas operasi)",
      5,
      bank ? null : isNum(ocf) && profitable != null ? (ocf > 0 && profitable ? 1 : ocf > 0 ? 0.5 : 0) : null,
      isNum(ocf) ? `Arus kas operasi ${ocf > 0 ? "positif" : "negatif"}${profitable == null ? "" : profitable ? ", laba positif" : ", rugi"}` : "",
      "Laba positif & arus kas operasi positif",
      isNum(ocf) && ocf <= 0 && profitable ? "Laba tercatat tetapi kas dari bisnis inti negatif — laba belum tentu berkualitas." : "Laba didukung uang tunai dari kegiatan usaha.",
      SRC_YH,
      finAsOf,
      { status: bank ? "NOT_APPLICABLE" : undefined, limitation: "Rincian laba nonrutin (penjualan aset, selisih kurs) tidak tersedia di sumber data." },
    ),
    ind("consistency", "Konsistensi laba (3–5 tahun)", 3, y.rows.length >= 3 ? y.positiveYears / y.rows.length : null, y.rows.length >= 3 ? `${y.positiveYears} dari ${y.rows.length} tahun laba` : "", "Laba setiap tahun", y.positiveYears < y.rows.length ? "Ada tahun rugi dalam beberapa tahun terakhir." : "Laba positif setiap tahun yang tersedia.", SRC_YH, finAsOf),
  ]);

  // ── B. Risiko keuangan (20) ───────────────────────────────────────────
  const der = f?.der;
  const cr = f?.currentRatio;
  const heavy = capitalIntensive(stock);
  const derFrac = isNum(der) ? (der < 0 ? 0 : der <= (heavy ? 100 : 50) ? 1 : der <= (heavy ? 150 : 100) ? 0.7 : der <= (heavy ? 250 : 200) ? 0.35 : 0) : null;
  const payout = f?.payoutRatio;
  const financial = pillar("financial", "Risiko keuangan", "Apakah utang dan arus kas terkendali?", [
    ind("der", "DER (utang ÷ modal)", 6, derFrac, isNum(der) ? pct(der, 0) : "", heavy ? "≤ 100% sehat · > 250% berisiko (sektor padat modal)" : "≤ 50% sehat · > 200% berisiko", isNum(der) && der > (heavy ? 250 : 200) ? "Utang jauh di atas modal — beban bunga & risiko pendanaan tinggi." : "Struktur utang dibanding modal sendiri.", SRC_YH, finAsOf, { status: bank ? "NOT_APPLICABLE" : undefined }),
    ind("currentRatio", "Current ratio", 4, isNum(cr) ? (cr >= 1.5 ? 1 : cr >= 1 ? 0.6 : 0.1) : null, isNum(cr) ? `${formatNumber(cr, 2)}×` : "", "≥ 1,5× sehat · < 1× berisiko", isNum(cr) && cr < 1 ? "Aset lancar lebih kecil dari utang jangka pendek." : "Kemampuan membayar kewajiban jangka pendek.", SRC_YH, finAsOf, { status: bank ? "NOT_APPLICABLE" : undefined }),
    ind("ocf", "Arus kas operasi (TTM)", 5, isNum(ocf) ? (ocf > 0 ? 1 : 0) : null, isNum(ocf) ? (ocf > 0 ? "Positif" : "Negatif") : "", "Positif", "Uang tunai yang dihasilkan bisnis inti dalam 12 bulan.", SRC_YH, finAsOf, { status: bank ? "NOT_APPLICABLE" : undefined }),
    ind("fcf", "Free cash flow (TTM)", 3, isNum(fcf) ? (fcf > 0 ? 1 : 0.3) : null, isNum(fcf) ? (fcf > 0 ? "Positif" : "Negatif") : "", "Positif", "Sisa kas setelah belanja modal — sumber dividen & pelunasan utang.", SRC_YH, finAsOf, { status: bank ? "NOT_APPLICABLE" : undefined }),
    ind("payout", "Payout ratio dividen", 2, isNum(payout) && payout > 0 ? (payout <= 80 ? 1 : payout <= 100 ? 0.5 : 0) : null, isNum(payout) ? pct(payout, 0) : "", "≤ 80% wajar · > 100% dividen melebihi laba", isNum(payout) && payout > 100 ? "Dividen lebih besar dari laba — sulit dipertahankan." : "Porsi laba yang dibagikan sebagai dividen.", SRC_YH, finAsOf, { status: !isNum(payout) || payout <= 0 ? "NOT_APPLICABLE" : undefined }),
  ]);

  // ── C. Risiko informasi & korporasi (20) ──────────────────────────────
  const hsc = isHsc(stock.symbol);
  const wk = stock.returns.week;
  const mo = stock.returns.month;
  const unusual = (isNum(wk) && Math.abs(wk) >= 35) || (isNum(mo) && Math.abs(mo) >= 70 && (s.rvol ?? 0) >= 3);
  const elevated = !unusual && ((isNum(wk) && Math.abs(wk) >= 20) || (isNum(mo) && Math.abs(mo) >= 40));
  const nonRecurring = isNum(y.earningsJump) && y.earningsJump >= 150 && (!isNum(y.revenueJump) || y.revenueJump < 30);
  const information = pillar("information", "Risiko informasi & korporasi", "Apakah ada kabar atau masalah material?", [
    ind("suspension", "Status perdagangan", 6, suspension ? 0 : 1, suspension ? `Terindikasi suspensi${suspension.idleDays != null ? ` (${suspension.idleDays} hari tanpa transaksi)` : ""}` : "Aktif diperdagangkan", "Aktif", suspension ? "Tidak ada transaksi beberapa hari — kemungkinan disuspensi. Saham tidak bisa dijual selama suspensi." : "Ada transaksi pada hari bursa terakhir.", "Pola transaksi (Pasardana & EOD)", closeAsOf, { limitation: "Dideteksi dari pola transaksi, bukan dari pengumuman suspensi BEI." }),
    ind("report", "Kebaruan laporan keuangan", 5, isNum(reportAge) ? (reportAge <= 120 ? 1 : reportAge <= REPORT_STALE_DAYS ? 0.5 : 0) : null, isNum(reportAge) ? `${reportDate} (${reportAge} hari lalu)` : "", `≤ 120 hari · > ${REPORT_STALE_DAYS} hari usang/terlambat`, isNum(reportAge) && reportAge > REPORT_STALE_DAYS ? "Laporan terbaru sudah lama — bisa terlambat dilaporkan atau sumber data belum diperbarui." : "Laporan keuangan cukup baru.", SRC_YH, finAsOf),
    ind("hsc", "Konsentrasi kepemilikan (HSC BEI)", 3, hsc ? 0.2 : 1, hsc ? "Masuk daftar HSC" : "Tidak masuk daftar HSC", "Tidak masuk daftar", hsc ? "10 pemegang saham terbesar menguasai ≥ 92,5% saham — harga mudah digerakkan sedikit pihak." : "Tidak tercantum dalam daftar HSC BEI terbaru.", `BEI ${HSC_ANNOUNCEMENT.number}`, HSC_ANNOUNCEMENT.date),
    ind("unusualMove", "Pergerakan harga tak biasa", 3, unusual ? 0 : elevated ? 0.5 : 1, `1 minggu ${isNum(wk) ? spct(wk) : "-"} · 1 bulan ${isNum(mo) ? spct(mo) : "-"}`, "|1 minggu| < 20% · |1 bulan| < 40%", unusual ? "Lonjakan/penurunan ekstrem — pola yang biasanya memicu UMA. Telusuri keterbukaan informasi." : "Pergerakan harga dalam batas wajar.", SRC_PD, closeAsOf, { limitation: "Indikasi dari data harga, bukan pengumuman UMA resmi BEI." }),
    ind("earningsJump", "Lonjakan laba tidak wajar", 3, isNum(y.earningsJump) ? (nonRecurring ? 0 : 1) : null, isNum(y.earningsJump) ? `Laba ${spct(y.earningsJump, 0)} · pendapatan ${isNum(y.revenueJump) ? spct(y.revenueJump, 0) : "N/A"}` : "", "Laba naik sejalan pendapatan", nonRecurring ? "Laba melonjak jauh lebih cepat dari pendapatan — mungkin ada pos nonrutin yang belum tentu berulang." : "Kenaikan laba sejalan dengan pendapatan.", SRC_YH, finAsOf),
  ]);

  // ── D. Tren & teknikal (15) ───────────────────────────────────────────
  const closes = candles.map((c) => c.close);
  const sma20 = calcSMA(closes, 20);
  const sma50 = calcSMA(closes, 50);
  const sma200 = calcSMA(closes, 200);
  const last = closes.at(-1) ?? null;
  const rsi = s.rsi;
  const brokeSupport = s.breakout === "breakdown" || (isNum(s.support) && isNum(last) && last < s.support);
  const technical = pillar("technical", "Tren & teknikal", "Apakah harga menunjukkan kondisi yang sehat?", [
    ind("priceSma20", "Harga vs SMA20", 3, isNum(sma20) && isNum(last) ? (last >= sma20 ? 1 : last >= sma20 * 0.97 ? 0.5 : 0) : null, isNum(sma20) && isNum(last) ? `${formatPrice(last)} vs ${formatPrice(sma20)}` : "", "Harga di atas SMA20", isNum(sma20) && isNum(last) && last < sma20 ? "Harga di bawah rata-rata 20 hari — tren jangka pendek melemah." : "Harga di atas rata-rata 20 hari.", SRC_EOD, priceAsOf),
    ind("sma20_50", "SMA20 vs SMA50", 3, isNum(sma20) && isNum(sma50) ? (sma20 >= sma50 ? 1 : 0.2) : null, isNum(sma20) && isNum(sma50) ? `${formatPrice(sma20)} vs ${formatPrice(sma50)}` : "", "SMA20 di atas SMA50", isNum(sma20) && isNum(sma50) && sma20 < sma50 ? "Rata-rata jangka pendek di bawah jangka menengah — tren menurun." : "Tren jangka menengah naik.", SRC_EOD, priceAsOf),
    ind("sma50_200", "SMA50 vs SMA200", 2, isNum(sma50) && isNum(sma200) ? (sma50 >= sma200 ? 1 : 0.3) : null, isNum(sma50) && isNum(sma200) ? `${formatPrice(sma50)} vs ${formatPrice(sma200)}` : "", "SMA50 di atas SMA200", "Arah tren jangka panjang.", SRC_EOD, priceAsOf),
    ind("rsi", "RSI 14", 2, isNum(rsi) ? (rsi >= 40 && rsi <= 70 ? 1 : (rsi >= 30 && rsi < 40) || (rsi > 70 && rsi <= 80) ? 0.5 : 0) : null, isNum(rsi) ? formatNumber(rsi, 0) : "", "40–70 sehat", isNum(rsi) && rsi < 40 ? "Momentum lemah." : isNum(rsi) && rsi > 70 ? "Sudah terlalu panas — rawan koreksi." : "Momentum wajar.", SRC_EOD, priceAsOf),
    ind("distribution", "Volume jual (hari distribusi)", 2, s.bars >= 20 ? (s.distributionDays <= 1 ? 1 : s.distributionDays <= 3 ? 0.5 : 0) : null, `${s.distributionDays} hari dalam 20 hari`, "≤ 1 hari", s.distributionDays > 3 ? "Beberapa hari turun dengan volume besar — tekanan jual." : "Tidak banyak hari turun bervolume besar.", SRC_EOD, priceAsOf, { limitation: "Volume tidak bisa membuktikan siapa yang menjual." }),
    ind("support", "Support bertahan", 3, isNum(s.support) || s.breakout === "breakdown" ? (brokeSupport ? 0 : 1) : null, isNum(s.support) ? `Support ${formatPrice(s.support)}` : "", "Tidak tembus support", brokeSupport ? "Harga menembus support — area pembeli sebelumnya tidak bertahan." : "Harga masih di atas support terdekat.", SRC_EOD, priceAsOf),
  ]);

  // ── E. Likuiditas & volatilitas (10) ──────────────────────────────────
  const adv = s.adv20;
  const ff = stock.freeFloat;
  const atrPct = s.atrPct;
  const liquidity = pillar("liquidity", "Likuiditas & volatilitas", "Apakah saham mudah diperdagangkan?", [
    ind("adv20", "Nilai transaksi rata-rata 20 hari", 4, isNum(adv) ? (adv >= 10e9 ? 1 : adv >= 5e9 ? 0.75 : adv >= 1e9 ? 0.4 : 0) : null, isNum(adv) ? `${formatRupiah(adv, true)}/hari` : "", "≥ Rp10 M/hari · < Rp1 M sulit dijual", isNum(adv) && adv < 1e9 ? "Transaksi tipis — saat panik, menjual bisa sulit atau harus jauh lebih murah." : "Cukup ramai diperdagangkan.", SRC_EOD, priceAsOf),
    ind("activeDays", "Konsistensi transaksi", 2, s.bars >= 20 ? (s.zeroVolumeDays === 0 ? 1 : s.zeroVolumeDays <= 2 ? 0.5 : 0) : null, `${s.zeroVolumeDays} hari tanpa transaksi (20 hari)`, "0 hari", s.zeroVolumeDays > 2 ? "Sering tidak ada transaksi." : "Rutin ada transaksi.", SRC_EOD, priceAsOf),
    ind("freeFloat", "Free float", 2, isNum(ff) ? (ff >= 15 ? 1 : ff >= 7.5 ? 0.5 : 0) : null, isNum(ff) ? pct(ff) : "", "≥ 15% · < 7,5% di bawah ketentuan BEI", isNum(ff) && ff < 15 ? "Saham beredar di publik sedikit — harga lebih mudah bergejolak." : "Porsi saham publik memadai.", SRC_PD, closeAsOf),
    ind("atr", "Volatilitas (ATR 14)", 2, isNum(atrPct) ? (atrPct <= 3 ? 1 : atrPct <= 5 ? 0.6 : atrPct <= 8 ? 0.3 : 0) : null, isNum(atrPct) ? `${pct(atrPct)}/hari` : "", "≤ 3%/hari · > 8% ekstrem", isNum(atrPct) && atrPct > 5 ? "Harga berayun besar setiap hari — risiko rugi cepat lebih tinggi." : "Ayunan harian wajar.", SRC_EOD, priceAsOf),
  ]);

  // ── F. Valuasi (5) ────────────────────────────────────────────────────
  const pc = input.price ?? null;
  const per = stock.peRatio;
  const valuation = pillar("valuation", "Valuasi", "Apakah harga masuk akal?", [
    ind("fairValue", "Harga vs nilai wajar", 3, pc && pc.status !== "unavailable" && isNum(per) && per > 0 ? (pc.status === "murah" ? 1 : pc.status === "wajar" ? 0.7 : 0.2) : null, pc ? `${pc.label}${isNum(pc.diffPct) ? ` (${spct(pc.diffPct, 0)} vs nilai wajar)` : ""}` : "", "Murah/Wajar", "Dibanding nilai wajar dari beberapa metode (PER/PBV sektor, Graham).", SRC_SYS, closeAsOf, { limitation: isNum(per) && per <= 0 ? "Perusahaan rugi — nilai wajar berbasis laba tidak dipaksakan." : undefined }),
    ind("perNormal", "Laba untuk valuasi", 2, isNum(per) ? (per > 0 ? (per <= 40 ? 1 : 0.4) : 0) : null, isNum(per) ? `PER ${formatNumber(per, 1)}×` : "", "PER positif & ≤ 40×", isNum(per) && per <= 0 ? "Rugi — PER tidak bermakna." : isNum(per) && per > 40 ? "PER sangat tinggi — harga sudah menuntut pertumbuhan besar." : "PER dalam rentang wajar.", SRC_PD, closeAsOf),
  ]);

  const pillars = [fundamental, financial, information, technical, liquidity, valuation];

  // ── Skor & kelengkapan ───────────────────────────────────────────────
  const completeness = Math.round(pillars.reduce((a, p) => a + p.weight * p.coverage, 0) / 100);
  const scored = pillars.filter((p) => p.score != null);
  const wScored = scored.reduce((a, p) => a + p.weight, 0);
  const rawScore = wScored ? Math.round(scored.reduce((a, p) => a + p.weight * (p.score ?? 0), 0) / wScored) : null;
  const confidence = Math.min(1, completeness / FULL_CONFIDENCE);
  const adjusted = rawScore == null ? null : Math.round(50 + (rawScore - 50) * confidence);

  // ── Peringatan ───────────────────────────────────────────────────────
  const alerts: ProtectionAlert[] = [];
  const add = (a: Omit<ProtectionAlert, "active">) => alerts.push({ ...a, active: true });

  if (suspension) {
    add({
      id: "suspension",
      level: "CRITICAL",
      title: "Terindikasi suspensi perdagangan",
      cause: `Tidak ada transaksi${suspension.idleDays != null ? ` selama ${suspension.idleDays} hari bursa` : ""}${suspension.lastTraded ? `; transaksi terakhir ${suspension.lastTraded}` : ""}.`,
      impact: "Saham tidak bisa dijual selama suspensi. Suspensi panjang dapat berujung delisting.",
      guidance: "Hentikan penambahan posisi. Cek pengumuman resmi BEI untuk alasan dan jadwal suspensi.",
      source: "Pola transaksi — konfirmasi di BEI",
      certainty: "computed",
      detectedAt: closeAsOf,
    });
  }
  const negEquity = isNum(stock.pbv) && stock.pbv < 0;
  const losing = profitable === false;
  if (negEquity && (losing || (isNum(ocf) && ocf <= 0))) {
    add({
      id: "goingConcern",
      level: "CRITICAL",
      title: "Indikasi masalah kelangsungan usaha",
      cause: `Ekuitas negatif (PBV ${formatNumber(stock.pbv, 2)}) disertai ${losing ? "rugi" : "arus kas operasi negatif"}.`,
      impact: "Utang melebihi aset; perusahaan bergantung pada pendanaan baru atau restrukturisasi.",
      guidance: "Hentikan penambahan posisi. Baca catatan kelangsungan usaha & opini auditor di laporan keuangan.",
      source: `${SRC_PD} & ${SRC_YH}`,
      certainty: "computed",
      detectedAt: finAsOf ?? closeAsOf,
    });
  } else if (negEquity) {
    add({ id: "negEquity", level: "HIGH", title: "Ekuitas negatif", cause: `PBV ${formatNumber(stock.pbv, 2)} — modal sendiri sudah habis.`, impact: "Risiko pendanaan dan dilusi tinggi.", guidance: "Tinjau ulang kepemilikan; periksa rencana restrukturisasi di keterbukaan informasi.", source: SRC_PD, certainty: "computed", detectedAt: closeAsOf });
  }
  if (isNum(eg) && eg <= -30) {
    add({ id: "earningsDrop", level: "HIGH", title: "Laba turun tajam", cause: `Laba bersih ${spct(eg)} dibanding periode sama tahun lalu.`, impact: "Valuasi bisa ikut turun dan dividen berisiko dipangkas.", guidance: "Baca penjelasan manajemen: penurunan sementara atau struktural?", source: SRC_YH, certainty: "computed", detectedAt: finAsOf });
  }
  if (losing) {
    add({ id: "loss", level: "HIGH", title: "Perusahaan merugi", cause: isNum(latestEarnings) ? `Laba bersih tahun buku ${y.last?.year} negatif.` : "PER negatif.", impact: "Modal terkikis bila rugi berlanjut; valuasi berbasis laba tidak berlaku.", guidance: "Jangan menambah posisi hanya karena harga turun. Periksa rencana pemulihan usaha.", source: isNum(latestEarnings) ? SRC_YH : SRC_PD, certainty: "computed", detectedAt: finAsOf ?? closeAsOf });
  }
  if (!bank && isNum(ocf) && ocf <= 0) {
    add({ id: "negOcf", level: "HIGH", title: profitable ? "Laba tidak didukung arus kas" : "Arus kas operasi negatif", cause: `Arus kas operasi 12 bulan terakhir negatif${isNum(fcf) && fcf <= 0 ? ", free cash flow juga negatif" : ""}.`, impact: "Kebutuhan pendanaan (utang/rights issue) bisa meningkat; kualitas laba dipertanyakan.", guidance: "Jangan menambah posisi sebelum penyebabnya jelas. Periksa piutang & persediaan di laporan keuangan.", source: SRC_YH, certainty: "computed", detectedAt: finAsOf });
  }
  if (!bank && isNum(der) && der > (heavy ? 250 : 200)) {
    add({ id: "highDebt", level: "HIGH", title: "Utang sangat tinggi", cause: `DER ${pct(der, 0)} (ambang ${heavy ? 250 : 200}% untuk sektor ini).`, impact: "Beban bunga besar; rentan bila suku bunga naik atau pendapatan turun.", guidance: "Periksa jadwal jatuh tempo utang dan kemampuan bayar bunga.", source: SRC_YH, certainty: "computed", detectedAt: finAsOf });
  }
  if (!bank && isNum(cr) && cr < 1) {
    add({ id: "lowCr", level: "HIGH", title: "Kewajiban jangka pendek melebihi aset lancar", cause: `Current ratio ${formatNumber(cr, 2)}×.`, impact: "Bisa kesulitan membayar utang yang jatuh tempo dalam setahun.", guidance: "Periksa rencana refinancing di laporan keuangan.", source: SRC_YH, certainty: "computed", detectedAt: finAsOf });
  }
  if (nonRecurring) {
    add({ id: "nonRecurring", level: "HIGH", title: "Laba melonjak tidak sejalan pendapatan", cause: `Laba tahunan ${spct(y.earningsJump!, 0)}, pendapatan ${isNum(y.revenueJump) ? spct(y.revenueJump, 0) : "tidak tersedia"}.`, impact: "Bisa berasal dari pos nonrutin (penjualan aset, selisih kurs) yang belum tentu berulang — PER terlihat murah secara semu.", guidance: "Baca catatan 'pendapatan lain-lain' di laporan keuangan sebelum menilai murah.", source: SRC_YH, certainty: "computed", detectedAt: finAsOf });
  }
  if (isNum(reportAge) && reportAge > REPORT_STALE_DAYS) {
    add({ id: "staleReport", level: "HIGH", title: "Laporan keuangan usang atau terlambat", cause: `Laporan terbaru per ${reportDate} (${reportAge} hari lalu).`, impact: "Penilaian fundamental bisa tidak mencerminkan kondisi terkini.", guidance: "Cek di BEI apakah laporan terbaru sudah terbit atau emiten terlambat melapor.", source: SRC_YH, certainty: "computed", detectedAt: reportDate });
  }
  if (s.distributionDays >= 4 && isNum(mo) && mo <= -10) {
    add({ id: "distribution", level: "HIGH", title: "Penurunan harga disertai volume jual besar", cause: `${s.distributionDays} hari distribusi dalam 20 hari; harga ${spct(mo)} sebulan.`, impact: "Tekanan jual berlanjut bisa menembus support berikutnya.", guidance: "Tinjau ulang batas rugi; jangan average down sebelum ada tanda pembalikan.", source: SRC_EOD, certainty: "computed", detectedAt: priceAsOf });
  }
  if (isNum(payout) && payout > 100) {
    add({ id: "payout", level: "HIGH", title: "Dividen melebihi laba", cause: `Payout ratio ${pct(payout, 0)}.`, impact: "Dividen setinggi ini sulit dipertahankan — rawan dipangkas.", guidance: "Jangan membeli hanya karena dividend yield tinggi.", source: SRC_YH, certainty: "computed", detectedAt: finAsOf });
  }
  if (unusual) {
    add({ id: "unusual", level: "HIGH", title: "Pergerakan harga ekstrem", cause: `Harga 1 minggu ${isNum(wk) ? spct(wk) : "-"}, 1 bulan ${isNum(mo) ? spct(mo) : "-"}.`, impact: "Pola seperti ini sering memicu UMA. UMA bukan bukti pelanggaran, tetapi tanda perlu menelusuri informasi.", guidance: "Cek pengumuman UMA & keterbukaan informasi di BEI sebelum bertransaksi.", source: SRC_PD, certainty: "computed", detectedAt: closeAsOf });
  }
  if (brokeSupport) {
    add({ id: "breakdown", level: "MEDIUM", title: "Support tertembus", cause: isNum(s.support) ? `Harga di bawah support ${formatPrice(s.support)}.` : "Status breakdown pada candle terakhir.", impact: "Area pembeli sebelumnya tidak bertahan; harga bisa mencari support lebih rendah.", guidance: "Evaluasi level invalidasi rencana transaksimu.", source: SRC_EOD, certainty: "computed", detectedAt: priceAsOf });
  }
  if (isNum(sma20) && isNum(last) && last < sma20) {
    add({ id: "belowSma20", level: "MEDIUM", title: "Harga di bawah SMA20", cause: `${formatPrice(last)} < SMA20 ${formatPrice(sma20)}.`, impact: "Tren jangka pendek melemah.", guidance: "Pantau lebih dekat; tunggu harga kembali di atas SMA20 sebelum menambah.", source: SRC_EOD, certainty: "computed", detectedAt: priceAsOf });
  }
  if (isNum(rsi) && rsi < 40) {
    add({ id: "weakRsi", level: "MEDIUM", title: "Momentum melemah", cause: `RSI 14 = ${formatNumber(rsi, 0)}.`, impact: "Pembeli belum dominan.", guidance: "Tunggu RSI berbalik naik.", source: SRC_EOD, certainty: "computed", detectedAt: priceAsOf });
  }
  if (isNum(s.rvol) && s.rvol < 0.5) {
    add({ id: "lowVolume", level: "MEDIUM", title: "Volume transaksi melemah", cause: `Volume ${formatNumber(s.rvol, 2)}× rata-rata 20 hari.`, impact: "Minat pasar menurun; pergerakan harga kurang meyakinkan.", guidance: "Pantau apakah volume kembali normal.", source: SRC_EOD, certainty: "computed", detectedAt: priceAsOf });
  }
  if (isNum(y.marginLast) && isNum(y.marginPrev) && y.marginPrev > 0 && y.marginLast < y.marginPrev * 0.8) {
    add({ id: "marginDown", level: "MEDIUM", title: "Margin laba menurun", cause: `Margin bersih tahunan ${pct(y.marginPrev)} → ${pct(y.marginLast)}.`, impact: "Biaya naik lebih cepat dari pendapatan, atau harga jual tertekan.", guidance: "Baca penjelasan manajemen tentang biaya & harga jual.", source: SRC_YH, certainty: "computed", detectedAt: finAsOf });
  }
  if (isNum(adv) && adv < 1e9) {
    add({ id: "illiquid", level: "MEDIUM", title: "Likuiditas rendah", cause: `Rata-rata transaksi ${formatRupiah(adv, true)}/hari.`, impact: "Sulit menjual dalam jumlah besar tanpa menekan harga, terutama saat pasar panik.", guidance: "Batasi ukuran posisi; gunakan antrean jual bertahap.", source: SRC_EOD, certainty: "computed", detectedAt: priceAsOf });
  }
  if (hsc) {
    add({ id: "hsc", level: "MEDIUM", title: "Kepemilikan sangat terkonsentrasi (HSC)", cause: `Tercantum di daftar HSC BEI (${HSC_ANNOUNCEMENT.number}).`, impact: "Harga mudah digerakkan segelintir pemegang saham; tidak dihitung di IHSG.", guidance: "Batasi porsi dana; waspadai lonjakan harga tanpa berita.", source: `BEI ${HSC_ANNOUNCEMENT.number}`, certainty: "verified", detectedAt: HSC_ANNOUNCEMENT.date });
  } else if (isNum(ff) && ff < 15) {
    add({ id: "lowFreeFloat", level: "MEDIUM", title: "Free float rendah", cause: `Free float ${pct(ff)}.`, impact: "Saham beredar di publik sedikit — harga lebih mudah bergejolak.", guidance: "Batasi ukuran posisi.", source: SRC_PD, certainty: "computed", detectedAt: closeAsOf });
  }

  const LEVEL_ORDER: Record<AlertLevel, number> = { CRITICAL: 0, HIGH: 1, MEDIUM: 2 };
  alerts.sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level]);
  const counts: Record<AlertLevel, number> = { CRITICAL: 0, HIGH: 0, MEDIUM: 0 };
  for (const a of alerts) counts[a.level]++;

  // ── Status ───────────────────────────────────────────────────────────
  const insufficient = completeness < MIN_COMPLETENESS || fundamental.score == null;
  let status: ProtectionStatus;
  if (counts.CRITICAL > 0) status = "Critical";
  else if (insufficient) status = "Data Insufficient";
  else {
    const sc = adjusted!;
    status = sc >= 70 ? "Low" : sc >= 55 ? "Moderate" : "High";
    // Skor tinggi tidak menghapus peringatan HIGH: minimal Moderate; ≥ 3 peringatan HIGH → High.
    if (counts.HIGH >= 3) status = "High";
    else if (counts.HIGH >= 1 && status === "Low") status = "Moderate";
  }
  const score = insufficient ? null : adjusted;

  // ── Konflik data ─────────────────────────────────────────────────────
  const conflicts: string[] = [];
  if (isNum(per) && isNum(latestEarnings) && (per > 0) !== (latestEarnings > 0) && per !== 0) {
    conflicts.push(`PER Pasardana ${formatNumber(per, 1)}× (${per > 0 ? "laba" : "rugi"}) berbeda arah dengan laba tahunan Yahoo FY${y.last?.year} (${latestEarnings > 0 ? "laba" : "rugi"}). Periode laporan kedua sumber mungkin berbeda.`);
  }
  if (isNum(roe) && isNum(roa) && (roe > 0) !== (roa > 0) && roe !== 0 && roa !== 0) {
    conflicts.push(`ROE (Pasardana ${pct(roe)}) dan ROA (Yahoo ${pct(roa)}) berbeda tanda — periksa laporan keuangan resmi.`);
  }

  // ── Data yang tidak tersedia ─────────────────────────────────────────
  const dataGaps = [
    "Gross profit margin, EPS historis & pertumbuhan piutang",
    "Interest coverage & jadwal jatuh tempo utang",
    "Perubahan jumlah saham beredar (dilusi)",
    "Rincian laba nonrutin",
    "Spread bid-ask",
    ...pillars.flatMap((p) => p.indicators.filter((i) => i.status === "N/A").map((i) => i.label)),
  ];

  // ── Monitor informasi korporasi ──────────────────────────────────────
  const idx = idxProfileUrl(stock.symbol);
  const notChecked = (key: string, label: string): CorporateItem => ({
    key,
    label,
    state: "not_checked",
    certainty: "not_checked",
    detail: "Belum ada sumber data otomatis — periksa keterbukaan informasi BEI.",
    source: "BEI — keterbukaan informasi",
    url: IDX_DISCLOSURE_URL,
    asOf: null,
  });
  const corporate: CorporateItem[] = [
    {
      key: "suspension",
      label: "Suspensi perdagangan",
      state: suspension ? "detected" : "clear",
      certainty: "computed",
      detail: suspension ? "Terindikasi dari pola tanpa transaksi. Konfirmasi di BEI." : "Ada transaksi pada hari bursa terakhir.",
      source: "Pola transaksi EOD",
      url: idx,
      asOf: closeAsOf,
    },
    {
      key: "hsc",
      label: "Saham HSC (konsentrasi kepemilikan)",
      state: hsc ? "detected" : "clear",
      certainty: "verified",
      detail: hsc ? "Tercantum dalam daftar HSC BEI." : "Tidak tercantum dalam daftar HSC BEI terbaru.",
      source: `BEI ${HSC_ANNOUNCEMENT.number}`,
      asOf: HSC_ANNOUNCEMENT.date,
    },
    {
      key: "report",
      label: "Laporan keuangan",
      state: isNum(reportAge) ? (reportAge > REPORT_STALE_DAYS ? "detected" : "clear") : "not_checked",
      certainty: isNum(reportAge) ? "computed" : "not_checked",
      detail: isNum(reportAge) ? `Periode terakhir ${reportDate}${reportAge > REPORT_STALE_DAYS ? " — usang/terlambat" : ""}.` : "Tanggal laporan tidak tersedia.",
      source: SRC_YH,
      url: idx,
      asOf: reportDate,
    },
    {
      key: "uma",
      label: "UMA (pergerakan tidak wajar)",
      state: unusual ? "detected" : "not_checked",
      certainty: unusual ? "computed" : "not_checked",
      detail: unusual ? "Pola harga ekstrem terdeteksi — periksa apakah BEI mengumumkan UMA." : "Status UMA resmi belum diperiksa otomatis. Pergerakan harga tidak ekstrem.",
      source: unusual ? SRC_PD : "BEI — pengumuman UMA",
      url: IDX_DISCLOSURE_URL,
      asOf: closeAsOf,
    },
    ...(input.nextExDate
      ? [
          {
            key: "dividend",
            label: "Agenda dividen (perkiraan)",
            state: "detected" as const,
            certainty: "computed" as const,
            detail: `Perkiraan ex-date berikutnya sekitar ${input.nextExDate} (hipotesis dari pola tahun lalu, bukan pengumuman).`,
            source: "Riwayat dividen Yahoo Finance",
            asOf: finAsOf,
          },
        ]
      : []),
    notChecked("audit", "Opini audit"),
    notChecked("notation", "Notasi khusus BEI"),
    notChecked("controller", "Perubahan pengendali / direksi"),
    notChecked("rights", "Rights issue / private placement"),
    notChecked("buyback", "Buyback"),
    notChecked("ma", "Akuisisi / divestasi / transaksi afiliasi"),
    notChecked("legal", "Gugatan, gagal bayar, restrukturisasi utang"),
  ];

  // ── Risiko utama, kesimpulan, checklist ──────────────────────────────
  const topRisks = alerts.slice(0, 3).map((a) => a.title);
  if (topRisks.length < 3) {
    const weak = pillars
      .filter((p) => p.score != null && p.score < 60)
      .sort((a, b) => (a.score ?? 0) - (b.score ?? 0))
      .map((p) => `${p.label} lemah (${p.score}/100)`);
    for (const w of weak) if (topRisks.length < 3) topRisks.push(w);
  }

  const statusInfo = STATUS_INFO[status];
  const bandInfo = score != null ? band(score) : null;
  let conclusion: string;
  if (status === "Critical") conclusion = `Ada tanda bahaya kritis: ${alerts.filter((a) => a.level === "CRITICAL").map((a) => lc(a.title)).join("; ")}. Skor lain tidak berlaku sampai masalah ini jelas.`;
  else if (status === "Data Insufficient") conclusion = `Data baru ${completeness}% lengkap — EzySaham belum bisa menilai risiko ${stock.symbol} secara layak. Lebih baik melewatkan peluang daripada membeli dengan informasi yang tidak lengkap.`;
  else if (status === "Low") conclusion = `Risiko yang teridentifikasi relatif terukur (${score}/100). Tetap periksa keterbukaan informasi dan tentukan batas rugi sebelum membeli.`;
  else if (status === "Moderate") conclusion = `Ada beberapa risiko yang perlu dipahami (${score}/100): ${topRisks.slice(0, 2).map(lc).join(", ") || "lihat rincian pilar"}. Jangan terburu-buru menambah posisi.`;
  else conclusion = `Risiko tinggi (${score}/100): ${topRisks.map(lc).join(", ")}. Hindari posisi baru sampai masalahnya jelas.`;

  const checks = [
    ...(counts.CRITICAL ? ["Selesaikan pemeriksaan peringatan kritis di sumber resmi (BEI) terlebih dahulu."] : []),
    "Baca keterbukaan informasi & aksi korporasi terbaru di BEI (belum diperiksa otomatis).",
    ...(isNum(reportAge) ? [`Baca laporan keuangan per ${reportDate}: sumber laba, arus kas, dan utang.`] : ["Laporan keuangan tidak tersedia — jangan menilai fundamental dari harga saja."]),
    ...(alerts.some((a) => a.id === "nonRecurring" || a.id === "negOcf") ? ["Pastikan laba berasal dari bisnis inti, bukan pos nonrutin."] : []),
    "Tentukan harga masuk dan batas rugi (stop loss) sebelum memasukkan order.",
    "Hitung berapa uang yang hilang bila skenario salah (lihat Position Sizing).",
  ];

  // ── Konsistensi antar skor ───────────────────────────────────────────
  const consistency: string[] = [];
  const fs = analysis.fundamental.score;
  if (fs != null) {
    consistency.push(`Skor fundamental ${fs}/100 hanya menilai kesehatan bisnis. Skor Proteksi Investor juga memasukkan risiko informasi, tren harga, likuiditas, dan valuasi — jadi bisa lebih rendah.`);
    if (fs >= 70 && (status === "High" || status === "Critical" || status === "Moderate")) {
      const drivers = pillars.filter((p) => p.key !== "fundamental" && p.score != null && p.score < 60).map((p) => `${lc(p.label)} ${p.score}/100`);
      consistency.push(`Fundamental bagus tetapi status ${statusInfo.label.toLowerCase()} karena: ${[...alerts.filter((a) => a.level !== "MEDIUM").map((a) => lc(a.title)), ...drivers].slice(0, 4).join("; ") || "peringatan di atas"}.`);
    }
  }
  if (input.qls) {
    consistency.push(`QLS ${input.qls.qls ?? "N/A"} (${input.qls.verdict}) menilai kelayakan entry trading: kualitas, likuiditas, FOMO, dan setup harga. ${input.qls.verdictReason}`);
  }
  if (input.aqsScore != null) {
    consistency.push(`AQS ${Math.round(input.aqsScore)}/100 menilai kualitas akumulasi dari pola harga-volume — bukan kesehatan perusahaan.`);
  }

  // ── Penjelasan (format: kesimpulan, fakta, risiko, dampak, data belum ada, pantau, sumber) ──
  const facts: string[] = [];
  if (isNum(rg)) facts.push(`Pendapatan ${spct(rg)} YoY.`);
  if (isNum(eg)) facts.push(`Laba bersih ${spct(eg)} YoY.`);
  if (!bank && isNum(ocf)) facts.push(`Arus kas operasi ${ocf > 0 ? "positif" : "negatif"}${isNum(fcf) ? `, free cash flow ${fcf > 0 ? "positif" : "negatif"}` : ""}.`);
  if (!bank && isNum(der)) facts.push(`DER ${pct(der, 0)}.`);
  if (isNum(sma20) && isNum(last)) facts.push(`Harga ${formatPrice(last)} ${last >= sma20 ? "di atas" : "di bawah"} SMA20 (${formatPrice(sma20)}).`);
  if (isNum(adv)) facts.push(`Transaksi rata-rata ${formatRupiah(adv, true)}/hari.`);
  if (isNum(ff)) facts.push(`Free float ${pct(ff)}${hsc ? "; masuk daftar HSC BEI" : ""}.`);

  const sources: ProtectionSource[] = [
    { label: "Pasardana", detail: "Harga penutupan, PER, PBV, ROE, free float", asOf: closeAsOf },
    { label: "Yahoo Finance", detail: "Laporan keuangan, arus kas, utang, dividen", asOf: finAsOf },
    { label: "Candle harian EOD", detail: "SMA, RSI, ATR, volume, support", asOf: priceAsOf },
    { label: "BEI", detail: `Daftar HSC (${HSC_ANNOUNCEMENT.number})`, asOf: HSC_ANNOUNCEMENT.date },
  ];

  return {
    symbol: stock.symbol,
    score,
    rawScore,
    status,
    statusLabel: statusInfo.label,
    tone: statusInfo.tone,
    band: bandInfo,
    completeness,
    pillars,
    alerts,
    counts,
    topRisks,
    conclusion,
    checks,
    corporate,
    dataGaps: [...new Set(dataGaps)],
    conflicts,
    consistency,
    explanation: {
      summary: conclusion,
      facts,
      risks: topRisks.length ? topRisks : ["Tidak ada risiko besar yang terdeteksi dari data yang tersedia."],
      impacts: alerts.filter((a) => a.level !== "MEDIUM").slice(0, 3).map((a) => a.impact),
      missing: ["Keterbukaan informasi, opini audit, notasi khusus, dan status UMA resmi belum diperiksa otomatis.", ...(conflicts.length ? ["Ada data yang bertentangan antar sumber."] : [])],
      monitor: [
        ...(isNum(s.support) ? [`Support ${formatPrice(s.support)} — jika tembus, area pembeli tidak bertahan.`] : []),
        ...(isNum(sma20) ? [`Posisi harga terhadap SMA20 (${formatPrice(sma20)}).`] : []),
        "Laporan keuangan kuartal berikutnya: pendapatan, laba, arus kas.",
        "Pengumuman BEI: aksi korporasi, UMA, suspensi.",
      ],
      sources: sources.map((x) => `${x.label}: ${x.detail}${x.asOf ? ` (per ${x.asOf})` : ""}`),
    },
    sources,
    asOf: closeAsOf,
    generatedAt: now.toISOString(),
  };
}

/** Skenario penurunan harga untuk posisi yang dimiliki (Portfolio Risk Monitor). */
export function drawdownScenarios(value: number, drops = [5, 10, 15, 20]) {
  return drops.map((d) => ({ dropPct: d, loss: (value * d) / 100 }));
}
