# Backup halaman detail saham — 3 Des 2026

Salinan sebelum redesain "sederhana untuk investor pemula".

- `page.tsx.bak` → `src/app/(dashboard)/stock/[symbol]/page.tsx`
- `components/*.tsx.bak` → `src/components/stock/detail/*.tsx`

Akhiran `.bak` agar tidak ikut typecheck/build. Untuk memulihkan: salin balik dan hapus akhiran `.bak`.

- `charts/*.bak` → `src/components/charts/` (StockChartPanel & CandlestickChart versi sebelum kartu "Murah atau Mahal?"; IntradayChart dari git HEAD)
- `components/*.v2.tsx.bak` → versi setelah redesain pertama, sebelum kartu "Murah atau Mahal?"
