import type { Candle } from "./types";

/**
 * Accumulation Quality Score (AQS) — menilai seberapa kuat & konsisten indikasi akumulasi
 * dari data EOD. Murni deterministik: input sama → output sama. Lihat docs/AQS.md.
 *
 * Prinsip:
 * - Hanya candle harian yang sudah ditutup (≤ asOf). Tidak ada look-ahead.
 * - Komponen tanpa data → available=false + alasan; TIDAK dihitung sebagai 0.
 * - Skor total dinormalisasi terhadap bobot komponen yang tersedia.
 * - Indikasi pola harga-volume, bukan bukti aktivitas bandar/institusi.
 */

export const AQS_METHODOLOGY_VERSION = "1.0";

export type AqsComponentKey =
  | "volumeAccumulation"
  | "priceVolumeBehavior"
  | "brokerFlow"
  | "foreignFlow"
  | "freeFloatLiquidity"
  | "multiDayConfirmation";

export interface AqsComponent {
  key: AqsComponentKey;
  label: string;
  weight: number;
  available: boolean;
  /** 0–100, null bila tidak tersedia */
  score: number | null;
  /** score × weight / 100, null bila tidak tersedia */
  weightedContribution: number | null;
  explanation: string;
}

export type AqsConfidence = "HIGH" | "MEDIUM" | "LOW";
export type AqsDisplay = "final" | "provisional" | "insufficient";

export interface AqsResult {
  asOf: string | null;
  methodologyVersion: string;
  /** Dinormalisasi terhadap bobot tersedia; null bila coverage < 50% */
  score: number | null;
  category: string | null;
  display: AqsDisplay;
  /** % bobot komponen yang tersedia */
  coverage: number;
  dataConfidence: AqsConfidence;
  components: AqsComponent[];
  riskFlags: string[];
  positiveSignals: string[];
  negativeSignals: string[];
  summary: string;
  limitations: string[];
}

export const AQS_COMPONENT_INFO: Record<AqsComponentKey, { label: string; weight: number; info: string }> = {
  volumeAccumulation: {
    label: "Akumulasi volume",
    weight: 25,
    info: "Membandingkan volume di hari harga naik vs hari harga turun (5 & 20 hari), plus jumlah hari naik bervolume di atas rata-rata. Akumulasi yang konsisten bernilai lebih tinggi daripada satu lonjakan ekstrem.",
  },
  priceVolumeBehavior: {
    label: "Perilaku harga-volume",
    weight: 20,
    info: "Apakah kenaikan harga disertai volume naik, dan tekanan jual melemah. Penalti bila harga turun tajam dengan volume besar (distribusi).",
  },
  brokerFlow: {
    label: "Konsentrasi broker",
    weight: 15,
    info: "Net buy/sell dan konsentrasi broker teratas. Sumber data EzySaham belum menyediakan broker summary, jadi komponen ini tidak dinilai.",
  },
  foreignFlow: {
    label: "Arus asing",
    weight: 10,
    info: "Net beli/jual investor asing 1, 5 & 20 hari. Sumber data EzySaham belum menyediakan foreign flow, jadi komponen ini tidak dinilai.",
  },
  freeFloatLiquidity: {
    label: "Free float & likuiditas",
    weight: 15,
    info: "Rata-rata nilai transaksi 20 hari, jumlah hari aktif, dan free float. Free float kecil dan likuiditas rendah adalah risiko (sulit masuk/keluar), bukan tanda bullish.",
  },
  multiDayConfirmation: {
    label: "Konfirmasi multi-hari",
    weight: 15,
    info: "Apakah sinyal bertahan 3–10 hari: harga tetap di atas MA20 dan bertahan setelah hari volume tinggi. Penalti bila lonjakan hanya sehari tanpa lanjutan.",
  },
};

const MIN_CANDLES = 40;
/** |return harian| di atas ini melebihi batas ARA/ARB → kemungkinan aksi korporasi belum disesuaikan. */
const CA_JUMP = 0.35;

const clamp = (v: number, lo = 0, hi = 100) => Math.min(hi, Math.max(lo, v));
/** Peta linear [a,b] → [0,100], dibatasi. */
const lin = (v: number, a: number, b: number) => clamp(((v - a) / (b - a)) * 100);
const avg = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);
const median = (xs: number[]) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

function corr(a: number[], b: number[]) {
  const ma = avg(a), mb = avg(b);
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < a.length; i++) {
    num += (a[i] - ma) * (b[i] - mb);
    da += (a[i] - ma) ** 2;
    db += (b[i] - mb) ** 2;
  }
  return da && db ? num / Math.sqrt(da * db) : 0;
}

interface Series {
  candles: Candle[];
  n: number;
  /** return harian; null = tidak valid (hari pertama, tanpa transaksi, atau lonjakan aksi korporasi) */
  ret: (number | null)[];
  /** volume yang sudah di-winsorize (≤ 5× median 60 hari) agar satu outlier tidak mendominasi */
  vol: number[];
  /** rata-rata volume 20 hari SEBELUM hari i (hari aktif saja) */
  avgVol: (number | null)[];
  caDays: number;
}

function buildSeries(candles: Candle[]): Series {
  const n = candles.length - 1;
  const raw = candles.map((c) => c.volume);
  let caDays = 0;
  const ret = candles.map((c, i) => {
    if (i === 0) return null;
    const p = candles[i - 1].close;
    if (!(p > 0) || !(c.close > 0) || c.volume <= 0) return null;
    const r = c.close / p - 1;
    if (Math.abs(r) > CA_JUMP) {
      caDays++;
      return null;
    }
    return r;
  });
  const vol = raw.map((v, i) => {
    const ref = raw.slice(Math.max(0, i - 60), i).filter((x) => x > 0);
    const cap = ref.length >= 10 ? median(ref) * 5 : Infinity;
    return Math.min(v, cap);
  });
  const avgVol = vol.map((_, i) => {
    const w = vol.slice(Math.max(0, i - 20), i).filter((x) => x > 0);
    return w.length >= 10 ? avg(w) : null;
  });
  return { candles, n, ret, vol, avgVol, caDays };
}

type Part = { score: number; explanation: string; pos: string[]; neg: string[]; flags: string[] };

// ── A. Volume Accumulation ────────────────────────────────────────────────
function volumeAccumulation(s: Series): Part {
  const { n, ret, vol, avgVol } = s;
  const udr = (days: number) => {
    let up = 0, down = 0;
    for (let i = n - days + 1; i <= n; i++) {
      const r = ret[i];
      if (r == null) continue;
      if (r > 0) up += vol[i];
      else if (r < 0) down += vol[i];
    }
    return down > 0 ? up / down : up > 0 ? Infinity : 1;
  };
  const udr5 = udr(5), udr20 = udr(20);
  const x = (v: number) => (v >= 10 ? "≥ 10×" : v <= 0.1 ? "≤ 0,1×" : `${v.toFixed(2)}×`);

  let accDays = 0, distDays = 0, upVolSum = 0, maxUpVol = 0;
  for (let i = n - 19; i <= n; i++) {
    const r = ret[i], a = avgVol[i];
    if (r == null || a == null) continue;
    if (r > 0) {
      upVolSum += vol[i];
      maxUpVol = Math.max(maxUpVol, vol[i]);
      if (vol[i] > a) accDays++;
    } else if (r < 0 && vol[i] > a) distDays++;
  }
  const spikeShare = upVolSum ? maxUpVol / upVolSum : 0;

  let score =
    0.4 * lin(Math.log2(udr20), -1, 1) + 0.25 * lin(Math.log2(udr5), -1, 1) + 0.35 * lin(accDays - distDays, -4, 4);
  const pos: string[] = [], neg: string[] = [], flags: string[] = [];
  if (spikeShare > 0.5 && accDays <= 2) {
    score *= 0.7;
    neg.push("Volume beli didominasi satu hari lonjakan");
    flags.push("Volume tidak konsisten");
  }
  if (udr20 >= 1.3) pos.push(`Volume hari naik ${x(udr20)} hari turun (20 hari)`);
  if (udr20 <= 0.77) neg.push(`Volume hari turun ${x(1 / udr20)} hari naik (20 hari)`);
  if (accDays >= 4) pos.push(`${accDays} hari naik bervolume di atas rata-rata (20 hari)`);

  return {
    score: Math.round(score),
    explanation: `Rasio volume naik/turun ${x(udr20)} (20h), ${x(udr5)} (5h); ${accDays} hari akumulasi vs ${distDays} hari distribusi.`,
    pos,
    neg,
    flags,
  };
}

// ── B. Price-Volume Behavior ──────────────────────────────────────────────
function priceVolumeBehavior(s: Series): Part {
  const { n, ret, vol, avgVol, candles } = s;
  const rs: number[] = [], vr: number[] = [];
  for (let i = n - 19; i <= n; i++) {
    const r = ret[i], a = avgVol[i];
    if (r == null || !a) continue;
    rs.push(r);
    vr.push(vol[i] / a);
  }
  const c = rs.length >= 10 ? corr(rs, vr) : 0;
  let score = lin(c, -0.4, 0.4);
  const pos: string[] = [], neg: string[] = [], flags: string[] = [];

  // Distribusi: turun > 2% dengan volume ≥ 1,5× rata-rata, 10 hari terakhir
  let dist = 0;
  for (let i = n - 9; i <= n; i++) {
    const r = ret[i], a = avgVol[i];
    if (r != null && a && r < -0.02 && vol[i] >= a * 1.5) dist++;
  }
  score -= dist * 15;
  if (dist >= 2) {
    neg.push(`${dist} hari harga turun tajam bervolume besar`);
    flags.push("Distribusi terdeteksi");
  } else if (dist === 1) neg.push("1 hari harga turun tajam bervolume besar");

  // Tekanan jual melemah: volume hari turun 10h terakhir < 10h sebelumnya, harga stabil/naik
  const downVol = (from: number, to: number) => {
    const xs: number[] = [];
    for (let i = from; i <= to; i++) if ((ret[i] ?? 0) < 0) xs.push(vol[i]);
    return xs.length ? avg(xs) : null;
  };
  const dRecent = downVol(n - 9, n), dPrev = downVol(n - 19, n - 10);
  const ret10 = candles[n - 10].close > 0 ? candles[n].close / candles[n - 10].close - 1 : 0;
  const weakeningSell = dRecent != null && dPrev != null && dRecent < dPrev * 0.8 && ret10 >= -0.02;
  if (weakeningSell) {
    score += 10;
    pos.push("Tekanan jual melemah, harga stabil/naik");
  }
  if (c >= 0.2) pos.push("Kenaikan harga cenderung disertai volume naik");
  if (c <= -0.2) neg.push("Penurunan harga cenderung disertai volume naik");

  return {
    score: Math.round(clamp(score)),
    explanation: `Korelasi return–volume 20h ${c.toFixed(2)}; ${dist} hari distribusi (10h)${weakeningSell ? "; volume jual menurun" : ""}.`,
    pos,
    neg,
    flags,
  };
}

// ── E. Free Float & Liquidity ─────────────────────────────────────────────
function freeFloatLiquidity(s: Series, freeFloat: number | null): Part & { avgValue: number } {
  const { n, candles } = s;
  const last = candles.slice(n - 19, n + 1);
  const active = last.filter((c) => c.volume > 0);
  const avgValue = active.length ? avg(active.map((c) => c.close * c.volume)) : 0;
  const pos: string[] = [], neg: string[] = [], flags: string[] = [];

  let liq =
    avgValue >= 10e9 ? 100 : avgValue >= 2e9 ? 80 : avgValue >= 500e6 ? 55 : avgValue >= 100e6 ? 30 : 10;
  liq *= active.length / 20;
  let score = liq;
  if (freeFloat != null) {
    if (freeFloat < 10) score -= 25;
    else if (freeFloat < 15) score -= 10;
  }
  const rp = (v: number) => (v >= 1e9 ? `Rp${(v / 1e9).toFixed(1)} M` : `Rp${(v / 1e6).toFixed(0)} jt`);
  if (avgValue < 500e6 || active.length < 15) {
    flags.push("Risiko likuiditas tinggi");
    neg.push(`Likuiditas rendah (rata-rata ${rp(avgValue)}/hari) — sulit masuk/keluar`);
  } else if (avgValue >= 2e9) pos.push(`Likuid: rata-rata transaksi ${rp(avgValue)}/hari`);
  if (freeFloat != null && freeFloat < 15) {
    flags.push("Free float rendah");
    neg.push(`Free float ${freeFloat.toFixed(1)}% — harga mudah digerakkan`);
  }

  return {
    score: Math.round(clamp(score)),
    avgValue,
    explanation: `Rata-rata nilai transaksi 20h ${rp(avgValue)}, aktif ${active.length}/20 hari; free float ${
      freeFloat != null ? `${freeFloat.toFixed(1)}%` : "tidak tersedia"
    }.`,
    pos,
    neg,
    flags,
  };
}

// ── F. Multi-day Confirmation ─────────────────────────────────────────────
function multiDayConfirmation(s: Series): Part {
  const { n, ret, vol, avgVol, candles } = s;
  const closes = candles.map((c) => c.close);
  const sma20 = (i: number) => avg(closes.slice(i - 19, i + 1));
  const above = (days: number) => {
    let k = 0;
    for (let i = n - days + 1; i <= n; i++) if (closes[i] > sma20(i)) k++;
    return k;
  };
  const a3 = above(3), a5 = above(5), a10 = above(10);
  let score = (a3 / 3) * 30 + (a5 / 5) * 25 + (a10 / 10) * 25;
  const ret5 = closes[n - 5] > 0 ? closes[n] / closes[n - 5] - 1 : 0;
  if (ret5 > 0) score += 10;

  const pos: string[] = [], neg: string[] = [], flags: string[] = [];
  // Hari volume tinggi (≥ 2× rata-rata, harga naik) di 3–10 hari lalu → cek follow-through
  let spike = -1;
  for (let i = n - 2; i >= n - 10; i--) {
    const r = ret[i], a = avgVol[i];
    if (r != null && a && r > 0 && vol[i] >= a * 2) {
      spike = i;
      break;
    }
  }
  let note = "tidak ada lonjakan volume 3–10 hari terakhir";
  if (spike >= 0) {
    const held = closes.slice(spike + 1, n + 1).every((c) => c >= candles[spike].low);
    const higher = closes.slice(spike + 1, n + 1).some((c) => c > closes[spike]);
    if (held && higher) {
      score += 10;
      note = `lonjakan ${candles[spike].time} diikuti kenaikan lanjutan`;
      pos.push("Lonjakan volume diikuti follow-through");
    } else if (!held) {
      score -= 25;
      note = `harga kembali di bawah low hari lonjakan ${candles[spike].time}`;
      neg.push("Lonjakan volume satu hari tanpa konfirmasi");
      flags.push("Volume tidak konsisten");
    } else note = `lonjakan ${candles[spike].time} bertahan, belum ada kenaikan lanjutan`;
  }
  if (a10 >= 8) pos.push(`Harga di atas MA20 ${a10} dari 10 hari terakhir`);
  if (a5 === 0) neg.push("Harga di bawah MA20 5 hari berturut-turut");

  return {
    score: Math.round(clamp(score)),
    explanation: `Di atas MA20: ${a3}/3, ${a5}/5, ${a10}/10 hari; ${note}.`,
    pos,
    neg,
    flags,
  };
}

export function aqsCategory(score: number) {
  if (score >= 80) return "Akumulasi Kuat";
  if (score >= 65) return "Akumulasi Cukup Kuat";
  if (score >= 50) return "Indikasi Awal";
  if (score >= 35) return "Lemah / Belum Terkonfirmasi";
  return "Tidak Mendukung Akumulasi";
}

function unavailable(key: AqsComponentKey, reason: string): AqsComponent {
  const { label, weight } = AQS_COMPONENT_INFO[key];
  return { key, label, weight, available: false, score: null, weightedContribution: null, explanation: reason };
}

function available(key: AqsComponentKey, part: Part): AqsComponent {
  const { label, weight } = AQS_COMPONENT_INFO[key];
  return {
    key,
    label,
    weight,
    available: true,
    score: part.score,
    weightedContribution: Math.round(((part.score * weight) / 100) * 10) / 10,
    explanation: part.explanation,
  };
}

export interface AqsInput {
  candles: Candle[];
  freeFloat: number | null;
  /**
   * Tanggal EOD terakhir (YYYY-MM-DD). Candle setelah tanggal ini (mis. candle intraday hari ini)
   * diabaikan — juga dipakai untuk backtest tanpa look-ahead.
   */
  asOf?: string | null;
}

/** Hitung AQS. Hanya memakai candle dengan time ≤ asOf. */
export function accumulationQualityScore({ candles: all, freeFloat, asOf }: AqsInput): AqsResult {
  const cutoff = asOf && /^\d{4}-\d{2}-\d{2}/.test(asOf) ? asOf.slice(0, 10) : null;
  const candles = (cutoff ? all.filter((c) => c.time <= cutoff) : all).filter(
    (c) => c.close > 0 && c.high >= c.low,
  );
  const limitations: string[] = [
    "Broker summary tidak tersedia di sumber data — komponen konsentrasi broker tidak dinilai.",
    "Foreign flow tidak tersedia di sumber data — komponen arus asing tidak dinilai.",
  ];
  const components: AqsComponent[] = [];
  const pos: string[] = [], neg: string[] = [], flags = new Set<string>();

  const brokerC = unavailable("brokerFlow", "Data tidak tersedia");
  const foreignC = unavailable("foreignFlow", "Data tidak tersedia");

  if (candles.length < MIN_CANDLES) {
    const reason = `Riwayat harga kurang (${candles.length} < ${MIN_CANDLES} hari bursa)`;
    components.push(
      unavailable("volumeAccumulation", reason),
      unavailable("priceVolumeBehavior", reason),
      brokerC,
      foreignC,
      unavailable("freeFloatLiquidity", reason),
      unavailable("multiDayConfirmation", reason),
    );
  } else {
    const s = buildSeries(candles);
    if (s.caDays > 0)
      limitations.push(
        `${s.caDays} hari dengan lonjakan harga > ${CA_JUMP * 100}% (kemungkinan aksi korporasi) dikeluarkan dari perhitungan return.`,
      );
    const a = volumeAccumulation(s);
    const b = priceVolumeBehavior(s);
    const e = freeFloatLiquidity(s, freeFloat);
    const f = multiDayConfirmation(s);
    for (const p of [a, b, e, f]) {
      pos.push(...p.pos);
      neg.push(...p.neg);
      p.flags.forEach((x) => flags.add(x));
    }
    if (freeFloat == null) limitations.push("Free float tidak tersedia — risiko free float tidak dinilai.");
    components.push(
      available("volumeAccumulation", a),
      available("priceVolumeBehavior", b),
      brokerC,
      foreignC,
      available("freeFloatLiquidity", e),
      available("multiDayConfirmation", f),
    );
  }

  const avail = components.filter((c) => c.available);
  const coverage = avail.reduce((t, c) => t + c.weight, 0);
  const raw = coverage ? avail.reduce((t, c) => t + (c.score! * c.weight) / coverage, 0) : 0;
  const display: AqsDisplay = coverage < 50 || avail.length < 3 ? "insufficient" : coverage < 70 ? "provisional" : "final";
  const score = display === "insufficient" ? null : Math.round(raw);
  const category = score == null ? null : aqsCategory(score);

  const histOk = candles.length >= 120;
  const dataConfidence: AqsConfidence =
    coverage >= 85 && histOk && freeFloat != null ? "HIGH" : coverage >= 70 && candles.length >= 60 ? "MEDIUM" : "LOW";

  const riskFlags = [...flags];
  let summary: string;
  if (score == null) summary = "Data belum cukup untuk menilai kualitas akumulasi.";
  else {
    const lead =
      score >= 80
        ? "Indikasi akumulasi kuat"
        : score >= 65
          ? "Indikasi akumulasi cukup kuat"
        : score >= 50
          ? "Ada indikasi awal akumulasi"
          : score >= 35
            ? "Indikasi akumulasi masih lemah"
            : "Pola harga-volume belum mendukung akumulasi";
    const why = (score >= 50 ? pos[0] : neg[0]) ?? null;
    const risk = riskFlags.length ? ` Namun perhatikan: ${riskFlags.join(", ").toLowerCase()}.` : "";
    summary = `${lead}${why ? ` — ${why.charAt(0).toLowerCase()}${why.slice(1)}` : ""}.${risk}`;
  }

  return {
    asOf: candles.length ? candles[candles.length - 1].time : null,
    methodologyVersion: AQS_METHODOLOGY_VERSION,
    score,
    category,
    display,
    coverage,
    dataConfidence,
    components,
    riskFlags,
    positiveSignals: pos,
    negativeSignals: neg,
    summary,
    limitations,
  };
}
