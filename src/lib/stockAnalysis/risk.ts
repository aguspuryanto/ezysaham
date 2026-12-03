import type { Fundamentals, Stock } from "../types";
import { isHsc } from "../hsc";
import { formatNumber, formatPercent, formatRupiah } from "../format";
import { clamp, isNum } from "./score";
import { REPORT_STALE_DAYS } from "./fundamental";
import type { FundamentalResult, MomentumResult, RiskItem, RiskKey, RiskResult, Statement, Tone } from "./types";

/**
 * RISK ENGINE — enam kategori risiko, masing-masing 0–100 (makin tinggi makin berisiko).
 * Risiko distribusi bersifat INDIKASI: volume tidak bisa membuktikan siapa yang menjual.
 */

const WEIGHTS: Record<RiskKey, number> = {
  fundamental: 25,
  liquidity: 20,
  volatility: 15,
  speculation: 15,
  distribution: 10,
  dataQuality: 15,
};

export function riskLevel(score: number | null): { level: string; tone: Tone } {
  if (score == null) return { level: "Tidak dapat dinilai", tone: "neutral" };
  if (score < 35) return { level: "Rendah", tone: "good" };
  if (score < 55) return { level: "Sedang", tone: "warn" };
  if (score < 75) return { level: "Tinggi", tone: "bad" };
  return { level: "Sangat tinggi", tone: "bad" };
}

function make(key: RiskKey, label: string, description: string, score: number | null, reasons: Statement[], source: string): RiskItem {
  const s = score == null ? null : Math.round(clamp(score));
  return { key, label, description, score: s, ...riskLevel(s), reasons, source };
}

export function riskEngine(input: {
  stock: Stock;
  fundamentals: Fundamentals | null;
  fundamental: FundamentalResult;
  momentum: MomentumResult;
  now?: Date;
}): RiskResult {
  const { stock, fundamentals: f, fundamental: F, momentum: M } = input;
  const now = input.now ?? new Date();
  const s = M.snapshot;

  // 1. Fundamental risk: kebalikan skor fundamental + bendera keras
  const fr: Statement[] = [];
  let fScore: number | null = null;
  if (F.score != null) {
    fScore = 100 - F.score;
    if (isNum(stock.peRatio) && stock.peRatio <= 0) {
      fScore += 15;
      fr.push({ kind: "fakta", text: "Perusahaan membukukan rugi (PER negatif)." });
    }
    if (!F.isFinancial && isNum(f?.operatingCashflow) && f.operatingCashflow <= 0) {
      fScore += 15;
      fr.push({ kind: "fakta", text: "Arus kas operasi TTM negatif." });
    }
    if (!F.isFinancial && isNum(f?.der) && f.der >= 200) {
      fScore += 10;
      fr.push({ kind: "fakta", text: `DER ${formatPercent(f.der, 0, false)} — utang ≥ 2× modal.` });
    }
    if (!F.isFinancial && isNum(f?.currentRatio) && f.currentRatio < 1) {
      fScore += 10;
      fr.push({ kind: "fakta", text: `Current ratio ${formatNumber(f.currentRatio, 2)}× — aset lancar < utang lancar.` });
    }
    if (isNum(f?.earningsGrowth) && f.earningsGrowth < -20) fr.push({ kind: "fakta", text: `Laba turun ${formatPercent(-f.earningsGrowth, 1, false)} YoY.` });
    fr.unshift({ kind: "indikasi", text: `Skor fundamental ${F.score}/100 (${F.label.toLowerCase()}).` });
  } else fr.push({ kind: "fakta", text: "Data fundamental tidak tersedia — risiko fundamental tidak dapat dinilai." });

  // 2. Liquidity risk: ADV20, free float, HSC, hari tanpa transaksi
  const lr: Statement[] = [];
  let lScore: number | null = null;
  if (isNum(s.adv20)) {
    lScore = s.adv20 >= 10e9 ? 10 : s.adv20 >= 5e9 ? 30 : s.adv20 >= 1e9 ? 60 : 85;
    lr.push({ kind: "fakta", text: `Rata-rata nilai transaksi 20 hari ${formatRupiah(s.adv20, true)}/hari.` });
    if (s.zeroVolumeDays >= 3) {
      lScore += 15;
      lr.push({ kind: "fakta", text: `${s.zeroVolumeDays} dari 20 hari terakhir tanpa transaksi.` });
    }
  }
  if (isNum(stock.freeFloat) && stock.freeFloat < 15) {
    lScore = (lScore ?? 50) + 15;
    lr.push({ kind: "fakta", text: `Free float ${formatNumber(stock.freeFloat, 1)}% — porsi saham publik kecil.` });
  }
  if (isHsc(stock.symbol)) {
    lScore = Math.max(lScore ?? 0, 85);
    lr.push({ kind: "fakta", text: "Masuk daftar HSC BEI: kepemilikan sangat terkonsentrasi." });
  }
  if (lScore == null) lr.push({ kind: "fakta", text: "Data volume tidak cukup untuk menilai likuiditas." });

  // 3. Volatility risk: ATR%, volatilitas tahunan, beta
  const vr: Statement[] = [];
  let vScore: number | null = null;
  if (isNum(s.atrPct)) {
    vScore = s.atrPct < 2 ? 15 : s.atrPct < 3.5 ? 35 : s.atrPct < 5 ? 60 : 80;
    vr.push({ kind: "fakta", text: `ATR 14 ${formatPercent(s.atrPct, 1, false)} dari harga — ayunan harian rata-rata.` });
  }
  if (isNum(s.volAnnual)) {
    if (s.volAnnual > 60) vScore = (vScore ?? 50) + 10;
    vr.push({ kind: "fakta", text: `Volatilitas tahunan (20 hari) ${formatPercent(s.volAnnual, 0, false)}.` });
  }
  if (isNum(stock.beta) && stock.beta > 1.5) {
    vScore = (vScore ?? 50) + 10;
    vr.push({ kind: "fakta", text: `Beta ${formatNumber(stock.beta, 2)} — lebih bergejolak dari pasar.` });
  }

  // 4. Speculation risk: harga bergerak jauh dari dukungan fundamental
  const sr: Statement[] = [];
  let spScore: number | null = s.price == null ? null : 10;
  if (spScore != null) {
    if (isNum(s.ret1m) && s.ret1m > 25 && (F.score == null || F.score < 50)) {
      spScore += 35;
      sr.push({ kind: "indikasi", text: `Harga naik ${formatPercent(s.ret1m, 0, false)} dalam sebulan tanpa dukungan fundamental kuat.` });
    } else if (isNum(s.ret1m) && s.ret1m > 25) {
      spScore += 15;
      sr.push({ kind: "fakta", text: `Harga naik ${formatPercent(s.ret1m, 0, false)} dalam sebulan.` });
    }
    if (isNum(s.rsi) && s.rsi > 80) {
      spScore += 20;
      sr.push({ kind: "fakta", text: `RSI ${formatNumber(s.rsi, 0)} — sangat jenuh beli.` });
    }
    const dist18 = isNum(s.ema18) && isNum(s.price) ? ((s.price - s.ema18) / s.ema18) * 100 : null;
    if (dist18 != null && dist18 > 15) {
      spScore += 15;
      sr.push({ kind: "fakta", text: `Harga ${formatPercent(dist18, 0, false)} di atas EMA 18 — jauh dari rata-rata.` });
    }
    if (isNum(stock.peRatio) && (stock.peRatio <= 0 || stock.peRatio > 50)) {
      spScore += 15;
      sr.push({ kind: "fakta", text: stock.peRatio <= 0 ? "Valuasi tidak ditopang laba (rugi)." : `PER ${formatNumber(stock.peRatio, 0)}× — valuasi sangat tinggi.` });
    }
    if (isNum(s.ret1d) && Math.abs(s.ret1d) >= 15) {
      spScore += 10;
      sr.push({ kind: "fakta", text: `Pergerakan 1 hari ${formatPercent(s.ret1d, 1)} — mendekati batas auto reject.` });
    }
    if (stock.marketCap > 0 && stock.marketCap < 1e12) {
      spScore += 10;
      sr.push({ kind: "fakta", text: `Kapitalisasi ${formatRupiah(stock.marketCap, true)} — saham kecil, mudah digerakkan.` });
    }
    if (!sr.length) sr.push({ kind: "indikasi", text: "Tidak ada tanda pergerakan spekulatif yang menonjol." });
  }

  // 5. Distribution risk: hari turun bervolume tinggi & tekanan jual di area atas (INDIKASI)
  const dr: Statement[] = [];
  let dScore: number | null = s.price == null || s.bars < 41 ? null : 0;
  if (dScore != null) {
    dScore += s.distributionDays * 12;
    if (s.distributionDays)
      dr.push({ kind: "fakta", text: `${s.distributionDays} hari turun dengan volume ≥ 1,5× rata-rata dalam 20 hari terakhir.` });
    const highVolWeakClose = isNum(s.rvol) && s.rvol >= 1.5 && isNum(s.closePos) && s.closePos <= 0.33;
    if (highVolWeakClose) {
      dScore += 20;
      dr.push({ kind: "fakta", text: "Hari terakhir: volume tinggi tetapi close di ⅓ bawah rentang harian." });
    }
    if (isNum(s.ret1m) && s.ret1m > 15 && isNum(s.ret1w) && s.ret1w < 0) {
      dScore += 15;
      dr.push({ kind: "fakta", text: "Setelah naik > 15% sebulan, harga melemah dalam seminggu terakhir." });
    }
    dr.push({
      kind: "indikasi",
      text: dScore >= 35 ? "Pola ini sering muncul saat ada tekanan jual besar, namun tidak membuktikan siapa yang menjual." : "Tidak ada pola tekanan jual bervolume tinggi yang menonjol.",
    });
  } else dr.push({ kind: "fakta", text: "Riwayat harga < 41 hari bursa — pola distribusi tidak dinilai." });

  // 6. Data quality risk
  const qr: Statement[] = [];
  let qScore = 0;
  if (!f) {
    qScore += 45;
    qr.push({ kind: "fakta", text: "Data fundamental Yahoo tidak tersedia." });
  } else if (F.coverage < 80) {
    qScore += Math.round((80 - F.coverage) * 0.6);
    qr.push({ kind: "fakta", text: `Cakupan data fundamental ${F.coverage}% dari bobot.` });
  }
  if (F.reportAgeDays != null && F.reportAgeDays > REPORT_STALE_DAYS) {
    qScore += 25;
    qr.push({ kind: "fakta", text: `Laporan keuangan terakhir berumur ${F.reportAgeDays} hari.` });
  } else if (f && F.reportDate == null) {
    qScore += 10;
    qr.push({ kind: "fakta", text: "Tanggal laporan keuangan terakhir tidak diketahui." });
  }
  if (s.bars < 30) {
    qScore += 40;
    qr.push({ kind: "fakta", text: `Riwayat harga hanya ${s.bars} hari bursa.` });
  } else if (s.bars < 200) {
    qScore += 15;
    qr.push({ kind: "fakta", text: `Riwayat harga ${s.bars} hari bursa — EMA 200 tidak tersedia.` });
  }
  if (s.asOf) {
    const stale = Math.floor((now.getTime() - new Date(s.asOf).getTime()) / 86_400_000);
    if (stale > 7) {
      qScore += 20;
      qr.push({ kind: "fakta", text: `Candle terakhir ${stale} hari lalu — kemungkinan suspensi atau data tertunda.` });
    }
  }
  if (f?.financialCurrency && f.financialCurrency !== "IDR")
    qr.push({ kind: "fakta", text: `Laporan keuangan dalam ${f.financialCurrency}; nilai absolut tidak sebanding langsung dengan harga Rupiah.` });
  if (!qr.length) qr.push({ kind: "fakta", text: "Data fundamental dan harga lengkap serta mutakhir." });

  const items: RiskItem[] = [
    make("fundamental", "Risiko Fundamental", "Kelemahan bisnis, laba, utang, dan arus kas.", fScore, fr, "Yahoo Finance, Pasardana"),
    make("liquidity", "Risiko Likuiditas", "Kemudahan masuk/keluar tanpa menggeser harga.", lScore, lr, "Yahoo Finance, Pasardana, daftar HSC BEI"),
    make("volatility", "Risiko Volatilitas", "Besarnya ayunan harga harian.", vScore, vr, "Yahoo Finance, Pasardana (beta)"),
    make("speculation", "Risiko Spekulasi", "Harga bergerak jauh melampaui dukungan fundamental.", spScore, sr, "Perhitungan EzySaham"),
    make("distribution", "Risiko Distribusi", "Indikasi tekanan jual bervolume tinggi (bukan bukti).", dScore, dr, "Yahoo Finance (OHLCV)"),
    make("dataQuality", "Risiko Kualitas Data", "Kelengkapan dan kemutakhiran data yang dipakai.", qScore, qr, "Pemeriksaan EzySaham"),
  ];

  // Skor gabungan: rata-rata berbobot; satu kategori ekstrem menaikkan lantai skor
  const avail = items.filter((i) => i.score != null);
  const w = avail.reduce((a, i) => a + WEIGHTS[i.key], 0);
  let score = w ? Math.round(avail.reduce((a, i) => a + i.score! * WEIGHTS[i.key], 0) / w) : null;
  const worst = Math.max(...avail.map((i) => i.score!), 0);
  if (score != null && worst >= 80) score = Math.max(score, 55);
  return { score, ...riskLevel(score), items };
}
