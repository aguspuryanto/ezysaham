/**
 * Tipe bersama Stock Analysis Engine (Fundamental · Momentum · Risk · Verdict).
 * Lihat docs/FUNDAMENTAL_MOMENTUM.md untuk spesifikasi dan metodologi.
 */
import type { Tone } from "../stockVerdict";

export type { Tone };

/**
 * fakta = angka yang langsung dari data/perhitungan deterministik;
 * indikasi = tafsiran aturan atas fakta (bisa keliru);
 * hipotesis = skenario bersyarat ke depan (belum terjadi).
 */
export type EvidenceKind = "fakta" | "indikasi" | "hipotesis";

export interface Statement {
  kind: EvidenceKind;
  text: string;
}

/** OK = dihitung; N/A = data tidak tersedia (tidak dihitung, bukan nol); NOT_APPLICABLE = sengaja tidak dipakai. */
export type ItemStatus = "OK" | "N/A" | "NOT_APPLICABLE";

export interface ScoreItem {
  key: string;
  label: string;
  /** Nilai siap tampil; "N/A" bila tidak tersedia */
  value: string;
  /** Acuan penilaian singkat, mis. "≥ 15% penuh" */
  criterion: string;
  weight: number;
  /** Poin diperoleh (0…weight); null bila tidak dihitung */
  points: number | null;
  status: ItemStatus;
  source: string;
  note?: string;
}

export interface EngineResult {
  /** 0–100 dinormalisasi terhadap bobot yang datanya tersedia; null bila tidak ada data */
  score: number | null;
  /** Bobot tersedia ÷ bobot relevan × 100 */
  coverage: number;
  label: string;
  tone: Tone;
  items: ScoreItem[];
  notes: Statement[];
}

export type BreakoutStatus = "confirmed" | "unconfirmed" | "none" | "breakdown";

/** Angka momentum mentah — dipakai Risk & Verdict engine. null = tidak tersedia. */
export interface MomentumSnapshot {
  bars: number;
  asOf: string | null;
  price: number | null;
  ret1d: number | null;
  ret1w: number | null;
  ret1m: number | null;
  ema8: number | null;
  ema18: number | null;
  ema200: number | null;
  rsi: number | null;
  /** RSI 5 bar sebelumnya, untuk arah RSI */
  rsiPrev: number | null;
  rvol: number | null;
  /** VWAP 20 hari — aproksimasi dari harga tipikal harian (H+L+C)/3 × volume */
  vwap20: number | null;
  atr14: number | null;
  atrPct: number | null;
  /** Volatilitas tahunan dari return log harian 20 hari (%) */
  volAnnual: number | null;
  support: number | null;
  resistance: number | null;
  /** Pivot support/resistance lapis kedua (di bawah support / di atas resistance) */
  support2: number | null;
  resistance2: number | null;
  high20: number | null;
  low20: number | null;
  /** Posisi close dalam rentang hari itu (0 = di low, 1 = di high) */
  closePos: number | null;
  breakout: BreakoutStatus | null;
  /** Nilai transaksi rata-rata 20 hari (Rp) */
  adv20: number | null;
  zeroVolumeDays: number;
  /** Hari turun dengan volume ≥ 1,5× rata-rata dalam 20 hari terakhir */
  distributionDays: number;
}

export interface MomentumResult extends EngineResult {
  snapshot: MomentumSnapshot;
}

export interface FundamentalResult extends EngineResult {
  /** Tanggal akhir kuartal laporan terakhir */
  reportDate: string | null;
  /** Umur laporan dalam hari; null bila tidak diketahui */
  reportAgeDays: number | null;
  isFinancial: boolean;
}

export type RiskKey = "fundamental" | "liquidity" | "volatility" | "speculation" | "distribution" | "dataQuality";

export interface RiskItem {
  key: RiskKey;
  label: string;
  description: string;
  /** 0–100, makin tinggi makin berisiko; null bila tidak dapat dinilai */
  score: number | null;
  level: string;
  tone: Tone;
  reasons: Statement[];
  source: string;
}

export interface RiskResult {
  score: number | null;
  level: string;
  tone: Tone;
  items: RiskItem[];
}

export type StockClass = "Quality Uptrend" | "Quality Stock, Wait" | "Speculative Momentum" | "Potential Recovery" | "Avoid / High Risk";

export interface VerdictResult {
  verdict: StockClass;
  tone: Tone;
  /** Penjelasan singkat kelas verdict */
  description: string;
  /** Alasan penetapan, berlabel fakta/indikasi */
  reasons: Statement[];
  confidence: "Tinggi" | "Sedang" | "Rendah";
  bullish: Statement[];
  bearish: Statement[];
  invalidation: { bullish: string[]; bearish: string[] };
  investor: string;
  trader: string;
}

export interface AnalysisMeta {
  generatedAt: string;
  /** Tanggal candle terakhir yang dipakai Momentum Engine */
  priceAsOf: string | null;
  /** Tanggal penutupan Pasardana (PER, PBV, ROE, free float) */
  closeAsOf: string | null;
  /** Akhir kuartal laporan keuangan terakhir */
  reportDate: string | null;
  /** Waktu data fundamental diambil dari Yahoo */
  fundamentalsFetchedAt: string | null;
  sources: { label: string; detail: string }[];
}

export interface StockAnalysis {
  fundamental: FundamentalResult;
  momentum: MomentumResult;
  risk: RiskResult;
  verdict: VerdictResult;
  meta: AnalysisMeta;
}
