# Backup halaman detail saham — 9 Des 2026

Salinan sebelum perapian UI/UX untuk investor pemula (hapus penjelasan ganda, ringkasan cepat di atas,
judul bagian berupa pertanyaan, satu disclaimer di bawah halaman).

- `page.tsx.bak` → `src/app/(dashboard)/stock/[symbol]/page.tsx`
- `components/*.tsx.bak` → `src/components/stock/detail/*.tsx` (kecuali `BedahDataCard` → `src/components/stock/`)
- `quality/QlsPanel.tsx.bak` → `src/components/quality/QlsPanel.tsx`

Akhiran `.bak` agar tidak ikut typecheck/build. Untuk memulihkan: salin balik dan hapus akhiran `.bak`.
