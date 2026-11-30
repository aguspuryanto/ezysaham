/**
 * Tipe bersama EzySaham Quality & Liquidity Screening Engine (QLS).
 * Lihat docs/QLS.md untuk metodologi lengkap.
 */

/**
 * OK = dihitung dari data; NOT_APPLICABLE = sengaja tidak dipakai untuk sektor ini (mis. DER bank);
 * N/A = data tidak tersedia di sumber (tidak dihitung, bukan nol); UNVERIFIED = data ada tapi tidak bisa dipercaya (mis. usang).
 */
export type DataStatus = "OK" | "NOT_APPLICABLE" | "N/A" | "UNVERIFIED";

export interface Indicator {
  key: string;
  label: string;
  /** Nilai siap tampil, "N/A" bila tidak tersedia */
  value: string;
  /** Kriteria lolos, mis. "≥ 10%" */
  criterion: string;
  /** Bobot maksimum di lapisannya */
  weight: number;
  /** Poin yang diperoleh; null = tidak dihitung */
  points: number | null;
  status: DataStatus;
  source: string;
  period: string;
  method: string;
  note?: string;
}

export interface LayerScore {
  /** 0–100 dinormalisasi terhadap bobot yang datanya tersedia; null bila tidak ada data */
  score: number | null;
  /** Bobot tersedia ÷ bobot yang relevan × 100 */
  coverage: number;
  indicators: Indicator[];
  /** Alasan & catatan, urut dari yang paling menentukan */
  reasons: string[];
}

export type QualityCategory = "Excellent Quality" | "Good Quality" | "Moderate Quality" | "Poor Quality";
export type QualityStatus = "OK" | "PARTIAL DATA" | "UNVERIFIED" | "GATE FAIL";

export interface QualityResult extends LayerScore {
  category: QualityCategory | null;
  status: QualityStatus;
  /** Hard gate yang terpicu */
  gates: string[];
  reportDate: string | null;
  fiscalYearEnd: string | null;
}

export type LiquidityStatus = "PASS" | "REVIEW" | "REJECT";

export interface LiquidityResult extends LayerScore {
  status: LiquidityStatus;
  gates: string[];
  adv20: number | null;
  medianAdv20: number | null;
}

export type FomoStatus = "HEALTHY TREND" | "WAIT PULLBACK" | "EXTENDED" | "HIGH FOMO RISK" | "TREND WEAKENING" | "DATA TIDAK LENGKAP";

export interface TechnicalSnapshot {
  close: number;
  ema20: number | null;
  ema50: number | null;
  ema200: number | null;
  rsi14: number | null;
  rvol: number | null;
  atr14: number | null;
  distEma20: number | null;
  distEma50: number | null;
  change5d: number | null;
  change20d: number | null;
  /** Support/resistance terdekat dari pivot harga */
  support: number | null;
  resistance: number | null;
}

export interface FomoResult {
  status: FomoStatus;
  /** 0–100, makin tinggi makin tidak ideal untuk entry */
  risk: number | null;
  flags: string[];
  indicators: Indicator[];
  reasons: string[];
  tech: TechnicalSnapshot | null;
}

export type EntryStrategy = "Pullback Entry" | "Breakout Entry" | "Support Rebound";

export interface StrategyCheck {
  strategy: EntryStrategy;
  conditions: { label: string; met: boolean }[];
  /** Persentase kondisi terpenuhi */
  score: number;
}

export interface EntryPlan {
  strategy: EntryStrategy;
  zoneLow: number;
  zoneHigh: number;
  entry: number;
  stopLoss: number;
  tp1: number;
  tp2: number;
  tp3: number;
  /** Risiko per lembar (entry − stop loss) */
  risk: number;
  /** Risiko dalam % dari entry */
  riskPct: number;
  reason: string;
  invalidation: string[];
}

export interface EntryResult {
  eligible: boolean;
  /** Alasan tidak memenuhi syarat Entry Finder */
  blockers: string[];
  checks: StrategyCheck[];
  /** Skor kualitas setup teknikal terbaik (0–100) untuk QLS */
  score: number | null;
  plan: EntryPlan | null;
  /** Kenapa setup yang ada tidak menghasilkan plan (mis. stop terlalu lebar) */
  notes: string[];
}

export type QlsCategory = "Premium Candidate" | "Quality Candidate" | "Watchlist" | "Not Qualified";
export type QlsVerdict = "KANDIDAT ENTRY" | "PANTAU" | "TUNGGU" | "TIDAK LOLOS";

export interface QlsResult {
  symbol: string;
  asOf: string | null;
  qls: number | null;
  category: QlsCategory | null;
  verdict: QlsVerdict;
  /** Penjelasan verdict, termasuk hard gate yang mengalahkan skor */
  verdictReason: string;
  partialData: boolean;
  breakdown: { key: "quality" | "liquidity" | "fomo" | "entry"; label: string; weight: number; score: number | null }[];
  quality: QualityResult;
  liquidity: LiquidityResult;
  fomo: FomoResult;
  entry: EntryResult;
}

/** Baris ringkas untuk tabel screener (bisa diserialisasi ke client). */
export interface QlsRow {
  symbol: string;
  name: string;
  sector: string;
  price: number;
  qls: number | null;
  category: QlsCategory | null;
  verdict: QlsVerdict;
  partialData: boolean;
  quality: { score: number | null; status: QualityStatus; category: QualityCategory | null };
  liquidity: { score: number | null; status: LiquidityStatus; adv20: number | null };
  fomo: { status: FomoStatus; risk: number | null };
  entry: { score: number | null; strategy: EntryStrategy | null; entry: number | null; rr: string | null };
}
