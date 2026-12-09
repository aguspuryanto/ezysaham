/**
 * Tipe EzySaham Investor Protection System (EIPS) — lihat docs/INVESTOR_PROTECTION.md.
 * Semua nilai dihitung deterministik dari data EzySaham; AI hanya menjelaskan.
 */
import type { Tone } from "../stockVerdict";

export type { Tone };

export type ProtectionStatus = "Low" | "Moderate" | "High" | "Critical" | "Data Insufficient";
export type AlertLevel = "CRITICAL" | "HIGH" | "MEDIUM";
/**
 * verified = dari daftar/pengumuman resmi (mis. daftar HSC BEI);
 * computed = dihitung dari data harga/laporan (indikasi, bukan pengumuman resmi);
 * not_checked = belum ada sumber data di EzySaham — periksa manual di sumber resmi.
 */
export type Certainty = "verified" | "computed" | "not_checked";
export type IndicatorStatus = "OK" | "N/A" | "NOT_APPLICABLE";

export type PillarKey = "fundamental" | "financial" | "information" | "technical" | "liquidity" | "valuation";

export interface ProtectionIndicator {
  key: string;
  label: string;
  /** Nilai aktual siap tampil; "N/A" bila tidak tersedia */
  value: string;
  /** Pembanding / ambang */
  threshold: string;
  weight: number;
  /** Poin diperoleh (0…weight); null bila tidak dihitung */
  points: number | null;
  status: IndicatorStatus;
  tone: Tone;
  /** Penjelasan bahasa sederhana */
  explanation: string;
  source: string;
  asOf: string | null;
  limitation?: string;
}

export interface ProtectionPillar {
  key: PillarKey;
  label: string;
  question: string;
  /** Bobot pilar dari 100 */
  weight: number;
  /** 0–100 dinormalisasi atas indikator yang datanya tersedia; null bila tidak ada data */
  score: number | null;
  /** Kelengkapan data pilar (%) */
  coverage: number;
  indicators: ProtectionIndicator[];
}

export interface ProtectionAlert {
  id: string;
  level: AlertLevel;
  title: string;
  /** Penyebab (fakta/angka) */
  cause: string;
  /** Dampak potensial */
  impact: string;
  /** Yang perlu dipertimbangkan — bukan perintah jual/beli */
  guidance: string;
  source: string;
  certainty: Certainty;
  /** Tanggal data yang memicu peringatan */
  detectedAt: string | null;
  active: boolean;
}

export interface CorporateItem {
  key: string;
  label: string;
  state: "detected" | "clear" | "not_checked";
  certainty: Certainty;
  detail: string;
  source: string;
  url?: string;
  asOf: string | null;
}

export interface ProtectionSource {
  label: string;
  detail: string;
  asOf: string | null;
}

export interface ProtectionResult {
  symbol: string;
  /** 0–100 setelah penyesuaian kelengkapan data; null bila Data Insufficient */
  score: number | null;
  /** Skor mentah sebelum penyesuaian kelengkapan */
  rawScore: number | null;
  status: ProtectionStatus;
  statusLabel: string;
  tone: Tone;
  /** Panduan sesuai pita skor */
  band: { label: string; guidance: string } | null;
  /** Kelengkapan data (%) */
  completeness: number;
  pillars: ProtectionPillar[];
  alerts: ProtectionAlert[];
  counts: Record<AlertLevel, number>;
  topRisks: string[];
  conclusion: string;
  /** Hal yang perlu diperiksa sebelum mengambil keputusan */
  checks: string[];
  corporate: CorporateItem[];
  /** Data yang tidak tersedia di sumber EzySaham (tidak dihitung, bukan nol) */
  dataGaps: string[];
  /** Data yang saling bertentangan antar sumber */
  conflicts: string[];
  /** Mengapa skor lain (fundamental, QLS, AQS) bisa berbeda dari skor ini */
  consistency: string[];
  explanation: {
    summary: string;
    facts: string[];
    risks: string[];
    impacts: string[];
    missing: string[];
    monitor: string[];
    sources: string[];
  };
  sources: ProtectionSource[];
  asOf: string | null;
  generatedAt: string;
}
