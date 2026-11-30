import "server-only";
import { fetchFundamentals } from "./api";
import { mapWithConcurrency } from "./concurrency";
import type { DividendPick, Fundamentals, Stock } from "./types";

/** Jumlah saham berkapitalisasi terbesar yang diperiksa yield-nya. */
export const DIVIDEND_UNIVERSE = 150;
/** Nilai transaksi minimal hari ini (Rp) agar saham sepi tidak masuk daftar. */
export const DIVIDEND_MIN_VALUE = 1e9;

/**
 * Daftar saham tidak menyertakan dividend yield, jadi kita ambil fundamental
 * untuk N saham berkapitalisasi terbesar yang cukup likuid (di-cache 6 jam per saham)
 * lalu urutkan berdasarkan yield. Paralel dibatasi agar tidak kena rate limit Yahoo.
 */
export async function fetchTopDividends(stocks: Stock[], universe = DIVIDEND_UNIVERSE): Promise<DividendPick[]> {
  const candidates = [...stocks]
    .filter((s) => s.volume > 0 && s.value >= DIVIDEND_MIN_VALUE)
    .sort((a, b) => b.marketCap - a.marketCap)
    .slice(0, universe);

  const results = await mapWithConcurrency<Stock, Fundamentals | null>(candidates, 6, (s) =>
    fetchFundamentals(s.symbol).catch(() => null),
  );

  const picks: DividendPick[] = [];
  results.forEach((f, i) => {
    const y = f?.dividendYield;
    // Buang nilai yang tidak masuk akal (data kotor dari sumber)
    if (y == null || y <= 0 || y > 30) return;
    picks.push({ stock: candidates[i], dividendYield: y, payoutRatio: f!.payoutRatio });
  });
  return picks.sort((a, b) => b.dividendYield - a.dividendYield);
}
