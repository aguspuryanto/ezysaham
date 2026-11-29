# Redesign Halaman Detail Saham

Route: `src/app/(dashboard)/stock/[symbol]/page.tsx` (Next.js 16, server component, revalidate 60 dtk).
Prinsip: **kesimpulan dulu, bukti kedua, detail saat dibutuhkan.**

## Sumber data (tidak berubah)

| Data | Fungsi | Sumber |
|---|---|---|
| Daftar saham, harga penutupan, PER/PBV/ROE, free float, return | `fetchStocks()` | Pasardana |
| Harga intraday (tertunda ±10 mnt) | `fetchQuotes()` | Yahoo Finance |
| OHLCV harian 1 tahun | `fetchHistory()` | Yahoo Finance |
| DER, current ratio, margin, pertumbuhan, dividen | `fetchFundamentals()` | Yahoo Finance |
| Narasi Bedah Data | `getBedahNarrative()` | AI (TokenKoding), fallback aturan |

Tidak ada endpoint, request, atau kontrak API baru. Chart tetap memakai `/api/stocks/[symbol]/history`.

## Urutan section baru

1. **Stock Header**: kode, nama, sektor/industri, harga, perubahan, status bursa, tanggal penutupan, penanda data usang, Watchlist, Portofolio, volume/nilai/frekuensi/kap. pasar; OHLC dalam lipatan.
2. **EzySaham Verdict**: status keseluruhan, ringkasan satu kalimat, 4 kondisi (fundamental, teknikal, valuasi, risiko), 3 skor, faktor pendukung, hal yang diwaspadai, sumber & waktu.
3. **Metrik utama**: PER, PBV, ROE, DER, EPS, dividend yield, net margin, free float (yang tersedia saja), masing-masing dengan tooltip.
4. **Chart Harga**: area utama, rentang 3B–5T, popover indikator (overlay vs osilator), legenda, retry.
5. **Skenario Harga**: panel pendamping chart.
6. **Analysis Center**: tab Fundamental · Teknikal · Akumulasi · Dividen · Berita & Aksi Korporasi (tab tersimpan di hash URL).
7. **Analisis Risiko**: 6 kategori + risiko keseluruhan + daftar data yang tidak tersedia.
8. **Analisis Mendalam**: Bedah Data (AI/aturan) dalam accordion.

## Asal setiap kesimpulan (tidak ada skor baru)

`src/lib/stockVerdict.ts` hanya memetakan output yang sudah ada:

| Tampilan | Berasal dari |
|---|---|
| Status keseluruhan + alasan + kondisi pembatalan | `anomalyRules().action` (BUY/WATCH/AVOID → Kondisi Positif / Perlu Konfirmasi / Waspada Risiko) |
| Fundamental Kuat/Cukup/Lemah | `entrySignal().quality` (ambang 60/40, sama dengan sebelumnya) |
| Valuasi Diskon/Wajar/Premium | `entrySignal().marginOfSafety` (ambang 10%/25%, sama dengan `entrySignal`) |
| Teknikal Tren naik/Sideways/Tren turun | `summarizeTechnicals().trend` + `phaseFlag().status` |
| Risiko Rendah…Sangat tinggi | `anomalyRules().risk.level` |
| Skenario harga | `entrySignal().plan` (sebelumnya dihitung tetapi tidak ditampilkan) |
| Risiko : potensi | aritmetika dari level `plan` (target, tahap 1, batas tinjau ulang) |
| Kategori risiko | checklist `entrySignal`, `phaseFlag`, `fomoDetector`, ambang likuiditas `strategyFit` (Rp1 M/Rp5 M), ambang volatilitas `anomaly` (beta 1,5; rentang 52 mgg 3×) |

## Feature inventory: sebelum → sesudah

| Fitur lama | Lokasi lama | Lokasi baru |
|---|---|---|
| Kode, nama, sektor, liner, HSC, Suspended, status bursa | Header | Stock Header |
| Harga, perubahan, tanggal data | Header | Stock Header (+ penanda data usang) |
| Open/High/Low/Prev | Grid 8 kolom | Stock Header › "Rentang harga hari ini" |
| Volume, nilai, frekuensi, kap. pasar | Grid 8 kolom | Stock Header |
| Watchlist, Tambah ke portofolio | Header | Stock Header (tidak berubah) |
| Chart candlestick + volume + SMA20/50 + RSI/MACD + rentang | Kartu Chart | Chart Harga (toolbar baru, fungsi sama) |
| 10 rasio fundamental + penjelasan | Kartu Fundamental | Metrik utama (8) + tab Fundamental (dikelompokkan) |
| Skor fundamental | Kartu Fundamental | Verdict + tab Fundamental |
| Estimasi harga wajar (Graham, PER/PBV sektor) | Kartu Fundamental | tab Fundamental (+ penjelasan median) |
| Verdict valuasi, skor kualitas, MOS | Kartu Analisis Saham | Verdict (kondisi Valuasi & skor) |
| Kecocokan Trading/Swing/Investasi | Kartu Analisis Saham | Skenario Harga |
| Status pola akumulasi/FOMO (PhaseFlag) | Kartu Analisis Saham | tab Akumulasi + kondisi Teknikal di Verdict |
| AQS | Kartu Analisis Saham | Verdict (skor) + tab Akumulasi (rincian terbuka) |
| Checklist fundamental | Kartu Analisis Saham | tab Fundamental |
| Catatan timing teknikal | Kartu Analisis Saham | tab Teknikal |
| FOMO Detector | dinonaktifkan (di-comment) | tab Teknikal |
| SMA/RSI/MACD + tips teknikal | Kartu Analisa Teknikal | tab Teknikal |
| Kinerja harga + rentang 52 minggu | Kartu Kinerja Harga | tab Teknikal |
| Yield, payout, DPS, riwayat, kalkulator dividen | Kartu Dividen | tab Dividen |
| Bedah Data (AI/aturan) + bagikan | Kartu Bedah Data | Analisis Mendalam (accordion) |
| Detektor anomali (AI) | di-comment | tetap di-comment; versi aturan dipakai untuk Verdict & Risiko |

## Belum dapat diimplementasikan

| Diminta | Alasan |
|---|---|
| EMA, support/resistance di chart | Belum ada di chart lama, dan tidak ada data atau logika S/R di sistem. Tidak dibuat agar tidak mengarang level. |
| Broker summary, konsentrasi broker, foreign flow, Wyckoff | Tidak tersedia dari Pasardana/Yahoo. Ditampilkan sebagai empty state. |
| Berita & aksi korporasi | Tidak ada sumber berita saham. Tab berisi tautan ke keterbukaan informasi BEI. |
| Tanggal pembayaran dividen | Yahoo hanya memberi tanggal ex-dividen. |
| Struktur AI (Executive Summary, Bullish/Bearish, dst.) | Mengubah format output AI berarti mengubah prompt & cache `bedahAi`. Isi lama ditampilkan dalam accordion. |
| Nuxt 4 / Vue 3 | Proyek memakai Next.js 16 + React 19; redesign mengikuti stack yang ada. |

## Desain

- Palet & radius dari brief berlaku lewat kelas `.stock-detail` di `globals.css`, sehingga halaman lain tidak berubah. Ada versi dark mode.
- Font Inter dimuat dengan `next/font/google` hanya di halaman ini.
- Tooltip (portal ke `body`) tetap memakai font & warna global.
