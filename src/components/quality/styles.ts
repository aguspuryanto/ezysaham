import type { FomoStatus, LiquidityStatus, QlsVerdict } from "@/lib/qls/types";

/*
 * Konstanta tampilan QLS. Sengaja di modul tanpa "use client" agar bisa dibaca server component
 * (ekspor dari modul client berubah menjadi referensi client, bukan objek biasa).
 */
export const VERDICT_STYLE: Record<QlsVerdict, string> = {
  "KANDIDAT ENTRY": "bg-up-soft text-up",
  PANTAU: "bg-sky-500/10 text-sky-700 dark:text-sky-300",
  TUNGGU: "bg-warn-soft text-warn",
  "TIDAK LOLOS": "bg-muted text-muted-foreground",
};

export const VERDICT_HELP: Record<QlsVerdict, string> = {
  "KANDIDAT ENTRY": "Keempat lapisan lolos dan ada setup entry lengkap. Bukan perintah beli — cek sendiri dan sesuaikan dengan profil risiko.",
  PANTAU: "Kualitas & likuiditas memadai, tetapi belum ada setup entry yang lengkap.",
  TUNGGU: "Risiko FOMO tinggi: harga sudah jauh dari EMA20. Tunggu pullback.",
  "TIDAK LOLOS": "Gagal hard gate (likuiditas/integritas, ekuitas negatif) atau QLS < 65.",
};

export const LIQ_STYLE: Record<LiquidityStatus, string> = { PASS: "text-up", REVIEW: "text-warn", REJECT: "text-down" };

export const FOMO_STYLE: Record<FomoStatus, string> = {
  "HEALTHY TREND": "text-up",
  "WAIT PULLBACK": "text-warn",
  EXTENDED: "text-warn",
  "HIGH FOMO RISK": "text-down",
  "TREND WEAKENING": "text-down",
  "DATA TIDAK LENGKAP": "text-muted-foreground",
};
