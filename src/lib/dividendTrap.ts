import type { Candle, Fundamentals, Stock } from "./types";
import type { Tone } from "./stockVerdict";
import { isFinancial } from "./entrySignal";

/**
 * DIVIDEND TRAP CHECK — lihat docs/DIVIDEN_TRAP.md.
 * Menilai apakah dividen saham ini berisiko menjadi "jebakan dividen" (yield menggoda, tapi dividen
 * tidak berkelanjutan atau harga jatuh lebih dalam dari dividennya). Murni berbasis aturan & data:
 * - Fakta     = angka dari sumber (Yahoo Finance: riwayat dividen, laporan keuangan, harga harian).
 * - Indikasi  = tafsiran dari beberapa angka (mis. dividen > arus kas bebas).
 * - Hipotesis = dugaan yang perlu dicek sendiri (mis. laba melonjak karena keuntungan sekali waktu).
 * Data yang tidak tersedia ditulis "tidak tersedia", tidak dikarang.
 */

export type TrapRisk = "rendah" | "sedang" | "tinggi";
export type EvidenceKind = "fakta" | "indikasi" | "hipotesis";

export interface TrapFlag {
  text: string;
  tone: Tone;
  kind: EvidenceKind;
}

export interface ExDateEvent {
  date: string;
  amount: number;
  /** Harga penutupan sehari sebelum ex-date (hari terakhir cum). */
  cumClose: number;
  exClose: number;
  /** Yield satu pembagian ini terhadap harga cum (%). */
  yieldPct: number;
  /** Perubahan harga di hari ex-date (%), negatif = turun. */
  dropPct: number;
  /** Hari bursa sampai harga penutupan kembali ≥ harga cum. null = belum pulih sampai data terakhir. */
  recoveryDays: number | null;
  /** Hari bursa yang sudah berlalu sejak ex-date (untuk event yang belum pulih). */
  daysSince: number;
}

export interface ExDateSummary {
  events: ExDateEvent[];
  avgDropPct: number | null;
  avgYieldPct: number | null;
  medianRecoveryDays: number | null;
  recoveredCount: number;
  text: string;
  tone: Tone;
}

export interface DividendTrapResult {
  available: boolean;
  risk: TrapRisk | null;
  riskLabel: string;
  tone: Tone;
  /** Kesimpulan cepat 2–3 kalimat. */
  summary: string;
  /** Data cukup lengkap untuk menilai? */
  confidence: "tinggi" | "sedang" | "rendah";
  health: {
    dps: number | null;
    yieldPct: number | null;
    payoutPct: number | null;
    payoutSource: "laporan" | "dihitung" | null;
    payoutLabel: string;
    payoutTone: Tone;
    yieldText: string;
    payoutText: string;
  };
  fundamental: {
    earnings: { year: number; value: number | null }[];
    earningsLabel: string;
    earningsTone: Tone;
    earningsText: string;
    cashLabel: string;
    cashTone: Tone;
    cashText: string;
    /** Periode laporan yang dipakai, mis. "Tahun buku 2025 · kuartal s.d. 30 Sep 2026". */
    period: string | null;
  };
  exDates: ExDateSummary;
  /** Perkiraan ex-date berikutnya dari pola tahun lalu (hipotesis). */
  nextExEstimate: string | null;
  strategy: { approach: string; steps: string[]; watch: string[] };
  flags: TrapFlag[];
  sources: string[];
}

const isNum = (v: number | null | undefined): v is number => v != null && Number.isFinite(v);
const r1 = (v: number) => Math.round(v * 10) / 10;
const pct = (v: number, d = 1) => `${v.toLocaleString("id-ID", { minimumFractionDigits: d, maximumFractionDigits: d })}%`;
const DAY = 86_400_000;

function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Reaksi harga di setiap ex-date: turun berapa, dan berapa hari bursa sampai kembali ke harga cum. */
export function exDateHistory(history: { date: string; amount: number }[], candles: Candle[]): ExDateSummary {
  const bars = [...candles].sort((a, b) => (a.time < b.time ? -1 : 1));
  const events: ExDateEvent[] = [];
  for (const d of history) {
    if (!(d.amount > 0)) continue;
    const i = bars.findIndex((b) => b.time >= d.date);
    if (i <= 0) continue;
    // Ex-date harus jatuh di dekat bar yang ditemukan (bukan celah data panjang).
    if (new Date(bars[i].time).getTime() - new Date(d.date).getTime() > 7 * DAY) continue;
    const cum = bars[i - 1].close;
    const ex = bars[i].close;
    if (!(cum > 0)) continue;
    let recoveryDays: number | null = null;
    for (let j = i; j < bars.length; j++) {
      if (bars[j].close >= cum) {
        recoveryDays = j - i;
        break;
      }
    }
    events.push({
      date: d.date,
      amount: d.amount,
      cumClose: cum,
      exClose: ex,
      yieldPct: (d.amount / cum) * 100,
      dropPct: (ex / cum - 1) * 100,
      recoveryDays,
      daysSince: bars.length - 1 - i,
    });
  }
  events.sort((a, b) => (a.date < b.date ? 1 : -1));

  if (!events.length) {
    return { events, avgDropPct: null, avgYieldPct: null, medianRecoveryDays: null, recoveredCount: 0, text: "Riwayat harga di sekitar ex-date tidak tersedia.", tone: "neutral" };
  }
  const avgDrop = events.reduce((t, e) => t + e.dropPct, 0) / events.length;
  const avgYield = events.reduce((t, e) => t + e.yieldPct, 0) / events.length;
  const recovered = events.filter((e) => e.recoveryDays != null);
  const med = median(recovered.map((e) => e.recoveryDays!));
  // Event yang baru terjadi (< 60 hari bursa) dan belum pulih belum bisa dinilai lambat.
  const stuck = events.filter((e) => e.recoveryDays == null && e.daysSince >= 60).length;

  const dropAbs = Math.abs(Math.min(0, avgDrop));
  const n = events.length;
  let text = `Dari ${n} ex-date terakhir, harga rata-rata ${avgDrop < 0 ? `turun ${pct(dropAbs)}` : `naik ${pct(avgDrop)}`} di hari ex-date, sedangkan dividennya rata-rata ${pct(avgYield)} dari harga.`;
  text += recovered.length
    ? ` ${recovered.length} dari ${n} kali harga kembali ke level sebelum ex-date, umumnya dalam ±${Math.round(med!)} hari bursa.`
    : " Harga belum pernah kembali ke level sebelum ex-date dalam data yang tersedia.";
  if (stuck) text += ` ${stuck} kali belum pulih setelah lebih dari 3 bulan.`;

  const slow = stuck >= Math.ceil(n / 2) || (med != null && med > 60);
  const deepDrop = dropAbs > avgYield * 1.5 && dropAbs >= 2;
  const tone: Tone = slow && deepDrop ? "bad" : slow || deepDrop ? "warn" : "good";
  return { events, avgDropPct: avgDrop, avgYieldPct: avgYield, medianRecoveryDays: med, recoveredCount: recovered.length, text, tone };
}

/** DPS 12 bulan terakhir dihitung dari riwayat (relatif ke `now`). */
function ttmDps(history: { date: string; amount: number }[], now: Date): number | null {
  const since = new Date(now.getTime() - 365 * DAY).toISOString().slice(0, 10);
  const sum = history.filter((d) => d.date >= since && d.amount > 0).reduce((t, d) => t + d.amount, 0);
  return sum > 0 ? sum : null;
}

/** Total dividen per tahun kalender (untuk mendeteksi dividen spesial). */
function dpsByYear(history: { date: string; amount: number }[]) {
  const m = new Map<number, number>();
  for (const d of history) if (d.amount > 0) m.set(Number(d.date.slice(0, 4)), (m.get(Number(d.date.slice(0, 4))) ?? 0) + d.amount);
  return m;
}

/** Perkiraan ex-date berikutnya: pembagian 12 bulan terakhir digeser setahun, yang pertama jatuh setelah hari ini. */
export function estimateNextExDate(history: { date: string; amount: number }[], now: Date): string | null {
  const today = now.toISOString().slice(0, 10);
  const since = new Date(now.getTime() - 400 * DAY).toISOString().slice(0, 10);
  const next = history
    .filter((d) => d.amount > 0 && d.date >= since && d.date <= today)
    .map((d) => `${Number(d.date.slice(0, 4)) + 1}${d.date.slice(4)}`)
    .filter((d) => d > today)
    .sort();
  return next[0] ?? null;
}

const fmtDay = (iso: string) => new Date(iso).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export function dividendTrap(input: {
  stock: Stock;
  fundamentals: Fundamentals | null;
  /** Candle harian ±5 tahun (untuk reaksi ex-date). */
  candles: Candle[];
  /** Support terdekat dari Momentum Engine (opsional) untuk "batas risiko". */
  support?: number | null;
  now?: Date;
}): DividendTrapResult {
  const { stock, fundamentals: f, candles, support } = input;
  const now = input.now ?? new Date();
  const history = f?.dividendHistory ?? [];
  const bank = isFinancial(stock);
  const flags: TrapFlag[] = [];
  let points = 0;
  let known = 0; // jumlah pemeriksaan yang datanya tersedia (dari 4: payout, laba, arus kas, ex-date)

  const exDates = exDateHistory(history.slice(0, 10), candles);
  const sources = [
    "Riwayat dividen & laporan keuangan: Yahoo Finance",
    `Harga: penutupan harian${stock.lastDate ? ` s.d. ${fmtDay(stock.lastDate)}` : ""}`,
  ];

  if (!history.some((d) => d.amount > 0) && !(isNum(f?.dividendYield) && f!.dividendYield! > 0)) {
    return {
      available: false,
      risk: null,
      riskLabel: "Tidak membagi dividen",
      tone: "neutral",
      summary: `${stock.symbol} tidak tercatat membagikan dividen dalam 5 tahun terakhir (atau datanya belum ada di sumber), jadi pemeriksaan jebakan dividen tidak relevan.`,
      confidence: "rendah",
      health: { dps: null, yieldPct: null, payoutPct: null, payoutSource: null, payoutLabel: "—", payoutTone: "neutral", yieldText: "", payoutText: "" },
      fundamental: { earnings: [], earningsLabel: "—", earningsTone: "neutral", earningsText: "", cashLabel: "—", cashTone: "neutral", cashText: "", period: null },
      exDates,
      nextExEstimate: null,
      strategy: { approach: "", steps: [], watch: [] },
      flags,
      sources,
    };
  }

  const idr = !f?.financialCurrency || f.financialCurrency === "IDR";
  const price = stock.price;

  // ── 1. Yield & payout ────────────────────────────────────────────────
  const dps = ttmDps(history, now) ?? (isNum(f?.dividendPerShare) && f!.dividendPerShare! > 0 ? f!.dividendPerShare! : null);
  const yieldPct = dps != null && price > 0 ? (dps / price) * 100 : isNum(f?.dividendYield) && f!.dividendYield! > 0 ? f!.dividendYield! : null;

  let payout: number | null = isNum(f?.payoutRatio) && f!.payoutRatio! > 0 ? f!.payoutRatio! : null;
  let payoutSource: "laporan" | "dihitung" | null = payout != null ? "laporan" : null;
  const eps = f?.trailingEps;
  if (payout == null && dps != null && isNum(eps) && idr) {
    if (eps > 0) {
      payout = (dps / eps) * 100;
      payoutSource = "dihitung";
    }
  }
  const paidWhileLoss = dps != null && isNum(eps) && eps <= 0;

  let payoutLabel = "Tidak tersedia";
  let payoutTone: Tone = "neutral";
  let payoutText = "Rasio pembayaran dividen (DPR) tidak tersedia di sumber data.";
  if (paidWhileLoss) {
    payoutLabel = "Dibayar saat rugi";
    payoutTone = "bad";
    payoutText = "Laba per saham 12 bulan terakhir negatif, tetapi dividen tetap dibagikan — artinya dividen tidak berasal dari laba berjalan.";
    points += 3;
    known++;
    flags.push({ text: "Dividen dibagikan saat perusahaan rugi (EPS 12 bulan negatif)", tone: "bad", kind: "fakta" });
  } else if (payout != null) {
    known++;
    const p = pct(payout, 0);
    if (payout > 100) {
      payoutLabel = "Dipaksakan";
      payoutTone = "bad";
      payoutText = `DPR ${p}: dividen lebih besar dari laba bersih. Bisa ditutup dari kas lama atau utang, dan biasanya tidak bisa diulang terus.`;
      points += 3;
      flags.push({ text: `DPR ${p} — dividen melebihi laba bersih`, tone: "bad", kind: "fakta" });
    } else if (payout > 80) {
      payoutLabel = "Sangat tinggi";
      payoutTone = "warn";
      payoutText = `DPR ${p}: hampir semua laba dibagikan. Ruang untuk mempertahankan dividen kecil bila laba turun.`;
      points += 2;
      flags.push({ text: `DPR ${p} — hampir seluruh laba dibagikan`, tone: "warn", kind: "fakta" });
    } else if (payout > 70) {
      payoutLabel = "Batas atas wajar";
      payoutTone = "warn";
      payoutText = `DPR ${p}: masih wajar, tetapi sudah di batas atas (70–80%).`;
      points += 1;
    } else {
      payoutLabel = "Sehat";
      payoutTone = "good";
      payoutText = `DPR ${p}: sebagian laba masih ditahan untuk usaha, jadi dividen punya bantalan bila laba turun.`;
    }
    if (payoutSource === "dihitung") payoutText += " (Dihitung dari dividen 12 bulan ÷ laba per saham.)";
  }

  let yieldText = "Dividend yield tidak dapat dihitung.";
  if (yieldPct != null) {
    yieldText = `Dividen 12 bulan terakhir${dps != null ? ` Rp${dps.toLocaleString("id-ID", { maximumFractionDigits: 2 })} per lembar` : ""} setara ${pct(yieldPct, 2)} dari harga sekarang.`;
    if (yieldPct > 12) {
      yieldText += " Yield setinggi ini jarang bertahan: sering terjadi karena harga sudah jatuh atau dividennya sekali waktu.";
      points += 2;
      flags.push({ text: `Yield ${pct(yieldPct)} — jauh di atas rata-rata pasar`, tone: "warn", kind: "indikasi" });
    } else if (yieldPct > 8) {
      yieldText += " Termasuk tinggi; pastikan laba dan arus kasnya mendukung.";
      points += 1;
    }
  }

  // Dividen tahun terakhir jauh di atas biasanya → kemungkinan dividen spesial (hipotesis)
  const byYear = dpsByYear(history);
  const thisYear = now.getUTCFullYear();
  const lastFull = byYear.get(thisYear) ?? byYear.get(thisYear - 1) ?? null;
  const prior = [...byYear.entries()].filter(([y]) => y < (byYear.has(thisYear) ? thisYear : thisYear - 1)).map(([, v]) => v);
  const priorMed = median(prior);
  if (lastFull != null && priorMed != null && prior.length >= 2 && lastFull > priorMed * 2) {
    flags.push({ text: "Dividen tahun terakhir lebih dari 2× biasanya — bisa jadi dividen spesial/sekali waktu, cek pengumuman RUPS", tone: "warn", kind: "hipotesis" });
    points += 1;
  }

  // ── 2. Laba 3 tahun & arus kas ───────────────────────────────────────
  const yearly = (f?.yearly ?? []).slice(-3);
  const earnings = yearly.map((y) => ({ year: y.year, value: y.earnings }));
  const ev = earnings.map((e) => e.value).filter(isNum);
  let earningsLabel = "Tidak tersedia";
  let earningsTone: Tone = "neutral";
  let earningsText = "Data laba bersih tahunan tidak tersedia.";
  if (ev.length >= 2) {
    known++;
    const last = ev[ev.length - 1];
    const prev = ev[ev.length - 2];
    const first = ev[0];
    const chg = prev !== 0 ? ((last - prev) / Math.abs(prev)) * 100 : null;
    const yrs = `${earnings[0].year}–${earnings[earnings.length - 1].year}`;
    if (last <= 0) {
      earningsLabel = "Rugi";
      earningsTone = "bad";
      earningsText = `Tahun buku ${earnings[earnings.length - 1].year} perusahaan mencatat rugi bersih.`;
      points += 3;
      flags.push({ text: `Rugi bersih di tahun buku ${earnings[earnings.length - 1].year}`, tone: "bad", kind: "fakta" });
    } else if (ev.length >= 3 && last < prev && prev < first) {
      earningsLabel = "Turun beruntun";
      earningsTone = "bad";
      earningsText = `Laba bersih turun ${ev.length - 1} tahun berturut-turut (${yrs}). Dividen biasanya ikut turun bila tren ini berlanjut.`;
      points += 2;
      flags.push({ text: `Laba bersih turun beruntun (${yrs})`, tone: "bad", kind: "fakta" });
    } else if (chg != null && chg < -20) {
      earningsLabel = "Turun tajam";
      earningsTone = "warn";
      earningsText = `Laba bersih tahun terakhir turun ${pct(Math.abs(chg), 0)} dibanding tahun sebelumnya.`;
      points += 1;
      flags.push({ text: `Laba bersih tahun terakhir turun ${pct(Math.abs(chg), 0)}`, tone: "warn", kind: "fakta" });
    } else if (last >= first) {
      earningsLabel = "Stabil/bertumbuh";
      earningsTone = "good";
      earningsText = `Laba bersih ${yrs} stabil hingga bertumbuh.`;
    } else {
      earningsLabel = "Naik-turun";
      earningsTone = "warn";
      earningsText = `Laba bersih ${yrs} naik-turun; belum menunjukkan tren yang jelas.`;
    }
    // Laba melonjak jauh lebih cepat dari pendapatan → mungkin ada keuntungan sekali waktu
    const revs = yearly.map((y) => y.revenue);
    const rl = revs[revs.length - 1];
    const rp = revs[revs.length - 2];
    if (chg != null && chg > 80 && isNum(rl) && isNum(rp) && rp > 0 && ((rl - rp) / rp) * 100 < 15) {
      flags.push({ text: "Laba tahun terakhir melonjak jauh lebih cepat dari pendapatan — bisa ada keuntungan sekali waktu (one-off)", tone: "warn", kind: "hipotesis" });
      points += 1;
      earningsText += " Lonjakan laba tidak diikuti pendapatan; cek apakah ada keuntungan sekali waktu.";
    }
  }
  if (isNum(f?.earningsGrowth) && f!.earningsGrowth! < -25 && earningsTone !== "bad") {
    flags.push({ text: `Laba kuartal terakhir turun ${pct(Math.abs(f!.earningsGrowth!), 0)} dibanding tahun lalu`, tone: "warn", kind: "fakta" });
    points += 1;
  }

  let cashLabel = "Tidak tersedia";
  let cashTone: Tone = "neutral";
  let cashText = bank ? "Untuk bank, arus kas operasi tidak cocok dipakai menilai kemampuan bayar dividen; pakai laba & kecukupan modal." : "Data arus kas tidak tersedia.";
  if (!bank) {
    const ocf = f?.operatingCashflow;
    const fcf = f?.freeCashflow;
    const shares = price > 0 ? stock.marketCap / price : null;
    const paid = dps != null && shares != null ? dps * shares : null;
    if (isNum(ocf)) {
      known++;
      if (ocf <= 0) {
        cashLabel = "Arus kas negatif";
        cashTone = "bad";
        cashText = "Arus kas operasi 12 bulan terakhir negatif: bisnis inti belum menghasilkan uang tunai, jadi dividen dibayar dari kas lama atau pinjaman.";
        points += 2;
        flags.push({ text: "Arus kas operasi negatif — dividen tidak dari kas bisnis inti", tone: "bad", kind: "fakta" });
      } else if (idr && isNum(fcf) && paid != null && paid > 0) {
        const cover = fcf / paid;
        if (cover < 1) {
          const debt = isNum(f?.der) && f!.der! > 100;
          cashLabel = "Kas bebas kurang";
          cashTone = debt ? "bad" : "warn";
          cashText = `Arus kas bebas (setelah belanja modal) hanya ${pct(Math.max(0, cover) * 100, 0)} dari total dividen setahun. Kekurangannya ditutup dari kas lama${debt ? " atau utang (DER di atas 100%)" : ""}.`;
          points += debt ? 2 : 1;
          flags.push({ text: debt ? "Dividen melebihi arus kas bebas dan utang tinggi — indikasi dividen ditopang utang" : "Dividen melebihi arus kas bebas setahun", tone: debt ? "bad" : "warn", kind: "indikasi" });
        } else {
          cashLabel = "Dari kas bisnis";
          cashTone = "good";
          cashText = `Arus kas operasi positif dan arus kas bebas ±${r1(cover).toLocaleString("id-ID")}× total dividen setahun: dividen dibayar dari uang hasil usaha, bukan pinjaman.`;
        }
      } else {
        cashLabel = "Arus kas positif";
        cashTone = "good";
        cashText = `Arus kas operasi 12 bulan terakhir positif.${idr ? "" : " Perbandingan dengan total dividen dilewati karena laporan keuangan dalam mata uang " + f?.financialCurrency + "."}`;
      }
    }
  }

  // ── 3. Ex-date & tren harga ──────────────────────────────────────────
  if (exDates.events.length) known++;
  if (exDates.tone === "bad") {
    points += 1;
    flags.push({ text: "Harga turun lebih dalam dari dividennya saat ex-date dan lambat pulih", tone: "warn", kind: "fakta" });
  }
  const yr = stock.returns.year;
  if (isNum(yr) && yr < -30 && yieldPct != null && yieldPct > 6) {
    points += 1;
    flags.push({ text: `Harga turun ${pct(Math.abs(yr), 0)} dalam setahun — yield tinggi sebagian karena harga jatuh`, tone: "warn", kind: "indikasi" });
  }

  // ── Kesimpulan ───────────────────────────────────────────────────────
  const risk: TrapRisk = points >= 5 ? "tinggi" : points >= 2 ? "sedang" : "rendah";
  const tone: Tone = risk === "tinggi" ? "bad" : risk === "sedang" ? "warn" : "good";
  const confidence = known >= 4 ? "tinggi" : known >= 2 ? "sedang" : "rendah";
  const topBad = flags.filter((x) => x.tone === "bad").map((x) => x.text);
  const topWarn = flags.filter((x) => x.tone === "warn").map((x) => x.text);
  // Huruf pertama dikecilkan kecuali singkatan (DPR, EPS).
  const lower = (s: string) => (/^[A-Z]{2}/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));

  let summary: string;
  if (risk === "rendah") {
    summary = `Risiko jebakan dividen ${stock.symbol} rendah: ${payoutTone === "good" ? "porsi laba yang dibagikan masih wajar" : "tidak ada tanda bahaya besar"}${earningsTone === "good" ? " dan laba stabil" : ""}${cashTone === "good" ? ", dividen dibayar dari kas hasil usaha" : ""}.`;
    summary += topWarn.length ? ` Satu hal yang perlu dipantau: ${lower(topWarn[0])}.` : " Tetap pantau laporan keuangan berikutnya.";
  } else if (risk === "sedang") {
    const top = [...topBad, ...topWarn].slice(0, 2).map(lower);
    summary = `Risiko jebakan dividen ${stock.symbol} sedang. ${top.length ? `Yang perlu diperhatikan: ${top.join("; ")}.` : "Ada beberapa angka di batas atas wajar."}`;
    summary += " Dividennya mungkin tetap dibagikan, tetapi besarnya belum tentu sama dengan tahun lalu.";
  } else {
    summary = `Risiko jebakan dividen ${stock.symbol} tinggi. ${[...topBad, ...topWarn].slice(0, 2).join("; ")}.`;
    summary += " Yield yang terlihat sekarang belum tentu terulang, dan harga bisa turun lebih dalam dari dividen yang diterima.";
  }
  if (confidence === "rendah") summary += " Catatan: sebagian data tidak tersedia, jadi penilaian ini kurang pasti.";

  // ── Strategi untuk pemula ────────────────────────────────────────────
  const nextExEstimate = estimateNextExDate(history, now);
  const slowRecovery = exDates.tone !== "good" && exDates.events.length > 0;
  const fastRecovery = exDates.medianRecoveryDays != null && exDates.medianRecoveryDays <= 10 && exDates.recoveredCount >= Math.ceil(exDates.events.length * 0.7);
  let approach: string;
  const steps: string[] = [];
  if (risk === "tinggi") {
    approach = "Jangan membeli hanya karena dividennya";
    steps.push("Tunggu laporan keuangan berikutnya: pastikan laba kembali positif/membaik dan DPR di bawah 80%.");
    steps.push("Bila tetap ingin masuk, tunggu setelah ex-date — saat itu risiko \"beli mahal lalu harga jatuh\" sudah lewat.");
  } else if (slowRecovery) {
    approach = "Pertimbangkan masuk setelah ex-date";
    steps.push("Secara historis harga turun setidaknya sebesar dividennya saat ex-date dan butuh waktu lama untuk pulih, jadi membeli menjelang cum date sering tidak menguntungkan.");
    steps.push("Bila mengincar dividen jangka panjang, beli bertahap setelah ex-date, bukan sekaligus.");
  } else if (fastRecovery) {
    approach = "Koleksi bertahap jauh sebelum cum date";
    steps.push(`Secara historis harga biasanya pulih ±${Math.round(exDates.medianRecoveryDays!)} hari bursa setelah ex-date.`);
    steps.push("Membeli bertahap jauh sebelum pengumuman RUPS umumnya lebih tenang daripada mengejar harga menjelang cum date, saat banyak orang ikut membeli.");
  } else {
    approach = "Beli bertahap, jangan sekaligus";
    steps.push("Pola harga di sekitar ex-date belum konsisten, jadi membagi pembelian ke beberapa waktu mengurangi risiko salah momen.");
  }
  steps.push("Ingat: dividen dipotong pajak final 10% (dapat dibebaskan bila diinvestasikan kembali di Indonesia sesuai ketentuan), dan harga biasanya turun kira-kira sebesar dividen di hari ex-date.");

  const watch: string[] = [];
  watch.push("Laba bersih di laporan kuartal berikutnya turun lagi atau berubah menjadi rugi.");
  watch.push("Pengumuman RUPS memangkas dividen atau DPR naik di atas 100%.");
  if (!bank) watch.push("Arus kas operasi berubah negatif, atau utang naik untuk membayar dividen.");
  if (isNum(support) && support > 0 && support < price) {
    watch.push(`Harga ditutup di bawah area support Rp${Math.round(support).toLocaleString("id-ID")} (${pct(((support - price) / price) * 100)} dari harga sekarang) — tanda tekanan jual menguat.`);
  }

  const period = [f?.lastFiscalYearEnd ? `Tahun buku s.d. ${fmtDay(f.lastFiscalYearEnd)}` : null, f?.mostRecentQuarter ? `kuartal s.d. ${fmtDay(f.mostRecentQuarter)}` : null]
    .filter(Boolean)
    .join(" · ");

  return {
    available: true,
    risk,
    riskLabel: `Risiko ${risk === "tinggi" ? "Tinggi" : risk === "sedang" ? "Sedang" : "Rendah"}`,
    tone,
    summary,
    confidence,
    health: { dps, yieldPct, payoutPct: payout, payoutSource, payoutLabel, payoutTone, yieldText, payoutText },
    fundamental: { earnings, earningsLabel, earningsTone, earningsText, cashLabel, cashTone, cashText, period: period || null },
    exDates,
    nextExEstimate,
    strategy: { approach, steps, watch },
    flags,
    sources,
  };
}

