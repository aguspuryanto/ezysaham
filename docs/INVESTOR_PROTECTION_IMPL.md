# Investor Protection Center — implementasi MVP

Spesifikasi: `docs/INVESTOR_PROTECTION.md`. Halaman: `/stock/[symbol]#analisis-proteksi` (tab pertama) + kartu ringkas di sidebar.

## Arsitektur

| Lapisan | File |
| --- | --- |
| Pengumpulan data (dipakai ulang) | `lib/api.ts` (Pasardana, Yahoo, candle EOD), `lib/suspension.ts`, `lib/hsc.ts` |
| Mesin risiko & peringatan (deterministik) | `lib/protection/index.ts`, `lib/protection/types.ts` |
| Penjelasan AI | `lib/ai/askAi.ts` (konteks `proteksi_investor`, prompt `ask-v3`), `lib/ai/askPresets.ts` (3 pertanyaan baru) |
| UI | `components/stock/protection/ProtectionCenter.tsx`, `ProtectionAlerts.tsx` (perubahan vs pemeriksaan sebelumnya, localStorage), `PortfolioExposure.tsx` |
| Test | `lib/protection/protection.test.ts` |

AI tidak menghitung apa pun: ia hanya menjelaskan hasil `investorProtection()` dan dilarang mengubah skor/status.

## Formula

- 6 pilar, bobot 30/20/20/15/10/5. Tiap indikator punya bobot di dalam pilarnya; skor pilar = poin ÷ bobot indikator yang **tersedia** × 100.
- Data tidak tersedia = `N/A` (tidak dihitung nol). Indikator yang tidak relevan (mis. DER untuk bank) = `NOT_APPLICABLE`.
- Kelengkapan = Σ(bobot pilar × cakupan pilar) ÷ 100.
- Skor mentah = rata-rata tertimbang pilar yang punya skor. Skor akhir = `50 + (mentah − 50) × min(1, kelengkapan ÷ 80)`: data sedikit menarik skor ke tengah.
- Status: ada CRITICAL → **Critical**; kelengkapan < 50% atau pilar fundamental kosong → **Data Insufficient** (skor tidak ditampilkan); selain itu ≥ 70 Low, 55–69 Moderate, < 55 High. Satu peringatan HIGH menurunkan Low → Moderate; ≥ 3 HIGH → High.
- Ambang sektoral: DER lebih longgar untuk properti/infrastruktur/transportasi; DER, current ratio, arus kas tidak dipakai untuk bank/keuangan; ROA bank memakai ambang 1,5%.

## Peringatan

- CRITICAL: terindikasi suspensi; ekuitas negatif + rugi/arus kas negatif (indikasi kelangsungan usaha).
- HIGH: laba turun ≥ 30%, rugi, arus kas operasi negatif, DER di atas ambang sektor, current ratio < 1, laba melonjak ≥ 150% tanpa pendapatan (indikasi nonrutin), laporan > 200 hari, distribusi + harga −10% sebulan, payout > 100%, pergerakan harga ekstrem.
- MEDIUM: support tembus, harga < SMA20, RSI < 40, volume < 0,5× rata-rata, margin turun > 20%, transaksi < Rp1 M/hari, HSC / free float < 15%.

## Keterbatasan (belum dikerjakan)

- Tidak ada feed keterbukaan informasi BEI: opini audit, notasi khusus, UMA resmi, aksi korporasi, gugatan, gagal bayar ditampilkan **Belum diperiksa** dengan tautan ke BEI — tidak pernah dianggap aman.
- Suspensi dideteksi dari pola transaksi, bukan pengumuman resmi.
- Tidak tersedia di sumber: gross margin, interest coverage, jatuh tempo utang, piutang, jumlah saham beredar (dilusi), spread bid-ask, rincian laba nonrutin.
- Riwayat skor & peringatan hanya disimpan di perangkat (localStorage), belum di database; belum ada notifikasi push. Decision Journal belum dibuat.
- Skor belum divalidasi dengan backtest — rancangan sistem bantu, bukan standar BEI/OJK.
