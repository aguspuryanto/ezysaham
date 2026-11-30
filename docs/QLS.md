# EzySaham Quality Liquidity Score (QLS) — Metodologi v1.0

Implementasi `docs/LIQUIDITY_QA.md`. Kode: `src/lib/qls/` (fungsi murni, tanpa AI), screening server di
`src/lib/qlsScreen.ts`, UI di `src/components/quality/`. Tes: `npm test`.

Prinsip: **seleksi bertahap, risk-first**. Saham digugurkan lapis demi lapis sebelum dicari peluang entry.
Data yang tidak tersedia ditandai `N/A`/`UNVERIFIED` dan **tidak dihitung sebagai nol**.

## Sumber data

| Data | Sumber | Catatan |
|---|---|---|
| Harga penutupan, PER/PBV/ROE, free float, nilai transaksi hari ini | Pasardana | cache 60 dtk |
| OHLCV harian 1 tahun | Yahoo Finance chart | screening cache 1 jam (EOD) |
| DER, margin, pertumbuhan YoY, OCF TTM, EPS TTM, tanggal laporan, kepemilikan orang dalam, pendapatan & laba 4 tahun | Yahoo quoteSummary (`financialData`, `defaultKeyStatistics`, `earnings`) | cache 6 jam |
| Daftar HSC | Pengumuman BEI (`src/lib/hsc.ts`) | perbarui manual |
| Indikasi suspensi | Pola transaksi (`src/lib/suspension.ts`) | bukan daftar resmi |

**Tidak tersedia** (selalu N/A, dikeluarkan dari bobot): opini audit, bid-ask spread (order book), daftar UMA,
riwayat arus kas beberapa tahun. Untuk banyak emiten Yahoo juga tidak menyediakan laba tahunan → `PARTIAL DATA`.

## Layer 1 — Quality Filter (bobot QLS 30%)

| Indikator | Kriteria | Bobot | Poin parsial |
|---|---|---|---|
| ROE | ≥ 10% | 15 | 5–10% = 7,5 |
| Pertumbuhan laba bersih | naik tiap tahun (3 tahun) | 15 | proporsional tahun naik |
| Arus kas operasi (TTM) | positif | 15 | — (bank: tidak relevan) |
| DER | ≤ 1x | 10 | 1–2x = 5 (bank: tidak relevan) |
| Net profit margin | stabil/meningkat | 10 | turun 10–25% = 5 |
| Pertumbuhan pendapatan | positif | 10 | turun ≤ 5% = 5 |
| EPS | positif & tidak menurun | 10 | positif tapi laba YoY turun = 5 |
| Opini audit | — | 10 | selalu N/A |
| Konsistensi laba | CV laba ≤ 0,35 | 5 | ≤ 0,6 = 2,5; ada tahun rugi = 0 |

Skor = Σ poin ÷ Σ bobot indikator yang datanya tersedia × 100. Cakupan < 70% → `PARTIAL DATA`.
Kategori: ≥ 80 Excellent · ≥ 65 Good · ≥ 50 Moderate · < 50 Poor.

Hard gate: laporan tidak ada / kuartal terakhir > 200 hari → `UNVERIFIED`; ekuitas negatif (PBV < 0) →
`GATE FAIL`; OCF negatif → poin 0 + dicatat.

## Layer 2 — Liquidity & Integrity (bobot QLS 30%)

| Indikator | Kriteria | Bobot |
|---|---|---|
| ADV20 = Σ(close×volume) ÷ 20 (hari tanpa transaksi = 0) | ≥ Rp10 M | 25 |
| Median nilai transaksi 20 hari | ≥ Rp5 M | 15 |
| Konsistensi = hari aktif ÷ 20 × 100 | ≥ 80% | 10 |
| Bid-ask spread | ≤ 1% | 10 (N/A) |
| Free float | ≥ 15% | 15 |
| Konsentrasi kepemilikan (HSC, % orang dalam) | tidak ekstrem (< 80%) | 10 |
| Volume ≥ 3× rata-rata 20 hari sebelumnya | tidak berulang | 10 |
| Suspensi | tidak ada | 5 |

Status: **REJECT** bila ADV20 < Rp10 M, indikasi suspensi, atau HSC. **REVIEW** bila free float tak
terverifikasi/< 15%, median < Rp5 M, konsistensi < 80%, kepemilikan orang dalam ≥ 90%, atau lonjakan
volume berulang. Selain itu **PASS**. Ambang ini kebijakan EzySaham, bukan batas resmi BEI.

## Layer 3 — Anti-FOMO (bobot QLS 20%)

Indikator EOD: EMA20/50/200, RSI14 (Wilder), RVOL, ATR14, jarak dari EMA20/50, perubahan 5 & 20 hari.

FOMO Risk Score (0–100, aditif, maks. 100): jarak EMA20 > 5% = 25 / > 10% = 40; RSI 65–70 = 10 /
> 70 = 25 / > 80 = 30; RVOL > 3 = 10; naik 5 hari > 15% = 15; naik 20 hari > 30% = 15.

Status (urutan prioritas): jarak EMA20 > 10% → HIGH FOMO RISK; close < EMA50 → TREND WEAKENING;
jarak > 5% atau RSI > 70 → EXTENDED; RSI 65–70 → WAIT PULLBACK; close ≥ EMA20 > EMA50 & RSI ≥ 50 →
HEALTHY TREND; lainnya WAIT PULLBACK. Riwayat < 60 hari → DATA TIDAK LENGKAP.

Skor lapisan = 100 − FOMO risk, **dibatasi** maks. 40 untuk TREND WEAKENING dan 80 untuk WAIT PULLBACK
(risiko FOMO rendah belum berarti waktu masuk sehat — tanpa batas ini saham yang sedang turun ikut
mendapat skor penuh).

## Layer 4 — Entry Finder (bobot QLS 20%)

Syarat dijalankan: Quality ≥ 65 (bukan UNVERIFIED/GATE FAIL), Liquidity PASS, bukan HIGH FOMO RISK,
data teknikal lengkap. Support/resistance = pivot fractal (3 bar kiri-kanan, 120 hari, tanpa look-ahead).

- **Pullback**: EMA20 > EMA50 & close > EMA50; close ≤ 3% dari EMA20/EMA50; volume 3 hari < rata-rata
  10 hari sebelumnya; RSI ≥ 45; candle bullish; close > support.
- **Breakout**: tutup kemarin ≤ R < tutup hari ini (R = pivot high 60 hari); close > EMA50; RVOL ≥ 1,5;
  jarak EMA20 ≤ 8%; candle bullish.
- **Support Rebound**: low ≤ support × 1,02; ekor bawah ≥ badan & tutup di separuh atas; RVOL ≥ 1;
  close > EMA200 (EMA50 bila belum ada); Quality ≥ 65.

Skor lapisan = persentase syarat terpenuhi pada setup terbaik. Plan hanya dibuat bila semua syarat
terpenuhi: Entry = close (fraksi BEI); SL = min(level − 0,25×ATR, Entry − 1,5×ATR) dibulatkan ke bawah;
TP1/2/3 = Entry + 1,5/2/3 × Risk. Stop > 10% dari entry → tidak dipaksakan.

## QLS & verdict

QLS = rata-rata tertimbang skor lapisan yang tersedia. Kategori: ≥ 85 Premium · ≥ 75 Quality ·
≥ 65 Watchlist · < 65 Not Qualified. **Hard gate mengalahkan skor:**

1. Liquidity REJECT → TIDAK LOLOS (tidak pernah kandidat entry)
2. Quality GATE FAIL → TIDAK LOLOS
3. HIGH FOMO RISK → maksimal TUNGGU
4. Ada entry plan → KANDIDAT ENTRY
5. QLS ≥ 65 → PANTAU, selain itu TIDAK LOLOS

Tanpa saham yang memenuhi filter, UI menampilkan **NO QUALIFIED STOCKS**; tidak ada kuota rekomendasi.

## Screening seluruh saham

Pra-saring dengan data Pasardana: hanya saham tidak tersuspensi dengan nilai transaksi hari ini ≥ Rp1 M
yang dianalisis penuh (±280 dari ±840 saham aktif). Saham lain hampir mustahil memenuhi ADV20 Rp10 M.
Cold start ±13 detik (paralel 6 request), selanjutnya dari cache.

## Belum diimplementasikan

- Penyimpanan histori skor ke database dan **backtest / Historical Screener Performance** — QLS belum
  divalidasi dan tidak boleh diklaim prediktif.
- Opini audit, bid-ask spread, daftar UMA, riwayat OCF multi-tahun (tidak ada di sumber data).
- Pemeriksaan katalis otomatis untuk lonjakan volume.

## Menambah versi metodologi

Ubah ambang/bobot di `src/lib/qls/*`, naikkan `QLS_VERSION` di `src/lib/qls/index.ts`, perbarui tes di
`src/lib/qls/qls.test.ts` dan dokumen ini. Jangan mengubah bobot tanpa evaluasi historis.
