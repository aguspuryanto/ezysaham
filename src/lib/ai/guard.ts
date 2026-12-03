/**
 * Pagar bahasa untuk output AI: kalimat yang berbau ajakan/rekomendasi transaksi ditolak.
 * Dipakai Bedah Data AI & Tanya AI.
 */
export const FORBIDDEN_ADVICE =
  /rekomendasi(nya)?\s+(beli|jual|buy|sell)|layak\s+(di)?beli|segera\s+(beli|jual|masuk|keluar)|(beli|jual|borong|serok)\s+(sekarang|saja)|target\s+harga|strong\s+buy|\bbuy\b|\bsell\b|wajib\s+(beli|punya|dikoleksi)|cuan\s+pasti|pasti\s+(naik|untung)/i;

export const hasAdviceLanguage = (text: string) => FORBIDDEN_ADVICE.test(text);
