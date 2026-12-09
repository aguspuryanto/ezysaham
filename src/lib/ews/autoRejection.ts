/**
 * Kalkulator Auto Rejection (ARA/ARB) BEI — docs/EWS.md Tahap 8.
 *
 * Persentase TIDAK ditanam di logika: dibaca dari tabel aturan bertanggal (AUTO_REJECTION_RULES).
 * Aturan dipilih berdasarkan tanggal perdagangan. Aturan dengan verified=false ditampilkan sebagai
 * "RULE DATA UNVERIFIED" — pengguna wajib mencocokkan dengan pengumuman BEI terbaru.
 *
 * CARA MEMPERBARUI: tambahkan entri baru (jangan hapus yang lama — jadi histori perubahan aturan),
 * isi nomor keputusan/pengumuman BEI di `source`, lalu set verified=true setelah dicocokkan dengan dokumen resmi.
 */

export interface AutoRejectionTier {
  /** Harga acuan minimum (inklusif), Rp */
  min: number;
  /** Harga acuan maksimum (inklusif); null = tanpa batas atas */
  max: number | null;
  /** Batas atas (%) */
  ara: number;
  /** Batas bawah (%) */
  arb: number;
}

export interface AutoRejectionRule {
  id: string;
  name: string;
  /** Papan perdagangan yang dicakup */
  boards: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  tiers: AutoRejectionTier[];
  /** Harga terendah yang dapat ditransaksikan di papan ini */
  minPrice: number;
  source: string;
  /** true hanya bila sudah dicocokkan dengan dokumen resmi BEI */
  verified: boolean;
  note: string;
}

/** Histori aturan auto rejection, urut tanggal berlaku. */
export const AUTO_REJECTION_RULES: AutoRejectionRule[] = [
  {
    id: "simetris-2023",
    name: "ARA/ARB simetris berjenjang",
    boards: "Papan Utama, Pengembangan, Ekonomi Baru",
    effectiveFrom: "2023-09-04",
    effectiveTo: "2025-04-07",
    tiers: [
      { min: 50, max: 200, ara: 35, arb: 35 },
      { min: 201, max: 5000, ara: 25, arb: 25 },
      { min: 5001, max: null, ara: 20, arb: 20 },
    ],
    minPrice: 50,
    source: "Keputusan Direksi BEI tentang batasan auto rejection (normalisasi bertahap 2023)",
    verified: false,
    note: "Histori; dicatat dari pengetahuan umum, belum dicocokkan dengan dokumen.",
  },
  {
    id: "arb15-2025",
    name: "ARB 15% seragam, ARA berjenjang",
    boards: "Papan Utama, Pengembangan, Ekonomi Baru",
    effectiveFrom: "2025-04-08",
    effectiveTo: null,
    tiers: [
      { min: 50, max: 200, ara: 35, arb: 15 },
      { min: 201, max: 5000, ara: 25, arb: 15 },
      { min: 5001, max: null, ara: 20, arb: 15 },
    ],
    minPrice: 50,
    source: "Pengumuman BEI April 2025 (penyesuaian batas ARB & trading halt)",
    verified: false,
    note: "BEI dapat menerbitkan penyesuaian sementara (mis. per rentang harga atau periode tertentu). Cocokkan dengan pengumuman BEI terbaru sebelum dipakai.",
  },
];

export const IDX_RULES_URL = "https://www.idx.co.id/id/berita/pengumuman/";

/** Fraksi harga BEI. */
export function tickSize(price: number) {
  if (price < 200) return 1;
  if (price < 500) return 2;
  if (price < 2000) return 5;
  if (price < 5000) return 10;
  return 25;
}

export function ruleAt(date: string, rules: AutoRejectionRule[] = AUTO_REJECTION_RULES): AutoRejectionRule | null {
  const d = date.slice(0, 10);
  return rules.filter((r) => r.effectiveFrom <= d && (r.effectiveTo == null || d <= r.effectiveTo)).at(-1) ?? null;
}

export interface AutoRejectionLimits {
  reference: number;
  araPct: number;
  arbPct: number;
  /** Batas atas, dibulatkan ke bawah sesuai fraksi */
  ara: number;
  /** Batas bawah, dibulatkan ke atas sesuai fraksi, tidak di bawah harga minimum papan */
  arb: number;
  tickAra: number;
  tickArb: number;
  rule: AutoRejectionRule;
}

/** Batas ARA/ARB dari harga acuan. null bila tidak ada aturan untuk tanggal itu. */
export function autoRejectionLimits(reference: number, date: string, rules: AutoRejectionRule[] = AUTO_REJECTION_RULES): AutoRejectionLimits | null {
  const rule = ruleAt(date, rules);
  if (!rule || !(reference > 0)) return null;
  const tier = rule.tiers.find((t) => reference >= t.min && (t.max == null || reference <= t.max)) ?? rule.tiers[0];
  const rawAra = reference * (1 + tier.ara / 100);
  const rawArb = reference * (1 - tier.arb / 100);
  const tickAra = tickSize(rawAra);
  const tickArb = tickSize(rawArb);
  const ara = Math.floor(rawAra / tickAra + 1e-9) * tickAra;
  const arb = Math.max(rule.minPrice, Math.ceil(rawArb / tickArb - 1e-9) * tickArb);
  return { reference, araPct: tier.ara, arbPct: tier.arb, ara, arb, tickAra, tickArb, rule };
}

export type LimitLevel = "TOUCH" | "DANGER" | "WARNING" | "WATCH" | "AMAN";

/** Level kedekatan ke batas: TOUCH = menyentuh, DANGER ≤ 1%, WARNING ≤ 3%, WATCH ≤ 5% (dapat dikonfigurasi). */
export function proximityLevel(distancePct: number, t = { danger: 1, warning: 3, watch: 5 }): LimitLevel {
  if (distancePct <= 0) return "TOUCH";
  if (distancePct <= t.danger) return "DANGER";
  if (distancePct <= t.warning) return "WARNING";
  if (distancePct <= t.watch) return "WATCH";
  return "AMAN";
}
