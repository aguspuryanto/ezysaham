/**
 * Screening Swing 10% dari terminal — logika & kriteria sama dengan tab "Swing 10%" di screener (src/lib/swingScreen.ts).
 * Jalankan: npx jiti scripts/swing-screen.ts [modal]      contoh: npx jiti scripts/swing-screen.ts 500000
 *
 * Data: daftar saham Pasardana (penutupan terakhir) + candle harian Yahoo Finance 6 bulan (.JK), EOD saja.
 * Bahan belajar, bukan rekomendasi beli/jual.
 */
import { normalizeStock } from "../src/lib/normalize";
import { analyzeSwing, swingMarket, swingPosition, swingUniverse, type SwingSetup } from "../src/lib/swingScreen";
import type { Candle, RawStock } from "../src/lib/types";

// Sama dengan src/lib/sources/pasardana.ts (modul itu server-only, tidak bisa diimpor dari skrip).
const PASARDANA_LIST_URL = "https://pasardana.id/api/StockSearchResult/GetAll?pageBegin=0&pageLength=1000&sortField=Code&sortOrder=ASC";
const CAPITAL = Number(process.argv[2]) || 1_000_000;
const UA = { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124.0", Accept: "application/json" };

async function candles(symbol: string, range = "6mo"): Promise<Candle[] | null> {
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=1d`;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const r: any = (await (await fetch(url, { headers: UA })).json()).chart.result[0];
    const q = r.indicators.quote[0];
    return (r.timestamp as number[])
      .map((t, i) => ({
        time: new Date((t + 25200) * 1000).toISOString().slice(0, 10),
        open: q.open[i],
        high: q.high[i],
        low: q.low[i],
        close: q.close[i],
        volume: q.volume[i] ?? 0,
      }))
      .filter((b) => b.close != null && b.high != null && b.low != null);
  } catch {
    return null;
  }
}

const f = (n: number | null | undefined, d = 1) => (n == null || !Number.isFinite(n) ? "-" : n.toFixed(d));
const rb = (v: number) => `${v >= 0 ? "+" : "-"}Rp${Math.round(Math.abs(v) / 1000)}rb`;
function line(x: SwingSetup) {
  const p = swingPosition(x, CAPITAL);
  return (
    `${x.symbol.padEnd(5)} [${(x.sources ?? []).join("+")}] ${x.sector} | ${x.price} (${f(x.change)}%) | nilai Rp${f(x.value / 1e9)} M` +
    ` | ATR ${f(x.atrPct)}% RSI ${f(x.rsi, 0)} RVOL ${f(x.rvol)} | ${x.breakout ? "BREAKOUT" : `ruang ${f(x.room)}%`}` +
    ` | entry ${x.price} SL ${x.stop} (-${f(x.stopPct)}%) TP ${x.target} R:R ${f(x.rr)} | ${p.lots} lot: ${rb(p.gain)} / ${rb(p.loss)}`
  );
}

async function main() {
  const raw = (await (await fetch(PASARDANA_LIST_URL, { headers: UA })).json()) as RawStock[];
  const stocks = raw.filter((r) => r.Code && r.Last != null).map(normalizeStock);
  const asOf = stocks.find((s) => s.lastDate)?.lastDate?.slice(0, 10) ?? null;

  const ihsg = ((await candles("^JKSE")) ?? []).filter((c) => !asOf || c.time <= asOf).map((c) => c.close);
  const m = swingMarket(ihsg, stocks);
  console.log(`DATA ${asOf} | modal Rp${CAPITAL.toLocaleString("id-ID")}/posisi`);
  if (m)
    console.log(
      `IHSG ${f(m.close)} (${f(m.changePct, 2)}%) | SMA20 ${f(m.sma20)} SMA50 ${f(m.sma50)} | ${
        m.supportive ? "di atas SMA20" : "DI BAWAH SMA20 — pasar belum mendukung swing"
      } | naik ${m.advancers} · turun ${m.decliners}`,
    );

  const pool = swingUniverse(stocks);
  console.log(`Semesta Top Gainer ∪ Top Momentum: ${pool.length} saham`);
  const rows: SwingSetup[] = [];
  for (let i = 0; i < pool.length; i += 8) {
    const batch = await Promise.all(
      pool.slice(i, i + 8).map(async ({ stock: s, sources }) => {
        const c = await candles(`${s.symbol}.JK`);
        const r = c ? analyzeSwing(s, c, asOf) : null;
        return r && { ...r, sources };
      }),
    );
    for (const row of batch) if (row) rows.push(row);
  }

  const pass = rows.filter((x) => !x.fails.length).sort((a, b) => b.rr - a.rr);
  const near = rows.filter((x) => x.fails.length === 1).sort((a, b) => b.rr - a.rr);
  console.log(`\n== LOLOS (${pass.length})`);
  for (const x of pass) console.log(line(x));
  console.log(`\n== HAMPIR (gagal 1 kriteria, ${near.length})`);
  for (const x of near.slice(0, 12)) console.log(`${line(x)} | GAGAL: ${x.fails.join(", ")}`);
  console.log("\nBahan belajar, bukan rekomendasi beli/jual. Selalu pasang stop-loss sebelum membeli.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
