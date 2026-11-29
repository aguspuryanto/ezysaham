import type { EntrySignal, QualityCheck } from "./entrySignal";
import type { TechnicalSummary } from "./indicators";
import type { PhaseFlag } from "./phaseFlag";
import type { FomoResult } from "./fomoDetector";
import type { AqsResult } from "./aqs";
import type { ActionVerdict, AnomalyReport, RiskLevel } from "./anomaly";
import type { Stock } from "./types";
import { isFinancial } from "./entrySignal";
import { isHsc } from "./hsc";
import { formatNumber, formatPercent, formatRupiah } from "./format";

/**
 * Menyusun ringkasan "EzySaham Verdict" dan profil risiko dari hasil analisis yang SUDAH ada
 * (entrySignal, summarizeTechnicals, phaseFlag, fomoDetector, AQS, anomalyRules).
 * Tidak ada skor atau ambang baru untuk status utama — file ini hanya memetakan & merangkai.
 */

export type Tone = "good" | "warn" | "bad" | "neutral";

export interface Condition {
  label: string;
  value: string;
  detail: string;
  tone: Tone;
}

/** Label informatif (bukan instruksi transaksi) — sama dengan AnomalyCard & docs/VERDICT_LABEL.md. */
export const ACTION_LABEL: Record<ActionVerdict, { label: string; tone: Tone }> = {
  BUY: { label: "Kondisi Positif", tone: "good" },
  WATCH: { label: "Perlu Konfirmasi", tone: "warn" },
  AVOID: { label: "Waspada Risiko", tone: "bad" },
};

export const RISK_LABEL: Record<RiskLevel, { label: string; tone: Tone }> = {
  LOW: { label: "Rendah", tone: "good" },
  MEDIUM: { label: "Sedang", tone: "warn" },
  HIGH: { label: "Tinggi", tone: "bad" },
  EXTREME: { label: "Sangat tinggi", tone: "bad" },
};

/** Ganti kode internal (BUY/WATCH/AVOID, LOW…EXTREME) di teks alasan dengan label informatif. */
export const humanizeAction = (text: string) =>
  text
    .replace(/\b(BUY|WATCH|AVOID)\b/g, (v) => `"${ACTION_LABEL[v as ActionVerdict].label}"`)
    .replace(/\b(LOW|MEDIUM|HIGH|EXTREME)\b/g, (v) => RISK_LABEL[v as RiskLevel].label.toLowerCase());

/** Ambang sama dengan entrySignal (≥ 60 bagus, < 40 lemah). */
export function fundamentalCondition(signal: EntrySignal): Condition {
  const pass = signal.checks.filter((c) => c.status === "pass").length;
  if (!signal.checks.length)
    return { label: "Fundamental", value: "Data terbatas", detail: "Rasio keuangan belum tersedia.", tone: "neutral" };
  const detail = `Skor kualitas ${signal.quality} · ${pass}/${signal.checks.length} indikator baik`;
  if (signal.quality >= 60) return { label: "Fundamental", value: "Kuat", detail, tone: "good" };
  if (signal.quality >= 40) return { label: "Fundamental", value: "Cukup", detail, tone: "warn" };
  return { label: "Fundamental", value: "Lemah", detail, tone: "bad" };
}

/** Ambang MOS sama dengan entrySignal (diskon ≥ 10%, lebar ≥ 25%). */
export function valuationCondition(signal: EntrySignal): Condition {
  const m = signal.marginOfSafety;
  if (m == null)
    return { label: "Valuasi", value: "Belum dapat dinilai", detail: "Harga wajar tak bisa dihitung (laba/ekuitas negatif).", tone: "neutral" };
  const detail = m >= 0 ? `${formatPercent(m, 1, false)} di bawah harga wajar` : `${formatPercent(-m, 1, false)} di atas harga wajar`;
  if (m >= 25) return { label: "Valuasi", value: "Diskon lebar", detail, tone: "good" };
  if (m >= 10) return { label: "Valuasi", value: "Diskon", detail, tone: "good" };
  if (m >= -10) return { label: "Valuasi", value: "Wajar", detail, tone: "warn" };
  return { label: "Valuasi", value: "Premium", detail, tone: "bad" };
}

const FLAG_SHORT: Record<PhaseFlag["status"], string> = {
  accumulation: "pola akumulasi",
  neutral: "momentum belum kuat",
  fomo: "waspada FOMO",
  unknown: "pola belum terbaca",
};

export function technicalCondition(tech: TechnicalSummary | null, flag: PhaseFlag): Condition {
  if (!tech) return { label: "Teknikal", value: "Data kurang", detail: "Riwayat harga < 30 hari bursa.", tone: "neutral" };
  const detail = [tech.rsi != null ? `RSI ${tech.rsi.toFixed(0)}` : null, FLAG_SHORT[flag.status]].filter(Boolean).join(" · ");
  if (tech.trend === "bullish") return { label: "Teknikal", value: "Tren naik", detail, tone: flag.status === "fomo" ? "warn" : "good" };
  if (tech.trend === "bearish") return { label: "Teknikal", value: "Tren turun", detail, tone: "bad" };
  return { label: "Teknikal", value: "Sideways", detail, tone: "warn" };
}

export function riskCondition(report: AnomalyReport): Condition {
  const r = RISK_LABEL[report.risk.level];
  return { label: "Risiko", value: r.label, detail: `Keyakinan data ${report.confidence.level.toLowerCase()} (${report.confidence.pct}%)`, tone: r.tone };
}

export interface StockVerdict {
  overall: { label: string; tone: Tone; reason: string };
  summary: string;
  conditions: Condition[];
  positives: string[];
  risks: string[];
  invalidation: string[];
}

const uniq = (xs: string[]) => [...new Set(xs.filter(Boolean))];

export function stockVerdict(input: {
  signal: EntrySignal;
  tech: TechnicalSummary | null;
  flag: PhaseFlag;
  fomo: FomoResult | null;
  aqs: AqsResult;
  report: AnomalyReport;
}): StockVerdict {
  const { signal, tech, flag, fomo, aqs, report } = input;
  const fundamental = fundamentalCondition(signal);
  const valuation = valuationCondition(signal);
  const technical = technicalCondition(tech, flag);
  const risk = riskCondition(report);
  const action = ACTION_LABEL[report.action.verdict];

  const summary = `Fundamental ${fundamental.value.toLowerCase()}, valuasi ${valuation.value.toLowerCase()}, ${
    technical.value === "Data kurang" ? "data teknikal kurang" : `secara teknikal ${technical.value.toLowerCase()}`
  }, dengan risiko ${risk.value.toLowerCase()}.`;

  const positives: string[] = [];
  if (fundamental.tone === "good") positives.push(`Fundamental kuat — ${fundamental.detail.toLowerCase()}.`);
  if (signal.marginOfSafety != null && signal.marginOfSafety >= 10)
    positives.push(`Harga ${formatPercent(signal.marginOfSafety, 1, false)} di bawah estimasi harga wajar.`);
  if (tech?.trend === "bullish") positives.push("Tren naik: harga di atas SMA20 dan SMA20 di atas SMA50.");
  if (flag.status === "accumulation") positives.push(`Pola akumulasi terdeteksi (${flag.greenCount}/5 kriteria).`);
  if (aqs.score != null && aqs.score >= 65) positives.push(`AQS ${aqs.score} — ${aqs.category?.toLowerCase()}.`);
  if (tech?.macdCross === "golden") positives.push("MACD baru golden cross — tanda awal momentum naik.");
  for (const c of signal.checks) if (c.status === "pass" && positives.length < 3) positives.push(`${c.label}: ${c.text}`);

  const risks: string[] = [];
  for (const r of report.risk.reasons) if (!/Tidak ada anomali/i.test(r)) risks.push(`${r}.`);
  for (const w of fomo?.warnings ?? []) if (w.tone === "bad") risks.push(`${w.title}: ${w.text}`);
  if (tech?.trend === "bearish") risks.push("Tren turun: harga di bawah SMA20 dan SMA20 di bawah SMA50.");
  for (const f of aqs.riskFlags) risks.push(`${f} (AQS).`);

  return {
    overall: { label: action.label, tone: action.tone, reason: humanizeAction(report.action.reason) },
    summary,
    conditions: [fundamental, technical, valuation, risk],
    positives: uniq(positives).slice(0, 3),
    risks: uniq(risks).slice(0, 3),
    invalidation: report.action.invalidation.map(humanizeAction),
  };
}

// ── Profil risiko per kategori ───────────────────────────────────────────

export type RiskTier = "low" | "medium" | "high" | "unknown";

export interface RiskCategory {
  key: "financial" | "business" | "valuation" | "technical" | "liquidity" | "volatility";
  title: string;
  description: string;
  tier: RiskTier;
  reasons: string[];
  source: string;
}

export const RISK_TIER_LABEL: Record<RiskTier, { label: string; tone: Tone }> = {
  low: { label: "Rendah", tone: "good" },
  medium: { label: "Sedang", tone: "warn" },
  high: { label: "Tinggi", tone: "bad" },
  unknown: { label: "Data tidak tersedia", tone: "neutral" },
};

const pick = (checks: QualityCheck[], labels: string[]) => checks.filter((c) => labels.includes(c.label));

/** Status checklist (pass/warn/fail) entrySignal → tingkat risiko. */
function fromChecks(checks: QualityCheck[], strict: boolean): RiskTier {
  if (!checks.length) return "unknown";
  const fails = checks.filter((c) => c.status === "fail").length;
  const warns = checks.filter((c) => c.status === "warn").length;
  if (strict ? fails >= 1 : fails >= 2) return "high";
  if (fails >= 1 || warns >= (strict ? 1 : 2)) return "medium";
  return "low";
}

export function riskProfile(input: {
  stock: Stock;
  signal: EntrySignal;
  tech: TechnicalSummary | null;
  flag: PhaseFlag;
  fomo: FomoResult | null;
  report: AnomalyReport;
  avgValue20: number | null;
}): RiskCategory[] {
  const { stock: s, signal, tech, flag, fomo, report, avgValue20 } = input;
  const bank = isFinancial(s);
  const FIN = "Pasardana, Yahoo Finance";

  // Finansial: laba, utang, likuiditas jangka pendek
  const finChecks = pick(signal.checks, ["Laba positif", "Utang (DER)", "Likuiditas"]);
  const financial: RiskCategory = {
    key: "financial",
    title: "Risiko Finansial",
    description: "Kemampuan perusahaan membayar utang dan bertahan saat kondisi sulit.",
    tier: fromChecks(finChecks, true),
    reasons: [
      ...finChecks.filter((c) => c.status !== "pass").map((c) => c.text),
      ...(bank ? ["Emiten keuangan: DER & current ratio tidak dipakai karena bisnisnya mengelola dana pihak lain."] : []),
    ],
    source: FIN,
  };

  // Bisnis: profitabilitas & pertumbuhan
  const bizChecks = pick(signal.checks, ["ROE", "Net margin", "Pertumbuhan laba", "Pertumbuhan pendapatan"]);
  const business: RiskCategory = {
    key: "business",
    title: "Risiko Bisnis",
    description: "Apakah bisnis menghasilkan laba yang cukup dan masih bertumbuh.",
    tier: fromChecks(bizChecks, false),
    reasons: bizChecks.filter((c) => c.status !== "pass").map((c) => c.text),
    source: FIN,
  };

  // Valuasi: margin of safety (ambang entrySignal) + temuan "danger" dari anomali valuasi
  const m = signal.marginOfSafety;
  const valDanger = report.sections.find((x) => x.key === "valuasi")?.points.filter((p) => p.tone === "danger") ?? [];
  let valTier: RiskTier = m == null ? "unknown" : m >= 10 ? "low" : m >= -10 ? "medium" : "high";
  if (valDanger.length) valTier = "high";
  const valuation: RiskCategory = {
    key: "valuation",
    title: "Risiko Valuasi",
    description: "Risiko membayar terlalu mahal dibanding nilai wajar perusahaan.",
    tier: valTier,
    reasons: [
      m == null ? "Harga wajar tidak dapat dihitung." : m >= 0 ? `Harga ${formatPercent(m, 1, false)} di bawah harga wajar.` : `Harga ${formatPercent(-m, 1, false)} di atas harga wajar.`,
      ...valDanger.map((p) => p.text),
    ],
    source: "Perhitungan EzySaham (Graham, PER & PBV sektor)",
  };

  // Teknikal: fase FOMO, tren, RSI
  const bad = fomo?.warnings.filter((w) => w.tone === "bad") ?? [];
  let techTier: RiskTier = "unknown";
  const techReasons: string[] = [];
  if (tech) {
    techTier = flag.status === "fomo" || bad.length >= 2 ? "high" : tech.trend === "bearish" || (tech.rsi ?? 0) >= 70 || (fomo?.warnings.length ?? 0) > 0 ? "medium" : "low";
    if (flag.status === "fomo") techReasons.push("Kriteria waspada FOMO terpenuhi (harga sudah menguat jauh).");
    if (tech.trend === "bearish") techReasons.push("Tren turun: harga di bawah SMA20 & SMA50.");
    if ((tech.rsi ?? 0) >= 70) techReasons.push(`RSI ${tech.rsi!.toFixed(0)} — jenuh beli.`);
    for (const w of fomo?.warnings ?? []) techReasons.push(`${w.title}.`);
    if (!techReasons.length) techReasons.push("Tidak ada tanda harga terlalu panas atau tren turun.");
  }
  const technical: RiskCategory = {
    key: "technical",
    title: "Risiko Teknikal",
    description: "Risiko dari pergerakan harga: tren turun atau harga sudah terlalu tinggi.",
    tier: techTier,
    reasons: techReasons,
    source: "Harga harian Yahoo Finance",
  };

  // Likuiditas: ambang sama dengan strategyFit (Rp1 M / Rp5 M per hari) + free float & HSC
  const liqReasons: string[] = [];
  let liqTier: RiskTier = "unknown";
  if (avgValue20 != null) {
    liqTier = avgValue20 < 1e9 ? "high" : avgValue20 < 5e9 ? "medium" : "low";
    liqReasons.push(`Rata-rata nilai transaksi 20 hari ${formatRupiah(avgValue20, true)}/hari.`);
  }
  if (s.freeFloat != null && s.freeFloat < 15) {
    liqTier = liqTier === "low" || liqTier === "unknown" ? "medium" : liqTier;
    liqReasons.push(`Free float ${formatNumber(s.freeFloat, 1)}% — saham beredar di publik sedikit.`);
  }
  if (isHsc(s.symbol)) {
    liqTier = "high";
    liqReasons.push("Masuk daftar HSC: ≥ 92,5% saham dikuasai 10 pemegang terbesar.");
  }
  const liquidity: RiskCategory = {
    key: "liquidity",
    title: "Risiko Likuiditas",
    description: "Kemudahan membeli atau menjual tanpa menggerakkan harga terlalu jauh.",
    tier: liqTier,
    reasons: liqReasons,
    source: "Pasardana, Yahoo Finance, daftar HSC BEI",
  };

  // Volatilitas: ambang sama dengan anomaly (beta > 1,5; rentang 52 minggu ≥ 3×)
  const beta = s.beta;
  const ratio = s.high52 && s.low52 && s.low52 > 0 ? s.high52 / s.low52 : null;
  const hits = [beta != null && beta > 1.5, ratio != null && ratio >= 3].filter(Boolean).length;
  const volatility: RiskCategory = {
    key: "volatility",
    title: "Volatilitas",
    description: "Seberapa besar ayunan harga saham dibanding pasar.",
    tier: beta == null && ratio == null ? "unknown" : hits >= 2 ? "high" : hits === 1 ? "medium" : "low",
    reasons: [
      beta != null ? `Beta ${formatNumber(beta, 2)}${beta > 1.5 ? " — lebih bergejolak dari pasar" : beta < 0.8 ? " — lebih tenang dari pasar" : ""}.` : "",
      ratio != null ? `Harga tertinggi 52 minggu ${formatNumber(ratio, 1)}× harga terendahnya.` : "",
    ].filter(Boolean),
    source: "Pasardana",
  };

  return [financial, business, valuation, technical, liquidity, volatility];
}
