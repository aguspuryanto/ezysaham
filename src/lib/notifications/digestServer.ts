import "server-only";
import { fetchMarketIndex, fetchStocks } from "@/lib/api";
import { fetchTopDividends } from "@/lib/dividends";
import { formatDate, formatNumber, formatPercent } from "@/lib/format";
import { fundamentalScore, getScreener, marketBreadth } from "@/lib/screener";
import {
  NOTIFICATION_DISCLAIMER,
  type DigestMarketSummary,
  type DigestStockPick,
  type ScreenerProfile,
} from "./types";

export async function generateDailyDigestData(profile: ScreenerProfile): Promise<{
  marketSummary: DigestMarketSummary;
  profile: ScreenerProfile;
  picks: DigestStockPick[];
  disclaimer: string;
}> {
  const [stocks, ihsg] = await Promise.all([
    fetchStocks(),
    fetchMarketIndex("^JKSE", "IHSG").catch(() => null),
  ]);

  const breadth = marketBreadth(stocks);
  const dateLabel = formatDate(breadth.lastDate ?? new Date().toISOString().slice(0, 10));
  const ihsgPart = ihsg
    ? `IHSG di ${formatNumber(ihsg.price, 0)} (${formatPercent(ihsg.changePct, 2)})`
    : "Ringkasan BEI";
  const summaryText = `${ihsgPart} · ${breadth.up} saham naik, ${breadth.down} turun.`;

  const marketSummary: DigestMarketSummary = {
    dateLabel,
    ihsgPrice: ihsg?.price ?? null,
    ihsgChangePct: ihsg?.changePct ?? null,
    advancers: breadth.up,
    decliners: breadth.down,
    unchanged: breadth.flat,
    summaryText,
  };

  let picks: DigestStockPick[] = [];
  if (profile === "dividend") {
    const divPicks = await fetchTopDividends(stocks, 30);
    picks = divPicks.slice(0, 3).map((d) => ({
      symbol: d.stock.symbol,
      name: d.stock.name,
      price: d.stock.price,
      change: d.stock.change,
      highlight: `Yield ${formatNumber(d.dividendYield, 1)}%`,
    }));
  } else {
    const screener = getScreener(profile) ?? getScreener("fundamental");
    const matched = screener ? screener.run(stocks).slice(0, 3) : [];
    picks = matched.map((s) => {
      const fScore = fundamentalScore(s);
      let highlight = `Perubahan ${formatPercent(s.change, 1)}`;
      if (profile === "fundamental" && fScore != null) {
        highlight = `Skor fundamental ${fScore}/100`;
      } else if (profile === "accumulation") {
        highlight = `Sepekan ${formatPercent(s.returns.week, 1)}`;
      } else if (profile === "momentum") {
        highlight = `Naik ${formatPercent(s.change, 1)} hari ini`;
      }
      return {
        symbol: s.symbol,
        name: s.name,
        price: s.price,
        change: s.change,
        highlight,
      };
    });
  }

  return {
    marketSummary,
    profile,
    picks,
    disclaimer: NOTIFICATION_DISCLAIMER,
  };
}
