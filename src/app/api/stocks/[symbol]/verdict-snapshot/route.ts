import { NextResponse, type NextRequest } from "next/server";
import { fetchFundamentals, fetchHistory, fetchQuotes, fetchStocks, withQuotes } from "@/lib/api";
import { buildVerdictSnapshot } from "@/lib/notifications/verdictSnapshot";

export async function GET(_req: NextRequest, ctx: { params: Promise<{ symbol: string }> }) {
  const { symbol: raw } = await ctx.params;
  const symbol = raw.toUpperCase();
  if (!/^[A-Z0-9]{2,8}$/.test(symbol)) {
    return NextResponse.json({ error: "Kode saham tidak valid." }, { status: 400 });
  }

  try {
    const [allStocks, history, fundamentals, quotes] = await Promise.all([
      fetchStocks(),
      fetchHistory(symbol, "1y"),
      fetchFundamentals(symbol),
      fetchQuotes([symbol]).catch(() => []),
    ]);
    const closing = allStocks.find((s) => s.symbol === symbol);
    if (!closing) {
      return NextResponse.json({ error: `Saham ${symbol} tidak ditemukan.` }, { status: 404 });
    }
    const [stock] = withQuotes([closing], quotes);
    const snapshot = buildVerdictSnapshot({ stock, closing, allStocks, history, fundamentals });

    return NextResponse.json(snapshot, {
      headers: { "Cache-Control": "public, s-maxage=120, stale-while-revalidate=300" },
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Gagal menghitung snapshot verdict." },
      { status: 502 },
    );
  }
}
