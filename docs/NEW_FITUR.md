Berikut kumpulan **prompt siap pakai** untuk mengimplementasikan improvement EzySaham bagi investor pemula. Prompt ini bisa digunakan ke AI coding assistant (Cursor, Claude Code, v0, ChatGPT, dll.) atau sebagai spesifikasi tugas untuk developer/desainer.

---

## 🧭 Prompt Master (Konteks Proyek)

Gunakan prompt ini sebagai konteks awal sebelum prompt fitur:

```text
Kamu adalah senior full-stack developer dan product designer yang membantu mengembangkan EzySaham (https://ezysaham.vercel.app/), sebuah platform stock screener dan analisis saham Indonesia.

Konteks produk:
- Target market utama: investor pemula di Indonesia.
- Fitur saat ini: market summary, screener (Top Momentum, Top Akumulasi, Fundamental, Dividen), halaman detail saham dengan verdict otomatis, skor fundamental/teknikal/valuasi/risiko, chart, skenario harga, dan rencana cicil.
- Tech stack diasumsikan: Next.js + React + TypeScript + Tailwind CSS, deploy di Vercel. Jika ada asumsi lain, tuliskan di awal.
- Prinsip desain: sederhana, edukatif, tidak menakutkan, mobile-first, aksesibel, dan tidak memberikan rekomendasi investasi mutlak.
- Semua fitur baru wajib menyertakan disclaimer: "Bukan rekomendasi investasi. Lakukan riset mandiri atau konsultasi dengan penasihat keuangan."

Tugas:
Implementasikan fitur berikut secara bertahap. Untuk setiap fitur, berikan:
1. Tujuan fitur dan masalah pemula yang diselesaikan.
2. User flow singkat.
3. Perubahan UI/komponen.
4. Struktur data/API yang dibutuhkan.
5. Acceptance criteria yang terukur.
6. Rencana implementasi minimal (file/folder yang disentuh).
7. Risiko dan mitigasi.

Jangan mengubah fitur inti screener yang sudah ada tanpa alasan kuat. Utamakan perubahan yang kompatibel dan bisa di-rollback.
```

---

## 1. 🎓 Prompt: Modul Edukasi Terintegrasi

```text
Implementasikan modul edukasi terintegrasi untuk investor pemula di EzySaham.

Tujuan:
- Membantu pemula memahami istilah dan verdict yang ditampilkan platform.
- Mengurangi kebingungan saat melihat PBV, RSI, market breadth, momentum, akumulasi, dan skor analisis.

Fitur yang diminta:
1. Glosarium interaktif:
   - Tooltip/inline glossary pada istilah teknis di halaman detail saham dan screener.
   - Halaman /glosarium dengan pencarian, kategori (Fundamental, Teknikal, Valuasi, Risiko), dan penjelasan bahasa awam.
   - Setiap istilah memiliki: nama, definisi singkat, contoh sederhana, dan "cara membaca angka ini".
2. Panduan interpretasi verdict:
   - Komponen "Apa arti skor ini?" di halaman detail saham.
   - Penjelasan bahwa verdict adalah bahan pertimbangan, bukan rekomendasi beli/jual.
   - Contoh skenario: "Skor fundamental tinggi tetapi valuasi premium — apa artinya bagi pemula?"
3. Kursus mini / artikel dasar:
   - Halaman /belajar dengan daftar artikel: "Apa itu saham?", "Cara membaca laporan keuangan sederhana", "Fundamental vs teknikal", "Mengelola risiko".
   - Progress belajar sederhana (belum dibaca/sudah dibaca) disimpan di localStorage.
4. Integrasi kontekstual:
   - Di halaman detail saham, tampilkan card "Pelajari konsep di halaman ini" yang menautkan ke glosarium/artikel relevan.

Batasan:
- Konten edukasi harus singkat, bahasa Indonesia ramah pemula, tanpa jargon berlebihan.
- Jangan menampilkan klaim imbal hasil pasti.
- Mobile-first dan mudah dipindai.

Acceptance criteria:
- Semua istilah teknis utama memiliki tooltip atau tautan glosarium.
- Halaman /glosarium dan /belajar dapat diakses dari navigasi utama.
- Ada disclaimer edukasi di setiap halaman.
- Tidak ada istilah tanpa penjelasan pada halaman detail saham.
```

---

## 2. 📝 Prompt: Simulasi Trading / Paper Trading

```text
Tambahkan fitur paper trading (portofolio virtual) untuk investor pemula di EzySaham.

Tujuan:
- Memberi ruang latihan tanpa risiko uang sungguhan.
- Membantu pemula menguji sinyal screener sebelum dipakai di portofolio nyata.

Fitur yang diminta:
1. Portofolio virtual:
   - Buat portofolio default "Portofolio Latihan" dengan saldo awal virtual (misalnya Rp10.000.000, dapat dikonfigurasi).
   - Beli/jual saham virtual menggunakan harga terakhir yang tersedia di platform.
   - Hitung posisi, average price, unrealized/realized P/L, dan alokasi portofolio.
2. Riwayat transaksi:
   - Daftar transaksi virtual dengan tanggal, aksi, jumlah lot, harga, dan catatan opsional.
   - Filter berdasarkan saham dan periode.
3. Dasbor performa:
   - Ringkasan nilai portofolio, return, dan perbandingan sederhana dengan IHSG.
   - Grafik nilai portofolio dari waktu ke waktu.
4. Integrasi dengan screener:
   - Tombol "Simulasikan Beli" pada halaman detail saham dan hasil screener.
   - Modal konfirmasi yang menjelaskan bahwa ini transaksi virtual.
5. Edukasi risiko:
   - Setelah transaksi virtual, tampilkan tips singkat tentang diversifikasi, position sizing, dan stop loss.

Batasan:
- Jangan menggunakan uang nyata atau integrasi broker.
- Beri label jelas "SIMULASI" di seluruh UI.
- Data disimpan di database pengguna; jika belum ada autentikasi, gunakan localStorage dengan peringatan bahwa data hanya tersimpan di perangkat.

Acceptance criteria:
- Pengguna dapat membuat portofolio virtual, membeli, dan menjual saham.
- Nilai portofolio dan P/L terhitung benar.
- Riwayat transaksi tersimpan dan dapat dilihat.
- Ada disclaimer bahwa simulasi bukan jaminan performa nyata.
```

---

## 3. 👤 Prompt: Kuesioner Profil Risiko & Personalisasi

```text
Implementasikan kuesioner profil risiko dan personalisasi untuk investor pemula di EzySaham.

Tujuan:
- Menyesuaikan saham yang ditampilkan dengan toleransi risiko pengguna.
- Mengurangi risiko pemula membeli saham yang tidak sesuai profilnya.

Fitur yang diminta:
1. Onboarding kuesioner:
   - 5–8 pertanyaan sederhana tentang tujuan investasi, horizon waktu, toleransi kerugian, pengalaman, dan kondisi keuangan.
   - Hasil: profil Konservatif, Moderat, atau Agresif.
   - Penjelasan hasil dalam bahasa awam dan dapat diubah kapan saja.
2. Personalisasi screener:
   - Filter default berdasarkan profil:
     - Konservatif: prioritaskan saham likuid, fundamental kuat, volatilitas rendah.
     - Moderat: campuran saham blue chip dan saham pertumbuhan dengan risiko terukur.
     - Agresif: boleh menampilkan momentum dan saham dengan risiko lebih tinggi.
   - Label "Cocok untuk profil Anda" atau "Di luar profil risiko Anda" pada kartu saham.
3. Peringatan risiko:
   - Jika pengguna membuka saham di luar profil, tampilkan banner peringatan yang edukatif, bukan memblokir.
4. Watchlist personal:
   - Simpan saham ke watchlist dengan catatan alasan ketertarikan.
   - Tampilkan watchlist di dasbor.

Batasan:
- Jangan mengklaim profil risiko sebagai saran investasi.
- Jangan menyembunyikan saham sepenuhnya; beri transparansi dan opsi "tetap lihat".
- Sediakan opsi "Lewati untuk sekarang" saat onboarding.

Acceptance criteria:
- Pengguna dapat mengisi kuesioner dan mendapatkan profil.
- Screener menampilkan default yang berbeda sesuai profil.
- Ada label kesesuaian profil pada saham.
- Profil dan watchlist dapat diubah/dihapus.
```

---

## 4. 🔔 Prompt: Notifikasi & Alarm Sederhana

```text
Tambahkan fitur notifikasi dan alarm sederhana untuk investor pemula di EzySaham.

Tujuan:
- Membantu pemula memantau saham tanpa harus terus-menerus membuka aplikasi.
- Mengingatkan pada level harga atau perubahan verdict yang relevan.

Fitur yang diminta:
1. Alarm harga:
   - Pengguna dapat menetapkan alarm "beri tahu saya jika harga menyentuh X" pada halaman detail saham.
   - Dukung alarm di atas dan di bawah harga.
   - Tampilkan daftar alarm aktif dan riwayat alarm.
2. Notifikasi perubahan verdict:
   - Jika skor fundamental/teknikal/valuasi/risiko berubah signifikan, buat notifikasi.
   - Jelaskan perubahan dalam bahasa awam: "Skor valuasi turun karena harga naik 12% dalam sepekan."
3. Ringkasan harian:
   - Opsi menerima ringkasan harian via email (atau WhatsApp jika memungkinkan) berisi kondisi pasar, saham yang masuk screener sesuai profil, dan alarm yang terpicu.
4. Preferensi notifikasi:
   - Halaman pengaturan: pilih jenis notifikasi, saluran (in-app/email), dan frekuensi.
5. In-app notification center:
   - Ikon lonceng dengan badge, daftar notifikasi, dan status sudah dibaca.

Batasan:
- Jangan mengirim notifikasi berlebihan; gunakan rate limit.
- Notifikasi bukan ajakan bertransaksi.
- Jika email belum tersedia, implementasikan in-app notification terlebih dahulu.

Acceptance criteria:
- Pengguna dapat membuat, melihat, dan menghapus alarm harga.
- Notifikasi muncul di in-app center saat kondisi terpenuhi.
- Preferensi notifikasi tersimpan.
- Ada disclaimer pada setiap notifikasi.
```

---

## 5. 📱 Prompt: Beginner Mode / Tampilan Ramah Pemula

```text
Implementasikan "Beginner Mode" pada EzySaham untuk investor pemula.

Tujuan:
- Mengurangi kepadatan informasi dan membantu pemula fokus pada insight utama.
- Menyembunyikan metrik lanjutan hingga pengguna siap.

Fitur yang diminta:
1. Toggle Beginner Mode:
   - Tombol di header/pengaturan untuk mengaktifkan mode sederhana.
   - Simpan preferensi pengguna.
2. Halaman detail saham versi sederhana:
   - Tampilkan ringkasan bahasa awam: "Tren harga sedang naik, tetapi valuasi cukup mahal. Pertimbangkan menunggu koreksi."
   - Sembunyikan MACD, rasio lanjutan, dan detail teknikal di balik tombol "Tampilkan analisis lanjutan".
   - Tampilkan label risiko yang jelas: "Risiko Tinggi", "Volatil", "Likuiditas Rendah".
3. Screener versi sederhana:
   - Tampilkan hanya 3–5 metrik utama per saham.
   - Sediakan penjelasan singkat di setiap tab: "Top Momentum = saham yang sedang naik kuat dalam jangka pendek."
4. Glosarium inline:
   - Setiap istilah yang tetap tampil memiliki tooltip penjelasan.
5. Panduan langkah demi langkah:
   - Tooltip onboarding pertama kali: "Ini skor ringkasan", "Ini area harga yang perlu diperhatikan", "Ini bukan rekomendasi beli".

Batasan:
- Beginner Mode tidak boleh menghilangkan data penting secara permanen; selalu ada opsi untuk melihat detail.
- Jangan menyederhanakan hingga menyesatkan.
- Pastikan aksesibel dan mobile-first.

Acceptance criteria:
- Toggle Beginner Mode berfungsi dan tersimpan.
- Halaman detail saham menampilkan versi sederhana secara default saat mode aktif.
- Metrik lanjutan dapat dibuka kembali.
- Ada label risiko yang mudah dipahami.
```

---

## 6. 🤝 Prompt: Fitur Komunitas / Q&A

```text
Tambahkan fitur komunitas atau tanya-jawab sederhana untuk investor pemula di EzySaham.

Tujuan:
- Memberi ruang bertanya dan belajar dari pengguna lain atau analis.
- Meningkatkan engagement dan loyalitas.

Fitur yang diminta:
1. Q&A per saham:
   - Di halaman detail saham, sediakan tab "Tanya Jawab".
   - Pengguna dapat mengirim pertanyaan dan melihat jawaban.
   - Dukung vote helpful dan tandai jawaban terbaik.
2. Forum umum:
   - Halaman /komunitas dengan kategori: Pemula, Fundamental, Teknikal, Risiko, Psikologi Investasi.
   - Postingan berisi judul, isi, tag, dan komentar.
3. Moderasi:
   - Larang spam, promosi, dan ajakan beli/jual.
   - Sediakan tombol lapor dan kebijakan komunitas.
   - Jika belum ada moderasi otomatis, gunakan antrean review manual.
4. Profil pengguna sederhana:
   - Nama tampilan, avatar, dan badge "Pemula" / "Kontributor".
5. Disclaimer:
   - Setiap halaman komunitas menampilkan: "Diskusi bukan rekomendasi investasi. Verifikasi informasi secara mandiri."

Batasan:
- Jangan menampilkan rekomendasi beli/jual spesifik tanpa disclaimer.
- Prioritaskan keamanan dan moderasi di atas pertumbuhan cepat.
- Jika komunitas belum siap, mulai dengan Q&A tertutup yang dimoderasi.

Acceptance criteria:
- Pengguna dapat membuat pertanyaan dan komentar.
- Ada mekanisme lapor dan moderasi.
- Jawaban terbaik dapat ditandai.
- Disclaimer tampil di semua halaman komunitas.
```

---

## 7. 📊 Prompt: Visualisasi Fundamental yang Mudah Dicerna

```text
Tingkatkan visualisasi data fundamental di halaman detail saham EzySaham untuk investor pemula.

Tujuan:
- Membantu pemula memahami rasio dan tren keuangan tanpa harus membaca tabel rumit.
- Menjelaskan arti angka dalam konteks.

Fitur yang diminta:
1. Grafik tren laba dan pendapatan:
   - Grafik batang/garis 5 tahun terakhir untuk pendapatan dan laba bersih.
   - Tooltip sederhana: "Laba naik 12% dari tahun lalu."
2. Perbandingan rasio dengan industri:
   - Tampilkan PBV, PER, ROE, dan DER dibandingkan median industri.
   - Label jelas: "Lebih murah dari rata-rata industri", "Setara", "Lebih mahal".
3. Penjelasan setiap rasio:
   - Tooltip/inline card: "PBV = harga saham dibanding nilai buku. Semakin rendah, relatif semakin murah, tetapi perlu dilihat kualitas bisnisnya."
4. Ringkasan fundamental bahasa awam:
   - Card "Ringkasan Fundamental" berisi 3–5 poin: profitabilitas, utang, pertumbuhan, valuasi, dan risiko.
5. Skenario visual:
   - Tampilkan area diskon/premium valuasi pada grafik harga dengan penjelasan sederhana.
   - Hindari istilah "undervalued/overvalued" tanpa penjelasan.

Batasan:
- Jangan menyederhanakan hingga menghilangkan nuansa risiko.
- Semua visual harus aksesibel (kontras cukup, label jelas).
- Sertakan disclaimer bahwa rasio bukan satu-satunya dasar keputusan.

Acceptance criteria:
- Grafik tren laba/pendapatan tampil dan dapat dibaca di mobile.
- Rasio memiliki perbandingan industri dan label interpretasi.
- Setiap rasio memiliki penjelasan singkat.
- Ada ringkasan fundamental bahasa awam.
```

---

## 💡 Cara Pakai Prompt

1. **Mulai dengan Prompt Master** untuk memberi konteks.
2. **Pilih satu prompt fitur** sesuai prioritas: edukasi → paper trading → profil risiko → beginner mode → notifikasi → visualisasi fundamental → komunitas.
3. **Minta AI menghasilkan rencana teknis dulu**, lalu implementasi per komponen.
4. **Gunakan acceptance criteria** sebagai checklist QA.
5. **Selalu review output** karena prompt tidak menjamin kepatuhan regulasi dan akurasi finansial.

Prioritas implementasi untuk pemula: **Modul Edukasi → Beginner Mode → Paper Trading → Profil Risiko → Visualisasi Fundamental → Notifikasi → Komunitas**.

---
### Pembaruan detail saham (Des 2026)
- Stock Analysis Engine: skor Fundamental, Momentum, dan Risiko yang terpisah, verdict, skenario, dan kartu "Murah atau Mahal?"
- Tanya AI: tombol melayang di kanan layar, jawaban hanya dari data EzySaham, dengan kuota harian. Bedah Data memakai versi aturan (narasi AI dimatikan).
- Anti-Dividen Trap di tab Dividen: DPR/yield, laba 3 tahun, arus kas, riwayat ex-date (Rp per lembar, reaksi harga, waktu pulih), dan Kalkulator Dividen.
- Halaman detail dirombak mengikuti docs/ANALISA_SAHAM_AI.md: 1 Profil & Katalis, 2 Fundamental, 3 Teknikal & Likuiditas, 4 Kecocokan Gaya Investasi (Scalping/Swing/Jangka Panjang), 5 Kesimpulan & Strategi.
- Profil bisnis diringkas AI dari Yahoo Finance (cache 30 hari), dengan tanda bila bisnis terkini berbeda dari klasifikasi BEI (mis. FUTR).

🤖 Generated with [Claude Code](https://claude.com/claude-code)