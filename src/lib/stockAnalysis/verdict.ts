import type { Fundamentals, Stock } from "../types";
import { roundTick } from "../qls/technical";
import { formatPrice } from "../format";
import { isNum } from "./score";
import type { FundamentalResult, MomentumResult, RiskResult, Statement, StockClass, Tone, VerdictResult } from "./types";

/**
 * FINAL VERDICT — klasifikasi dari tiga skor yang TERPISAH (fundamental, momentum, risiko).
 *
 * Urutan keputusan:
 * 1. Avoid / High Risk  : risiko ≥ 70, likuiditas ≥ 85, kualitas data ≥ 75, atau fundamental < 35 dengan momentum < 50.
 * 2. Fundamental ≥ 60   : momentum ≥ 60 & risiko < 55 → Quality Uptrend; selain itu → Quality Stock, Wait.
 * 3. Momentum ≥ 60      : Speculative Momentum (momentum tidak didukung fundamental kuat).
 * 4. Lainnya            : ada tanda pemulihan → Potential Recovery; tidak ada → Avoid / High Risk.
 */

export const QUALITY_MIN = 60;
export const MOMENTUM_MIN = 60;

export const CLASS_INFO: Record<StockClass, { tone: Tone; description: string }> = {
  "Quality Uptrend": { tone: "good", description: "Fundamental kuat dan harga sedang dalam tren naik dengan risiko terkendali." },
  "Quality Stock, Wait": { tone: "warn", description: "Bisnis berkualitas, tetapi momentum harga atau tingkat risikonya belum mendukung." },
  "Speculative Momentum": { tone: "warn", description: "Harga bergerak kuat, tetapi tidak ditopang fundamental yang kuat. Kenaikan harga bukan bukti bisnis membaik." },
  "Potential Recovery": { tone: "neutral", description: "Fundamental belum kuat dan momentum lemah, namun ada tanda awal pemulihan yang perlu dikonfirmasi." },
  "Avoid / High Risk": { tone: "bad", description: "Risiko tinggi atau data tidak memadai untuk mendukung keputusan." },
};

const px = (v: number) => formatPrice(roundTick(v));

export function verdictEngine(input: {
  stock: Stock;
  fundamentals: Fundamentals | null;
  fundamental: FundamentalResult;
  momentum: MomentumResult;
  risk: RiskResult;
}): VerdictResult {
  const { stock, fundamentals: f, fundamental: F, momentum: M, risk: R } = input;
  const s = M.snapshot;
  const Fs = F.score;
  const Ms = M.score;
  const Rs = R.score;
  const riskOf = (k: string) => R.items.find((i) => i.key === k)?.score ?? null;
  const liq = riskOf("liquidity");
  const dq = riskOf("dataQuality");
  const reasons: Statement[] = [];
  const fTxt = Fs == null ? "fundamental tidak tersedia" : `fundamental ${Fs}/100`;
  const mTxt = Ms == null ? "momentum tidak tersedia" : `momentum ${Ms}/100`;
  const rTxt = Rs == null ? "risiko tidak dapat dinilai" : `risiko ${Rs}/100`;
  reasons.push({ kind: "fakta", text: `Skor: ${fTxt}, ${mTxt}, ${rTxt}.` });

  // Tanda pemulihan — fundamental dan teknikal dipisah
  const fundRecovery: string[] = [];
  if (isNum(f?.earningsGrowth) && f.earningsGrowth > 0) fundRecovery.push("laba bersih tumbuh YoY");
  if (isNum(f?.revenueGrowth) && f.revenueGrowth > 0) fundRecovery.push("pendapatan tumbuh YoY");
  const techRecovery: string[] = [];
  if (isNum(s.price) && isNum(s.ema8) && s.price > s.ema8) techRecovery.push("harga kembali di atas EMA 8");
  if (isNum(s.rsi) && isNum(s.rsiPrev) && s.rsi > s.rsiPrev && s.rsi < 60) techRecovery.push("RSI berbalik naik");
  if (isNum(s.ret1w) && s.ret1w > 0) techRecovery.push("return 5 hari positif");

  let verdict: StockClass;
  if (Rs != null && Rs >= 70) {
    verdict = "Avoid / High Risk";
    reasons.push({ kind: "indikasi", text: `Risiko gabungan ${R.level.toLowerCase()} (${Rs}/100).` });
  } else if (liq != null && liq >= 85) {
    verdict = "Avoid / High Risk";
    reasons.push({ kind: "indikasi", text: "Risiko likuiditas sangat tinggi — harga mudah tergeser dan posisi bisa sulit dilepas." });
    for (const r of R.items.find((i) => i.key === "liquidity")!.reasons) if (!/Rata-rata nilai/.test(r.text) || (s.adv20 ?? 0) < 1e9) reasons.push(r);
  } else if (dq != null && dq >= 75) {
    verdict = "Avoid / High Risk";
    reasons.push({ kind: "indikasi", text: "Data tidak memadai untuk menilai saham ini dengan andal." });
  } else if (Fs == null && Ms == null) {
    verdict = "Avoid / High Risk";
    reasons.push({ kind: "fakta", text: "Fundamental dan momentum sama-sama tidak dapat dihitung." });
  } else if (Fs != null && Fs < 35 && (Ms == null || Ms < 50)) {
    verdict = "Avoid / High Risk";
    reasons.push({ kind: "indikasi", text: "Fundamental lemah dan harga juga tidak menunjukkan kekuatan." });
  } else if (Fs != null && Fs >= QUALITY_MIN) {
    if (Ms != null && Ms >= MOMENTUM_MIN && (Rs == null || Rs < 55)) {
      verdict = "Quality Uptrend";
      reasons.push({ kind: "indikasi", text: "Kualitas bisnis dan tren harga searah; keduanya dinilai terpisah dan sama-sama kuat." });
    } else {
      verdict = "Quality Stock, Wait";
      if (Ms == null || Ms < MOMENTUM_MIN) reasons.push({ kind: "indikasi", text: "Fundamental kuat, tetapi momentum harga belum mengonfirmasi." });
      if (Rs != null && Rs >= 55) reasons.push({ kind: "indikasi", text: `Risiko ${R.level.toLowerCase()} menahan penilaian meski fundamental kuat.` });
    }
  } else if (Ms != null && Ms >= MOMENTUM_MIN) {
    verdict = "Speculative Momentum";
    reasons.push({
      kind: "indikasi",
      text: Fs == null ? "Momentum kuat, tetapi fundamental tidak dapat diverifikasi." : `Momentum kuat, tetapi fundamental hanya ${F.label.toLowerCase()} (${Fs}/100).`,
    });
  } else if (fundRecovery.length || techRecovery.length) {
    verdict = "Potential Recovery";
    if (fundRecovery.length) reasons.push({ kind: "fakta", text: `Tanda fundamental: ${fundRecovery.join(", ")}.` });
    if (techRecovery.length) reasons.push({ kind: "indikasi", text: `Tanda teknikal (bukan bukti perbaikan bisnis): ${techRecovery.join(", ")}.` });
  } else {
    verdict = "Avoid / High Risk";
    reasons.push({ kind: "indikasi", text: "Fundamental belum kuat, momentum lemah, dan tidak ada tanda pemulihan." });
  }

  // Keyakinan: cakupan data
  const confidence: VerdictResult["confidence"] =
    F.coverage >= 80 && s.bars >= 200 && (dq ?? 0) < 35 ? "Tinggi" : F.coverage >= 50 && s.bars >= 60 ? "Sedang" : "Rendah";

  // ── Skenario (hipotesis bersyarat) ─────────────────────────────────────
  const bullish: Statement[] = [];
  const bearish: Statement[] = [];
  const invBull: string[] = [];
  const invBear: string[] = [];
  const price = s.price;
  const atr = s.atr14;

  if (isNum(price) && isNum(atr)) {
    const res = s.breakout === "confirmed" || s.breakout === "unconfirmed" ? null : s.resistance;
    const upper = res ?? price;
    // Acuan berikutnya: pivot resistance lapis kedua, bila tidak ada ≈ 2× ATR di atas level
    const nextUp = res != null && isNum(s.resistance2) ? s.resistance2 : upper + 2 * atr;
    if (s.breakout === "confirmed")
      bullish.push({ kind: "hipotesis", text: `Breakout sudah terkonfirmasi. Bila harga bertahan di atas ${px(s.high20!)}, momentum berpeluang berlanjut menuju area ${px(nextUp)}.` });
    else if (s.breakout === "unconfirmed")
      bullish.push({ kind: "hipotesis", text: `Bila harga kembali ditutup di atas ${px(s.high20!)} dengan volume ≥ 1,5× rata-rata dan close di area atas, breakout menjadi terkonfirmasi; acuan berikutnya ${px(nextUp)}.` });
    else if (isNum(res))
      bullish.push({ kind: "hipotesis", text: `Bila harga ditutup di atas resistance ${px(res)} dengan volume ≥ 1,5× rata-rata, peluang lanjut menuju ${px(nextUp)}.` });
    else bullish.push({ kind: "hipotesis", text: `Harga di atas pivot resistance yang terdeteksi; bila bertahan di atas EMA 18, acuan berikutnya ${px(price + 2 * atr)} (≈ 2× ATR).` });

    const floors = [s.support, s.ema18].filter((v): v is number => isNum(v) && v < price);
    const floor = floors.length ? Math.max(...floors) : price - atr;
    const deeper = [s.ema200, s.support, s.support2].filter((v): v is number => isNum(v) && v < floor * 0.99 && v >= floor - 4 * atr);
    const nextDown = deeper.length ? Math.max(...deeper) : floor - 2 * atr;
    bearish.push({ kind: "hipotesis", text: `Bila harga ditutup di bawah ${px(floor)}, tekanan jual berpeluang berlanjut menuju area ${px(nextDown)}.` });
    if (isNum(s.rsi) && s.rsi > 75) bearish.push({ kind: "hipotesis", text: `RSI ${Math.round(s.rsi)} tinggi — koreksi teknikal ke sekitar EMA 18 (${px(s.ema18 ?? price - atr)}) wajar terjadi meski tren masih naik.` });

    invBull.push(`Skenario bullish batal bila harga ditutup di bawah ${px(floor)}.`);
    if (isNum(s.ema200) && price > s.ema200) invBull.push(`Struktur tren jangka panjang rusak bila harga ditutup di bawah EMA 200 (${px(s.ema200)}).`);
    const ceiling = isNum(s.resistance) && s.resistance > price ? s.resistance : (s.high20 ?? price + atr);
    invBear.push(`Skenario bearish batal bila harga ditutup di atas ${px(Math.max(ceiling, price))} dengan volume ≥ 1,5× rata-rata.`);
  } else {
    bullish.push({ kind: "hipotesis", text: "Skenario harga tidak dapat disusun — riwayat harga tidak cukup." });
    bearish.push({ kind: "hipotesis", text: "Skenario harga tidak dapat disusun — riwayat harga tidak cukup." });
  }

  // Skenario fundamental (berlaku untuk investor)
  if (Fs != null) {
    if (Fs >= QUALITY_MIN) {
      bullish.push({ kind: "hipotesis", text: "Bila laporan berikutnya mempertahankan pertumbuhan laba dan arus kas positif, dukungan fundamental tetap utuh." });
      bearish.push({ kind: "hipotesis", text: "Bila laporan berikutnya menunjukkan laba turun atau arus kas negatif, skor fundamental dapat turun." });
      invBull.push("Tesis kualitas batal bila laporan berikutnya menunjukkan laba turun YoY atau arus kas operasi negatif.");
    } else {
      bullish.push({ kind: "hipotesis", text: "Bila laporan berikutnya menunjukkan pertumbuhan laba & margin membaik, skor fundamental dapat naik — kenaikan harga saja tidak cukup." });
      bearish.push({ kind: "hipotesis", text: "Bila laba terus melemah, kenaikan harga yang terjadi berisiko tidak bertahan." });
    }
  }

  const { investor, trader } = conclusions(verdict, F, M, R);
  return { verdict, tone: CLASS_INFO[verdict].tone, description: CLASS_INFO[verdict].description, reasons, confidence, bullish, bearish, invalidation: { bullish: invBull, bearish: invBear }, investor, trader };
}

function conclusions(v: StockClass, F: FundamentalResult, M: MomentumResult, R: RiskResult): { investor: string; trader: string } {
  const s = M.snapshot;
  const sup = isNum(s.support) ? ` (support terdekat ${px(s.support)})` : "";
  switch (v) {
    case "Quality Uptrend":
      return {
        investor: "Kualitas bisnis kuat dan tren mendukung. Fokus pada valuasi saat masuk — hindari membeli saat harga sudah jauh di atas rata-rata; pertimbangkan cicil bertahap.",
        trader: `Tren naik terkonfirmasi. Pendekatan yang konsisten dengan data: ikuti tren dengan batas risiko di bawah EMA 18${sup}; waspadai RSI > 80.`,
      };
    case "Quality Stock, Wait":
      return {
        investor: "Bisnis berkualitas, tetapi harga belum menunjukkan kekuatan. Cocok masuk daftar pantau; keputusan bertahap bisa dipertimbangkan bila valuasi menarik, dengan kesadaran tren bisa melemah lebih lanjut.",
        trader: "Momentum belum mendukung. Tunggu konfirmasi: harga kembali di atas EMA 18 dengan volume di atas rata-rata, atau breakout terkonfirmasi.",
      };
    case "Speculative Momentum":
      return {
        investor: "Kenaikan harga tidak ditopang fundamental kuat — bukan dasar investasi jangka panjang. Tunggu bukti perbaikan di laporan keuangan.",
        trader: `Momentum ada, tetapi rawan berbalik cepat. Bila ikut, gunakan ukuran posisi kecil dan batas risiko ketat${sup}; jangan menganggap volume besar sebagai tanda akumulasi.`,
      };
    case "Potential Recovery":
      return {
        investor: "Ada tanda awal pemulihan, tetapi belum terbukti. Tunggu konfirmasi di laporan keuangan berikutnya sebelum menambah porsi signifikan.",
        trader: "Belum ada tren naik. Sinyal awal perlu dikonfirmasi oleh harga di atas EMA 18 dan breakout bervolume; hingga itu, risiko pantulan gagal tinggi.",
      };
    default:
      return {
        investor: F.score == null ? "Data fundamental tidak memadai untuk dasar investasi." : "Profil risiko tidak sebanding dengan kualitas bisnis yang terlihat dari data. Lebih aman menunggu perbaikan nyata.",
        trader:
          R.items.find((i) => i.key === "liquidity")?.score != null && R.items.find((i) => i.key === "liquidity")!.score! >= 85
            ? "Risiko likuiditas sangat tinggi (transaksi tipis atau kepemilikan sangat terkonsentrasi) — harga mudah digerakkan, risiko slippage dan sulit keluar posisi."
            : "Risiko tinggi dan tidak ada konfirmasi momentum. Hindari posisi berdasarkan lonjakan harga atau volume sesaat.",
      };
  }
}
