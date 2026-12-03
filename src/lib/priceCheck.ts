import type { Stock } from "./types";
import type { fairValues } from "./valuation";

type FairValues = ReturnType<typeof fairValues>;
import { formatPercent, formatPrice } from "./format";

/**
 * "Murah atau Mahal?" — SATU sumber status valuasi untuk seluruh halaman detail saham
 * (pilar kesimpulan, kartu di samping chart, garis di chart).
 *
 * Nilai wajar tengah = median Graham Number, PER sektor, PBV sektor (lib/valuation.ts).
 * Murah  : harga ≤ 90% nilai wajar tengah
 * Wajar  : 90% – 110%
 * Mahal  : > 110%
 * Ambang ±10% sama dengan entrySignal (MOS_ACCUMULATE). Rentang antar metode ditampilkan
 * apa adanya agar tidak ada kesan presisi palsu.
 */

export const CHEAP_RATIO = 0.9;
export const EXPENSIVE_RATIO = 1.1;
/** Rentang tampilan bar: 60%–140% dari nilai wajar tengah */
export const BAR_MIN = 0.6;
export const BAR_MAX = 1.4;

export type PriceStatus = "murah" | "wajar" | "mahal" | "unavailable";

export interface PriceCheck {
  status: PriceStatus;
  label: string;
  tone: "good" | "warn" | "bad" | "neutral";
  price: number;
  /** Nilai wajar tengah (median metode) */
  fair: number | null;
  /** Rentang perkiraan antar metode */
  low: number | null;
  high: number | null;
  cheapBelow: number | null;
  expensiveAbove: number | null;
  /** Selisih harga terhadap nilai wajar tengah (%); positif = di atas */
  diffPct: number | null;
  /** Kalimat jawaban utama */
  sentence: string;
  /** Catatan kehati-hatian (bahasa sederhana) */
  notes: string[];
  methods: { method: string; detail: string; value: number }[];
}

const LABEL: Record<PriceStatus, { label: string; tone: PriceCheck["tone"] }> = {
  murah: { label: "Murah", tone: "good" },
  wajar: { label: "Wajar", tone: "warn" },
  mahal: { label: "Mahal", tone: "bad" },
  unavailable: { label: "Belum dapat dinilai", tone: "neutral" },
};

export function priceCheck(stock: Pick<Stock, "price" | "roe" | "sector" | "subSector" | "industry" | "peRatio">, valuation: FairValues): PriceCheck {
  const price = stock.price;
  const fair = valuation.median;
  const methods = valuation.list.map((m) => ({ method: m.method, detail: m.detail, value: m.value }));

  if (!fair || fair <= 0 || !price || price <= 0) {
    const loss = stock.peRatio != null && stock.peRatio <= 0;
    return {
      status: "unavailable",
      ...LABEL.unavailable,
      price,
      fair: null,
      low: null,
      high: null,
      cheapBelow: null,
      expensiveAbove: null,
      diffPct: null,
      sentence: loss
        ? "Perusahaan sedang rugi, jadi nilai wajarnya tidak bisa dihitung dengan metode berbasis laba."
        : "Nilai wajar tidak bisa dihitung karena data laba atau ekuitas tidak memadai.",
      notes: ["Tanpa nilai wajar, sulit menilai apakah harga sekarang murah atau mahal — risikonya lebih spekulatif."],
      methods,
    };
  }

  const values = methods.map((m) => m.value);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const ratio = price / fair;
  const status: PriceStatus = ratio <= CHEAP_RATIO ? "murah" : ratio > EXPENSIVE_RATIO ? "mahal" : "wajar";
  const diffPct = (ratio - 1) * 100;
  const range = values.length > 1 ? ` (perkiraan antar metode ${formatPrice(low)} – ${formatPrice(high)})` : "";

  const sentence =
    status === "murah"
      ? `Harga ${formatPrice(price)} sekitar ${formatPercent(-diffPct, 0, false)} di bawah nilai wajar ${formatPrice(fair)}${range}.`
      : status === "mahal"
        ? `Harga ${formatPrice(price)} sekitar ${formatPercent(diffPct, 0, false)} di atas nilai wajar ${formatPrice(fair)}${range}.`
        : `Harga ${formatPrice(price)} dekat dengan nilai wajar ${formatPrice(fair)}${range}.`;

  const notes: string[] = [];
  if (values.length > 1 && high / low >= 1.5)
    notes.push("Hasil tiap metode berbeda jauh — anggap nilai wajar sebagai perkiraan kasar, bukan angka pasti.");
  if (status === "mahal" && stock.roe != null && stock.roe >= 20)
    notes.push("Perusahaan dengan ROE tinggi biasanya memang dihargai lebih mahal; metode Graham cenderung menilainya terlalu rendah.");
  if (status === "murah") notes.push("Murah belum tentu bagus — pastikan laba tidak sedang turun (cek Kualitas bisnis).");
  if (values.length === 1) notes.push("Hanya satu metode yang bisa dihitung, jadi perkiraannya kurang kuat.");

  return {
    status,
    ...LABEL[status],
    price,
    fair,
    low,
    high,
    cheapBelow: fair * CHEAP_RATIO,
    expensiveAbove: fair * EXPENSIVE_RATIO,
    diffPct,
    sentence,
    notes: notes.slice(0, 2),
    methods,
  };
}

/** Posisi (0–100%) sebuah harga pada bar 60%–140% nilai wajar. */
export function barPosition(price: number, fair: number): number {
  const r = price / fair;
  return Math.min(Math.max(((r - BAR_MIN) / (BAR_MAX - BAR_MIN)) * 100, 2), 98);
}
