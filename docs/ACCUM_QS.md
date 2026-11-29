Anda adalah Senior Full-Stack Engineer, Quantitative Researcher, dan Financial Data Engineer yang berpengalaman membangun platform analisis saham Indonesia.

Saya ingin menambahkan fitur baru bernama Accumulation Quality Score (AQS) ke aplikasi EzySaham:
https://ezysaham.vercel.app

Repository:
https://github.com/aguspuryanto/ezysaham/tree/version3

TUJUAN
Membangun sistem penilaian kualitas akumulasi saham berbasis data historis EOD (End of Day). Fitur ini harus menjawab:
- Apakah saham benar-benar menunjukkan indikasi akumulasi?
- Seberapa kuat dan konsisten indikasinya?
- Apakah pergerakan didukung volume dan transaksi?
- Apakah ada risiko konsentrasi broker, free float rendah, atau likuiditas rendah?
- Apakah pola sudah terkonfirmasi beberapa hari?

PRINSIP WAJIB
1. EOD only, tidak menggunakan data intraday.
2. Jangan mengarang data, broker flow, foreign flow, atau volume.
3. Missing data harus ditandai "Tidak tersedia", bukan diberi nilai netral atau diasumsikan nol.
4. Bedakan skor kualitas sinyal dari tingkat keyakinan data (data confidence).
5. Jangan menyatakan akumulasi sebagai kepastian aktivitas bandar/institusi.
6. Semua perhitungan harus deterministik, transparan, dapat diuji, dan memiliki penjelasan.
7. Ikuti arsitektur, framework, database, coding conventions, dan pola API yang sudah ada. Audit repository sebelum mengubah kode.
8. Jangan merusak fitur lama.

TAHAP 1 — AUDIT CODEBASE
- Periksa struktur proyek, package.json, database schema, API saham, model data OHLCV, broker summary, foreign flow, free float, likuiditas, dan komponen halaman detail saham.
- Identifikasi sumber data yang benar-benar tersedia.
- Buat mapping field sumber ke field internal.
- Jangan membuat endpoint atau field asumsi sebelum memeriksa implementasi yang ada.
- Buat implementation plan singkat sebelum coding.

TAHAP 2 — METODOLOGI AQS (SKOR 0–100)

Buat enam komponen dengan bobot:

A. Volume Accumulation — 25 poin
- Hitung rasio volume hari ini terhadap rata-rata volume 20 hari.
- Gunakan cumulative up-volume dan down-volume dalam rolling 5 dan 20 hari.
- Identifikasi hari dengan harga naik dan volume di atas rata-rata.
- Berikan skor lebih tinggi pada akumulasi volume yang konsisten, bukan satu lonjakan ekstrem.
- Gunakan volume ratio, bukan hanya volume absolut.
- Tangani corporate action, hari tanpa perdagangan, dan data outlier.

B. Price-Volume Behavior — 20 poin
- Analisis hubungan return dan volume selama 5, 10, dan 20 hari.
- Identifikasi kenaikan harga dengan volume meningkat.
- Identifikasi harga stabil/naik dengan tekanan jual yang melemah.
- Penalti untuk distribusi: harga turun disertai volume besar.
- Gunakan data OHLCV yang telah disesuaikan secara konsisten.

C. Broker Concentration & Flow — 15 poin
- Analisis net buy/net sell broker berdasarkan data broker summary yang tersedia.
- Hitung konsentrasi pembelian dan penjualan, misalnya pangsa 3 dan 5 broker terbesar.
- Gunakan HHI bila jumlah dan cakupan data memungkinkan.
- Bedakan broker concentration dari bukti kepemilikan beneficial owner.
- Penalti untuk konsentrasi ekstrem atau pola distribusi.
- Jika broker summary tidak tersedia, tandai komponen unavailable dan jangan mengarang skor.

D. Foreign Flow — 10 poin
- Hitung net foreign buy/sell untuk periode 1, 5, dan 20 hari.
- Bandingkan dengan nilai transaksi atau turnover jika datanya tersedia.
- Positif bila net foreign buy konsisten dan material.
- Negatif bila net foreign sell konsisten.
- Foreign flow bukan bukti pasti akumulasi institusi domestik.
- Jika data tidak tersedia, tandai unavailable.

E. Free Float & Liquidity Quality — 15 poin
- Nilai free float, average traded value 20 hari, frekuensi transaksi, dan jumlah hari aktif.
- Free float rendah harus menjadi faktor risiko, bukan otomatis dianggap bullish.
- Likuiditas rendah mendapatkan penalti.
- Ukur estimasi market impact secara sederhana bila data cukup.
- Tampilkan risiko kesulitan masuk/keluar.
- Jangan menyamakan volume tinggi sesaat dengan likuiditas yang sehat.

F. Multi-day Confirmation — 15 poin
- Evaluasi konsistensi sinyal dalam 3, 5, dan 10 hari perdagangan.
- Cari follow-through setelah hari volume tinggi.
- Nilai apakah harga mampu bertahan di atas area breakout atau support yang relevan.
- Penalti bila sinyal hanya terjadi satu hari dan tidak diikuti konfirmasi.
- Hindari look-ahead bias: perhitungan pada tanggal T hanya boleh memakai data sampai tanggal T.

TAHAP 3 — NORMALISASI DAN MISSING DATA
- Setiap komponen menghasilkan score 0–100 jika datanya cukup.
- Total AQS dihitung dari bobot komponen yang tersedia, dinormalisasi terhadap total bobot tersedia.
- Tampilkan coverage percentage = bobot komponen tersedia / 100 × 100%.
- Tampilkan data confidence secara terpisah.
- Jika coverage < 50%, jangan tampilkan kategori AQS final; tampilkan "Data belum cukup".
- Jika coverage 50–69%, tampilkan "Skor sementara".
- Jika coverage >= 70%, skor boleh ditampilkan dengan label confidence sesuai kelengkapan dan kualitas data.
- Jangan menganggap missing data sebagai nol.
- Simpan alasan unavailable per komponen.
- Hindari skor tinggi yang hanya berasal dari satu atau dua komponen.

TAHAP 4 — KATEGORI AQS
Gunakan kategori:
- 80–100: Akumulasi Kuat
- 65–79: Akumulasi Cukup Kuat
- 50–64: Indikasi Awal
- 35–49: Lemah / Belum Terkonfirmasi
- 0–34: Tidak Mendukung Akumulasi

Kategori hanya boleh ditampilkan jika coverage minimum terpenuhi.
Tambahkan status risiko:
- Risiko likuiditas tinggi
- Free float rendah
- Konsentrasi broker tinggi
- Foreign outflow
- Volume tidak konsisten
- Distribusi terdeteksi

Skor AQS tinggi tidak boleh menghapus atau menutupi flag risiko.

TAHAP 5 — OUTPUT API
Ikuti standar response API yang sudah ada. Tambahkan struktur konseptual berikut dan sesuaikan dengan conventions repository:

{
  "symbol": "BLES",
  "asOf": "YYYY-MM-DD",
  "methodologyVersion": "1.0",
  "score": 72,
  "category": "Akumulasi Cukup Kuat",
  "coverage": 85,
  "dataConfidence": "HIGH",
  "components": {
    "volumeAccumulation": {
      "score": 80,
      "weight": 25,
      "weightedContribution": 20,
      "available": true,
      "explanation": "..."
    },
    "priceVolumeBehavior": {},
    "brokerFlow": {},
    "foreignFlow": {},
    "freeFloatLiquidity": {},
    "multiDayConfirmation": {}
  },
  "riskFlags": [],
  "positiveSignals": [],
  "negativeSignals": [],
  "summary": "...",
  "limitations": []
}

Contoh di atas hanya kontrak konseptual. Jangan mengisi angka contoh sebagai data nyata.

TAHAP 6 — UI/UX
Tambahkan panel AQS pada halaman detail saham dan halaman screening jika arsitektur mendukung.

Panel detail saham:
- Angka skor AQS besar (0–100).
- Kategori kualitas akumulasi.
- Data coverage dan confidence.
- Tanggal data terakhir.
- Breakdown enam komponen menggunakan progress bar.
- Alasan positif dan negatif.
- Risk flags.
- Ringkasan bahasa sederhana untuk investor pemula.
- Disclaimer bahwa AQS merupakan indikator kuantitatif, bukan kepastian aktivitas bandar.

Contoh penjelasan:
"Indikasi akumulasi cukup kuat karena volume beli konsisten selama beberapa hari. Namun, likuiditas rendah dan free float terbatas meningkatkan risiko saat keluar dari posisi."

Jangan tampilkan komponen yang datanya tidak tersedia sebagai skor 0. Tampilkan "Data tidak tersedia".

Halaman screening:
- Tambahkan kolom AQS, kategori, coverage, dan risk flags.
- Filter minimum AQS.
- Filter minimum coverage.
- Sort berdasarkan AQS.
- Jangan memasukkan saham dengan data tidak cukup ke ranking AQS final.

TAHAP 7 — DATABASE DAN CACHE
- Gunakan database dan ORM yang sudah digunakan proyek.
- Buat tabel atau struktur penyimpanan sesuai arsitektur existing.
- Simpan symbol, asOf, score, coverage, confidence, component scores, risk flags, methodologyVersion, dan calculatedAt.
- Buat unique key berdasarkan symbol + asOf + methodologyVersion.
- Hindari kalkulasi berulang jika data EOD belum berubah.
- Pastikan cache dapat di-invalidate jika data sumber diperbarui.
- Jangan menyimpan data broker/foreign yang tidak dimiliki sumber resmi.

TAHAP 8 — TESTING
Buat unit tests untuk:
1. Akumulasi konsisten dengan volume meningkat.
2. Harga naik tetapi volume menurun.
3. Harga turun dengan volume tinggi.
4. Broker concentration tinggi.
5. Foreign net buy konsisten.
6. Free float rendah.
7. Likuiditas sangat rendah.
8. Data broker tidak tersedia.
9. Data foreign tidak tersedia.
10. Data OHLCV tidak lengkap.
11. Sinyal satu hari tanpa follow-through.
12. Coverage di bawah 50%.
13. Coverage 50–69%.
14. Coverage di atas 70%.
15. Tidak ada look-ahead bias.
16. Corporate action dan outlier.

Gunakan fixture data sintetis yang jelas diberi label TEST. Jangan menggunakan data sintetis sebagai data produksi.

TAHAP 9 — SCREENING DAN BACKTEST
- Buat evaluasi historis untuk melihat apakah AQS tinggi diikuti performa harga yang lebih baik pada 5, 10, dan 20 hari berikutnya.
- Pisahkan periode training/evaluasi jika ada parameter yang dikalibrasi.
- Sertakan transaction cost dan slippage bila menghitung strategi trading.
- Hindari survivorship bias dan look-ahead bias.
- Tampilkan win rate, average return, median return, maximum drawdown, dan jumlah sampel.
- Jangan mengklaim AQS prediktif sebelum hasil backtest memadai.
- Jangan mengubah bobot secara otomatis tanpa evaluasi dan persetujuan.

TAHAP 10 — DOKUMENTASI
Buat dokumentasi:
- Formula setiap komponen.
- Sumber data dan keterbatasannya.
- Bobot dan alasan pemilihan.
- Cara menangani missing data.
- Arti skor, coverage, confidence.
- Contoh perhitungan.
- Cara menjalankan backtest.
- Cara menambah methodology version berikutnya.

DELIVERABLE
1. Audit codebase dan implementation plan.
2. Implementasi backend dan kalkulasi AQS.
3. Database migration jika diperlukan.
4. API response.
5. UI detail saham dan screening.
6. Unit tests dan integration tests.
7. Dokumentasi metodologi.
8. Ringkasan file yang diubah.
9. Perintah menjalankan migration, test, dan build.
10. Daftar keterbatasan data yang masih harus dilengkapi.

CARA BEKERJA
- Mulai dengan audit repository.
- Jangan berhenti pada mockup atau pseudo-code.
- Implementasikan secara bertahap dan production-ready.
- Gunakan data provider yang benar-benar tersedia.
- Jika suatu data tidak tersedia, implementasikan graceful degradation.
- Jangan mengubah fitur lain yang tidak terkait.
- Jalankan lint, typecheck, test, dan build.
- Perbaiki error yang timbul.
- Laporkan apa yang benar-benar selesai dan apa yang belum bisa dilakukan.

Prioritas utama: akurasi perhitungan, transparansi, kualitas data, dan kemudahan dipahami investor pemula.