import type { EwsResult } from "./ews";
import type { PriceCheck } from "./priceCheck";
import { roundTick } from "./qls/technical";
import { SCALP, dailyVwap } from "./scalpingScreen";
import type { StockAnalysis, Tone } from "./stockAnalysis";
import type { StockReport, StyleFit, StyleKey } from "./stockReport";
import type { Suspension } from "./suspension";
import type { TradingPlan } from "./tradingPlan";
import type { Candle, Stock } from "./types";
import { formatPrice } from "./format";

/**
 * PANDUAN PER GAYA — satu jawaban per gaya: "Layak dipertimbangkan", "Tunggu", atau "Tidak cocok".
 *
 * Menggabungkan bahan yang sudah ada, bukan mesin penilaian baru:
 * - Kecocokan gaya (stockReport.styles) → apakah karakter saham sesuai gayanya.
 * - Trading plan → zona entry, batas rugi, target (swing).
 * - Kriteria screening sebelum pasar buka (scalpingScreen) → setup intraday sesi berikutnya.
 * - Murah/Mahal (priceCheck) → zona akumulasi jangka panjang.
 * - Penghalang: suspensi, peringatan kritis Proteksi Investor, verdict Avoid, Downside Risk Score EWS.
 *
 * Semua dari data penutupan (EOD). Bahan belajar, bukan rekomendasi transaksi.
 */

export type GuideStatus = "Layak dipertimbangkan" | "Tunggu" | "Tidak cocok";
export type GuideStyleKey = "intraday" | "swing" | "investasi";

export interface GuideLevel {
  label: string;
  value: string;
  tone?: Tone;
}

export interface StyleGuideItem {
  key: GuideStyleKey;
  label: string;
  horizon: string;
  status: GuideStatus;
  tone: Tone;
  /** Kalimat utama: mengapa statusnya begini */
  headline: string;
  /** Angka kunci gaya ini (kosong bila tidak relevan) */
  levels: GuideLevel[];
  /** Alasan pendukung, maks. 3 */
  reasons: string[];
  /** Kapan status bisa berubah / yang perlu ditunggu / kapan rencana batal */
  watch: string | null;
  /** Label untuk `watch`, mis. "Yang ditunggu", "Batal bila", "Evaluasi ulang bila" */
  watchLabel: string;
  note: string | null;
  fit: Pick<StyleFit, "rating" | "score">;
}

export interface StyleGuide {
  items: StyleGuideItem[];
  /** Gaya berstatus "Layak dipertimbangkan" */
  eligible: StyleGuideItem[];
  asOf: string | null;
}

const STATUS_TONE: Record<GuideStatus, Tone> = { "Layak dipertimbangkan": "good", Tunggu: "warn", "Tidak cocok": "bad" };
const isNum = (v: number | null | undefined): v is number => v != null && Number.isFinite(v);
const nf = (v: number, d = 1) => v.toLocaleString("id-ID", { minimumFractionDigits: d, maximumFractionDigits: d });
const rp = (v: number) => `Rp${formatPrice(v)}`;
/** Catatan data intraday — sekali di kartu, bukan per gaya. */
export const INTRADAY_NOTE = "Intraday dihitung dari data penutupan dan hanya berlaku untuk sesi berikutnya. Harga EzySaham tertunda ±10 menit dan antrean bid/offer tidak tersedia.";

/** Diskon terhadap nilai wajar (%) yang dianggap perlu dicek dulu (potensi value trap). */
export const DEEP_DISCOUNT = 50;
const EWS_RANK = { NORMAL: 0, WATCH: 1, "HIGH RISK": 2, DANGER: 3, EXTREME: 4 } as const;

function item(base: { key: GuideStyleKey; label: string; horizon: string; fit: StyleFit | undefined }, status: GuideStatus, headline: string, rest: Partial<Pick<StyleGuideItem, "levels" | "reasons" | "watch" | "watchLabel" | "note">> = {}): StyleGuideItem {
  return {
    key: base.key,
    label: base.label,
    horizon: base.horizon,
    status,
    tone: STATUS_TONE[status],
    headline,
    levels: rest.levels ?? [],
    reasons: (rest.reasons ?? []).slice(0, 3),
    watch: rest.watch ?? null,
    watchLabel: rest.watchLabel ?? (status === "Layak dipertimbangkan" ? "Batal bila" : "Yang ditunggu"),
    note: rest.note ?? null,
    fit: { rating: base.fit?.rating ?? "Kurang Cocok", score: base.fit?.score ?? 0 },
  };
}

export interface StyleGuideInput {
  /** Data penutupan Pasardana (EOD) */
  stock: Stock;
  /** Candle harian s.d. tanggal penutupan (tanpa candle sesi berjalan) */
  candles: Candle[];
  analysis: StockAnalysis;
  report: StockReport;
  plan: TradingPlan;
  price: PriceCheck;
  ews: EwsResult;
  protection: { critical: number; high: number };
  suspension: Suspension | null;
}

export function styleGuide(input: StyleGuideInput): StyleGuide {
  const { stock, candles, analysis: a, report, plan, price, ews, protection, suspension } = input;
  const fit = (k: StyleKey) => report.styles.find((s) => s.key === k);
  const ewsRank = ews.level ? EWS_RANK[ews.level] : 0;
  const ewsText = ews.level ? `Peringatan Dini ${ews.level} (skor ${ews.score}/100)` : "";
  const avoid = a.verdict.verdict === "Avoid / High Risk";

  // Penghalang yang berlaku untuk semua gaya.
  const hardBlock = suspension
    ? "Terindikasi suspensi atau tidak ada transaksi — cek pengumuman resmi BEI."
    : protection.critical > 0
      ? `Ada ${protection.critical} peringatan kritis di Proteksi Investor — periksa dulu sebelum menilai gaya apa pun.`
      : null;

  const items = [
    intraday(stock, candles, a, fit("scalping"), ewsRank, ewsText, hardBlock, avoid),
    swing(a, plan, fit("swing"), ewsRank, ewsText, hardBlock, avoid),
    investasi(a, price, fit("investasi"), ewsRank, ewsText, hardBlock, avoid),
  ];
  return { items, eligible: items.filter((i) => i.status === "Layak dipertimbangkan"), asOf: stock.lastDate };
}

// ── Intraday: rencana sesi berikutnya dari data penutupan ───────────────

function intraday(stock: Stock, candles: Candle[], a: StockAnalysis, f: StyleFit | undefined, ewsRank: number, ewsText: string, hardBlock: string | null, avoid: boolean): StyleGuideItem {
  const base = { key: "intraday" as const, label: "Intraday", horizon: "Sesi bursa berikutnya", fit: f };
  if (hardBlock) return item(base, "Tidak cocok", hardBlock);
  if (avoid) return item(base, "Tidak cocok", "Kesimpulan EzySaham Avoid / High Risk — risiko terlalu besar untuk keluar-masuk cepat.");
  if (f?.rating === "Kurang Cocok") return item(base, "Tidak cocok", "Karakter saham kurang cocok untuk intraday.", { reasons: f.reasons });

  const last = candles.at(-1);
  const vwap = dailyVwap(stock);
  const chg = stock.change;
  const value = stock.value;
  const reasons: string[] = [];
  reasons.push(`Nilai transaksi terakhir Rp${nf(value / 1e9, 0)} M (minimal Rp${SCALP.minValue / 1e9} M).`);
  if (isNum(vwap)) reasons.push(`Penutupan ${rp(stock.price)} ${stock.price > vwap ? "di atas" : "di bawah"} VWAP harian ${rp(vwap)}.`);
  reasons.push(`Perubahan terakhir ${chg > 0 ? "+" : ""}${nf(chg)}% (setup: +${SCALP.minChange}% s.d. +${SCALP.maxChange}%).`);

  if (ewsRank >= 2) return item(base, "Tunggu", `${ewsText}: tekanan jual masih tinggi.`, { reasons, watch: "skor Peringatan Dini turun ke WATCH atau lebih rendah." });
  if (value < SCALP.minValue) return item(base, "Tunggu", "Transaksi terakhir terlalu sepi untuk keluar-masuk cepat.", { reasons, watch: `nilai transaksi harian ≥ Rp${SCALP.minValue / 1e9} M.` });
  if (chg > SCALP.avoidChange) return item(base, "Tunggu", `Sudah naik ${nf(chg)}% — rawan aksi ambil untung di sesi berikutnya.`, { reasons, watch: "konsolidasi beberapa hari sebelum dinilai lagi." });
  if (!last || !isNum(vwap) || chg < SCALP.minChange || chg > SCALP.maxChange || stock.price <= vwap) {
    return item(base, "Tunggu", "Belum ada setup intraday: penutupan terakhir belum menunjukkan momentum.", {
      reasons,
      watch: `saham ditutup naik ${SCALP.minChange}–${SCALP.maxChange}% di atas VWAP harian dengan transaksi ≥ Rp${SCALP.minValue / 1e9} M.`,
    });
  }

  // Setup aktif: pemicu = tembus high hari terakhir; batas rugi = low hari itu, maks. 1× ATR di bawah pemicu.
  const trigger = roundTick(last.high + 1, "up");
  const atr = a.momentum.snapshot.atr14;
  const floor = isNum(atr) ? trigger - atr : last.low;
  const stop = roundTick(Math.max(last.low, floor, isNum(vwap) ? Math.min(vwap, trigger) * 0.995 : 0), "down");
  const risk = Math.max(1, trigger - stop);
  const target = roundTick(trigger + 1.5 * risk, "up");
  return item(base, "Layak dipertimbangkan", `Ditutup naik ${nf(chg)}% di atas VWAP dengan transaksi ramai — layak dipantau di awal sesi berikutnya.`, {
    levels: [
      { label: "Pemicu", value: rp(trigger) },
      { label: "Batas rugi", value: `${rp(stop)} (−${nf((risk / trigger) * 100)}%)`, tone: "bad" },
      { label: "Target", value: `${rp(target)} (+${nf(((target - trigger) / trigger) * 100)}%)`, tone: "good" },
    ],
    reasons,
    watch: `sesi dibuka langsung jauh di atas ${rp(trigger)} (gap besar), atau harga kembali di bawah VWAP ${rp(vwap)}.`,
  });
}

// ── Swing: trading plan yang sudah ada ─────────────────────────────────

function swing(a: StockAnalysis, plan: TradingPlan, f: StyleFit | undefined, ewsRank: number, ewsText: string, hardBlock: string | null, avoid: boolean): StyleGuideItem {
  const base = { key: "swing" as const, label: "Swing", horizon: "1–4 minggu", fit: f };
  if (hardBlock) return item(base, "Tidak cocok", hardBlock);
  if (avoid) return item(base, "Tidak cocok", "Kesimpulan EzySaham Avoid / High Risk.", { reasons: plan.blockers });
  if (f?.rating === "Kurang Cocok") return item(base, "Tidak cocok", f.reasons[0] ?? "Tren dan rasio untung-rugi belum mendukung swing.", { reasons: f.reasons.slice(1) });
  if (plan.priority === "Tunda / Risiko Tinggi") return item(base, "Tidak cocok", plan.priorityReason, { reasons: plan.blockers });

  const lv = plan.levels;
  const reasons = f?.reasons ?? [];
  if (!lv) return item(base, "Tunggu", "Zona entry dan batas rugi belum bisa dihitung dari data saat ini.", { reasons });
  const zone = `${rp(lv.entryZoneLow)}–${formatPrice(lv.entryZoneHigh)}`;
  const levels: GuideLevel[] = [
    { label: "Zona entry", value: zone },
    { label: "Batas rugi", value: `${rp(lv.stopLoss)} (−${nf(lv.stopLossPct)}%)`, tone: "bad" },
    { label: "Target", value: `${rp(lv.tp1)} · ${formatPrice(lv.tp2)}`, tone: "good" },
  ];

  if (ewsRank >= 2) return item(base, "Tunggu", `${ewsText}: tunggu tekanan jual mereda sebelum masuk.`, { levels, reasons, watch: "skor Peringatan Dini turun ke WATCH dan harga bertahan di zona entry." });
  if (plan.priceStatus === "above_max") return item(base, "Tunggu", `Harga sudah di atas maks. entry ${rp(lv.maxEntry)} — mengejar harga merusak rasio untung-rugi.`, { levels, reasons, watch: `koreksi ke zona entry ${zone}.` });
  if (plan.priceStatus === "below_zone") return item(base, "Tunggu", `Harga di bawah zona entry — pastikan support bertahan dulu.`, { levels, reasons, watch: `harga kembali ke ${zone} dan ditutup di atas ${rp(lv.stopLoss)}.` });
  if (plan.priceStatus === "unavailable") return item(base, "Tunggu", plan.priceStatusText, { levels, reasons });
  if (plan.priority !== "Prioritas Utama" && f?.rating !== "Sangat Cocok") {
    const r1 = plan.preChecks?.resistance.r1;
    return item(base, "Tunggu", "Harga di zona entry, tetapi setup belum terkonfirmasi.", {
      levels,
      reasons,
      watch: isNum(r1) && r1 > lv.entryZoneHigh ? `penutupan di atas resistance ${rp(r1)} dengan volume ≥ 1,5× rata-rata, atau candle pembalikan di zona entry.` : "candle pembalikan naik di zona entry dengan volume di atas rata-rata.",
    });
  }
  return item(base, "Layak dipertimbangkan", `Harga di zona entry (${setupName(plan.setupLabel)}) dengan batas rugi yang jelas.`, {
    levels,
    reasons,
    watch: `penutupan harian di bawah ${rp(lv.stopLoss)}, atau harga dibuka di atas maks. entry ${rp(lv.maxEntry)}.`,
    note: ewsRank === 1 ? "Peringatan Dini WATCH: mulai ada tanda pelemahan — gunakan porsi lebih kecil." : null,
  });
}

/** "Pullback / Pantau EMA 18 (Referensi)" → "pullback ke EMA18"; "Breakout Setup (Referensi)" → "breakout". */
export function setupName(label: string) {
  return label
    .replace(/\s*\(referensi\)/i, "")
    .replace(/\bsetup\b/gi, "")
    .replace(/\s*\/\s*pantau\s*/i, " ke ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase()
    .replace(/ema ?(\d+)/g, "EMA$1");
}

// ── Jangka panjang: fundamental + valuasi ──────────────────────────────

function investasi(a: StockAnalysis, price: PriceCheck, f: StyleFit | undefined, ewsRank: number, ewsText: string, hardBlock: string | null, avoid: boolean): StyleGuideItem {
  const base = { key: "investasi" as const, label: "Jangka Panjang", horizon: "Tahunan / dividen", fit: f };
  const reasons = f?.reasons ?? [];
  if (hardBlock) return item(base, "Tidak cocok", hardBlock);
  if (avoid) return item(base, "Tidak cocok", "Kesimpulan EzySaham Avoid / High Risk — fundamental atau data belum mendukung investasi.", { reasons });
  if (a.fundamental.tone === "bad") return item(base, "Tidak cocok", `Fundamental lemah (skor ${a.fundamental.score ?? "—"}/100) — bukan fondasi untuk investasi bertahun-tahun.`, { reasons });
  if (f?.rating === "Kurang Cocok") return item(base, "Tidak cocok", "Kualitas bisnis, laba, atau dividen belum cukup kuat untuk jangka panjang.", { reasons });

  const levels: GuideLevel[] = [];
  if (isNum(price.fair)) levels.push({ label: "Nilai wajar", value: rp(price.fair) });
  levels.push({ label: "Harga penutupan", value: `${rp(price.price)} · ${price.label}`, tone: price.tone });
  const watchFund = "laba turun dua kuartal berturut-turut atau dividen dipangkas — bukan karena harga turun sesaat.";

  if (price.status === "unavailable") return item(base, "Tunggu", "Nilai wajar belum dapat dihitung, jadi belum bisa dinilai murah atau mahal.", { levels, reasons, watch: "laporan keuangan berikutnya." });
  if (price.status === "mahal") {
    return item(base, "Tunggu", `Bisnisnya layak, tetapi harga ${nf(price.diffPct ?? 0)}% di atas nilai wajar.`, {
      levels,
      reasons,
      watch: isNum(price.fair) ? `harga mendekati ${rp(price.fair)} atau lebih rendah.` : null,
    });
  }
  // Diskon sangat besar biasanya berarti pasar meragukan laba (siklikal, sekali terjadi, atau ada masalah) — cek dulu.
  if (isNum(price.diffPct) && price.diffPct <= -DEEP_DISCOUNT) {
    return item(base, "Tunggu", `Harga ${nf(Math.abs(price.diffPct), 0)}% di bawah nilai wajar — diskon sebesar ini sering menandakan pasar meragukan labanya.`, {
      levels,
      reasons,
      watch: "pastikan laba bukan puncak siklus atau keuntungan sekali terjadi (tab Keuangan, Dividen & Proteksi Investor) sebelum menganggapnya murah.",
      watchLabel: "Cek dulu",
    });
  }
  if (ewsRank >= 3) return item(base, "Tunggu", `${ewsText}: harga sedang jatuh tajam — tunggu stabil sebelum mulai mencicil.`, { levels, reasons, watch: "skor Peringatan Dini turun di bawah DANGER sebelum mulai mencicil." });
  return item(base, "Layak dipertimbangkan", `Fundamental ${a.fundamental.label.toLowerCase()} dan harga ${price.label.toLowerCase()} dibanding nilai wajarnya.`, {
    levels,
    reasons,
    watch: watchFund,
    watchLabel: "Evaluasi ulang bila",
    note: ewsRank === 2 ? "Tekanan jual masih tinggi — cicil dalam beberapa tahap kecil, bukan sekaligus." : "Cicil bertahap (mis. 3 tahap) agar tidak membeli seluruhnya di satu harga.",
  });
}
