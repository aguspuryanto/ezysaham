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
