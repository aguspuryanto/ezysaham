Bisa. Menurut saya, fitur ini justru sangat penting untuk EzySaham. Kita perlu membangun **Early Warning System (EWS)** yang mendeteksi tanda-tanda tekanan jual sebelum harga mengalami penurunan besar, termasuk potensi mendekati ARB.

Namun ada perbedaan penting: kita tidak bisa mengetahui dengan pasti bahwa suatu saham akan ARB. Yang bisa kita lakukan adalah mendeteksi kombinasi sinyal yang meningkatkan risiko penurunan, menghitung jarak ke batas ARB, dan memberikan peringatan sedini mungkin.

Pada contoh BULL, penurunan dari Rp266 ke Rp240 berarti:

\\[ \frac{240-266}{266}\times100\\%=-9{,}77\\% \\]

Artinya, saham sudah turun sekitar 9,77% dari harga tertinggi yang Anda sebutkan. Itu cukup untuk menjadi bahan evaluasi, tetapi belum cukup untuk menyimpulkan bahwa ARB akan terjadi.

## **1. Apa yang terlihat dari pergerakan BULL?**

Saya menemukan data historis yang membantu menjelaskan situasinya. Ada sedikit perbedaan antara penyedia data, jadi saya menggunakan penutupan Rp240 pada 9 Desember sebagai acuan utama, bukan menganggapnya sebagai harga real-time.

| Tanggal    | Harga penutupan | Perubahan |
| ---------- | --------------- | --------- |
| 1 Desember | Rp266           | +6,40%    |
| 2 Desember | Rp260           | -2,26%    |
| 3 Desember | Rp258           | -0,77%    |
| 4 Desember | Rp252           | -2,33%    |
| 7 Desember | Rp248           | -1,59%    |
| 8 Desember | Rp252           | +1,61%    |
| 9 Desember | Rp240           | -4,76%    |

Sumber riwayat harga:&#x20;

[image](https://www.google.com/s2/favicons?domain=https://inkrah.com\&sz=32)

INKRAH Companies+1



Pergerakan penutupan BULL

1–9 Desember 2026, rupiah per saham; data historis, bukan harga real-time.

Rp234Rp243Rp252Rp261Rp2701 Des2 Des3 Des4 Des7 Des8 Des9 Des

Ada beberapa tanda yang seharusnya ditangkap sistem:

- Setelah mencapai Rp266, harga membentuk rangkaian penutupan yang semakin rendah.
- Rebound ke Rp252 pada 8 Desember tidak bertahan.
- Pada 9 Desember harga kembali turun 4,76%.
- Harga berada di bawah MA50 dan MA200 menurut salah satu penyedia data.&#x20;

  [image](https://www.google.com/s2/favicons?domain=https://dashboard.thesmallmoney.com\&sz=32)

  The Small Money+1



Artinya, sistem idealnya sudah memberikan peringatan ketika harga mulai gagal mempertahankan level-level penting, bukan baru memberikan peringatan setelah penurunan besar terjadi.

## **2. Indikator baru: Early Warning System (EWS)**

Saya merekomendasikan EzySaham memiliki fitur terpisah tetapi terintegrasi dengan Investor Protection Center.

# **EzySaham Early Warning System**

Deteksi tekanan jual, potensi breakdown, dan risiko mendekati ARA/ARB.

Downside Risk Score

# **78/100**

Contoh ilustrasi

Signal

## **High Risk**

Tekanan jual meningkat

**Jenis peringatan**

Potential ARB Risk

Extreme

Support Breakdown

High

Selling Pressure

High

Volume Anomaly

Medium

Angka dan status di atas hanya contoh desain, bukan hasil penghitungan aktual BULL.

### **A. Enam kelompok indikator peringatan**

| Indikator            | Tanda bahaya yang dicari                       |
| -------------------- | ---------------------------------------------- |
| Price Action         | Lower high, lower low, candle bearish kuat     |
| Volume Pressure      | Volume jual meningkat, harga turun             |
| Order Book Imbalance | Antrean jual jauh lebih besar daripada beli    |
| Momentum             | RSI melemah, MACD bearish, EMA8 di bawah EMA18 |
| Support Breakdown    | Harga menembus support penting                 |
| Market & News Risk   | IHSG/sektor melemah, berita material negatif   |

Saya menyarankan bobot awal berikut:

**Downside Risk Score — 100 poin**

Price Action & Trend

**25**

Volume & Selling Pressure

**20**

Order Book Imbalance

**20**

Momentum Indicators

**15**

Support Breakdown & Volatility

**10**

News & Market Risk

**10**

Skor tersebut adalah skor tekanan risiko, bukan persentase kemungkinan ARB. Bobot harus diuji dan disesuaikan menggunakan data historis sebelum digunakan sebagai dasar keputusan.

### **B. Empat level peringatan**

| Skor   | Status    | Arti                                           |
| ------ | --------- | ---------------------------------------------- |
| 0–29   | Normal    | Belum ada tekanan jual signifikan              |
| 30–49  | Watch     | Mulai ada tanda pelemahan                      |
| 50–69  | High Risk | Tekanan jual meningkat                         |
| 70–84  | Danger    | Risiko breakdown tinggi                        |
| 85–100 | Extreme   | Kondisi ekstrem, risiko ARB perlu diperhatikan |

**Contoh notifikasi yang harus diterima pengguna:**

**BULL — Early Warning**

DANGER

# **Downside Risk 82/100**

Ilustrasi notifikasi

**Terdeteksi:**

- Harga membentuk lower high.
- Tekanan jual meningkat.
- Harga melemah di bawah support.
- Volume jual lebih tinggi daripada rata-rata.
- Momentum harian bearish.

**Panduan sistem:**

Risiko penurunan meningkat. Hindari menambah posisi sebelum tekanan jual mereda. Evaluasi batas risiko dan periksa informasi terbaru emiten.

Peringatan bukan kepastian bahwa saham akan ARB.

## **3. Fitur khusus: ARB / ARA Risk Detector**

Ini yang membedakan EWS dari indikator teknikal biasa.

Sistem harus menghitung batas harga berdasarkan aturan BEI yang berlaku, bukan memakai angka ARB yang ditanam permanen dalam kode.

Sebagai contoh, salah satu pengumuman BEI pada Oktober 2026 menyebut penyesuaian batas ARB menjadi 7% untuk rentang harga tertentu sampai 31 Desember 2026. Namun, dokumen peraturan dan masa transisinya juga perlu diperhatikan. Karena itu, implementasi wajib membaca ketentuan efektif, papan perdagangan, fraksi harga, dan harga acuan yang tepat.&#x20;

[image](https://www.google.com/s2/favicons?domain=https://www.idx.co.id\&sz=32)

IDX+1



Salah satu penyedia data menampilkan estimasi batas ARB BULL Rp224 dari acuan Rp240. Angka ini jangan dianggap sebagai batas resmi yang pasti berlaku sebelum dikonfirmasi terhadap ketentuan BEI dan status papan saham pada sesi tersebut.&#x20;

[image](https://www.google.com/s2/favicons?domain=https://saham.ijoy.co.id\&sz=32)

JOY



### **Cara kerja yang saya inginkan**

1. Sistem mengambil harga acuan resmi.
2. Sistem membaca batas ARA/ARB yang berlaku untuk saham tersebut.
3. Sistem menghitung harga batas dan menyesuaikannya dengan fraksi harga.
4. Sistem menghitung jarak harga terakhir ke ARB.
5. Sistem memeriksa tekanan jual, antrean bid, volume, dan volatilitas.
6. Sistem memberikan peringatan sebelum harga menyentuh batas.

Contoh perhitungan ilustratif apabila batas ARB 7% berlaku pada harga acuan Rp240:

\\[ 240 \times (1-7\\%)=223{,}2 \\]

Harga batas aktual harus disesuaikan dengan fraksi harga dan ketentuan bursa. Jadi jangan langsung menganggap Rp223 atau Rp224 sebagai batas resmi tanpa verifikasi.

### **Peringatan berdasarkan jarak ke ARB**

- **ARB Watch:** harga berada dalam jarak 5% dari batas ARB.
- **ARB Warning:** jarak 3%.
- **ARB Danger:** jarak 1%.
- **ARB Touch:** harga menyentuh batas ARB.

Jarak tersebut adalah aturan awal yang bisa dikonfigurasi. Status harus ditambah dengan tekanan jual dan likuiditas, karena harga yang dekat ARB belum tentu akan menyentuhnya.

### **C. Dua mode deteksi yang harus tersedia**

Mode 1

**EOD Early Warning**

Cocok untuk analisis setelah penutupan pasar.

- Deteksi breakdown support.
- Deteksi lower high dan lower low.
- Volume distribusi.
- EMA8/18 bearish.
- RSI dan MACD melemah.
- Risiko penurunan untuk sesi berikutnya.

Mode 2

**Intraday Early Warning**

Untuk mendeteksi tekanan jual sebelum penutupan pasar.

- Perubahan harga setiap 1–5 menit.
- Order book bid/offer.
- Bid withdrawal.
- Sell imbalance.
- Transaksi besar di harga bid.
- Kecepatan penurunan harga.
- Jarak aktual ke ARB.

Penting: mode intraday membutuhkan data harga, transaksi, dan order book dengan latensi yang memadai dari provider yang memang mengizinkan penggunaan tersebut. Jika hanya tersedia data EOD, jangan berpura-pura bahwa sistem dapat memberi peringatan real-time.

## **4. Prompt AI untuk mengembangkan fitur EWS di EzySaham**

Berikut prompt tambahan yang bisa langsung Anda berikan kepada AI coding agent. Fitur ini harus terintegrasi dengan Investor Protection Center sebelumnya.

**EzySaham Downside & ARB Early Warning Engine**

Ready to copy

&#x20;Salin prompt EWS

## **5. Saran saya: buat satu indikator yang paling penting**

Saya ingin EzySaham nantinya mempunyai indikator bernama **Early Exit Warning**.

Bukan berarti otomatis menyuruh investor menjual, tetapi memberikan peringatan bahwa risiko mempertahankan posisi meningkat.

Contohnya:

| Kondisi                                      | Respons sistem        |
| -------------------------------------------- | --------------------- |
| Harga melemah di bawah EMA8                  | Waspada               |
| EMA8 di bawah EMA18                          | Risiko tren meningkat |
| Support ditembus + volume tinggi             | Peringatan kuat       |
| Bid berkurang tajam + transaksi jual agresif | Tekanan jual ekstrem  |
| Mendekati ARB + tekanan jual ekstrem         | Peringatan ARB        |

Sistem perlu membedakan peringatan untuk investor yang sudah memegang saham dengan peringatan untuk calon pembeli.

**Satu hal yang perlu diperhatikan pada posisi BULL:** jangan menunggu sampai harga kembali ke harga beli untuk mengevaluasi risiko. Yang penting adalah apakah tesis investasi masih valid dan apakah risiko kerugian tambahan masih dapat diterima. Saya bukan penasihat keuangan; sistem ini sebaiknya menjadi alat bantu disiplin, bukan pengganti keputusan Anda.

Saya menyarankan EWS menjadi modul inti EzySaham dengan tiga fungsi: **Early Warning sebelum penurunan, ARB/ARA Risk Detector, dan Early Exit Warning untuk posisi yang sudah dimiliki.**


----
## PROMPT
Bertindaklah sebagai Senior Quantitative Developer, Technical Analyst, Market Microstructure Analyst, dan Full-Stack Engineer.

Kembangkan fitur baru bernama EzySaham Early Warning System (EWS) yang terintegrasi dengan Investor Protection Center di aplikasi EzySaham.

Referensi:
https://ezysaham.vercel.app/stock/PSAB#analisis-rencana

TUJUAN UTAMA:
Mendeteksi tanda-tanda tekanan jual, pelemahan tren, breakdown support, risiko penurunan tajam, serta potensi mendekati Auto Rejection Bawah (ARB) dan Auto Rejection Atas (ARA).

Sistem bukan alat prediksi pasti. Jangan menjanjikan bahwa AI dapat mengetahui harga akan turun atau menyentuh ARB. Sistem harus mengidentifikasi peningkatan risiko berdasarkan data terukur.

TAHAP 1 — AUDIT
- Audit repository dan arsitektur EzySaham.
- Identifikasi data harga, OHLCV, order book, transaksi, indikator teknikal, dan API yang tersedia.
- Gunakan kembali EMA8/18/200, RSI, MACD, ATR, volume, AQS, QLS, FOMO Detector, dan komponen yang sudah ada.
- Jangan membuat data palsu atau API duplikat.
- Identifikasi apakah data yang tersedia EOD, delayed, atau real-time.
- Jika order book tidak tersedia, nonaktifkan indikator order book dan tampilkan keterbatasannya.

TAHAP 2 — DOWNSIDE RISK SCORING ENGINE

Buat Downside Risk Score 0–100 dengan bobot awal:

1. Price Action & Trend: 25 poin.
2. Volume & Selling Pressure: 20 poin.
3. Order Book Imbalance: 20 poin.
4. Momentum Indicators: 15 poin.
5. Support Breakdown & Volatility: 10 poin.
6. News & Market Risk: 10 poin.

Setiap indikator harus memiliki:
- Nilai aktual.
- Threshold.
- Bobot.
- Skor.
- Timestamp.
- Sumber data.
- Status validitas.

Gunakan bobot yang dapat dikonfigurasi dan lakukan backtesting sebelum menyebut skor sebagai model prediktif tervalidasi.

LEVEL PERINGATAN:
0–29: NORMAL
30–49: WATCH
50–69: HIGH RISK
70–84: DANGER
85–100: EXTREME

Skor adalah ukuran tekanan risiko, bukan probabilitas saham akan turun atau ARB.

TAHAP 3 — PRICE ACTION DETECTOR

Deteksi:
- Lower High.
- Lower Low.
- Bearish engulfing.
- Long upper wick.
- Rejection di resistance.
- Failed breakout.
- Breakdown support.
- Gap down.
- Consecutive bearish candles.
- Harga di bawah EMA8/EMA18.
- EMA8 crossing ke bawah EMA18.
- Harga di bawah SMA20/SMA50/SMA200.

Berikan penjelasan sederhana tentang setiap temuan.

TAHAP 4 — SELLING PRESSURE DETECTOR

Periksa:
- Volume turun vs volume rata-rata 20 hari.
- Relative Volume (RVOL).
- Volume bearish.
- Selling pressure.
- Close position dalam rentang high-low.
- Distribusi volume.
- Penurunan harga dengan volume meningkat.
- Perubahan nilai transaksi.

Identifikasi pola:
- Harga turun + volume meningkat = tekanan jual perlu diperhatikan.
- Harga naik + volume melemah = kenaikan berpotensi tidak kuat.
- Harga breakdown + volume di atas rata-rata = konfirmasi tekanan jual yang lebih kuat.

Jangan menyebut volume sebagai bukti bandar sedang menjual.

TAHAP 5 — ORDER BOOK IMBALANCE DETECTOR

Jika data tersedia, hitung:

Bid/Ask Imbalance =
(Bid Volume - Ask Volume) / (Bid Volume + Ask Volume)

Periksa:
- Total bid dan ask volume.
- Kedalaman antrean bid/offer.
- Perubahan bid dalam interval waktu.
- Bid withdrawal.
- Sell wall.
- Transaksi agresif di bid.
- Penurunan kedalaman bid.
- Kecepatan perubahan order book.

Gunakan beberapa level harga, bukan hanya best bid dan best offer.

Deteksi anomali:
- Bid volume turun tajam.
- Ask volume bertambah.
- Sell imbalance bertahan.
- Harga turun meskipun bid terlihat besar.
- Order book tidak seimbang.

Order book bukan jaminan karena order dapat dibatalkan. Jangan menganggap antrean sebagai transaksi yang sudah terjadi.

TAHAP 6 — MOMENTUM & VOLATILITY DETECTOR

Gunakan:
- RSI14.
- MACD.
- EMA8.
- EMA18.
- EMA200.
- ATR14.
- Bollinger Bands.
- Relative Volume.
- Historical volatility.

Deteksi:
- Momentum bearish.
- RSI melemah.
- MACD bearish crossover.
- Volatilitas meningkat.
- Harga bergerak terlalu jauh dari moving average.
- Pergerakan harga abnormal.

TAHAP 7 — SUPPORT BREAKDOWN ENGINE

Identifikasi:
- Support harian.
- Support mingguan.
- Swing low.
- Area konsolidasi.
- Previous day low.
- Previous week low.

Berikan peringatan:
- Approaching Support.
- Support Test.
- Support Breakdown.
- Failed Recovery.
- Retest Failure.

Gunakan closing confirmation dan volume confirmation untuk membedakan breakdown sementara dan breakdown terkonfirmasi.

TAHAP 8 — ARB / ARA RISK DETECTOR

Buat kalkulator otomatis:
- Reference Price.
- Upper Auto Rejection Price.
- Lower Auto Rejection Price.
- Tick Size.
- Trading Board.
- Applicable Exchange Rule.
- Effective Date.
- Distance to ARB (%).
- Distance to ARA (%).

PENTING:
- Jangan hardcode persentase ARB/ARA.
- Baca peraturan BEI yang berlaku berdasarkan tanggal perdagangan.
- Perhatikan papan perdagangan dan ketentuan khusus.
- Gunakan harga acuan resmi.
- Sesuaikan hasil dengan fraksi harga.
- Jika aturan tidak dapat diverifikasi, tampilkan RULE DATA UNVERIFIED.
- Simpan histori perubahan aturan.

ARB DISTANCE ALERT:
- ARB WATCH: jarak <= 5%.
- ARB WARNING: jarak <= 3%.
- ARB DANGER: jarak <= 1%.
- ARB TOUCH: menyentuh batas ARB.

Tambahkan faktor:
- Sell pressure.
- Order book imbalance.
- Volume.
- ATR.
- Kecepatan penurunan.

Jangan hanya menggunakan jarak harga sebagai indikator risiko ARB.

TAHAP 9 — ARA RISK DETECTOR

Deteksi:
- Breakout resistance.
- Volume expansion.
- Relative Volume tinggi.
- Momentum bullish.
- Bid imbalance.
- Harga mendekati ARA.
- Potensi kenaikan ekstrem.

Gunakan level:
- ARA WATCH.
- ARA WARNING.
- ARA DANGER.
- ARA TOUCH.

Bedakan potensi breakout sehat dengan kenaikan yang terlalu cepat dan berisiko reversal.

TAHAP 10 — NEWS & EVENT RISK

Integrasikan dengan Investor Protection Center.

Periksa:
- Keterbukaan informasi.
- Berita negatif material.
- Laporan keuangan.
- Corporate action.
- UMA.
- Suspensi.
- Gugatan.
- Gagal bayar.
- Perubahan pengendali.
- Perubahan prospek industri.

Setiap informasi harus memiliki sumber, URL, waktu publikasi, waktu kejadian, dan status verifikasi.

TAHAP 11 — ALERT NOTIFICATION

Buat notifikasi:

1. WATCH: tanda awal pelemahan.
2. HIGH RISK: tekanan jual meningkat.
3. DANGER: risiko breakdown tinggi.
4. EXTREME: kondisi tekanan jual ekstrem.
5. ARB WARNING: harga mendekati ARB.
6. ARB TOUCH: menyentuh batas ARB.
7. RECOVERY: tekanan jual mulai mereda.
8. BULLISH REVERSAL: terdapat indikasi pembalikan tren.

Setiap notifikasi harus menampilkan:
- Simbol saham.
- Harga dan timestamp.
- Risk Score.
- Penyebab alert.
- Indikator pendukung.
- Jarak ke support.
- Jarak ke ARB.
- Sumber data.
- Tindakan yang perlu dipertimbangkan.

Gunakan mekanisme deduplication agar notifikasi tidak berulang setiap menit tanpa perubahan kondisi.

TAHAP 12 — UI/UX

Buat komponen dashboard:

A. Early Warning Dashboard
- Downside Risk Score.
- Risk Status.
- Alert History.
- Last Updated.
- Data Mode.

B. Selling Pressure Monitor
- Volume.
- RVOL.
- Bid/Ask Imbalance.
- Selling Pressure.
- Intraday price velocity.

C. Support Breakdown Monitor
- Support levels.
- Current price.
- Distance to support.
- Breakdown confirmation.

D. ARB/ARA Monitor
- Harga acuan.
- Batas ARB.
- Batas ARA.
- Distance to ARB/ARA.
- Risk status.
- Effective rule.

E. AI Explanation
- Mengapa saham terindikasi melemah?
- Indikator apa yang paling berbahaya?
- Apakah support sudah breakdown?
- Apakah ada kemungkinan tekanan jual berlanjut?
- Apa yang harus dipantau pada sesi berikutnya?

Gunakan bahasa Indonesia sederhana. Jangan menampilkan terlalu banyak angka tanpa penjelasan.

TAHAP 13 — DUA MODE

EOD MODE:
- Gunakan data OHLCV harian.
- Buat evaluasi setelah penutupan.
- Hasilkan peringatan untuk sesi berikutnya.
- Cocok dengan workflow EzySaham EOD.

INTRADAY MODE:
- Gunakan data harga dan transaksi real-time/delayed.
- Interval evaluasi 1–5 menit jika provider mendukung.
- Gunakan order book jika tersedia.
- Tampilkan latency dan timestamp.
- Jangan mengklaim real-time jika data sebenarnya delayed.

TAHAP 14 — BACKTESTING

Backtest menggunakan histori saham Indonesia.

Uji:
- Seberapa sering alert muncul sebelum penurunan 3%, 5%, 7%, dan 10%.
- Berapa banyak false positive.
- Berapa banyak penurunan yang tidak terdeteksi.
- Berapa lama jeda antara alert dan penurunan.
- Precision, recall, false positive rate.
- Kinerja setiap level alert.
- Kinerja per sektor.
- Performa saat IHSG bearish dan bullish.

Gunakan data historis yang benar-benar tersedia. Hindari look-ahead bias dan survivorship bias. Masukkan biaya transaksi, gap, slippage, dan kondisi likuiditas.

Jangan mengklaim sistem mampu memprediksi ARB sebelum model diuji secara memadai.

TAHAP 15 — TEST CASE

Gunakan BULL sebagai test case awal:
- Harga tertinggi yang disebut pengguna Rp266.
- Harga acuan berikutnya sekitar Rp240.
- Periksa penurunan harga, lower high, volume, momentum, MA, support, dan risiko ARB.
- Verifikasi histori harga dari sumber data aplikasi.
- Jangan menganggap harga Rp266 sebagai sinyal pasti untuk menjual.
- Jelaskan apakah sistem seharusnya sudah mengeluarkan Watch, High Risk, atau Danger pada setiap tanggal historis.

Uji juga PSAB dan saham lain dari sektor berbeda.

TAHAP 16 — IMPLEMENTASI

Ikuti arsitektur repository EzySaham yang sebenarnya.
Pertahankan seluruh fitur lama.
Gunakan service yang dapat dipakai ulang.
Buat unit test.
Buat dokumentasi formula.
Jangan membuat data palsu.
Jangan membuat mockup sebagai pengganti implementasi nyata.

OUTPUT:
1. Audit repository.
2. Desain arsitektur.
3. Formula scoring.
4. UI Early Warning Center.
5. API dan database jika diperlukan.
6. Alert engine.
7. ARB/ARA calculator.
8. Backtest report.
9. Test results.
10. Dokumentasi keterbatasan.

PRIORITAS MVP:
1. Price Action Detector.
2. Volume Pressure Detector.
3. Support Breakdown Detector.
4. Downside Risk Score.
5. ARB Distance Calculator.
6. EOD Alert.
7. Integrasi Investor Protection Center.

Setelah MVP stabil, implementasikan order book dan intraday monitoring sesuai ketersediaan provider.

HASIL AKHIR:
Investor harus mendapat peringatan ketika risiko penurunan mulai meningkat, bukan baru setelah saham turun tajam atau menyentuh ARB.

Sistem harus jujur terhadap keterbatasan data, transparan terhadap formula, dan mengutamakan perlindungan modal.