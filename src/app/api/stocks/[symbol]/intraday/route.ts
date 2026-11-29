import { NextResponse, type NextRequest } from "next/server";
import { fetchIntraday } from "@/lib/api";

/** Harga intraday (?range=1d per menit, ?range=5d per 5 menit), dipanggil chart hanya saat 1H/5H dipilih. */
export async function GET(req: NextRequest, ctx: { params: Promise<{ symbol: string }> }) {
  const { symbol } = await ctx.params;
  if (!/^[A-Za-z0-9]{2,8}$/.test(symbol)) {
    return NextResponse.json({ error: "Kode saham tidak valid" }, { status: 400 });
  }
  const range = req.nextUrl.searchParams.get("range") === "5d" ? "5d" : "1d";
  const data = await fetchIntraday(symbol, range);
  if (!data) return NextResponse.json({ error: "Data intraday tidak tersedia" }, { status: 404 });
  return NextResponse.json(data, {
    headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120" },
  });
}
