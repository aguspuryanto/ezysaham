# Early Warning System — implementasi MVP

Spesifikasi: `docs/EWS.md`. Hasil backtest: `docs/EWS_BACKTEST.md` (jalankan ulang: `npx jiti scripts/ews-backtest.ts [KODE ...]`).
Halaman: `/stock/[symbol]#analisis-peringatan` (tab "Peringatan Dini") + ringkasan di kartu Proteksi Investor (sidebar).

## Audit data

| Data | Status |
| --- | --- |
| OHLCV harian | Tersedia (Yahoo, EOD) — sumber utama |
| Harga sesi berjalan | Yahoo, tertunda ±10 menit — hanya untuk jarak ARB/ARA hari ini |
| IHSG | Tersedia (`fetchMarketIndex("^JKSE")`) |
| Kinerja sektor | Dihitung dari return 1 minggu emiten sesektor (Pasardana) |
| Order book, transaksi per menit | **Tidak tersedia** — komponen order book dinonaktifkan |
| Peraturan ARA/ARB | Tabel bertanggal `lib/ews/autoRejection.ts`, status `verified=false` sampai dicocokkan dengan dokumen BEI |

## File

- `lib/ews/index.ts` — `ewsCore` (skor murni atas candle), `earlyWarning` (riwayat, alert dedup, ARB/ARA, Early Exit Warning), `backtestEws`.
- `lib/ews/autoRejection.ts` — tabel aturan, `autoRejectionLimits` (ARA dibulatkan ke bawah, ARB ke atas sesuai fraksi; tidak di bawah harga minimum papan), `proximityLevel`.
- `components/stock/ews/EarlyWarningCenter.tsx`, `ExitGuidance.tsx` (pemegang saham vs calon pembeli, dari portofolio).
- AI: `peringatan_dini` di konteks Tanya AI (prompt `ask-v4`) + 2 pertanyaan saran.
- Test: `lib/ews/ews.test.ts`. Backtest: `scripts/ews-backtest.ts`.

## Formula

Downside Risk Score = Σ(bobot komponen × skor komponen) ÷ Σ bobot komponen yang aktif. Skor komponen = poin sinyal ÷ bobot sinyal tersedia × 100. Setiap sinyal punya porsi risiko 0–1.

| Komponen | Bobot | Sinyal (bobot) |
| --- | --- | --- |
| Price action & tren | 25 | Lower high & lower low 10 vs 10 hari (5), candle bearish kuat/engulfing/ekor atas (3), turun beruntun (3), gap down (2), di bawah EMA8/EMA18 (4), EMA8 < EMA18 / baru menyilang (3), turun dari puncak 10 hari (3), di bawah SMA20/50/200 (2) |
| Volume & tekanan jual | 20 | Turun dengan RVOL ≥ 1,5× (7), hari distribusi 20 hari (5), close dekat low (4), naik dengan volume lemah (2), nilai transaksi hari turun vs naik 5 hari (2) |
| Order book | 20 | Nonaktif (data tidak tersedia) |
| Momentum & volatilitas | 15 | RSI melemah (4), MACD bearish/crossover (4), tembus Bollinger bawah (3), ATR naik vs 20 hari lalu (2), terlalu jauh dari SMA20 (2) |
| Support & breakdown | 10 | Status support swing-low 20 hari: mendekati/uji/breakdown/terkonfirmasi volume/gagal pulih (6), close < low kemarin (2), breakout gagal (2) |
| Berita & pasar | 10 | Peringatan Investor Protection (5), IHSG di bawah SMA20 & 5 hari ≤ −2% (3), sektor ≤ −3% sepekan (2) |

Level: 0–29 NORMAL · 30–49 WATCH · 50–69 HIGH RISK · 70–84 DANGER · 85–100 EXTREME.
Alert: hanya saat level naik, RECOVERY (turun ≥ 15 poin ke < 50), BULLISH REVERSAL, ARB WARNING/TOUCH — dedup per jenis + tanggal.
ARB/ARA: jarak ≤ 5% WATCH, ≤ 3% WARNING, ≤ 1% DANGER, ≤ 0 TOUCH (dapat dikonfigurasi). Riwayat status memakai komponen teknikal saja (bebas look-ahead).

## Hasil backtest (ringkas)

8 saham lintas sektor, 2 tahun, horizon 5 hari. Precision hanya sedikit di atas base rate (mis. skor ≥ 50 → turun ≥ 5%: 44,9% vs base rate 35,7%; recall 13,6%). Artinya skor memberi **sedikit** keunggulan, bukan model prediktif. BULL: WATCH pada 7 Des 2026 (close 248, skor 30) setelah gagal bertahan di puncak 266.

## Keterbatasan & berikutnya

- Bukan real-time; order book, bid withdrawal, transaksi besar di bid belum ada.
- Papan perdagangan tidak diketahui (diasumsikan Utama/Pengembangan); aturan ARB belum terverifikasi — perbarui tabel dari pengumuman BEI.
- Notifikasi push & penyimpanan riwayat di database belum dibuat; riwayat dihitung ulang dari candle setiap kali halaman dimuat.
- Bobot belum dikalibrasi; backtest punya survivorship bias & satu periode pasar.

## Market Uncertainty Regime (docs/EWS.md bagian 6, langkah G.1)

- `lib/ews/marketRegime.ts` — `marketUncertainty()` (fungsi murni, EOD), `monthBreadth()`, `REGIME_GUIDANCE`, `REGIME_THRESHOLDS`. Test: `lib/ews/marketRegime.test.ts`.
- `components/stock/ews/MarketRegimeCard.tsx` — kartu "Kondisi Pasar". **Sementara dinonaktifkan** (dikomentari di `/` dan tidak dikirim ke tab Peringatan Dini). Yang aktif: badge regime di kartu grafik IHSG halaman Pasar, menggantikan BULLISH/BEARISH/NEUTRAL.
- Halaman Pasar mengambil IHSG & USD/IDR 1 tahun (sebelumnya 6 bulan) agar SMA200 tersedia.

| Komponen | Bobot | Sinyal (bobot) | Catatan |
| --- | --- | --- | --- |
| Tren IHSG | 30 | Di bawah SMA20 (8), SMA20 < SMA50 (8), di bawah SMA200 (10), turun dari puncak 20 hari ≤ −5% / −3% (4) | Wajib ada (min. SMA50) |
| Breadth | 20 | Rasio naik/turun < 0,5 / 0,8 / 1,0 (10), saham aktif dengan return 1 bulan negatif ≥ 65% / 55% (10) | Return 1 bulan = proksi "mayoritas di bawah SMA50" |
| Volatilitas | 15 | Rata-rata gerak harian absolut 14 hari ≥ 1,5× / 1,2× periode 20 hari sebelumnya (8), hari bergerak ±2% dalam 20 hari ≥ 3 / 2 (7) | Dari penutupan, bukan ATR: high/low IHSG Yahoo tidak dipakai |
| Rupiah | 15 | USD/IDR 5 hari ≥ +1% / +0,5% (8), di atas SMA50 (7) | `IDR=X` |
| Arus asing | 15 | Net jual 5 & 20 hari | Nonaktif — belum ada sumber |
| Yield SBN | 5 | Naik ≥ 25 / 10 bps dalam 20 hari | Nonaktif — belum ada sumber |

Regime: skor ≥ 60 RISK-OFF (porsi saham 30–50%, risiko/transaksi 1%) · skor < 35 **dan** IHSG di atas SMA200 RECOVERY (70–90%, 2%) · selain itu SIDEWAYS (50–70%, 1,5%).

Belum dilakukan: Downside Risk Score per saham belum memakai skor ini (komponen pasar masih IHSG SMA20 & 5 hari), Daily Workflow masih memakai `marketRegime()` lama, tanpa hysteresis, dan belum ada backtest regime (bagian 6F).
