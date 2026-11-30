import type { Candle, Fundamentals, Stock } from "../types";
import { isHsc } from "../hsc";
import { detectSuspension, isLikelySuspended } from "../suspension";
import type { Indicator, LiquidityResult } from "./types";
import { median, tradedValues } from "./technical";

/**
 * LAYER 2 — Liquidity & Integrity Filter: membedakan saham yang benar-benar likuid dari yang
 * hanya ramai sesaat. Ambang Rp10 M ADV & free float 15% adalah kebijakan screening EzySaham,
 * bukan batas resmi BEI atau jaminan keamanan.
 *
 * REJECT : ADV20 < Rp10 M, suspensi aktif, atau HSC (konsentrasi kepemilikan ekstrem resmi BEI).
 * REVIEW : data belum cukup (free float tak terverifikasi, riwayat < 20 hari) atau ada anomali.
 * PASS   : lolos semua kriteria wajib tanpa anomali.
 */
export const ADV_MIN = 10e9;
export const MEDIAN_ADV_MIN = 5e9;
export const CONSISTENCY_MIN = 80;
export const FREE_FLOAT_MIN = 15;
/** Volume ≥ 3× rata-rata 20 hari sebelumnya dianggap abnormal. */
export const ABNORMAL_RVOL = 3;

const rp = (v: number) => (v >= 1e12 ? `Rp${(v / 1e12).toFixed(2).replace(".", ",")} T` : v >= 1e9 ? `Rp${(v / 1e9).toFixed(1).replace(".", ",")} M` : `Rp${Math.round(v / 1e6)} jt`);

export function liquidityFilter(stock: Stock, candles: Candle[], f: Fundamentals | null): LiquidityResult {
  const list: Indicator[] = [];
  const gates: string[] = [];
  const anomalies: string[] = [];
  const enough = candles.length >= 20;
  const period = enough ? `20 hari bursa s/d ${candles.at(-1)!.time}` : "20 hari bursa";
  const SRC = "Yahoo Finance (OHLCV harian)";
  const values = enough ? tradedValues(candles, 20) : [];
  const adv20 = enough ? values.reduce((a, b) => a + b, 0) / 20 : null;
  const medianAdv20 = enough ? median(values) : null;
  const active = values.filter((v) => v > 0).length;

  const na = (key: string, label: string, criterion: string, weight: number, source: string, method: string, note: string): Indicator => ({
    key, label, criterion, weight, value: "N/A", points: null, status: "N/A", source, period: "-", method, note,
  });

  // ADV20 ≥ Rp10 M (25)
  if (adv20 == null) list.push(na("adv20", "Rata-rata nilai transaksi 20H", "≥ Rp10 M", 25, SRC, "Σ(close × volume) ÷ 20", "Riwayat harga < 20 hari."));
  else {
    list.push({ key: "adv20", label: "Rata-rata nilai transaksi 20H", criterion: "≥ Rp10 M", weight: 25, value: rp(adv20), points: adv20 >= ADV_MIN ? 25 : adv20 >= ADV_MIN / 2 ? 12.5 : 0, status: "OK", source: SRC, period, method: "Σ(close × volume) ÷ 20; hari tanpa transaksi = 0" });
    if (adv20 < ADV_MIN) gates.push(`Rata-rata nilai transaksi 20 hari ${rp(adv20)} di bawah ambang Rp10 M.`);
  }

  // Median ADV20 ≥ Rp5 M (15)
  if (medianAdv20 == null) list.push(na("medianAdv20", "Median nilai transaksi 20H", "≥ Rp5 M", 15, SRC, "Median(close × volume) 20 hari", "Riwayat harga < 20 hari."));
  else {
    list.push({ key: "medianAdv20", label: "Median nilai transaksi 20H", criterion: "≥ Rp5 M", weight: 15, value: rp(medianAdv20), points: medianAdv20 >= MEDIAN_ADV_MIN ? 15 : medianAdv20 >= MEDIAN_ADV_MIN / 2 ? 7.5 : 0, status: "OK", source: SRC, period, method: "Median(close × volume) 20 hari — tidak terseret satu hari ramai" });
    if (medianAdv20 < MEDIAN_ADV_MIN) anomalies.push(`Median nilai transaksi ${rp(medianAdv20)} jauh di bawah rata-ratanya — keramaian tidak merata.`);
  }

  // Konsistensi hari transaksi ≥ 80% (10)
  if (!enough) list.push(na("consistency", "Konsistensi hari transaksi", "≥ 80%", 10, SRC, "Hari aktif ÷ 20 × 100", "Riwayat harga < 20 hari."));
  else {
    const pct = (active / 20) * 100;
    list.push({ key: "consistency", label: "Konsistensi hari transaksi", criterion: "≥ 80%", weight: 10, value: `${pct.toFixed(0)}% (${active}/20 hari)`, points: pct >= CONSISTENCY_MIN ? 10 : pct >= 60 ? 5 : 0, status: "OK", source: SRC, period, method: "Hari dengan transaksi ÷ 20 × 100" });
    if (pct < CONSISTENCY_MIN) anomalies.push(`Hanya ${active} dari 20 hari bursa ada transaksi.`);
  }

  // Bid-ask spread ≤ 1% (10) — order book tidak tersedia
  list.push(na("spread", "Bid-ask spread", "≤ 1%", 10, "-", "(Ask₁ − Bid₁) ÷ mid × 100", "Data order book tidak tersedia; spread tidak dihitung."));

  // Free float ≥ 15% (15)
  if (stock.freeFloat == null) {
    list.push({ ...na("freeFloat", "Free float", "≥ 15%", 15, "Pasardana", "Saham publik ÷ total saham", "Free float tidak tersedia."), status: "UNVERIFIED" });
    anomalies.push("Free float tidak dapat diverifikasi.");
  } else {
    const ff = stock.freeFloat;
    list.push({ key: "freeFloat", label: "Free float", criterion: "≥ 15%", weight: 15, value: `${ff.toFixed(1).replace(".", ",")}%`, points: ff >= FREE_FLOAT_MIN ? 15 : ff >= 10 ? 7.5 : 0, status: "OK", source: "Pasardana", period: "Data terakhir", method: "Saham beredar di publik ÷ total saham" });
    if (ff < FREE_FLOAT_MIN) anomalies.push(`Free float ${ff.toFixed(1).replace(".", ",")}% di bawah 15%.`);
  }

  // Konsentrasi kepemilikan (10): HSC resmi BEI, lalu kepemilikan orang dalam dari Yahoo
  const hsc = isHsc(stock.symbol);
  const insiders = f?.heldInsiders ?? null;
  if (hsc) {
    list.push({ key: "ownership", label: "Konsentrasi kepemilikan", criterion: "Tidak ekstrem", weight: 10, value: "Masuk daftar HSC", points: 0, status: "OK", source: "Daftar HSC BEI", period: "Daftar terakhir", method: "≥ 92,5% saham dikuasai 10 pemegang terbesar" });
    gates.push("Masuk daftar HSC BEI — konsentrasi kepemilikan ekstrem.");
  } else if (insiders == null) {
    list.push(na("ownership", "Konsentrasi kepemilikan", "Tidak ekstrem", 10, "Yahoo Finance", "Porsi saham orang dalam/pengendali", "Data kepemilikan tidak tersedia (tidak masuk daftar HSC)."));
  } else {
    list.push({ key: "ownership", label: "Konsentrasi kepemilikan", criterion: "Tidak ekstrem", weight: 10, value: `Orang dalam ${insiders.toFixed(1).replace(".", ",")}%`, points: insiders >= 90 ? 0 : insiders >= 80 ? 5 : 10, status: "OK", source: "Yahoo Finance; daftar HSC BEI", period: "Data terakhir", method: "Porsi orang dalam/pengendali; ≥ 90% ekstrem, 80–90% tinggi" });
    if (insiders >= 90) anomalies.push(`Kepemilikan orang dalam ${insiders.toFixed(1).replace(".", ",")}% — sangat terkonsentrasi.`);
  }

  // Volume abnormal tidak berulang (10)
  if (candles.length < 40) list.push(na("abnormal", "Volume abnormal", "Tidak berulang", 10, SRC, "Hari dengan volume ≥ 3× rata-rata 20 hari sebelumnya", "Riwayat harga < 40 hari."));
  else {
    let count = 0;
    for (let i = candles.length - 20; i < candles.length; i++) {
      const prev = candles.slice(i - 20, i).map((c) => c.volume);
      const avg = prev.reduce((a, b) => a + b, 0) / 20;
      if (avg > 0 && candles[i].volume >= avg * ABNORMAL_RVOL) count++;
    }
    list.push({ key: "abnormal", label: "Volume abnormal", criterion: "Tidak berulang", weight: 10, value: `${count} hari dalam 20 hari`, points: count === 0 ? 10 : count === 1 ? 5 : 0, status: "OK", source: SRC, period, method: "Volume ≥ 3× rata-rata 20 hari sebelumnya", note: "Katalis (berita/aksi korporasi) tidak diperiksa otomatis." });
    if (count >= 2) anomalies.push(`Lonjakan volume ≥ 3× terjadi ${count} kali dalam 20 hari — periksa katalisnya.`);
  }

  // Suspensi / peringatan (5)
  const susp = detectSuspension(stock, candles) ?? (isLikelySuspended(stock) ? { idleDays: null, lastTraded: null } : null);
  list.push({ key: "suspension", label: "Suspensi / peringatan", criterion: "Tidak ada masalah aktif", weight: 5, value: susp ? "Indikasi suspensi" : "Tidak terdeteksi", points: susp ? 0 : 5, status: "OK", source: "Pola transaksi (Pasardana, Yahoo)", period: "Terkini", method: "Tidak ada transaksi ≥ 5 hari bursa berturut-turut", note: "Daftar UMA tidak tersedia; tidak terdeteksi bukan berarti bebas masalah." });
  if (susp) gates.push("Indikasi suspensi aktif (tidak ada transaksi beberapa hari bursa).");

  const scored = list.filter((i) => i.status === "OK");
  const relevantWeight = list.reduce((a, i) => a + i.weight, 0);
  const availWeight = scored.reduce((a, i) => a + i.weight, 0);
  const score = availWeight ? Math.round((scored.reduce((a, i) => a + (i.points ?? 0), 0) / availWeight) * 100) : null;
  if (!enough) anomalies.push("Riwayat transaksi kurang dari 20 hari bursa.");

  const status = gates.length ? "REJECT" : anomalies.length ? "REVIEW" : "PASS";
  return {
    score,
    coverage: Math.round((availWeight / relevantWeight) * 100),
    indicators: list,
    reasons: [...gates, ...anomalies, ...(status === "PASS" ? ["Memenuhi semua kriteria wajib likuiditas & integritas yang datanya tersedia."] : [])],
    status,
    gates,
    adv20,
    medianAdv20,
  };
}
