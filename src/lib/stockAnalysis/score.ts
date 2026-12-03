import type { ItemStatus, ScoreItem } from "./types";

/** Utilitas penilaian bersama. */

export const clamp = (v: number, lo = 0, hi = 100) => Math.min(hi, Math.max(lo, v));

export const isNum = (v: number | null | undefined): v is number => v != null && Number.isFinite(v);

/** Skor 0–100 dari item yang datanya tersedia, plus cakupan bobot. */
export function aggregate(items: ScoreItem[]): { score: number | null; coverage: number } {
  const relevant = items.filter((i) => i.status !== "NOT_APPLICABLE");
  const avail = relevant.filter((i) => i.status === "OK" && i.points != null);
  const wRel = relevant.reduce((a, i) => a + i.weight, 0);
  const wAvail = avail.reduce((a, i) => a + i.weight, 0);
  const coverage = wRel ? Math.round((wAvail / wRel) * 100) : 0;
  if (!wAvail) return { score: null, coverage };
  const pts = avail.reduce((a, i) => a + (i.points ?? 0), 0);
  return { score: Math.round((pts / wAvail) * 100), coverage };
}

/** Bangun item: fraction = porsi 0–1 dari bobot; null → N/A. */
export function item(
  key: string,
  label: string,
  weight: number,
  fraction: number | null,
  value: string,
  criterion: string,
  source: string,
  opts: { status?: ItemStatus; note?: string } = {},
): ScoreItem {
  const status: ItemStatus = opts.status ?? (fraction == null ? "N/A" : "OK");
  return {
    key,
    label,
    weight,
    points: status === "OK" && fraction != null ? Math.round(clamp(fraction, 0, 1) * weight * 10) / 10 : null,
    value: status === "OK" ? value : status === "NOT_APPLICABLE" ? "Tidak dipakai" : "N/A",
    criterion,
    status,
    source,
    note: opts.note,
  };
}

/** Tangga ambang: kembalikan fraksi untuk ambang pertama yang terpenuhi (v ≥ min). */
export function ladder(v: number, steps: [min: number, fraction: number][], fallback = 0): number {
  for (const [min, f] of steps) if (v >= min) return f;
  return fallback;
}
