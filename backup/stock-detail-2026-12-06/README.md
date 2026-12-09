# Backup halaman detail saham — 6 Des 2026

Salinan sebelum perombakan mengikuti docs/ANALISA_SAHAM_AI.md (5 bagian: Profil & Katalis, Fundamental,
Teknikal & Likuiditas, Kecocokan Gaya Investasi, Kesimpulan & Strategi). Sama dengan commit 1bafabe.

- `page.tsx.bak` → `src/app/(dashboard)/stock/[symbol]/page.tsx`
- `components/*.tsx.bak` → `src/components/stock/detail/*.tsx`

Akhiran `.bak` agar tidak ikut typecheck/build. Untuk memulihkan: salin balik dan hapus akhiran `.bak`
(atau `git checkout 1bafabe -- "src/app/(dashboard)/stock/[symbol]/page.tsx" src/components/stock/detail`).
