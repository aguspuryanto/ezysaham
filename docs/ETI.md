## EzySaham Trading Intelligence

Ya, saya tahu **EzySaham**: [https://ezysaham.vercel.app/](https://ezysaham.vercel.app/?utm_source=chatgpt.com). Saya juga memahami arah pengembangannya: bukan sekadar menampilkan indikator teknikal, tetapi menjadi alat bantu investor untuk mengambil keputusan berdasarkan data, momentum, risiko, dan perlindungan modal.

Saya ingin mengusulkan sesuatu yang sedikit berbeda: **EzySaham perlu dikembangkan menjadi Trading Decision & Capital Protection System.**

Tujuan utamanya bukan mencari saham yang pasti naik. Itu tidak realistis, apalagi ketika IHSG menghadapi ketidakpastian, perubahan sentimen asing, isu MSCI, dan potensi volatilitas ekstrem.

Tujuan kita adalah:

1. Menemukan saham yang mempunyai probabilitas kenaikan lebih baik daripada risikonya.
2. Menghindari saham yang berpotensi ARB atau mengalami distribusi.
3. Menentukan kapan harus BUY, HOLD, TAKE PROFIT, atau NO TRADE.
4. Mengamankan keuntungan yang sudah diperoleh.
5. Menghasilkan target keuntungan Rp100.000 per trade, tanpa memaksakan transaksi setiap hari.

**Prinsip utama saya: lebih baik kehilangan peluang daripada kehilangan modal.**

## **1. Kondisi pasar: strategi harus berubah**

Ada alasan kuat mengapa EzySaham perlu mempunyai indikator khusus untuk kondisi pasar sekarang.

Berdasarkan pengumuman resmi MSCI 15 Oktober 2026, MSCI mengusulkan perubahan klasifikasi Indonesia dari Emerging Market menjadi Standalone Market. Keputusan final dijadwalkan paling lambat 30 Juni 2027. MSCI juga mempertahankan pembekuan sejumlah perubahan indeks terkait saham Indonesia.&#x20;

[image](https://www.google.com/s2/favicons?domain=https://ir.msci.com\&sz=32)

MSCI Inc.+1



Di sisi lain, OJK menyampaikan pada 3 Desember 2026 bahwa reformasi transparansi dan tata kelola pasar sedang dipercepat.&#x20;

[image](https://www.google.com/s2/favicons?domain=https://bakom.go.id\&sz=32)

Badan Komunikasi Pemerintah RI



Artinya, kita perlu memperhitungkan risiko yang tidak selalu terlihat dari candlestick atau indikator RSI.

Saya menyarankan tiga perubahan:

- Jangan hanya menganalisis saham, analisis juga kondisi pasar.
- Jangan hanya mencari momentum naik, deteksi juga distribusi dan potensi pembalikan.
- Jangan selalu mencari kesempatan beli. Sistem harus berani mengatakan NO TRADE.

## **2. Rancangan utama: EzySaham Trading Intelligence**

Saya mengusulkan enam mesin analisis yang saling terhubung.

# **EzySaham Intelligence**

Trading Decision & Capital Protection System

**1. Market Regime Detector**

IHSG · LQ45 · Market Breadth · Foreign Flow · Volatility

**2. Momentum Scanner**

Breakout · Volume · Relative Strength

**3. Risk Detector**

Distribution · Reversal · ARB Risk

**4. Entry Optimizer**

Entry · Stop Loss · Take Profit

**5. Position Sizing**

Risk Budget · Lot · R:R

**6. Trade Decision Engine**

# **BUY / WAIT / HOLD / SELL**

Termasuk NO TRADE dan EXIT WARNING

### **A. Market Regime Detector**

Ini harus menjadi indikator pertama sebelum memilih saham.

| Kondisi                        | Keputusan sistem |
| ------------------------------ | ---------------- |
| IHSG bullish, breadth positif  | Normal trading   |
| IHSG sideways                  | Selektif         |
| IHSG bearish                   | Kurangi posisi   |
| IHSG bearish + foreign outflow | Defensive mode   |
| IHSG panic / trading halt      | NO TRADE         |

Indikator yang perlu dihitung:

- IHSG di atas/bawah EMA20 dan EMA50.
- Persentase saham naik dibanding turun.
- Advance/Decline Ratio.
- Nilai transaksi dan volume pasar.
- Foreign net buy/sell.
- Volatilitas IHSG (ATR atau realized volatility).
- Pergerakan sektor.

Saya ingin EzySaham menghasilkan status:

**MARKET RISK LEVEL**

HIGH RISK

Ilustrasi tampilan, bukan pembacaan kondisi IHSG real-time.

Ketika risiko tinggi, sistem otomatis mengurangi jumlah kandidat BUY dan menurunkan batas risiko portofolio.

### **B. Momentum Scanner**

Ini adalah mesin untuk menemukan peluang profit.

Saya menyarankan kombinasi indikator berikut:

| Indikator | Parameter awal    | Fungsi                                    |
| --------- | ----------------- | ----------------------------------------- |
| EMA       | 8 / 18 / 50 / 200 | Arah tren                                 |
| RSI       | 50–70             | Momentum                                  |
| MACD      | 12 / 26 / 9       | Konfirmasi momentum                       |
| ADX       | >20               | Kekuatan tren                             |
| RVOL      | ≥1,5              | Volume tidak biasa                        |
| ATR       | 14                | Mengukur volatilitas                      |
| VWAP      | Intraday          | Posisi harga terhadap rata-rata transaksi |
| OBV       | Tren naik         | Konfirmasi akumulasi                      |

Jangan menggunakan RSI sebagai sinyal beli tunggal. RSI 70 bisa menunjukkan momentum kuat, tetapi juga bisa berarti harga sudah terlalu jauh dari area entry yang sehat.

### **C. Distribution & Reversal Detector**

Menurut saya, ini justru salah satu fitur terpenting EzySaham.

Tujuannya mendeteksi saham yang berpotensi turun sebelum kerugian membesar.

| Sinyal peringatan   | Kondisi                                |
| ------------------- | -------------------------------------- |
| Volume Distribution | Volume tinggi, harga melemah           |
| Failed Breakout     | Menembus resistance lalu kembali turun |
| EMA Breakdown       | Harga menembus EMA8 dan EMA18          |
| RSI Divergence      | Harga naik, RSI justru melemah         |
| OBV Weakness        | Harga naik tetapi OBV turun            |
| Selling Pressure    | Tekanan jual meningkat                 |
| Gap Down Risk       | Penutupan lemah dekat low harian       |

Output yang saya inginkan:

-

  LOW RISK

  &#x20;Belum ada indikasi distribusi signifikan.


-

  WARNING

  &#x20;Momentum melemah.


-

  EXIT ALERT

  &#x20;Beberapa indikator distribusi terkonfirmasi.



**Catatan penting:** indikator ini bukan prediksi pasti ARB. ARB bisa terjadi karena berita, likuiditas menghilang, atau tekanan jual mendadak. Sistem harus membedakan antara peringatan teknikal dan prediksi probabilitas yang benar-benar sudah diuji.

## **3. Strategi trading yang saya rekomendasikan**

Saya tidak menyarankan mengejar saham yang sudah naik tinggi. Kita perlu mencari saham yang mempunyai peluang melanjutkan kenaikan pada hari berikutnya.

Nama strategi:

Strategi utama

# **Next Day Momentum + Pullback**

EOD screening → konfirmasi → entry berikutnya → trailing profit

Cocok untuk holding 1–5 hari dengan evaluasi harian.

[LLOYDSME – Breakout Retest with 21 EMA Confluence for NSE:LLOYDSME by PhaniBhargav — TradingView India](https://images.openai.com/static-rsc-4/UNJJ_bGE7hYkDJPRlrPcQlb2BeeMHNiUrpyVMmTuYPiV2Prdcn-oCNovgy_iwS5I0tmIVGfZDdRaMsZqBx8h0IPusd8m5A13P3VzG6V9xk0JQzVcnC8dPY_ILi663w68PaK0e8qESP-IIQNbQckaEyQpY5dnqLL7ftUKW0FHYJg?purpose=inline)

[in.tradingview.com](https://in.tradingview.com/chart/LLOYDSME/6NoaFHIj-LLOYDSME-Breakout-Retest-with-21-EMA-Confluence/?utm_source=chatgpt.com)

### **Tahap 1 — Screening setelah market tutup**

Cari saham yang memenuhi kriteria:

1. Harga di atas EMA8 dan EMA18.
2. EMA8 di atas EMA18.
3. RSI antara 50–68.
4. Relative Volume minimal 1,5.
5. Close berada di bagian atas rentang candle harian.
6. Nilai transaksi cukup likuid.
7. Tidak sedang mengalami distribusi.
8. Tidak ada risiko suspensi atau berita material negatif yang belum diperhitungkan.

Saya juga ingin menambahkan syarat Relative Strength: saham harus lebih kuat daripada IHSG dan sektornya.

### **Tahap 2 — Entry keesokan harinya**

Jangan otomatis membeli hanya karena hasil screening bagus.

Tentukan tiga skenario:

| Kondisi pembukaan                | Keputusan             |
| -------------------------------- | --------------------- |
| Gap up terlalu tinggi            | WAIT, jangan mengejar |
| Open dekat support, lalu rebound | Entry kandidat        |
| Open di bawah support            | BATALKAN entry        |

Entry terbaik adalah saat harga menunjukkan bahwa buyer masih menguasai pasar, bukan sekadar karena harga terlihat murah.

### **Tahap 3 — Exit dan pengamanan profit**

Contoh aturan awal:

| Parameter            | Aturan                 |
| -------------------- | ---------------------- |
| Target awal          | +3% sampai +5%         |
| Target lanjutan      | +6% sampai +10%        |
| Stop loss teknikal   | Sekitar -2% sampai -3% |
| Risk/reward minimum  | 1:2                    |
| Holding              | 1–5 hari               |
| Maksimum posisi baru | 2–3 saham              |

Angka ini adalah parameter pengujian, bukan angka yang wajib diterapkan ke semua saham. Stop loss harus menyesuaikan struktur harga dan ATR.

Jika sudah profit, gunakan trailing stop. Jangan mengubah posisi yang sudah profit menjadi rugi hanya karena berharap harga naik lebih tinggi.

## **4. Target profit Rp100.000 per trade**

Saya ingin kita realistis dalam menentukan target ini.

Berdasarkan profil modal saham terakhir yang pernah Anda sampaikan, modal berada di bawah Rp10 juta.&#x20;

Jika modal Rp10 juta:

Modal

# **Rp10 jt**

Target profit

# **Rp100 rb**

# **1% per trade**

Belum memperhitungkan biaya transaksi dan pajak yang berlaku.

Contoh simulasi:

| Modal transaksi | Kenaikan harga | Profit kotor |
| --------------- | -------------- | ------------ |
| Rp2 juta        | 2%             | Rp40.000     |
| Rp3 juta        | 3%             | Rp90.000     |
| Rp5 juta        | 2%             | Rp100.000    |
| Rp10 juta       | 1%             | Rp100.000    |

Jadi, jangan memaksakan Rp100 ribu dari transaksi dengan modal terlalu kecil.

**Aturan pengelolaan risiko yang saya rekomendasikan:**

- Risiko per transaksi: 0,5% dari total modal.
- Batas kerugian harian: 1% modal.
- Maksimal dua kali transaksi rugi dalam satu hari.
- Setelah mencapai batas kerugian, berhenti trading.
- Tidak averaging down pada posisi yang sudah melanggar batas risiko.

Contoh: modal Rp10 juta, risiko per trade Rp50 ribu. Jika target keuntungan Rp100 ribu, kita membutuhkan hasil bersih sekitar 2R. Posisi dan jarak stop loss harus dihitung terlebih dahulu.

Perlu diingat, target profit Rp100 ribu bukan kewajiban harian. Ada hari ketika keputusan paling menguntungkan adalah tidak bertransaksi.

## **5. Fitur baru yang harus ada di EzySaham**

Saya ingin mengusulkan satu dashboard khusus yang menjadi pusat keputusan trading.

**EZYS AHAM — TRADING CENTER**

Concept UI

# **Trading Intelligence**

Market Regime

# **CAUTIOUS**

Market Risk

# **HIGH**

Trading Capital

# **Rp10 jt**

Daily Profit Goal

# **Rp100 rb**

**Today's Trading Decision**

BUY CANDIDATE

**2 saham**

WAIT

**5 saham**

AVOID

**8 saham**

**Candidate Scanner**

**BBCA**

Momentum

82/100

**BMRI**

Pullback

76/100

**BULL**

Distribution warning

42/100

Seluruh saham dan skor di atas merupakan contoh tampilan, bukan hasil screening real-time.

### **Komponen skor saham**

Saya menyarankan EzySaham menggunakan Composite Trading Score 100 poin:

| Komponen                 | Bobot   |
| ------------------------ | ------- |
| Market & Sector Strength | 15      |
| Trend Strength           | 15      |
| Momentum                 | 20      |
| Volume & Accumulation    | 15      |
| Price Action             | 15      |
| Liquidity                | 10      |
| Risk & Distribution      | 10      |
| **Total**                | **100** |

Keputusan:

| Skor   | Status           |
| ------ | ---------------- |
| 85–100 | Strong Candidate |
| 75–84  | BUY Candidate    |
| 60–74  | WAIT             |
| 40–59  | AVOID            |
| 0–39   | HIGH RISK        |

Ada satu aturan yang sangat penting: skor tinggi tidak otomatis berarti BUY. Jika Market Regime sedang PANIC atau Risk Detector mendeteksi distribusi berat, keputusan BUY harus diblokir.

### **6. Fitur khusus: ARB Early Warning**

Saya akan menjadikan ini prioritas tinggi karena pengalaman Anda menghadapi penurunan saham seperti BULL dan saham-saham lain.

Indikator yang perlu dikombinasikan:

- Harga mendekati batas bawah ARB.
- Tekanan jual meningkat dibanding volume beli.
- Harga close mendekati low harian.
- Breakdown support dengan volume besar.
- Foreign/institutional flow jika data tersedia dan valid.
- Penurunan bid depth dan ketidakseimbangan order book.
- ATR meningkat drastis.
- Gap down dan kegagalan rebound.

Output sistem:

**ARB EARLY WARNING**

HIGH ALERT

# **EXIT RISK**

Contoh simulasi sinyal

- Support breakdown: terdeteksi
- Volume jual: meningkat
- RSI: melemah
- Bid pressure: tidak seimbang
- Price momentum: negatif\
  **Rekomendasi sistem:** Hindari penambahan posisi. Evaluasi exit sesuai rencana risiko.

Catatan teknis: jika EzySaham hanya menerima data OHLCV EOD atau data tertunda 5–15 menit, jangan mengklaim mampu mendeteksi antrean ARB secara real-time. Untuk itu diperlukan feed intraday dan order book yang benar-benar tersedia.

## **7. Roadmap implementasi di website Anda**

Saya tidak menyarankan membangun semuanya sekaligus. Kita kerjakan bertahap agar segera bisa digunakan.

| Prioritas | Fitur                  | Hasil                                 |
| --------- | ---------------------- | ------------------------------------- |
| P0        | Market Regime Detector | Mengetahui kapan aman trading         |
| P0        | Trading Score Engine   | Ranking kandidat saham                |
| P0        | Entry & Exit Planner   | Harga entry, TP, SL                   |
| P0        | Risk Management        | Menghitung lot dan risiko             |
| P1        | Distribution Detector  | Peringatan potensi penurunan          |
| P1        | ARB Early Warning      | Deteksi tekanan jual ekstrem          |
| P1        | Next Day Scanner       | Screening untuk perdagangan besok     |
| P2        | Trade Journal          | Evaluasi hasil transaksi              |
| P2        | Strategy Backtester    | Menguji strategi dengan data historis |
| P2        | AI Trading Assistant   | Menjelaskan alasan setiap keputusan   |

Saya sudah melihat halaman utama EzySaham. Website saat ini mencantumkan sumber data Pasardana dan Yahoo Finance dengan pembaruan berkala 5–15 menit. Ini bisa menjadi dasar pengembangan, tetapi perlu validasi kelengkapan data dan lisensi sebelum membangun fitur yang membutuhkan data intraday atau order book.&#x20;

[image](https://www.google.com/s2/favicons?domain=https://ezysaham.vercel.app\&sz=32)

Screener & Portofolio Saham Indonesia



**Satu hal yang tidak boleh dilewatkan: Backtesting.**

Sebelum indikator dipakai dengan uang sungguhan, kita wajib menguji:

- Minimal 1–2 tahun data historis jika tersedia.
- Periode bullish, bearish, dan sideways.
- Win rate.
- Average profit dan average loss.
- Profit factor.
- Maximum drawdown.
- Hasil bersih setelah biaya transaksi.
- Performa ketika terjadi gap down dan ARB.

Jangan memilih strategi hanya karena win rate tinggi. Strategi dengan win rate 45% masih bisa menghasilkan profit jika average win jauh lebih besar daripada average loss.

## **8. Saya ingin memastikan tiga keputusan sebelum kita membuat spesifikasi final**

Ada satu hal yang perlu saya tekankan: kita sedang membangun sistem yang membantu Anda menghasilkan uang, bukan sekadar menambahkan banyak indikator ke EzySaham.

**1. Berapa modal trading aktif yang akan digunakan?**

Di bawah Rp5 juta

Rp5–10 juta

Rp10–20 juta

Rp20–50 juta

Di atas Rp50 juta

**2. Strategi trading yang ingin digunakan?**

Day Trade (beli dan jual hari yang sama)

Swing Trade (1–15 hari)

Hybrid: Day Trade + Swing

**3. Ketersediaan data yang ingin digunakan?**

EOD saja

EOD + Intraday

EOD + Intraday + Order Book

**4. Tingkat risiko yang bersedia diterima?**

Conservative

Moderate

Aggressive

Kirim keputusan dan buat spesifikasi final

**Pendapat saya:** kita harus menjadikan EzySaham sebagai sistem yang lebih mengutamakan *capital protection daripada frekuensi transaksi*.

Saya ingin hasil akhirnya sederhana: setiap hari EzySaham bisa menjawab tiga pertanyaan.

1. Saham apa yang layak dibeli?
2. Berapa harga beli, target profit, dan batas kerugiannya?
3. Jika kondisi pasar memburuk, kapan saya harus keluar?

Kalau sistem mengatakan tidak ada peluang bagus hari ini, kita tidak trading. Itu juga sebuah keputusan investasi yang benar.