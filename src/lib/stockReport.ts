import type { Candle, Fundamentals, Stock } from "./types";
import type { StockAnalysis, Tone, EvidenceKind } from "./stockAnalysis";
import type { PriceCheck } from "./priceCheck";
import type { fairValues } from "./valuation";
import type { DividendTrapResult } from "./dividendTrap";
import type { Suspension } from "./suspension";
import { isFinancial } from "./entrySignal";
import { dividendYears } from "./stockAnalysis/fundamental";

/**
 * LAPORAN ANALISIS SAHAM — mengikuti template docs/ANALISA_SAHAM_AI.md:
 *  1. Profil & katalis   2. Fundamental singkat   3. Teknikal & likuiditas
 *  4. Kecocokan gaya investasi (Scalping · Swing · Jangka panjang)   5. Kesimpulan & strategi
 * Murni berbasis aturan dari data EzySaham (Pasardana EOD, Yahoo Finance). Data yang tidak tersedia
 * (berita, antrean bid/offer, rata-rata historis valuasi) ditulis "tidak tersedia", tidak dikarang.
 */

type FairValues = ReturnType<typeof fairValues>;

export interface Line {
  text: string;
  kind: EvidenceKind;
  tone?: Tone;
  date?: string | null;
}

export interface MetricRow {
  label: string;
  value: string;
  /** Pembanding, mis. "Sektor 12,3x" */
  compare: string | null;
  tone: Tone;
  note: string;
}

export interface TrendRead {
  label: "Uptrend" | "Downtrend" | "Sideways" | "Data kurang";
  tone: Tone;
  text: string;
}

export type StyleKey = "scalping" | "swing" | "investasi";
export type StyleRating = "Sangat Cocok" | "Cukup Cocok" | "Kurang Cocok";

export interface StyleFit {
  key: StyleKey;
  label: string;
  horizon: string;
  rating: StyleRating;
  tone: Tone;
  /** 0–100, untuk memilih gaya paling cocok */
  score: number;
  reasons: string[];
  /** Risiko utama gaya ini untuk saham ini */
  risk: string;
}

export interface StockReport {
  profile: {
    sector: string;
    business: string;
    drivers: string[];
    catalysts: Line[];
  };
  fundamental: {
    summary: string;
    tone: Tone;
    rows: MetricRow[];
    period: string | null;
  };
  technical: {
    daily: TrendRead;
    weekly: TrendRead;
    levels: { label: string; value: number; kind: "support" | "resistance"; basis: "teknikal" | "psikologis" }[];
    liquidity: { label: string; tone: Tone; avgVolumeLots: number | null; avgValue: number | null; text: string };
    summary: string;
  };
  styles: StyleFit[];
  conclusion: {
    best: StyleFit | null;
    headline: string;
    text: string;
    risks: string[];
  };
  asOf: string | null;
}

const isNum = (v: number | null | undefined): v is number => v != null && Number.isFinite(v);
const nf = (v: number, d = 1) => v.toLocaleString("id-ID", { minimumFractionDigits: d, maximumFractionDigits: d });
const pct = (v: number, d = 1) => `${nf(v, d)}%`;
const sgn = (v: number, d = 1) => `${v > 0 ? "+" : ""}${nf(v, d)}%`;
const rp = (v: number) => {
  const a = Math.abs(v);
  const [n, u] = a >= 1e12 ? [a / 1e12, " T"] : a >= 1e9 ? [a / 1e9, " M"] : a >= 1e6 ? [a / 1e6, " jt"] : [a, ""];
  return `${v < 0 ? "-" : ""}Rp${nf(n, n >= 100 || !u ? 0 : 1)}${u}`;
};
const fmtDay = (iso: string) => new Date(iso).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const fmtMonth = (d: Date) => d.toLocaleDateString("id-ID", { month: "long", year: "numeric", timeZone: "UTC" });
const DAY = 86_400_000;

// ── 1. Profil & katalis ────────────────────────────────────────────────

/** Penggerak pendapatan yang umum per industri (pengetahuan umum industri, bukan dari laporan emiten). */
const DRIVERS: { match: RegExp; business: string; drivers: string[] }[] = [
  { match: /batu ?bara/i, business: "Penambangan dan penjualan batu bara", drivers: ["Harga batu bara global", "Permintaan ekspor (terutama Tiongkok & India)", "Kurs USD/IDR", "Kebijakan royalti & DMO pemerintah"] },
  { match: /minyak|gas/i, business: "Eksplorasi, produksi, atau distribusi minyak & gas", drivers: ["Harga minyak & gas dunia", "Volume produksi (lifting)", "Kurs USD/IDR", "Regulasi harga energi"] },
  { match: /energi alternatif|listrik|utilitas/i, business: "Pembangkitan atau distribusi listrik/energi", drivers: ["Kontrak jual listrik jangka panjang (PPA) & tarif", "Kapasitas pembangkit terpasang", "Biaya bahan bakar", "Suku bunga (proyek padat modal)"] },
  { match: /bank/i, business: "Perbankan: menghimpun dana dan menyalurkan kredit", drivers: ["Pertumbuhan penyaluran kredit", "Selisih bunga kredit vs simpanan (NIM), dipengaruhi suku bunga BI", "Kualitas kredit (kredit macet/NPL)", "Porsi dana murah (giro & tabungan)"] },
  { match: /asuransi/i, business: "Asuransi", drivers: ["Pertumbuhan premi", "Hasil investasi (suku bunga & pasar modal)", "Rasio klaim"] },
  { match: /pembiayaan/i, business: "Pembiayaan konsumen (multifinance)", drivers: ["Penjualan kendaraan & kredit konsumen", "Biaya dana (suku bunga)", "Kualitas piutang"] },
  { match: /holding multi|holding & investasi|jasa investasi/i, business: "Perusahaan induk dengan beberapa lini usaha", drivers: ["Kinerja masing-masing anak usaha", "Harga komoditas & siklus ekonomi (bila punya lini komoditas)", "Dividen dari anak usaha"] },
  { match: /telekomunikasi/i, business: "Layanan telekomunikasi & data", drivers: ["Jumlah pelanggan & pendapatan per pelanggan (ARPU)", "Pertumbuhan trafik data", "Persaingan tarif", "Belanja modal jaringan"] },
  { match: /konstruksi/i, business: "Jasa konstruksi", drivers: ["Kontrak baru (proyek pemerintah/BUMN & swasta)", "Progres pengerjaan proyek", "Utang & kelancaran pembayaran termin"] },
  { match: /infrastruktur transportasi|jalan tol|pelabuhan/i, business: "Pengelola infrastruktur transportasi", drivers: ["Volume lalu lintas", "Penyesuaian tarif", "Beban bunga utang proyek"] },
  { match: /rokok/i, business: "Produsen rokok", drivers: ["Kenaikan tarif cukai", "Daya beli & volume penjualan", "Harga tembakau & cengkih"] },
  { match: /pertanian|perkebunan|sawit/i, business: "Produk pertanian/perkebunan atau pakan & unggas", drivers: ["Harga komoditas (CPO, jagung, kedelai)", "Daya beli masyarakat", "Kurs USD/IDR untuk bahan baku impor"] },
  { match: /makanan|minuman/i, business: "Produsen makanan & minuman", drivers: ["Daya beli masyarakat", "Harga bahan baku (gandum, gula, susu, CPO)", "Kurs USD/IDR", "Kekuatan merek & distribusi"] },
  { match: /rumah tangga|perawatan/i, business: "Produk kebutuhan rumah tangga & perawatan diri", drivers: ["Daya beli & volume penjualan", "Harga bahan baku", "Persaingan merek & promosi"] },
  { match: /ritel|perdagangan/i, business: "Perdagangan ritel", drivers: ["Daya beli masyarakat", "Musim belanja (Ramadan/Lebaran, akhir tahun)", "Penambahan gerai & penjualan toko yang sama"] },
  { match: /otomotif/i, business: "Otomotif & komponen", drivers: ["Penjualan mobil & motor nasional", "Suku bunga kredit kendaraan", "Daya beli"] },
  { match: /media|hiburan/i, business: "Media & hiburan", drivers: ["Belanja iklan", "Jumlah penonton/pelanggan digital", "Biaya konten"] },
  { match: /logam|mineral|nikel|emas|tembaga/i, business: "Pertambangan & pengolahan logam/mineral", drivers: ["Harga logam dunia (nikel, emas, tembaga, dll.)", "Volume produksi & penjualan", "Kurs USD/IDR", "Kebijakan hilirisasi & ekspor"] },
  { match: /semen/i, business: "Produsen semen", drivers: ["Belanja konstruksi & properti", "Harga energi (batu bara) sebagai biaya produksi", "Kelebihan pasokan industri"] },
  { match: /properti|real estat/i, business: "Pengembang properti", drivers: ["Penjualan pemasaran (marketing sales)", "Suku bunga KPR", "Insentif pajak properti", "Utang & arus kas proyek"] },
  { match: /perangkat lunak|jasa ti|internet|teknologi/i, business: "Teknologi & layanan digital", drivers: ["Pertumbuhan pengguna & nilai transaksi", "Efisiensi biaya menuju laba", "Akses pendanaan & suku bunga"] },
  { match: /farmasi|kesehatan|rumah sakit/i, business: "Kesehatan & farmasi", drivers: ["Jumlah pasien & kerja sama BPJS", "Harga bahan baku obat (banyak impor)", "Kurs USD/IDR"] },
  { match: /logistik|transportasi|pengantaran/i, business: "Transportasi & logistik", drivers: ["Volume angkutan", "Harga bahan bakar", "Penyesuaian tarif"] },
  { match: /barang baku|kimia|kertas/i, business: "Bahan baku industri", drivers: ["Harga komoditas bahan baku", "Permintaan industri hilir", "Kurs USD/IDR"] },
  { match: /perindustrian/i, business: "Barang & jasa industri", drivers: ["Belanja modal sektor industri", "Siklus ekonomi", "Harga bahan baku"] },
];

function profile(stock: Stock): { business: string; drivers: string[] } {
  const keys = [stock.industry, stock.subSector, stock.sector].filter((s) => s && s !== "-");
  for (const k of keys) {
    const hit = DRIVERS.find((d) => d.match.test(k));
    if (hit) return { business: hit.business, drivers: hit.drivers };
  }
  return { business: stock.sector && stock.sector !== "-" ? `Sektor ${stock.sector}` : "Sektor tidak tercatat", drivers: [] };
}

/** Perkiraan batas publikasi laporan berikutnya (aturan umum BEI: interim ±1 bulan, tahunan ±3 bulan setelah periode). */
function nextReport(mostRecentQuarter: string | null | undefined, now: Date): { period: Date; due: Date } | null {
  if (!mostRecentQuarter) return null;
  const last = new Date(`${mostRecentQuarter}T00:00:00Z`);
  if (Number.isNaN(last.getTime())) return null;
  const period = new Date(Date.UTC(last.getUTCFullYear(), last.getUTCMonth() + 4, 0)); // akhir kuartal berikutnya
  const annual = period.getUTCMonth() === 11;
  const due = new Date(Date.UTC(period.getUTCFullYear(), period.getUTCMonth() + (annual ? 4 : 2), 0));
  if (due.getTime() < now.getTime() - 30 * DAY) return null;
  return { period, due };
}

function catalysts(stock: Stock, f: Fundamentals | null, a: StockAnalysis, trap: DividendTrapResult, suspension: Suspension | null, now: Date): Line[] {
  const out: Line[] = [];
  const since = new Date(now.getTime() - 92 * DAY).toISOString().slice(0, 10);
  if (suspension) out.push({ text: "Tidak ada transaksi dalam waktu lama — kemungkinan sedang disuspensi. Cek pengumuman resmi BEI.", kind: "indikasi", tone: "bad" });
  for (const d of (f?.dividendHistory ?? []).filter((x) => x.amount > 0 && x.date >= since)) {
    out.push({ text: `Ex-dividen Rp${nf(d.amount, d.amount % 1 ? 2 : 0)} per lembar.`, kind: "fakta", tone: "neutral", date: d.date });
  }
  if (trap.nextExEstimate) {
    const days = (new Date(trap.nextExEstimate).getTime() - now.getTime()) / DAY;
    if (days <= 120) out.push({ text: `Pembagian dividen berikutnya kemungkinan sekitar ${fmtDay(trap.nextExEstimate)} (dari pola tahun lalu; jadwal resmi diumumkan setelah RUPS).`, kind: "hipotesis", tone: "neutral" });
  }
  const rep = nextReport(f?.mostRecentQuarter, now);
  if (rep) out.push({ text: `Laporan keuangan periode ${fmtMonth(rep.period)} diperkirakan terbit paling lambat sekitar akhir ${fmtMonth(rep.due)} (batas umum BEI).`, kind: "hipotesis", tone: "neutral" });
  const m = stock.returns.month;
  if (isNum(m) && Math.abs(m) >= 20) out.push({ text: `Harga ${m > 0 ? "naik" : "turun"} ${pct(Math.abs(m), 0)} dalam sebulan — cek keterbukaan informasi BEI untuk mencari penyebabnya.`, kind: "fakta", tone: "warn" });
  const rv = a.momentum.snapshot.rvol;
  if (isNum(rv) && rv >= 2) out.push({ text: `Volume hari terakhir ${nf(rv)}× rata-rata 20 hari. Volume besar belum tentu akumulasi.`, kind: "fakta", tone: "warn" });
  return out;
}

// ── 2. Fundamental ─────────────────────────────────────────────────────

function fundamentalRows(stock: Stock, f: Fundamentals | null, v: FairValues, trap: DividendTrapResult, now: Date): MetricRow[] {
  const bank = isFinancial(stock);
  const peers = v.peers;
  const rows: MetricRow[] = [];
  const growth = (label: string, val: number | null | undefined, good: number) =>
    rows.push(
      isNum(val)
        ? { label, value: sgn(val), compare: "vs tahun lalu", tone: val >= good ? "good" : val >= 0 ? "warn" : "bad", note: val >= good ? "Bertumbuh baik." : val >= 0 ? "Tumbuh tipis." : "Menurun." }
        : { label, value: "—", compare: null, tone: "neutral", note: "Data tidak tersedia." },
    );
  growth("Pertumbuhan pendapatan", f?.revenueGrowth, 10);
  growth("Pertumbuhan laba bersih", f?.earningsGrowth, 10);

  const npm = f?.netMargin;
  rows.push(
    isNum(npm)
      ? { label: "Margin laba bersih", value: pct(npm), compare: null, tone: npm >= 15 ? "good" : npm >= 5 ? "warn" : "bad", note: npm >= 15 ? "Tinggi: tiap Rp100 penjualan menyisakan laba besar." : npm >= 5 ? "Sedang." : npm > 0 ? "Tipis: laba rentan bila biaya naik." : "Rugi." }
      : { label: "Margin laba bersih", value: "—", compare: null, tone: "neutral", note: "Data tidak tersedia." },
  );
  const roe = stock.roe;
  rows.push(
    isNum(roe)
      ? { label: "ROE", value: pct(roe), compare: isNum(peers?.roe) ? `Sektor ${pct(peers.roe)}` : null, tone: roe >= 15 ? "good" : roe >= 8 ? "warn" : "bad", note: roe >= 15 ? "Modal dipakai dengan efisien." : roe >= 8 ? "Efisiensi modal sedang." : "Imbal hasil atas modal rendah." }
      : { label: "ROE", value: "—", compare: null, tone: "neutral", note: "Data tidak tersedia." },
  );
  if (bank) {
    rows.push({ label: "DER & current ratio", value: "—", compare: null, tone: "neutral", note: "Tidak relevan untuk bank/lembaga keuangan: bisnisnya memang mengelola dana pihak lain." });
  } else {
    const der = f?.der;
    rows.push(
      isNum(der)
        ? { label: "Utang (DER)", value: pct(der, 0), compare: null, tone: der <= 100 ? "good" : der <= 200 ? "warn" : "bad", note: der <= 100 ? "Utang lebih kecil dari modal." : der <= 200 ? "Utang cukup besar." : "Utang sangat besar dibanding modal." }
        : { label: "Utang (DER)", value: "—", compare: null, tone: "neutral", note: "Data tidak tersedia." },
    );
    const ocf = f?.operatingCashflow;
    const fcf = f?.freeCashflow;
    const cr = f?.currentRatio;
    const cashTone: Tone = isNum(ocf) ? (ocf > 0 && (!isNum(fcf) || fcf > 0) ? "good" : ocf > 0 ? "warn" : "bad") : "neutral";
    rows.push({
      label: "Posisi kas",
      value: isNum(cr) ? `CR ${nf(cr, 2)}x` : "—",
      compare: null,
      tone: isNum(cr) && cr < 1 ? "bad" : cashTone,
      note: [
        isNum(cr) ? (cr >= 1.5 ? "Aset lancar cukup untuk utang jangka pendek." : cr >= 1 ? "Aset lancar pas-pasan untuk utang jangka pendek." : "Aset lancar lebih kecil dari utang jangka pendek.") : null,
        isNum(ocf) ? (ocf > 0 ? `Arus kas operasi positif${isNum(fcf) ? (fcf > 0 ? ", arus kas bebas positif" : ", tapi arus kas bebas negatif (belanja modal besar)") : ""}.` : "Arus kas operasi negatif.") : null,
      ]
        .filter(Boolean)
        .join(" ") || "Saldo kas tidak tersedia di sumber data.",
    });
  }
  const per = stock.peRatio;
  rows.push(
    isNum(per) && per > 0
      ? (() => {
          const s = peers?.per;
          const r = isNum(s) && s > 0 ? per / s : null;
          return { label: "PER", value: `${nf(per)}x`, compare: isNum(s) ? `Sektor ${nf(s)}x` : null, tone: r == null ? "neutral" : r <= 0.9 ? "good" : r <= 1.2 ? "warn" : "bad", note: r == null ? "Pembanding sektor tidak tersedia." : r <= 0.9 ? "Lebih murah dari rata-rata sektornya." : r <= 1.2 ? "Setara sektornya." : "Lebih mahal dari sektornya." } as MetricRow;
        })()
      : { label: "PER", value: isNum(per) ? "Rugi" : "—", compare: null, tone: isNum(per) ? "bad" : "neutral", note: isNum(per) ? "PER negatif karena perusahaan rugi." : "Data tidak tersedia." },
  );
  const pbv = stock.pbv;
  rows.push(
    isNum(pbv) && pbv > 0
      ? (() => {
          const s = peers?.pbv;
          const r = isNum(s) && s > 0 ? pbv / s : null;
          return { label: "PBV", value: `${nf(pbv, 2)}x`, compare: isNum(s) ? `Sektor ${nf(s, 2)}x` : null, tone: r == null ? "neutral" : r <= 0.9 ? "good" : r <= 1.2 ? "warn" : "bad", note: r == null ? "Pembanding sektor tidak tersedia." : r <= 0.9 ? "Di bawah rata-rata sektornya." : r <= 1.2 ? "Setara sektornya." : "Di atas sektornya." } as MetricRow;
        })()
      : { label: "PBV", value: "—", compare: null, tone: "neutral", note: "Data tidak tersedia." },
  );
  const yrs = dividendYears(f?.dividendHistory ?? [], now);
  const y = trap.health.yieldPct;
  rows.push({
    label: "Dividen",
    value: isNum(y) ? `Yield ${pct(y, 2)}` : yrs ? "—" : "Tidak ada",
    compare: `${yrs}/5 tahun dibagi`,
    tone: !yrs ? "neutral" : trap.risk === "tinggi" ? "bad" : yrs >= 4 && trap.risk === "rendah" ? "good" : "warn",
    note: !yrs ? "Tidak membagikan dividen dalam 5 tahun terakhir (atau data tidak tersedia)." : `${yrs >= 4 ? "Konsisten." : "Belum konsisten."} Risiko jebakan dividen ${trap.risk ?? "tidak dapat dinilai"}.`,
  });
  return rows;
}

// ── 3. Teknikal & likuiditas ───────────────────────────────────────────

function dailyTrend(a: StockAnalysis): TrendRead {
  const s = a.momentum.snapshot;
  const p = s.price;
  if (!isNum(p) || !isNum(s.ema8) || !isNum(s.ema18)) return { label: "Data kurang", tone: "neutral", text: "Riwayat harga harian tidak cukup." };
  const long = isNum(s.ema200) ? s.ema200 : null;
  if (p > s.ema18 && s.ema8 > s.ema18 && (long == null || s.ema18 > long))
    return { label: "Uptrend", tone: "good", text: `Harga di atas rata-rata 18 hari${long ? " dan 200 hari" : ""}; rata-rata jangka pendek mengarah naik.` };
  if (p < s.ema18 && s.ema8 < s.ema18 && (long == null || s.ema18 < long))
    return { label: "Downtrend", tone: "bad", text: `Harga di bawah rata-rata 18 hari${long ? " dan 200 hari" : ""}; tekanan turun masih dominan.` };
  return { label: "Sideways", tone: "warn", text: `Arah belum jelas: harga ${long ? (p > long ? "masih di atas" : "di bawah") + " rata-rata 200 hari, tapi" : ""} rata-rata jangka pendek bersilangan.` };
}

/** Penutupan mingguan (Jumat/hari bursa terakhir tiap minggu) dari candle harian. */
export function weeklyCloses(candles: Candle[]): number[] {
  const byWeek = new Map<string, number>();
  for (const c of [...candles].sort((x, y) => (x.time < y.time ? -1 : 1))) {
    const d = new Date(`${c.time}T00:00:00Z`);
    const monday = new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * DAY).toISOString().slice(0, 10);
    byWeek.set(monday, c.close);
  }
  return [...byWeek.values()];
}

const sma = (xs: number[], n: number, end = xs.length) => (end >= n ? xs.slice(end - n, end).reduce((t, v) => t + v, 0) / n : null);

export function weeklyTrend(candles: Candle[]): TrendRead {
  const w = weeklyCloses(candles);
  if (w.length < 24) return { label: "Data kurang", tone: "neutral", text: "Riwayat mingguan kurang dari 24 minggu." };
  const p = w[w.length - 1];
  const s10 = sma(w, 10)!;
  const s20 = sma(w, 20)!;
  const s10prev = sma(w, 10, w.length - 4)!;
  if (p > s10 && s10 > s20 && s10 >= s10prev) return { label: "Uptrend", tone: "good", text: "Penutupan mingguan di atas rata-rata 10 & 20 minggu, dan rata-rata 10 minggu terus naik." };
  if (p < s10 && s10 < s20 && s10 <= s10prev) return { label: "Downtrend", tone: "bad", text: "Penutupan mingguan di bawah rata-rata 10 & 20 minggu, dan rata-rata 10 minggu terus turun." };
  return { label: "Sideways", tone: "warn", text: "Grafik mingguan bergerak mendatar; belum ada tren menengah yang jelas." };
}

/** Level psikologis: angka bulat terdekat di bawah & di atas harga. */
export function psychLevels(price: number): { below: number; above: number } | null {
  if (!(price > 0)) return null;
  const mag = 10 ** Math.floor(Math.log10(price));
  const step = price / mag >= 5 ? mag : mag / 2;
  const below = Math.floor(price / step) * step;
  const above = below === price ? price + step : Math.ceil(price / step) * step;
  return { below: below === price ? price - step : below, above };
}

/** Fraksi harga (tick) BEI. */
export function tickSize(price: number): number {
  return price < 200 ? 1 : price < 500 ? 2 : price < 2000 ? 5 : price < 5000 ? 10 : 25;
}

function liquidity(a: StockAnalysis, candles: Candle[]) {
  const s = a.momentum.snapshot;
  const last = [...candles].sort((x, y) => (x.time < y.time ? -1 : 1)).slice(-20);
  const avgVol = last.length ? last.reduce((t, c) => t + c.volume, 0) / last.length : null;
  const v = s.adv20;
  if (!isNum(v)) return { label: "Tidak diketahui", tone: "neutral" as Tone, avgVolumeLots: null, avgValue: null, text: "Data nilai transaksi tidak tersedia." };
  const [label, tone, text]: [string, Tone, string] =
    v >= 50e9
      ? ["Sangat likuid", "good", "Mudah keluar-masuk posisi, bahkan dalam jumlah besar."]
      : v >= 5e9
        ? ["Likuid", "good", "Cukup mudah keluar-masuk posisi untuk investor ritel."]
        : v >= 1e9
          ? ["Likuiditas sedang", "warn", "Masih bisa ditransaksikan, tapi jumlah besar bisa menggeser harga."]
          : ["Tidak likuid", "bad", "Sulit keluar saat dibutuhkan; selisih harga beli-jual bisa lebar."];
  const zero = s.zeroVolumeDays ? ` ${s.zeroVolumeDays} hari tanpa transaksi dalam 20 hari terakhir.` : "";
  return { label, tone, avgVolumeLots: avgVol != null ? avgVol / 100 : null, avgValue: v, text: `Rata-rata 20 hari ${rp(v)}/hari. ${text}${zero}` };
}

// ── 4. Kecocokan gaya ──────────────────────────────────────────────────

const rate = (score: number): [StyleRating, Tone] => (score >= 70 ? ["Sangat Cocok", "good"] : score >= 45 ? ["Cukup Cocok", "warn"] : ["Kurang Cocok", "bad"]);

function scalping(stock: Stock, a: StockAnalysis): StyleFit {
  const s = a.momentum.snapshot;
  const base = { key: "scalping" as const, label: "Scalping", horizon: "Harian / intraday" };
  const reasons: string[] = [];
  let score = 0;
  const v = s.adv20;
  if (isNum(v)) {
    // Scalping butuh antrean tebal: keluar-masuk berkali-kali sehari tanpa menggeser harga.
    score += v >= 100e9 ? 50 : v >= 25e9 ? 35 : v >= 10e9 ? 15 : 0;
    reasons.push(`Nilai transaksi ${rp(v)}/hari — ${v >= 100e9 ? "antrean beli-jual biasanya tebal" : v >= 25e9 ? "cukup ramai" : v >= 10e9 ? "agak tipis untuk keluar-masuk cepat" : "terlalu sepi untuk keluar-masuk cepat"}.`);
  } else reasons.push("Nilai transaksi tidak tersedia.");
  const atr = s.atrPct;
  if (isNum(atr)) {
    score += atr >= 1.5 && atr <= 5 ? 30 : atr > 5 && atr <= 8 ? 15 : atr >= 1 ? 15 : 0;
    reasons.push(`Rentang gerak harian rata-rata ±${pct(atr)} — ${atr < 1 ? "terlalu tenang, ruang untung tipis" : atr <= 5 ? "cukup bergerak untuk peluang intraday" : "sangat liar, rawan rugi cepat"}.`);
  }
  const tick = tickSize(stock.price);
  const tickPct = (tick / stock.price) * 100;
  score += tickPct <= 0.5 ? 20 : tickPct <= 1 ? 10 : 0;
  reasons.push(`Satu fraksi harga Rp${tick} = ${pct(tickPct, 2)} dari harga${tickPct > 1 ? " — biaya selisih (slippage) besar" : ""}.`);
  if (!isNum(v) || v < 10e9) score = Math.min(score, 40);
  if (isNum(atr) && atr > 6) score = Math.min(score, 60);
  const [rating, tone] = rate(score);
  return {
    ...base,
    rating,
    tone,
    score,
    reasons,
    risk: isNum(v) && v < 10e9 ? "Slippage: harga bisa bergeser saat order dieksekusi karena antrean tipis." : isNum(atr) && atr > 5 ? "Volatilitas tinggi: rugi bisa terjadi dalam hitungan menit." : "Biaya transaksi & pajak menggerus untung kecil yang sering. Antrean bid/offer tidak tersedia di data EzySaham.",
  };
}

function swing(stock: Stock, a: StockAnalysis, daily: TrendRead, weekly: TrendRead, catalystSoon: string | null): StyleFit {
  const s = a.momentum.snapshot;
  const base = { key: "swing" as const, label: "Swing Trading", horizon: "Mingguan – bulanan" };
  const reasons: string[] = [];
  let score = 0;
  const up = (t: TrendRead) => t.label === "Uptrend";
  if (up(daily) && up(weekly)) {
    score += 40;
    reasons.push("Tren harian dan mingguan sama-sama naik — arah menengah jelas.");
  } else if (up(weekly) || up(daily)) {
    score += 25;
    reasons.push(`Tren ${up(weekly) ? "mingguan naik, harian" : "harian naik, mingguan"} belum searah.`);
  } else if (daily.label === "Sideways" && weekly.label !== "Downtrend") {
    score += 15;
    reasons.push("Harga bergerak mendatar — swing hanya menarik bila menembus area resistance.");
  } else reasons.push("Tren turun — melawan arus untuk swing beli.");
  const m = a.momentum.score;
  if (isNum(m)) {
    score += m >= 60 ? 15 : m >= 40 ? 8 : 0;
    reasons.push(`Skor momentum ${m}/100 (${a.momentum.label.toLowerCase()}).`);
  }
  const p = s.price ?? stock.price;
  let rr: number | null = null;
  if (isNum(s.support) && isNum(s.resistance) && s.support < p && s.resistance > p) {
    rr = (s.resistance - p) / (p - s.support);
    score += rr >= 2 ? 25 : rr >= 1 ? 12 : 0;
    reasons.push(`Perbandingan untung-rugi ke resistance vs support ±1 : ${nf(rr)}${rr >= 2 ? " — menarik" : rr >= 1 ? " — cukup" : " — kurang menarik"}.`);
  } else reasons.push("Rasio untung-rugi belum bisa dihitung (support/resistance tidak mengapit harga).");
  if (catalystSoon) {
    score += 10;
    reasons.push(`Ada momen yang biasa menggerakkan harga: ${catalystSoon}.`);
  }
  const v = s.adv20;
  if (isNum(v) && v >= 5e9) score += 10;
  else if (isNum(v) && v < 1e9) {
    score = Math.min(score, 40);
    reasons.push("Nilai transaksi terlalu kecil untuk keluar dengan mudah.");
  }
  const fundRisk = a.risk.items.find((i) => i.key === "fundamental");
  if (fundRisk && isNum(fundRisk.score) && fundRisk.score >= 70) {
    score = Math.min(score, 44);
    reasons.push("Fundamental berisiko tinggi — kabar buruk bisa membuat harga jatuh tajam.");
  }
  const [rating, tone] = rate(Math.min(100, score));
  return {
    ...base,
    rating,
    tone,
    score: Math.min(100, score),
    reasons,
    risk: isNum(s.support) ? `Gagal bertahan di support Rp${Math.round(s.support).toLocaleString("id-ID")} membatalkan skenario naik.` : "Tren bisa berbalik sebelum target tercapai.",
  };
}

function investasi(stock: Stock, f: Fundamentals | null, a: StockAnalysis, price: PriceCheck, trap: DividendTrapResult, now: Date): StyleFit {
  const base = { key: "investasi" as const, label: "Investasi Jangka Panjang", horizon: "Tahunan / dividen" };
  const reasons: string[] = [];
  let score = 0;
  const fs = a.fundamental.score;
  if (isNum(fs)) {
    score += fs >= 70 ? 45 : fs >= 55 ? 30 : fs >= 40 ? 15 : 0;
    reasons.push(`Skor fundamental ${fs}/100 (${a.fundamental.label.toLowerCase()}).`);
  } else reasons.push("Data fundamental belum cukup untuk dinilai.");
  const et = trap.fundamental.earningsTone;
  if (et !== "neutral") {
    score += et === "good" ? 20 : et === "warn" ? 8 : 0;
    reasons.push(`Daya tahan laba: ${trap.fundamental.earningsText.charAt(0).toLowerCase()}${trap.fundamental.earningsText.slice(1)}`);
  }
  const yrs = dividendYears(f?.dividendHistory ?? [], now);
  if (yrs) {
    score += yrs >= 4 && trap.risk !== "tinggi" ? 15 : yrs >= 2 ? 7 : 0;
    reasons.push(`Dividen dibagikan ${yrs} dari 5 tahun terakhir; risiko jebakan dividen ${trap.risk ?? "tidak dapat dinilai"}.`);
  } else reasons.push("Tidak membagikan dividen dalam 5 tahun terakhir.");
  if (price.status !== "unavailable") {
    score += price.status === "murah" ? 15 : price.status === "wajar" ? 10 : 3;
    reasons.push(`Harga saat ini ${price.label.toLowerCase()} dibanding nilai wajarnya.`);
  }
  const fundRisk = a.risk.items.find((i) => i.key === "fundamental");
  if (a.verdict.verdict === "Avoid / High Risk" || (fundRisk && isNum(fundRisk.score) && fundRisk.score >= 70)) {
    score = Math.min(score, 40);
    reasons.push("Risiko fundamental tinggi menurut mesin risiko EzySaham.");
  }
  const [rating, tone] = rate(Math.min(100, score));
  return {
    ...base,
    rating,
    tone,
    score: Math.min(100, score),
    reasons,
    risk:
      trap.risk === "tinggi"
        ? "Jebakan dividen: dividen bisa dipangkas dan harga turun lebih dalam dari dividennya."
        : price.status === "mahal"
          ? "Membeli di harga mahal: butuh waktu lama untuk balik modal bila laba tidak tumbuh."
          : "Kinerja laba ke depan bisa berbeda dari masa lalu; pantau laporan tiap kuartal.",
  };
}

// ── Gabungan ───────────────────────────────────────────────────────────

const TIER: Record<StyleRating, number> = { "Sangat Cocok": 2, "Cukup Cocok": 1, "Kurang Cocok": 0 };
const PREF: Record<StyleKey, number> = { investasi: 3, swing: 2, scalping: 1 };

const COMMODITY = /batu ?bara|minyak|gas|logam|mineral|nikel|emas|tembaga|sawit|perkebunan|pertanian/i;

export function stockReport(input: {
  stock: Stock;
  fundamentals: Fundamentals | null;
  analysis: StockAnalysis;
  price: PriceCheck;
  valuation: FairValues;
  trap: DividendTrapResult;
  /** Candle harian ±1 tahun (EOD) */
  candles: Candle[];
  suspension: Suspension | null;
  now?: Date;
}): StockReport {
  const { stock, fundamentals: f, analysis: a, price, valuation, trap, candles, suspension } = input;
  const now = input.now ?? new Date();

  // 1
  const prof = profile(stock);
  const cats = catalysts(stock, f, a, trap, suspension, now);

  // 2
  const rows = fundamentalRows(stock, f, valuation, trap, now);
  const good = rows.filter((r) => r.tone === "good").length;
  const bad = rows.filter((r) => r.tone === "bad").length;
  const fTone: Tone = a.fundamental.tone;
  const fSummary = `Skor fundamental ${a.fundamental.score ?? "—"}/100 (${a.fundamental.label.toLowerCase()}): ${good} indikator baik, ${bad} perlu diwaspadai. Valuasi: ${price.label.toLowerCase()}. Rata-rata valuasi historis emiten tidak tersedia, jadi PER & PBV dibandingkan dengan median sektornya${valuation.peers ? ` (${valuation.peers.group}, ${valuation.peers.count} emiten)` : ""}.`;
  const period = [f?.lastFiscalYearEnd ? `tahun buku s.d. ${fmtDay(f.lastFiscalYearEnd)}` : null, f?.mostRecentQuarter ? `kuartal s.d. ${fmtDay(f.mostRecentQuarter)}` : null].filter(Boolean).join(" · ");

  // 3
  const daily = dailyTrend(a);
  const weekly = weeklyTrend(candles);
  const s = a.momentum.snapshot;
  const levels: StockReport["technical"]["levels"] = [];
  if (isNum(s.resistance2)) levels.push({ label: "Resistance 2", value: s.resistance2, kind: "resistance", basis: "teknikal" });
  if (isNum(s.resistance)) levels.push({ label: "Resistance 1", value: s.resistance, kind: "resistance", basis: "teknikal" });
  if (isNum(s.support)) levels.push({ label: "Support 1", value: s.support, kind: "support", basis: "teknikal" });
  if (isNum(s.support2)) levels.push({ label: "Support 2", value: s.support2, kind: "support", basis: "teknikal" });
  const ps = psychLevels(stock.price);
  if (ps) {
    if (!levels.some((l) => l.value === ps.above)) levels.push({ label: "Angka bulat", value: ps.above, kind: "resistance", basis: "psikologis" });
    if (!levels.some((l) => l.value === ps.below)) levels.push({ label: "Angka bulat", value: ps.below, kind: "support", basis: "psikologis" });
  }
  levels.sort((x, y) => y.value - x.value);
  const liq = liquidity(a, candles);
  const tSummary = `Harian ${daily.label.toLowerCase()}, mingguan ${weekly.label.toLowerCase()}. ${liq.label}.`;

  // 4
  const soon: string[] = [];
  if (trap.nextExEstimate && (new Date(trap.nextExEstimate).getTime() - now.getTime()) / DAY <= 60) soon.push("perkiraan cum-date dividen");
  const rep = nextReport(f?.mostRecentQuarter, now);
  if (rep && (rep.due.getTime() - now.getTime()) / DAY <= 45 && rep.due.getTime() >= now.getTime()) soon.push("rilis laporan keuangan");
  let styles = [scalping(stock, a), swing(stock, a, daily, weekly, soon.length ? `menjelang ${soon.join(" & ")}` : null), investasi(stock, f, a, price, trap, now)];
  // Verdict Avoid / High Risk: tidak ada gaya yang "Sangat Cocok".
  if (a.verdict.verdict === "Avoid / High Risk") {
    styles = styles.map((x) => {
      if (x.score < 70) return x;
      const [rating, tone] = rate(60);
      return { ...x, score: 60, rating, tone, reasons: [...x.reasons, "Diturunkan ke Cukup Cocok: kesimpulan EzySaham Avoid / High Risk — hanya dengan batas rugi ketat."] };
    });
  }

  // 5
  // Urut: penilaian tertinggi dulu; bila setara, horizon lebih panjang didahulukan (lebih ramah pemula).
  const ranked = [...styles].filter((x) => x.rating !== "Kurang Cocok").sort((x, y) => TIER[y.rating] - TIER[x.rating] || PREF[y.key] - PREF[x.key]);
  const best = ranked[0] ?? null;
  const tied = best ? ranked.filter((x) => x !== best && x.rating === best.rating) : [];
  const risks: string[] = [];
  for (const r of [...a.risk.items].filter((i) => isNum(i.score) && i.score >= 50).sort((x, y) => (y.score ?? 0) - (x.score ?? 0))) {
    // Likuiditas: HSC/free float menaikkan skor di atas nilai transaksi, jadi alasan itu yang ditampilkan
    // (mis. "Rp17 M/hari" saja tidak menjelaskan mengapa risikonya sangat tinggi).
    const lead = r.key === "liquidity" ? (r.reasons.find((x) => /HSC/.test(x.text)) ?? r.reasons.find((x) => /Free float/.test(x.text)) ?? r.reasons[0]) : r.reasons[0];
    risks.push(`${r.label} (${r.level.toLowerCase()}): ${lead?.text ?? r.description}`);
  }
  if (trap.risk === "tinggi" || trap.risk === "sedang") risks.push(`Risiko jebakan dividen ${trap.risk}.`);
  if (COMMODITY.test(`${stock.industry} ${stock.subSector}`)) risks.push("Laba sangat bergantung pada harga komoditas dunia yang bisa berubah cepat.");
  if (liq.tone === "bad") risks.push("Saham tidak likuid: bisa sulit dijual saat dibutuhkan.");
  if (suspension) risks.push("Kemungkinan sedang disuspensi — tidak bisa diperdagangkan.");

  const headline = best ? `Paling cocok untuk ${best.label}` : "Belum ada gaya yang cocok saat ini";
  const text = best
    ? `${best.label} (${best.horizon.toLowerCase()}) mendapat penilaian ${best.rating.toLowerCase()} (skor ${best.score}/100)${tied.length ? `, setara dengan ${tied.map((x) => x.label).join(" & ")} — gaya berjangka lebih panjang didahulukan karena lebih ramah pemula` : ""}. Kesimpulan EzySaham: ${a.verdict.verdict} — ${a.verdict.description.charAt(0).toLowerCase()}${a.verdict.description.slice(1)}`
    : `Ketiga gaya mendapat penilaian kurang cocok. Kesimpulan EzySaham: ${a.verdict.verdict} — ${a.verdict.description.charAt(0).toLowerCase()}${a.verdict.description.slice(1)} Lebih aman memantau dulu sampai kondisinya membaik.`;

  return {
    profile: { sector: [stock.sector, stock.subSector, stock.industry].filter((x) => x && x !== "-").filter((x, i, arr) => arr.indexOf(x) === i).join(" · "), business: prof.business, drivers: prof.drivers, catalysts: cats },
    fundamental: { summary: fSummary, tone: fTone, rows, period: period || null },
    technical: { daily, weekly, levels, liquidity: liq, summary: tSummary },
    styles,
    conclusion: { best, headline, text, risks: risks.slice(0, 5) },
    asOf: stock.lastDate,
  };
}
