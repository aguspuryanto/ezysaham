# ROLE
Anda adalah Senior Product Designer, UX Researcher, dan Senior Frontend Engineer yang berpengalaman membangun aplikasi fintech, stock trading platform, dan investment analytics dashboard.

Tugas Anda adalah melakukan REDESIGN MENYELURUH halaman Detail Saham EzySaham.

Website:
https://ezysaham.vercel.app/

Produk:
EzySaham — platform analisis saham Indonesia untuk investor dan trader BEI.

# OBJECTIVE

Ubah halaman detail saham EzySaham menjadi Modern Fintech Stock Analysis Dashboard yang:
1. Mudah dipahami investor pemula.
2. Profesional dan nyaman digunakan investor berpengalaman.
3. Membantu pengguna mengambil keputusan berdasarkan data.
4. Menampilkan informasi secara bertahap (progressive disclosure).
5. Mempertahankan seluruh fitur, indikator, analisis, dan kemampuan sistem yang sudah ada.

JANGAN sekadar melakukan perubahan warna atau styling. Lakukan restrukturisasi UX, information architecture, visual hierarchy, dan layout secara menyeluruh.

# 3 PRIORITAS UTAMA

PRIORITAS 1 — STOCK VERDICT DI BAGIAN PALING ATAS

Ketika pengguna membuka halaman detail saham, informasi pertama yang harus terlihat adalah kesimpulan analisis EzySaham.

Buat komponen Stock Verdict yang menampilkan:
- Status kondisi saham: Bullish, Neutral, Bearish, atau status lain sesuai sistem yang sudah ada.
- Ringkasan fundamental.
- Ringkasan teknikal.
- Valuation status.
- Risk level.
- Skor analisis jika memang sudah tersedia.
- Alasan utama yang mendukung kesimpulan.
- Hal yang perlu diwaspadai.
- Timestamp dan sumber data.

Sediakan kesimpulan yang mudah dimengerti, bukan hanya indikator teknikal.

Contoh penyajian:
"Kondisi saham relatif positif, fundamental mendukung, tetapi harga masih membutuhkan konfirmasi momentum."

PENTING:
Verdict harus berasal dari data dan logika analisis aktual EzySaham. Jangan membuat skor, status, atau rekomendasi baru yang tidak didukung backend.

PRIORITAS 2 — KURANGI KEPADATAN INFORMASI

Gunakan progressive disclosure:
- Tampilkan ringkasan terlebih dahulu.
- Detail indikator ditampilkan ketika pengguna membuka bagian terkait.
- Gunakan accordion, tabs, tooltip, expandable card, dan detail drawer bila sesuai.
- Hindari pengulangan data.
- Hindari menampilkan semua indikator dalam satu layar.
- Hindari paragraf AI yang terlalu panjang.

Setiap indikator harus memiliki:
- Nama indikator.
- Nilai aktual.
- Status atau interpretasi.
- Penjelasan sederhana.
- Dampaknya terhadap keputusan investasi.

PRIORITAS 3 — DECISION-ORIENTED EXPERIENCE

Ubah orientasi halaman dari dashboard yang hanya menampilkan angka menjadi Stock Decision Assistant.

Pengguna harus mudah memahami:
1. Bagaimana kondisi saham?
2. Apa faktor positifnya?
3. Apa risiko utamanya?
4. Apakah harga sedang menarik?
5. Apa skenario entry dan exit jika tersedia?
6. Kapan analisis atau skenario menjadi tidak valid?

Jangan memberikan instruksi beli/jual tanpa dasar data. Bedakan analisis sistem dengan rekomendasi investasi personal.

# PHASE 1 — AUDIT SISTEM SEBELUM CODING

Sebelum mengubah kode:

1. Pelajari website EzySaham dan halaman detail saham yang sebenarnya.
2. Identifikasi route halaman detail saham.
3. Periksa seluruh komponen yang sudah digunakan.
4. Pelajari API, data fetching, composables, stores, dan struktur data.
5. Inventarisasi semua fitur dan indikator yang sudah tersedia.
6. Identifikasi fitur yang duplikat atau menyajikan informasi yang sama.
7. Identifikasi komponen yang dapat digunakan kembali.
8. Dokumentasikan seluruh fitur lama agar tidak ada yang hilang.

Jangan mengasumsikan nama API, endpoint, schema, atau field. Periksa source code terlebih dahulu.

Buat feature inventory sebelum melakukan refactoring.

# PHASE 2 — INFORMATION ARCHITECTURE BARU

Susun halaman dengan urutan berikut:

SECTION 1 — STOCK HEADER

Tampilkan:
- Kode saham dan nama perusahaan.
- Sektor dan industri.
- Harga terakhir.
- Perubahan harga dan persentase.
- Volume dan nilai transaksi.
- Market capitalization.
- Status pasar dan waktu pembaruan data.
- Tombol Watchlist.
- Tombol aksi yang sudah tersedia.

Jangan menampilkan seluruh statistik dalam bentuk tabel padat.

SECTION 2 — EZYSaham VERDICT

Ini merupakan komponen paling penting dan harus muncul tepat di bawah Stock Header.

Gunakan layout prominent summary card.

Tampilkan:
- Overall verdict.
- Fundamental condition.
- Technical condition.
- Valuation condition.
- Risk condition.
- Skor jika tersedia.
- 2–3 faktor pendukung utama.
- 1–3 risiko utama.
- Penjelasan AI dalam bahasa sederhana.

Gunakan visual yang jelas, tidak terlalu banyak badge.

SECTION 3 — QUICK METRICS

Buat ringkasan metrik utama dalam compact KPI cards:
- PER.
- PBV.
- ROE.
- DER.
- EPS.
- Dividend Yield.
- Market Cap.
- Volume.

Hanya tampilkan metrik yang benar-benar tersedia dan relevan.

Sediakan tooltip untuk menjelaskan arti setiap metrik.

SECTION 4 — PRICE CHART

Pertahankan seluruh kemampuan chart lama:
- Candlestick.
- Volume.
- EMA.
- RSI.
- Support dan resistance.
- Indikator teknikal yang sudah tersedia.
- Pilihan timeframe.
- Kontrol chart.
- Interaksi chart yang sudah ada.

Redesign:
- Chart menjadi area visual utama.
- Toolbar dibuat lebih ringkas.
- Gunakan dropdown atau popover untuk indikator tambahan.
- Pisahkan indikator overlay dan oscillator.
- Jangan menghilangkan fungsi chart yang sudah berjalan.

SECTION 5 — TRADING PLAN

Jika sistem sudah memiliki data sinyal atau trading plan, tampilkan:
- Entry area.
- Support.
- Resistance.
- Target profit.
- Stop loss.
- Risk/reward ratio.
- Estimasi potensi risiko.
- Kondisi invalidasi skenario.

Gunakan layout yang mudah dibaca.

Jangan membuat entry, TP, atau SL palsu jika data tidak tersedia.

SECTION 6 — ANALYSIS CENTER

Buat satu area analisis dengan navigasi tab:

A. Fundamental
- Profitability.
- Growth.
- Financial Health.
- Valuation.
- Seluruh indikator fundamental lama.

B. Technical
- Trend.
- Momentum.
- Moving Average.
- RSI.
- MACD.
- Volume.
- Support & Resistance.
- Seluruh indikator teknikal lama.

C. Accumulation
- Broker Summary.
- Broker Concentration.
- Foreign Flow.
- Accumulation Signal.
- Wyckoff analysis jika tersedia.
- Accumulation Quality Score jika sudah tersedia.

D. Dividend
- Dividend History.
- Dividend Yield.
- Dividend Payout.
- Ex-date.
- Payment Date jika tersedia.

E. News & Corporate Action
- Berita saham.
- Corporate Action.
- Informasi material.
- Sumber dan tanggal publikasi.

Jangan menghilangkan indikator lama. Pindahkan ke kategori yang tepat.

SECTION 7 — RISK ANALYSIS

Buat komponen khusus untuk:
- Financial Risk.
- Business Risk.
- Valuation Risk.
- Technical Risk.
- Liquidity Risk.
- Volatility.

Tampilkan tingkat risiko, alasan, dan sumber data.

SECTION 8 — AI DEEP ANALYSIS

Pindahkan analisis AI yang panjang ke section khusus.

Gunakan struktur:
- Executive Summary.
- Bullish Factors.
- Bearish Factors.
- Fundamental Interpretation.
- Technical Interpretation.
- Accumulation Interpretation.
- Risk Assessment.
- Final Conclusion.

Gunakan accordion agar pengguna dapat membuka penjelasan yang dibutuhkan.

Pertahankan kemampuan AI yang sudah ada.

# PHASE 3 — VISUAL DESIGN SYSTEM

Gunakan pendekatan Modern Fintech Dashboard.

DESIGN DIRECTION:
- Clean.
- Minimalist.
- Professional.
- Data-driven.
- Premium fintech.
- Tidak terlalu banyak dekorasi.
- Mudah dibaca.

COLOR SYSTEM:
- Background: #F8FAFC.
- Surface: #FFFFFF.
- Primary: #2563EB.
- Primary Dark: #1D4ED8.
- Text Primary: #0F172A.
- Text Secondary: #64748B.
- Border: #E2E8F0.
- Positive: #16A34A.
- Negative: #DC2626.
- Warning: #D97706.

Warna positif dan negatif harus digunakan secara konsisten.

TYPOGRAPHY:
- Gunakan Inter.
- Heading jelas dan compact.
- Body text 13–14px.
- Label 11–12px.
- Harga saham memiliki visual hierarchy paling kuat di Stock Header.
- Hindari font terlalu kecil.

COMPONENT STYLE:
- Border radius 10–12px.
- Border tipis.
- Shadow minimal.
- Card padding konsisten.
- Spacing menggunakan kelipatan 8px.
- Gunakan Lucide icons.
- Hindari gradient berlebihan.
- Hindari terlalu banyak badge.

# PHASE 4 — LAYOUT

DESKTOP:

Gunakan layout utama yang seimbang:
- Stock Header: full width.
- Stock Verdict: full width.
- Quick Metrics: full width.
- Price Chart: area utama.
- Trading Plan: panel pendamping.
- Analysis Center: full width.
- Risk Analysis: full width atau panel sesuai kepadatan.
- AI Deep Analysis: full width.

Jika menggunakan sidebar, sidebar harus benar-benar membantu navigasi atau menampilkan informasi kontekstual. Jangan memaksakan dua kolom jika membuat konten terlalu sempit.

MOBILE:

- Semua section menjadi single column.
- Stock Verdict tetap di bagian atas.
- Quick Metrics menggunakan grid 2 kolom.
- Chart harus tetap nyaman dibaca.
- Tab dapat digeser horizontal.
- Trading Plan menjadi card vertikal.
- Accordion digunakan untuk detail.
- Tidak boleh ada horizontal overflow.
- Tombol interaksi harus mudah disentuh.

# PHASE 5 — UX IMPROVEMENTS

Tambahkan atau perbaiki:

1. Tooltip untuk istilah finansial.
2. Empty state ketika data tidak tersedia.
3. Loading skeleton.
4. Error state dan retry.
5. Timestamp data.
6. Data source attribution.
7. Indikator data stale.
8. Expand/collapse detail.
9. Responsive interaction.
10. Konsistensi navigasi.

Gunakan bahasa Indonesia yang mudah dipahami.

Contoh:
"ROE" → "Kemampuan perusahaan menghasilkan laba dari modal pemegang saham."

"DER" → "Perbandingan utang terhadap modal perusahaan."

"RSI" → "Mengukur kekuatan pergerakan harga saham."

"Foreign Flow" → "Aktivitas beli dan jual investor asing."

Jangan menyederhanakan penjelasan sampai mengubah makna indikator.

# PHASE 6 — TECHNICAL REQUIREMENTS

Technology stack:
- Nuxt 4.
- Vue 3 Composition API.
- TypeScript jika sudah digunakan.
- Tailwind CSS jika sudah digunakan.
- Gunakan chart library yang saat ini sudah digunakan.
- Pertahankan backend dan API yang sudah berjalan.

RULES:

1. Jangan mengubah business logic tanpa kebutuhan yang jelas.
2. Jangan menghapus fitur yang sudah tersedia.
3. Jangan mengubah API contract secara sembarangan.
4. Jangan menggunakan mock data untuk menggantikan data produksi.
5. Jangan hardcode harga saham, skor, atau sinyal.
6. Gunakan existing composables dan stores jika masih relevan.
7. Hindari duplikasi API request.
8. Pisahkan UI component berdasarkan tanggung jawab.
9. Gunakan reusable components.
10. Pastikan seluruh interaksi benar-benar berfungsi.
11. Jangan membuat tombol dekoratif yang tidak memiliki aksi.
12. Jangan mengubah autentikasi, membership, atau hak akses pengguna.
13. Pertahankan fitur premium dan pembatasan akses yang sudah ada.

# PHASE 7 — IMPLEMENTATION STRATEGY

Kerjakan secara bertahap:

STEP 1
Audit route, source code, API, komponen, dan seluruh fitur halaman detail saham.

STEP 2
Buat dokumentasi feature inventory dan mapping fitur lama ke layout baru.

STEP 3
Rancang struktur layout dan komponen baru.

STEP 4
Implementasikan Stock Header dan Stock Verdict.

STEP 5
Implementasikan Quick Metrics, Chart, dan Trading Plan.

STEP 6
Implementasikan Analysis Center, Risk Analysis, dan AI Deep Analysis.

STEP 7
Implementasikan responsive mobile.

STEP 8
Uji seluruh fungsi dan bandingkan hasilnya dengan halaman lama.

# ACCEPTANCE CRITERIA

Redesign dianggap selesai jika:

- Stock Verdict menjadi informasi utama pertama yang terlihat.
- Pengguna dapat memahami kondisi saham dalam sekitar 10 detik.
- Informasi utama tidak berulang.
- Halaman tidak terlalu padat.
- Seluruh indikator lama tetap dapat diakses.
- Seluruh fitur chart tetap berfungsi.
- Seluruh API dan data aktual tetap digunakan.
- Tidak ada mock data yang menggantikan data produksi.
- Tidak ada fitur watchlist atau membership yang rusak.
- Responsive desktop, tablet, dan mobile.
- Tidak ada horizontal overflow pada mobile.
- Loading, error, dan empty state tersedia.
- Tidak ada error baru pada console.
- Performa tidak mengalami regresi yang berarti.

# FINAL DELIVERABLES

Setelah implementasi, berikan:

1. Ringkasan perubahan UX/UI.
2. Feature inventory sebelum dan sesudah.
3. Daftar komponen yang dibuat atau diperbarui.
4. Daftar file yang berubah.
5. Penjelasan perubahan layout.
6. Hasil pengujian fitur.
7. Screenshot halaman desktop dan mobile.
8. Daftar fitur yang belum dapat diimplementasikan beserta alasannya.

# FINAL DESIGN PRINCIPLE

EzySaham bukan sekadar tempat melihat indikator saham.

EzySaham harus membantu investor memahami:
- Apa yang sedang terjadi pada saham?
- Mengapa kondisi tersebut terjadi?
- Apa peluang yang tersedia?
- Apa risiko yang harus diperhatikan?
- Data apa yang mendukung kesimpulan?

PRINCIPLE:
"Show the conclusion first. Explain the evidence second. Reveal the details when needed."

Mulai dengan audit source code dan feature inventory. Setelah itu langsung implementasikan redesign secara bertahap. Jangan berhenti hanya pada proposal atau mockup.

---
Berikut prompt redesign yang bisa langsung digunakan di **Claude Code, Cursor, Windsurf, atau AI coding agent** untuk melakukan redesign website EzySaham.

Saya menyusunnya dengan pendekatan *Product Designer + Senior UI/UX Engineer*, bukan sekadar mengganti warna dan mempercantik tampilan.

Targetnya adalah mengubah halaman detail saham EzySaham menjadi **Modern Fintech Stock Analysis Dashboard** yang berorientasi pada pengambilan keputusan investor.

Prompt ini mempertahankan fitur dan sumber data yang sudah ada, tetapi merombak total hierarki informasi, layout, interaksi, dan pengalaman pengguna.

# **Prompt utama — Redesign EzySaham Stock Detail**

**MASTER REDESIGN PROMPT**

Siap digunakan

Modern Fintech Dashboard · Desktop First · Responsive

&#x20;Salin master prompt

## **Cara menggunakan prompt**

Saya menyarankan menjalankannya pada AI coding agent yang memiliki akses langsung ke repository GitHub EzySaham.

Urutan pengerjaan yang paling aman:

1. Berikan akses repository dan branch pengembangan.
2. Tempelkan master prompt di atas.
3. Minta AI melakukan audit sebelum mengubah kode.
4. Pastikan feature inventory sudah lengkap.
5. Implementasikan redesign tanpa mengubah backend.
6. Bandingkan halaman lama dan baru menggunakan saham DMAS sebagai test case.

**Satu hal yang sangat penting:** jangan sampai redesign justru menghilangkan fitur analisis yang sudah menjadi keunggulan EzySaham.

Target akhir yang saya inginkan adalah:

# **EzySaham**

# **Understand Before You Invest.**

Analisis saham lebih sederhana. Keputusan investasi lebih terukur.

**Mudah dipahami investor pemula**

**Analisis lengkap untuk trader berpengalaman**

**Keputusan berdasarkan data, bukan sekadar opini**

Menurut saya, inilah arah yang tepat untuk meningkatkan kualitas produk EzySaham sekaligus memperkuat alasan pengguna berlangganan versi Pro.