import "server-only";
import type { Candle, Fundamentals, HistoryRange, IntradayRange, IntradaySeries, MarketIndex, PeriodReturn, RawStock, Stock } from "./types";
import { fetchPasardanaStocks } from "./sources/pasardana";
import { fetchYahooChart, fetchYahooFundamentals, fetchYahooIntraday, fetchYahooMonthly } from "./sources/yahoo";

/*
 * Semua data diambil langsung dari sumber aslinya (Pasardana & Yahoo Finance),
 * tidak lagi lewat ezysaham.vercel.app/api — sehingga aplikasi tidak bergantung
 * pada deployment lain (dan tidak bisa memanggil dirinya sendiri).
 */

const pct = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? null : v * 100);
const num = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? null : v);

export function normalizeStock(r: RawStock): Stock {
  const price = r.Last ?? 0;
  const prev = r.PrevClosingPrice ?? price;
  return {
    symbol: r.Code,
    name: r.Name,
    sector: r.NewSectorName ?? "Lainnya",
    subSector: r.NewSubSectorName ?? "-",
    industry: r.NewIndustryName ?? "-",
    price,
    prevClose: prev,
    open: r.AdjustedOpenPrice ?? price,
    high: r.AdjustedHighPrice ?? price,
    low: r.AdjustedLowPrice ?? price,
    change: pct(r.OneDay) ?? (prev ? ((price - prev) / prev) * 100 : 0),
    changeValue: price - prev,
    volume: r.Volume ?? 0,
    value: r.Value ?? 0,
    frequency: r.Frequency ?? 0,
    marketCap: r.Capitalization ?? 0,
    peRatio: num(r.Per),
    pbv: num(r.Pbr),
    roe: pct(r.Roe),
    beta: num(r.BetaOneYear),
    freeFloat: num(r.FreeFloatPct),
    high52: num(r.AdjustedAnnualHighPrice),
    low52: num(r.AdjustedAnnualLowPrice),
    returns: {
      week: pct(r.OneWeek),
      month: pct(r.OneMonth),
      threeMonth: pct(r.ThreeMonth),
      sixMonth: pct(r.SixMonth),
      year: pct(r.OneYear),
      ytd: pct(r.Ytd),
    },
    lastDate: r.LastDate,
  };
}

/** Daftar semua saham (Pasardana). Cache 60 detik. */
export async function fetchStocks(): Promise<Stock[]> {
  const raw = await fetchPasardanaStocks();
  return raw.filter((r) => r.Code && r.Last != null).map(normalizeStock);
}

export async function fetchStock(symbol: string): Promise<Stock | null> {
  const all = await fetchStocks();
  return all.find((s) => s.symbol === symbol.toUpperCase()) ?? null;
}

/** OHLCV harian (Yahoo). Cache default 10 menit; screening EOD memakai cache lebih lama. */
export async function fetchHistory(symbol: string, range: HistoryRange = "1y", revalidate = 600): Promise<Candle[]> {
  const chart = await fetchYahooChart(symbol.toUpperCase(), range, revalidate);
  return (chart?.bars ?? []).map((b) => ({
    time: b.date,
    open: b.open,
    high: b.high,
    low: b.low,
    close: b.close,
    volume: b.volume,
  }));
}

/** Fundamental & dividen (Yahoo quoteSummary). Cache 6 jam. null bila tidak tersedia. */
export async function fetchFundamentals(symbol: string): Promise<Fundamentals | null> {
  const f = await fetchYahooFundamentals(symbol.toUpperCase());
  if (!f) return null;
  return { symbol: symbol.toUpperCase(), ...f, source: "yahoo", fetchedAt: new Date().toISOString() };
}

export const MARKET_INDICES = [
  { symbol: "^JKSE", name: "IHSG" },
  { symbol: "^JKLQ45", name: "LQ45" },
  { symbol: "IDR=X", name: "USD/IDR" },
] as const;

/** Harga intraday terkini dari Yahoo, maks. 60 simbol. */
export interface Quote {
  symbol: string;
  price: number;
  change: number | null;
}

/**
 * Harga intraday (Yahoo, tertunda ±10 menit) untuk saham tertentu. Pasardana hanya
 * memberi data penutupan hari bursa sebelumnya, jadi ini dipakai untuk harga live.
 * Cache 30 detik: dengan stale-while-revalidate, data yang tampil maks. ±1 siklus refresh.
 */
export async function fetchQuotes(symbols: string[]): Promise<Quote[]> {
  const list = [...new Set(symbols.map((s) => s.toUpperCase()))].slice(0, 60);
  const charts = await Promise.all(list.map((s) => fetchYahooChart(s, "5d", 30)));
  return charts.flatMap((c, i) =>
    c && c.price != null
      ? [{ symbol: list[i], price: c.price, change: c.prevClose ? ((c.price - c.prevClose) / c.prevClose) * 100 : null }]
      : [],
  );
}

/** Timpa harga & perubahan harian saham dengan harga intraday Yahoo bila tersedia. */
export function withQuotes(stocks: Stock[], quotes: Quote[]): Stock[] {
  const map = new Map(quotes.map((q) => [q.symbol, q]));
  return stocks.map((s) => {
    const q = map.get(s.symbol);
    if (!q) return s;
    const change = q.change ?? s.change;
    const prevClose = q.change != null ? q.price / (1 + q.change / 100) : s.prevClose;
    return { ...s, price: q.price, change, changeValue: q.price - prevClose };
  });
}

/** Indeks / kurs dengan data harian untuk sparkline & chart. Cache 30 detik. */
export async function fetchMarketIndex(symbol: string, name: string, range = "6mo"): Promise<MarketIndex | null> {
  const chart = await fetchYahooChart(symbol, range, 30);
  if (!chart || chart.price == null || !chart.bars.length) return null;
  const prev = chart.prevClose ?? chart.price;
  return {
    symbol,
    name,
    price: chart.price,
    change: chart.price - prev,
    changePct: prev ? ((chart.price - prev) / prev) * 100 : 0,
    high: chart.dayHigh,
    low: chart.dayLow,
    points: chart.bars.map((b) => ({ time: b.date, value: b.close })),
  };
}

/** Harga intraday 1 hari (per menit) atau 5 hari (per 5 menit) dari Yahoo, tertunda ±10 mnt. Cache 60 detik. */
export async function fetchIntraday(symbol: string, range: IntradayRange = "1d"): Promise<IntradaySeries | null> {
  return fetchYahooIntraday(symbol.toUpperCase(), range, 60);
}

export type MonthlyClose = { date: string; close: number };

/** Penutupan bulanan sepanjang data (Yahoo, disesuaikan stock split). Cache 6 jam. */
export async function fetchMonthlyCloses(symbol: string): Promise<MonthlyClose[]> {
  return fetchYahooMonthly(symbol.toUpperCase()).catch(() => []);
}

/**
 * Return per periode di bawah chart. 1 hari, 1 bulan s/d 1 tahun & YTD dari Pasardana (sama dengan
 * angka di halaman lain); 5 hari dari candle harian Yahoo (sama dengan chart 5H); 5 & 10 tahun serta sepanjang data dari penutupan bulanan Yahoo (cache 6 jam).
 * Return harga saja, belum termasuk dividen.
 */
export function periodReturns(stock: Stock, monthly: MonthlyClose[], daily: Candle[] = []): PeriodReturn[] {
  const price = stock.price;
  // 5 hari dari candle harian (penutupan 5 hari bursa sebelum candle terakhir), sama dengan
  // acuan chart 5H. OneWeek Pasardana memakai titik awal berbeda sehingga angkanya tidak cocok.
  const base5 = daily.length > 5 ? daily[daily.length - 6].close : null;
  const week = base5 && price ? (price / base5 - 1) * 100 : stock.returns.week;
  const since = (years: number): number | null => {
    if (!monthly.length || !price) return null;
    const d = new Date();
    d.setFullYear(d.getFullYear() - years);
    const target = d.toISOString().slice(0, 10);
    // Data harus menjangkau titik awal periode (toleransi 1 bulan), kalau tidak periode itu tidak tersedia.
    if (monthly[0].date > target && (new Date(monthly[0].date).getTime() - d.getTime()) / 86_400_000 > 31) return null;
    const base = [...monthly].reverse().find((m) => m.date <= target) ?? monthly[0];
    return (price / base.close - 1) * 100;
  };
  const first = monthly[0];
  return [
    { label: "1 hari", value: stock.change, range: "1d" },
    { label: "5 hari", value: week, range: "5d" },
    { label: "1 bulan", value: stock.returns.month, range: "1mo" },
    { label: "3 bulan", value: stock.returns.threeMonth, range: "3mo" },
    { label: "6 bulan", value: stock.returns.sixMonth, range: "6mo" },
    { label: "YTD", value: stock.returns.ytd },
    { label: "1 tahun", value: stock.returns.year, range: "1y" },
    { label: "5 tahun", value: since(5), range: "5y" },
    { label: "10 tahun", value: since(10) },
    {
      label: "Sepanjang data",
      value: first && price ? (price / first.close - 1) * 100 : null,
      note: first ? `Sejak ${first.date.slice(0, 4)}` : undefined,
    },
  ];
}
