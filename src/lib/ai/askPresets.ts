/** Pertanyaan saran Tanya AI. Jawabannya di-cache per saham per hari & tidak memotong kuota. */
export interface AskPreset {
  id: string;
  text: (symbol: string) => string;
}

export const ASK_PRESETS: AskPreset[] = [
  { id: "sehat", text: (s) => `Apakah bisnis ${s} sehat?` },
  { id: "harga", text: (s) => `Kenapa harga ${s} dinilai murah, wajar, atau mahal?` },
  { id: "risiko", text: (s) => `Apa risiko terbesar ${s} saat ini?` },
  { id: "verdict", text: (s) => `Apa arti kesimpulan EzySaham untuk ${s}?` },
  { id: "pemula", text: (s) => `Hal apa yang perlu dipelajari pemula sebelum melirik ${s}?` },
  { id: "proteksi", text: (s) => `Kenapa skor fundamental ${s} bisa berbeda dengan status risiko Proteksi Investor-nya?` },
  { id: "laba", text: (s) => `Apakah laba ${s} berkelanjutan, dan apakah ada masalah keuangan?` },
  { id: "melemah", text: (s) => `Mengapa ${s} terindikasi melemah, dan indikator apa yang paling berbahaya?` },
  { id: "pantau", text: (s) => `Apa yang perlu dipantau pada sesi berikutnya untuk ${s}?` },
  { id: "tesis", text: (s) => `Dalam kondisi apa alasan berinvestasi di ${s} tidak lagi valid?` },
];

export const findPreset = (id: unknown) => (typeof id === "string" ? ASK_PRESETS.find((p) => p.id === id) ?? null : null);

export const ASK_LIMITS = { starter: 5, pro: 30 } as const;
export const QUESTION_MAX = 300;
export const HISTORY_MAX = 4;
