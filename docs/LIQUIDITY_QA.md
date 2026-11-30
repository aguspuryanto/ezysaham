Saya sarankan menerapkan empat lapisan tersebut sebagai **EzySaham Quality & Liquidity Screening Engine**.

Prinsip utamanya: AI tidak boleh langsung mencari saham yang berpotensi naik. AI harus melakukan seleksi bertahap, menggugurkan saham yang tidak memenuhi standar, baru kemudian mencari peluang entry.

Berikut prompt yang bisa langsung Anda berikan kepada AI coding agent untuk mengembangkan EzySaham di repository yang sudah ada.

# **1. Prompt utama: Redesign Stock Screener EzySaham**



Siap digunakan

Full-stack implementation



**Instruksi untuk AI Coding Agent**

Anda bertindak sebagai Senior Full-Stack Engineer, Quantitative Analyst, dan Stock Market Researcher yang bertanggung jawab mengembangkan EzySaham.

Website: [https://ezysaham.vercel.app/](https://ezysaham.vercel.app/?utm_source=chatgpt.com)

Repository: [https://github.com/aguspuryanto/ezysaham/tree/version3](https://github.com/aguspuryanto/ezysaham/tree/version3?utm_source=chatgpt.com)

Framework dan teknologi harus mengikuti arsitektur yang sudah digunakan dalam repository, bukan membuat ulang aplikasi dari nol.

**Tujuan pengembangan:**

Membangun sistem screening dan analisis saham IHSG dengan empat lapisan:

1. Quality Filter.
2. Liquidity & Integrity Filter.
3. Anti-FOMO Engine.
4. Entry Finder.

Sistem harus menggunakan data EOD (End of Day), bersifat objektif, transparan, terukur, dan tidak menghasilkan rekomendasi berdasarkan asumsi atau data yang tidak tersedia.

## **2. Detail spesifikasi empat lapisan**

Salin bagian berikut sebagai lanjutan prompt utama.

### **LAYER 1 — Quality Filter**

**Tujuan:** Menilai apakah perusahaan layak menjadi kandidat investasi sebelum melihat peluang teknikal.

Gunakan data fundamental terbaru yang tersedia, termasuk laporan keuangan tahunan dan kuartalan.

| Indikator               | Kriteria awal              | Bobot   |
| ----------------------- | -------------------------- | ------- |
| ROE                     | ≥ 10%                      | 15      |
| Pertumbuhan laba bersih | Positif 3 tahun            | 15      |
| Operating Cash Flow     | Positif                    | 15      |
| DER                     | ≤ 1x untuk nonkeuangan     | 10      |
| Net Profit Margin       | Stabil/meningkat           | 10      |
| Pertumbuhan pendapatan  | Positif                    | 10      |
| EPS                     | Stabil/meningkat           | 10      |
| Kualitas audit          | Tidak ada opini bermasalah | 10      |
| Konsistensi laba        | Tidak terlalu fluktuatif   | 5       |
| **Total**               |                            | **100** |

Ketentuan implementasi:

1. Gunakan laporan keuangan terbaru yang sudah dipublikasikan.
2. Bandingkan performa minimal 3 tahun jika datanya tersedia.
3. Gunakan pendekatan berbeda untuk sektor perbankan, asuransi, pertambangan, properti, dan perusahaan keuangan.
4. Jangan menghitung indikator yang tidak memiliki data.
5. Jangan menganggap data kosong sebagai nilai nol.
6. Tampilkan tanggal laporan keuangan dan periode pembanding.
7. Berikan alasan setiap saham memperoleh skor.

Kategori hasil:

- 80–100: Excellent Quality.
- 65–79: Good Quality.
- 50–64: Moderate Quality.
- Di bawah 50: Poor Quality.

**Hard Gate:**

- Laporan keuangan tidak tersedia atau terlalu usang: status UNVERIFIED.
- Ekuitas negatif: tidak lolos untuk kategori investasi berkualitas.
- Arus kas operasi negatif berulang: penalti besar.
- Opini audit tidak wajar atau terdapat ketidakpastian material yang belum terselesaikan: REVIEW/REJECT.

Jangan menyamakan perusahaan dengan laba tinggi tetapi arus kas buruk sebagai perusahaan berkualitas tinggi.

### **LAYER 2 — Liquidity & Integrity Filter**

**Tujuan:** Membedakan saham yang benar-benar likuid dengan saham yang hanya ramai diperdagangkan sementara.

Ini merupakan lapisan yang sangat penting untuk menghindari saham gorengan.

Gunakan parameter berikut:

| Indikator                   | Ambang awal                  | Bobot   |
| --------------------------- | ---------------------------- | ------- |
| Average Daily Value 20D     | ≥ Rp10 miliar                | 25      |
| Median Daily Value 20D      | ≥ Rp5 miliar                 | 15      |
| Konsistensi hari transaksi  | ≥ 80%                        | 10      |
| Bid-Ask Spread              | ≤ 1%                         | 10      |
| Free Float                  | ≥ 15%                        | 15      |
| Konsentrasi kepemilikan     | Tidak ekstrem                | 10      |
| Volume abnormal             | Tidak berulang tanpa katalis | 10      |
| Riwayat suspensi/peringatan | Tidak ada masalah aktif      | 5       |
| **Total**                   |                              | **100** |

Formula perhitungan:

\\[ ADV\_{20}=\frac{\sum\_{i=1}^{20}Value_i}{20} \\]

\\[ MedianADV\_{20}=Median(Value_1,\ldots,Value\_{20}) \\]

\\[ TradingConsistency=\frac{ActiveDays}{20}\times100 \\]

Untuk bid-ask spread:

\\[ Spread=\frac{Ask_1-Bid_1}{(Ask_1+Bid_1)/2}\times100 \\]

Ketentuan penting:

- Jika data order book tidak tersedia, jangan mengarang spread.
- Jika data free float tidak tersedia, statusnya UNVERIFIED.
- Jika terdapat perubahan volume ekstrem, bandingkan dengan rata-rata 20 hari.
- Periksa konsentrasi pemegang saham berdasarkan data kepemilikan yang tersedia.
- Periksa daftar UMA, suspensi, dan HSC dari sumber resmi jika tersedia.
- Jangan menyimpulkan manipulasi hanya berdasarkan volume atau broker summary.
- Jangan menganggap tidak adanya peringatan sebagai bukti saham bebas manipulasi.

**Hard Gate:**

Saham tidak boleh memperoleh status PASS jika:

- Likuiditas tidak memenuhi ambang minimal.
- Free float tidak dapat diverifikasi.
- Terdapat suspensi aktif.
- Ada indikasi risiko integritas yang membutuhkan pemeriksaan lebih lanjut.

Gunakan tiga status:

PASS

Memenuhi standar likuiditas dan integritas.

REVIEW

Data belum cukup atau terdapat anomali.

REJECT

Tidak memenuhi kriteria wajib.

Catatan: batas Rp10 miliar ADV dan free float 15% adalah kebijakan screening EzySaham, bukan batas resmi BEI atau jaminan keamanan.

### **LAYER 3 — Anti-FOMO Engine**

**Tujuan:** Mendeteksi saham yang sedang naik terlalu tinggi sehingga investor berpotensi membeli di pucuk.

Gunakan indikator teknikal EOD:

| Indikator        | Kriteria                                   |
| ---------------- | ------------------------------------------ |
| EMA20            | Harga di atas EMA20                        |
| EMA50            | EMA20 di atas EMA50                        |
| EMA200           | Untuk mengidentifikasi tren jangka panjang |
| RSI14            | Ideal 50–65                                |
| RSI14            | Di atas 70 = peringatan                    |
| Relative Volume  | Ideal 1–2x                                 |
| ATR14            | Mengukur volatilitas                       |
| Distance EMA20   | Ideal 0–5%                                 |
| Distance EMA50   | Evaluasi kekuatan tren                     |
| Price Change 5D  | Deteksi kenaikan ekstrem                   |
| Price Change 20D | Deteksi kenaikan berlebihan                |

Formula:

\\[ DistanceEMA20=\frac{Close-EMA20}{EMA20}\times100 \\]

\\[ RVOL=\frac{Volume\_{today}}{AverageVolume\_{20}} \\]

\\[ PriceChange\_{5D}=\frac{Close_t-Close\_{t-5}}{Close\_{t-5}}\times100 \\]

Buat sistem peringatan:

| Kondisi                         | Status             |
| ------------------------------- | ------------------ |
| RSI 50–65 dan harga dekat EMA20 | Healthy            |
| RSI 65–70                       | Caution            |
| RSI > 70                        | Overbought Warning |
| Jarak EMA20 > 5%                | Extended           |
| Jarak EMA20 > 10%               | High FOMO Risk     |
| RVOL > 3 tanpa katalis jelas    | Abnormal Volume    |
| Harga turun di bawah EMA50      | Trend Weakening    |

Tambahkan fitur:

**FOMO Risk Score (0–100)**

Semakin tinggi skor, semakin besar risiko saham sedang berada pada kondisi yang tidak ideal untuk entry.

Jangan otomatis menganggap RSI di atas 70 berarti saham harus dijual. Indikator ini digunakan untuk menilai risiko mengejar harga, bukan memprediksi pembalikan harga secara pasti.

Output harus berupa:

- HEALTHY TREND.
- WAIT PULLBACK.
- EXTENDED.
- HIGH FOMO RISK.
- TREND WEAKENING.

### **LAYER 4 — Entry Finder**

**Tujuan:** Menentukan harga beli yang rasional setelah tiga lapisan sebelumnya lolos.

Hanya saham dengan:

- Quality Filter minimal 65.
- Liquidity & Integrity Filter PASS.
- Anti-FOMO tidak HIGH FOMO RISK.
- Data teknikal lengkap dan valid.

Yang boleh masuk Entry Finder.

Gunakan tiga jenis strategi entry:

**A. Pullback Entry**

- Harga mengalami koreksi sehat menuju EMA20 atau EMA50.
- Volume koreksi lebih rendah daripada volume kenaikan sebelumnya.
- RSI bertahan di atas 45–50.
- Terdapat konfirmasi candle bullish.
- Support masih valid.

**B. Breakout Entry**

- Harga menembus resistance yang sudah teridentifikasi.
- Volume breakout minimal 1,5x rata-rata volume 20 hari.
- Candle penutupan berada di atas resistance.
- Tidak terjadi breakout dengan jarak harga terlalu jauh dari EMA20.
- Pastikan risk/reward masih layak.

**C. Support Rebound**

- Harga mendekati support historis.
- Ada konfirmasi penolakan harga turun.
- Volume beli meningkat.
- Tidak ada kerusakan tren fundamental atau teknikal.

Rumus manajemen risiko:

\\[ Risk=Entry-StopLoss \\]

\\[ TP1=Entry+(1.5\times Risk) \\]

\\[ TP2=Entry+(2\times Risk) \\]

\\[ TP3=Entry+(3\times Risk) \\]

Stop Loss tidak boleh asal ditetapkan berdasarkan persentase. Gunakan kombinasi support teknikal dan ATR.

Contoh pendekatan:

\\[ SL=\min(Support-Buffer,\ Entry-1.5\times ATR) \\]

Untuk posisi long, pilih stop yang lebih rendah dari kedua level tersebut. Jika jarak stop terlalu lebar, jangan memaksakan entry.

Setiap sinyal wajib menampilkan:

| Output        | Keterangan                          |
| ------------- | ----------------------------------- |
| Entry Zone    | Area pembelian                      |
| Entry Price   | Harga acuan                         |
| Stop Loss     | Batas risiko                        |
| TP1           | Target keuntungan 1                 |
| TP2           | Target keuntungan 2                 |
| TP3           | Target keuntungan 3                 |
| Risk/Reward   | Rasio risiko dan potensi keuntungan |
| Position Size | Jumlah lot sesuai modal dan risiko  |
| Entry Reason  | Alasan teknikal                     |
| Invalidation  | Kondisi yang membatalkan sinyal     |

Gunakan pembulatan sesuai fraksi harga BEI yang berlaku. Jangan menghasilkan harga entry yang tidak realistis berdasarkan tick size.

## **3. Integrasi empat layer menjadi satu scoring engine**

Buat satu nilai akhir bernama **EzySaham Quality Liquidity Score (QLS)**.

# **QLS — Total Score 100**

Bobot final yang direkomendasikan

**Quality Filter**\
**30%**

**Liquidity & Integrity**\
**30%**

**Anti-FOMO Engine**\
**20%**

**Technical Entry Quality**\
**20%**

| 85–100      | Premium Candidate |
| ----------- | ----------------- |
| 75–84       | Quality Candidate |
| 65–74       | Watchlist         |
| Di bawah 65 | Not Qualified     |

QLS adalah skor kualitas kandidat, bukan probabilitas keuntungan. Hard Gate tetap mengalahkan skor akhir.

**Aturan yang tidak boleh dilanggar:**

- Jika Liquidity & Integrity = REJECT, QLS tidak boleh menghasilkan rekomendasi BUY.
- Jika data fundamental tidak lengkap, tampilkan PARTIAL DATA.
- Jika data teknikal tidak lengkap, jangan membuat Entry Price.
- Jika Anti-FOMO = HIGH FOMO RISK, hasil maksimal WAIT.
- Jika tidak ada saham memenuhi syarat, tampilkan NO QUALIFIED STOCKS.
- Jangan memaksakan menghasilkan lima rekomendasi setiap hari.

## **4. Desain halaman baru EzySaham**

Saya menyarankan membuat halaman baru bernama `Quality Screener`.

[MarketSenseAI](https://images.openai.com/static-rsc-4/V9wTCTbabEt6Z_ExDUTsRHLMWooSDvT56L2ZbXkmVW-w8x68RBH9O_psZODU1SD_s-O4dNTvt9bCDL8aeP3XMmopiT8EkjWrribJYTTXhm39tLY5I2AbLsjfbdSNQjb6h8WbTn6Gy98eTLNBXBvRAeEc-sm3rShfGzDjN4yZOHs?purpose=inline)

[marketsense-ai.com](https://marketsense-ai.com/features/ai-screener?utm_source=chatgpt.com)

Susunan UI:

**A. Summary Dashboard**

- Total saham IHSG dianalisis.
- Saham lolos Quality Filter.
- Saham lolos Liquidity Filter.
- Saham dengan risiko FOMO.
- Saham yang memiliki peluang entry.

**B. Screener Table**

| Ticker | QLS | Quality | Liquidity | Anti-FOMO | Verdict |
| ------ | --- | ------- | --------- | --------- | ------- |
| BBCA   | 92  | Pass    | Pass      | Healthy   | Watch   |
| BBRI   | 88  | Pass    | Pass      | Healthy   | Watch   |
| BMRI   | 90  | Pass    | Pass      | Healthy   | Watch   |

Contoh tampilan ilustratif, bukan hasil screening aktual atau penilaian saham saat ini.

Kolom tabel harus bisa diurutkan berdasarkan:

- QLS tertinggi.
- Likuiditas tertinggi.
- Fundamental terbaik.
- Risiko FOMO terendah.
- Peluang entry terbaik.

**C. Stock Detail Analysis**

Ketika ticker diklik, tampilkan:

1. Ringkasan Stock Verdict.
2. QLS Score dan breakdown empat layer.
3. Fundamental Analysis.
4. Liquidity & Integrity Analysis.
5. Anti-FOMO Analysis.
6. Candlestick Chart dengan EMA20/50/200.
7. Support dan Resistance.
8. Entry Zone, Stop Loss, TP1, TP2, TP3.
9. Risk/Reward Calculator.
10. Data Source dan Last Updated.

## **5. Persyaratan teknis yang wajib diberikan kepada AI coding agent**

Bagian ini penting agar AI tidak hanya membuat desain dashboard yang bagus tetapi menghasilkan analisis yang benar.

**IMPLEMENTATION RULES**

1. Audit seluruh repository sebelum melakukan perubahan.
2. Pertahankan teknologi, arsitektur, API, database, autentikasi, dan desain sistem yang sudah ada.
3. Gunakan data EOD aktual dari API EzySaham yang sudah tersedia.
4. Jangan mengganti API yang sudah berfungsi tanpa alasan teknis.
5. Identifikasi sumber data untuk setiap indikator.
6. Jangan menggunakan AI untuk mengarang angka fundamental, harga, volume, free float, atau broker summary.
7. Perhitungan indikator teknikal harus dilakukan menggunakan fungsi deterministik, bukan estimasi LLM.
8. Gunakan AI hanya untuk menjelaskan hasil analisis dan menyusun interpretasi.
9. Terapkan caching agar proses screening seluruh saham tidak membebani API.
10. Simpan histori skor dan hasil screening jika infrastruktur database memungkinkan.
11. Pisahkan business logic dari komponen UI.
12. Buat unit test untuk seluruh formula dan hard gate.
13. Pastikan tidak ada regresi pada fitur EzySaham yang sudah berjalan.

**Data Integrity:**

Setiap indikator harus memiliki:

- Value.
- Source.
- Period.
- Updated At.
- Data Status.
- Calculation Method.

Jika sumber data tidak tersedia, tampilkan `N/A` atau `UNVERIFIED`, bukan nilai perkiraan.

**Acceptance Criteria:**

- Semua empat layer berjalan.
- Screening dapat dilakukan terhadap seluruh saham yang tersedia.
- Hasil dapat difilter dan diurutkan.
- Detail analisis dapat dibuka per saham.
- Entry, SL, TP, dan position sizing dapat dihitung.
- Data lama dan tidak lengkap dapat terdeteksi.
- Semua rekomendasi dapat ditelusuri dasar perhitungannya.
- Tidak ada fitur lama yang rusak.
- Build dan automated tests berhasil.

## **6. Fitur tambahan: Position Sizing Calculator**

Saya menyarankan fitur ini langsung dimasukkan karena sangat penting untuk investor dengan modal terbatas.

**Simulasi pengelolaan risiko**

Modal investasi (Rp)

Risiko per transaksi

**2%**

Harga entry (Rp)

Stop Loss (Rp)

Batas risiko

# **Rp20.000**

Jumlah pembelian

# **6 lot**

Nilai investasi

**Rp300.000**

Estimasi kerugian

**Rp18.000**



Simulasi mengasumsikan 1 lot = 100 saham, belum termasuk fee broker dan slippage. Jumlah lot dibulatkan ke bawah.

## **7. Urutan pengerjaan yang saya rekomendasikan**

Jangan meminta AI coding agent membangun semuanya sekaligus tanpa tahapan. Gunakan roadmap berikut.

| Tahap | Pekerjaan                        | Prioritas              |
| ----- | -------------------------------- | ---------------------- |
| 1     | Audit API dan data yang tersedia | Wajib                  |
| 2     | Quality Filter                   | Tinggi                 |
| 3     | Liquidity & Integrity            | Sangat tinggi          |
| 4     | Anti-FOMO Engine                 | Sangat tinggi          |
| 5     | Entry Finder                     | Tinggi                 |
| 6     | QLS Dashboard                    | Tinggi                 |
| 7     | Backtesting dan validasi         | Wajib sebelum produksi |

Backtesting harus memasukkan biaya transaksi, slippage, survivorship bias, dan pengujian di luar periode pembentukan strategi (out-of-sample). Jangan hanya menguji saham yang masih tercatat saat ini.

## **Rekomendasi final saya untuk EzySaham**

Ada satu perubahan filosofi produk yang ingin saya tekankan.

# **EzySaham 2.0**

**From Stock Picking to Risk-First Stock Selection**

Sistem tidak mengejar saham yang paling ramai. Sistem mencari saham yang kualitas bisnis, likuiditas, integritas perdagangan, valuasi, dan momentum teknikalnya memenuhi standar.

**Protect Capital First**

**Quality Before Momentum**

**Wait for the Right Entry**

**No FOMO, No Forced Trade**

**Satu fitur yang menurut saya wajib ditambahkan:** *Historical Screener Performance*.

EzySaham harus bisa membuktikan apakah saham dengan QLS 80–100 memang secara historis memiliki kualitas likuiditas, risiko penurunan, dan performa yang lebih baik dibanding saham dengan skor rendah.

Jangan mengklaim QLS sebagai sistem unggul sebelum ada pengujian historis yang memadai.

Dengan pendekatan ini, EzySaham bukan hanya aplikasi pencari saham potensial, melainkan alat bantu investor untuk menghindari keputusan investasi yang buruk.