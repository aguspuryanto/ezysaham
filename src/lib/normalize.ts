import type { RawStock, Stock } from "./types";

/** Data mentah Pasardana → Stock. Tanpa I/O, sehingga bisa dipakai juga oleh skrip (scripts/). */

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
