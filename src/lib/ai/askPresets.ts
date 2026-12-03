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
];

export const findPreset = (id: unknown) => (typeof id === "string" ? ASK_PRESETS.find((p) => p.id === id) ?? null : null);

export const ASK_LIMITS = { starter: 5, pro: 30 } as const;
export const QUESTION_MAX = 300;
export const HISTORY_MAX = 4;
