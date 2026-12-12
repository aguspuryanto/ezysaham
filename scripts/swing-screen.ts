/**
 * Screening swing: kandidat dengan ruang naik ±10% dalam 1–4 minggu, untuk modal kecil (default Rp1 jt per posisi).
 * Jalankan: npx jiti scripts/swing-screen.ts [modal]      contoh: npx jiti scripts/swing-screen.ts 500000
 *
 * Data: daftar saham Pasardana (penutupan terakhir) + candle harian Yahoo Finance 6 bulan (.JK), EOD saja.
 * Filter risiko memakai aturan aplikasi: riskFlags (Gorengan?/FOMO) dan daftar HSC BEI.
 *
 * Kriteria LOLOS:
 *  - nilai transaksi ≥ Rp5 M, harga ≥ Rp50, bukan HSC / Gorengan? / FOMO
 *  - tren naik: harga > SMA20 > SMA50
 *  - ATR14 2,5–5,5% (cukup bergerak untuk +10%, tidak terlalu liar), RSI14 < 70
 *  - ruang ke resistance 120 hari ≥ 10%, atau sedang menembusnya (≥ 98% dari resistance)
 *  - stop-loss di bawah swing low 10 hari, dibatasi 1–2× ATR, maksimal 6%
 *  - target = +10,5% (≈ +10% bersih setelah fee), dibatasi resistance; R:R ≥ 2
 *  - 1 lot ≤ modal
 * Bahan belajar, bukan rekomendasi beli/jual.
 */
import { isHsc } from "../src/lib/hsc";
import { riskFlags } from "../src/lib/screener";
import { calcRSI, calcSMA } from "../src/lib/indicators";
import { BUY_FEE_RATE, SELL_FEE_RATE } from "../src/lib/fees";
import type { RawStock, Stock } from "../src/lib/types";

// Sama dengan src/lib/sources/pasardana.ts (modul itu server-only, tidak bisa diimpor dari skrip).
const PASARDANA_LIST_URL = "https://pasardana.id/api/StockSearchResult/GetAll?pageBegin=0&pageLength=1000&sortField=Code&sortOrder=ASC";

const CAPITAL = Number(process.argv[2]) || 1_000_000;
const MIN_VALUE = 5e9;
const ATR_MIN = 2.5;
const ATR_MAX = 5.5;
const RSI_MAX = 70;
const MIN_ROOM = 10; // %
const MAX_STOP = 6; // %
const TARGET = 0.105; // +10,5% kotor ≈ +10% bersih
const MIN_RR = 2;
const RES_LOOKBACK = 120; // hari bursa

const UA = { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124.0", Accept: "application/json" };

interface Bar {
  d: string;
  h: number;
  l: number;
  c: number;
  v: number;
}

/** Fraksi harga BEI. */
const tick = (p: number) => (p < 200 ? 1 : p < 500 ? 2 : p < 2000 ? 5 : p < 5000 ? 10 : 25);
const floorTick = (p: number) => Math.floor(p / tick(p)) * tick(p);
const pct = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? null : v * 100);
const f = (n: number | null | undefined, d = 1) => (n == null || !Number.isFinite(n) ? "-" : n.toFixed(d));

/** Cukup untuk riskFlags (kapitalisasi, free float, PER, perubahan harian & return). */
function toStock(r: RawStock): Stock {
  return {
    symbol: r.Code,
    price: r.Last ?? 0,
    change: pct(r.OneDay) ?? 0,
    value: r.Value ?? 0,
    marketCap: r.Capitalization ?? 0,
    peRatio: r.Per ?? null,
    freeFloat: r.FreeFloatPct ?? null,
    returns: { week: pct(r.OneWeek), month: pct(r.OneMonth), threeMonth: null, sixMonth: null, year: null, ytd: null },
  } as Stock;
}

async function chart(symbol: string, range = "6mo"): Promise<Bar[] | null> {
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=1d`;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const r: any = (await (await fetch(url, { headers: UA })).json()).chart.result[0];
    const q = r.indicators.quote[0];
    return (r.timestamp as number[])
      .map((t, i) => ({ d: new Date((t + 25200) * 1000).toISOString().slice(0, 10), h: q.high[i], l: q.low[i], c: q.close[i], v: q.volume[i] ?? 0 }))
      .filter((b) => b.c != null && b.h != null && b.l != null);
  } catch {
    return null;
  }
}

interface Row {
  sym: string;
  sector: string;
  price: number;
  chg: number | null;
  week: number | null;
  month: number | null;
  value: number;
  per: number | null;
  roe: number | null;
  atrPct: number;
  rsi: number | null;
  room: number;
  breakout: boolean;
  rvol: number;
  stop: number;
  stopPct: number;
  target: number;
  rr: number;
  lots: number;
  gain: number;
  loss: number;
  fails: string[];
}

function analyze(r: RawStock, bars: Bar[], asOf: string | undefined): Row | null {
  if (asOf) while (bars.length && bars[bars.length - 1].d > asOf) bars.pop(); // EOD saja
  if (bars.length < 60) return null;
  const closes = bars.map((b) => b.c);
  const price = r.Last ?? closes[closes.length - 1];
  const s20 = calcSMA(closes, 20);
  const s50 = calcSMA(closes, 50);
  const recent = bars.slice(-15);
  const trs = recent.slice(1).map((b, i) => Math.max(b.h - b.l, Math.abs(b.h - recent[i].c), Math.abs(b.l - recent[i].c)));
  const atr = trs.reduce((a, v) => a + v, 0) / trs.length;
  const atrPct = (atr / price) * 100;
  const rsi = calcRSI(closes);
  const res = Math.max(...bars.slice(-(RES_LOOKBACK + 1), -1).map((b) => b.h));
  const room = ((res - price) / price) * 100;
  const breakout = price >= res * 0.98;
  const vol20 = calcSMA(bars.slice(0, -1).map((b) => b.v), 20) ?? 0;
  const rvol = vol20 > 0 ? bars[bars.length - 1].v / vol20 : 0;

  const fails: string[] = [];
  if (!(s20 != null && s50 != null && price > s20 && price > s50 && s20 > s50)) fails.push("bukan uptrend");
  if (!(atrPct >= ATR_MIN && atrPct <= ATR_MAX)) fails.push(`ATR ${f(atrPct)}%`);
  if (rsi != null && rsi >= RSI_MAX) fails.push(`RSI ${f(rsi, 0)}`);
  if (!(breakout || room >= MIN_ROOM)) fails.push(`ruang ${f(room)}%`);

  // Stop di bawah swing low 10 hari, dibatasi 1–2× ATR dari harga
  const swingLow = Math.min(...bars.slice(-10).map((b) => b.l));
  const stop = floorTick(Math.min(price - atr, Math.max(price - 2 * atr, swingLow - tick(swingLow))));
  const stopPct = ((price - stop) / price) * 100;
  if (stopPct > MAX_STOP) fails.push(`stop ${f(stopPct)}%`);
  const target = floorTick(breakout ? price * (1 + TARGET) : Math.min(price * (1 + TARGET), res * 0.99));
  const rr = (target - price) / (price - stop);
  if (rr < MIN_RR) fails.push(`R:R ${f(rr)}`);

  const lots = Math.floor(CAPITAL / (price * 100 * (1 + BUY_FEE_RATE)));
  if (lots < 1) fails.push(`1 lot > modal`);
  const shares = lots * 100;
  const cost = price * shares * (1 + BUY_FEE_RATE);
  return {
    sym: r.Code,
    sector: r.NewSectorName ?? "-",
    price,
    chg: pct(r.OneDay),
    week: pct(r.OneWeek),
    month: pct(r.OneMonth),
    value: r.Value ?? 0,
    per: r.Per ?? null,
    roe: pct(r.Roe),
    atrPct,
    rsi,
    room,
    breakout,
    rvol,
    stop,
    stopPct,
    target,
    rr,
    lots,
    gain: target * shares * (1 - SELL_FEE_RATE) - cost,
    loss: stop * shares * (1 - SELL_FEE_RATE) - cost,
    fails,
  };
}

const rb = (v: number) => `${v >= 0 ? "+" : "-"}Rp${Math.round(Math.abs(v) / 1000)}rb`;
const line = (x: Row) =>
  `${x.sym.padEnd(5)} ${x.sector} | ${x.price} | 1D ${f(x.chg)}% 1W ${f(x.week)}% 1M ${f(x.month)}% | nilai Rp${f(x.value / 1e9)} M | PER ${f(x.per)} ROE ${f(x.roe)}%` +
  ` | ATR ${f(x.atrPct)}% RSI ${f(x.rsi, 0)} RVOL ${f(x.rvol)} | ${x.breakout ? "BREAKOUT" : `ruang ${f(x.room)}%`}` +
  ` | entry ${x.price} SL ${x.stop} (-${f(x.stopPct)}%) TP ${x.target} R:R ${f(x.rr)} | ${x.lots} lot: ${rb(x.gain)} / ${rb(x.loss)}`;

async function main() {
  const raw = (await (await fetch(PASARDANA_LIST_URL, { headers: UA })).json()) as RawStock[];
  const all = raw.filter((r) => r.Code && r.Last != null);
  const asOf = all.find((r) => r.LastDate)?.LastDate?.slice(0, 10);
  const active = all.filter((r) => (r.Value ?? 0) > 0);
  const up = active.filter((r) => (r.OneDay ?? 0) > 0).length;
  const down = active.filter((r) => (r.OneDay ?? 0) < 0).length;

  const ihsg = (await chart("^JKSE", "6mo")) ?? [];
  const ic = ihsg.map((b) => b.c);
  const last = ic[ic.length - 1];
  const i20 = calcSMA(ic, 20);
  const i50 = calcSMA(ic, 50);
  console.log(`DATA ${asOf} | modal Rp${CAPITAL.toLocaleString("id-ID")}/posisi`);
  console.log(
    `IHSG ${f(last)} (${f((last / ic[ic.length - 2] - 1) * 100, 2)}%) | SMA20 ${f(i20)} SMA50 ${f(i50)} | ${
      i20 != null && last > i20 ? "di atas SMA20" : "DI BAWAH SMA20 — pasar belum mendukung swing"
    } | naik ${up} · turun ${down}`,
  );

  const pool = all.filter((r) => {
    if ((r.Value ?? 0) < MIN_VALUE || (r.Last ?? 0) < 50 || isHsc(r.Code)) return false;
    const flags = riskFlags(toStock(r));
    return !flags.gorengan.length && !flags.fomo.length;
  });
  console.log(`Pool likuid (≥ Rp5 M, non-HSC, non-Gorengan?, non-FOMO): ${pool.length} saham`);

  const rows: Row[] = [];
  for (let i = 0; i < pool.length; i += 8) {
    const batch = await Promise.all(
      pool.slice(i, i + 8).map(async (r) => {
        const bars = await chart(`${r.Code}.JK`);
        return bars ? analyze(r, bars, asOf) : null;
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
