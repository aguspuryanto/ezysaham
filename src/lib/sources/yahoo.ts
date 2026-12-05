import "server-only";

/*
 * Pengambil data Yahoo Finance (dipindahkan dari branch main):
 *  - v8/finance/chart        → OHLCV harian saham (.JK), indeks (^JKSE, ^JKLQ45), kurs (IDR=X), dividen
 *  - v10/finance/quoteSummary → rasio fundamental (butuh handshake cookie + crumb)
 * Endpoint ini tidak resmi; semua fungsi mengembalikan null/[] saat gagal, bukan melempar error.
 */

const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

export interface YahooBar {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface YahooChart {
  symbol: string;
  bars: YahooBar[];
  price: number | null;
  prevClose: number | null;
  dayHigh: number | null;
  dayLow: number | null;
}

export function toDateString(unixSeconds: number, gmtOffsetSeconds: number): string {
  return new Date((unixSeconds + gmtOffsetSeconds) * 1000).toISOString().slice(0, 10);
}

/** Simbol saham BEI butuh akhiran .JK; indeks/kurs (^JKSE, IDR=X) dipakai apa adanya. */
export function yahooSymbol(code: string) {
  return /[\^=.]/.test(code) ? code : `${code.toUpperCase()}.JK`;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export async function fetchYahooChart(code: string, range: string, revalidate = 600): Promise<YahooChart | null> {
  const symbol = yahooSymbol(code);
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=${encodeURIComponent(range)}&interval=1d`;
  let payload: any;
  try {
    const res = await fetch(url, { headers: { "User-Agent": USER_AGENT }, next: { revalidate } });
    if (!res.ok) return null;
    payload = await res.json();
  } catch {
    return null;
  }

  const result = payload?.chart?.result?.[0];
  if (!result) return null;
  const meta = result.meta ?? {};
  const timestamps: number[] = result.timestamp ?? [];
  const quote = result.indicators?.quote?.[0] ?? {};
  const gmtOffset: number = meta.gmtoffset ?? 0;
  const live: number | undefined = meta.regularMarketPrice;

  const byDate = new Map<string, YahooBar>();
  for (let i = 0; i < timestamps.length; i++) {
    let open = quote.open?.[i];
    let high = quote.high?.[i];
    let low = quote.low?.[i];
    let close = quote.close?.[i];
    // Sesi yang masih berjalan belum punya OHLC final — pakai harga live.
    if (i === timestamps.length - 1 && close == null && live != null) {
      open ??= live;
      high ??= live;
      low ??= live;
      close = live;
    }
    if (open == null || high == null || low == null || close == null) continue;
    const date = toDateString(timestamps[i], gmtOffset);
    byDate.set(date, { date, open, high, low, close, volume: quote.volume?.[i] ?? 0 });
  }
  const bars = [...byDate.values()].sort((a, b) => (a.date < b.date ? -1 : 1));

  // Previous close = penutupan bar sebelum bar terakhir (chartPreviousClose = awal rentang, bukan kemarin)
  const prevClose = bars.length >= 2 ? bars[bars.length - 2].close : (meta.chartPreviousClose ?? null);
  return {
    symbol,
    bars,
    price: live ?? bars.at(-1)?.close ?? null,
    prevClose,
    dayHigh: meta.regularMarketDayHigh ?? bars.at(-1)?.high ?? null,
    dayLow: meta.regularMarketDayLow ?? bars.at(-1)?.low ?? null,
  };
}

export interface YahooIntraday {
  /** Tanggal sesi pertama (YYYY-MM-DD, WIB) */
  date: string;
  /** Tanggal sesi terakhir (sama dengan date untuk 1 hari) */
  endDate: string;
  /** Interval bar: "1m" (1 hari) atau "5m" (5 hari) */
  interval: string;
  prevClose: number | null;
  price: number | null;
  /** time = detik unix yang sudah digeser ke waktu bursa (WIB), agar sumbu chart tampil jam lokal */
  /** value = close; open/high/low untuk candle (fallback ke close bila kosong) */
  points: { time: number; value: number; open: number; high: number; low: number; volume: number }[];
}

/**
 * Harga intraday (tertunda ±10 mnt): sesi terakhir per menit ("1d") atau 5 sesi terakhir per
 * 5 menit ("5d"). Saat bursa tutup, Yahoo mengembalikan sesi terakhir. Bar tanpa transaksi
 * (null, mis. istirahat siang) dibuang. prevClose = penutupan hari bursa sebelum sesi pertama.
 */
export async function fetchYahooIntraday(code: string, range: "1d" | "5d" = "1d", revalidate = 60): Promise<YahooIntraday | null> {
  const symbol = yahooSymbol(code);
  const interval = range === "5d" ? "5m" : "1m";
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=${interval}`;
  let payload: any;
  try {
    const res = await fetch(url, { headers: { "User-Agent": USER_AGENT }, next: { revalidate } });
    if (!res.ok) return null;
    payload = await res.json();
  } catch {
    return null;
  }
  const result = payload?.chart?.result?.[0];
  if (!result) return null;
  const meta = result.meta ?? {};
  const gmt: number = meta.gmtoffset ?? 0;
  const ts: number[] = result.timestamp ?? [];
  const q = result.indicators?.quote?.[0] ?? {};
  const points: YahooIntraday["points"] = [];
  for (let i = 0; i < ts.length; i++) {
    const c = q.close?.[i];
    if (c == null || !Number.isFinite(c)) continue;
    const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : c);
    const o = num(q.open?.[i]);
    points.push({
      time: ts[i] + gmt,
      value: c,
      open: o,
      high: Math.max(num(q.high?.[i]), o, c),
      low: Math.min(num(q.low?.[i]), o, c),
      volume: q.volume?.[i] ?? 0,
    });
  }
  if (!points.length) return null;
  const date = toDateString(ts[0], gmt);
  let prevClose: number | null = meta.chartPreviousClose ?? meta.previousClose ?? null;
  if (range === "5d") {
    // Untuk range=5d, chartPreviousClose Yahoo berisi penutupan sesi PERTAMA di rentang (bukan sesi
    // sebelumnya). Ambil penutupan harian terakhir sebelum sesi pertama sebagai acuan yang benar.
    const daily = await fetchYahooChart(code, "1mo", revalidate * 10);
    const before = daily?.bars.filter((b) => b.date < date).at(-1);
    prevClose = before?.close ?? null;
  }
  return {
    date,
    endDate: toDateString(ts[ts.length - 1], gmt),
    interval,
    prevClose,
    price: meta.regularMarketPrice ?? points.at(-1)!.value,
    points,
  };
}

/** Penutupan bulanan sepanjang data Yahoo (sudah disesuaikan stock split). Untuk return jangka panjang. */
export async function fetchYahooMonthly(code: string, revalidate = 21600): Promise<{ date: string; close: number }[]> {
  const symbol = yahooSymbol(code);
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=max&interval=1mo`;
  let payload: any;
  try {
    const res = await fetch(url, { headers: { "User-Agent": USER_AGENT }, next: { revalidate } });
    if (!res.ok) return [];
    payload = await res.json();
  } catch {
    return [];
  }
  const result = payload?.chart?.result?.[0];
  const ts: number[] = result?.timestamp ?? [];
  const closes: (number | null)[] = result?.indicators?.quote?.[0]?.close ?? [];
  const gmt: number = result?.meta?.gmtoffset ?? 0;
  return ts.flatMap((t, i) => (closes[i] != null && closes[i]! > 0 ? [{ date: toDateString(t, gmt), close: closes[i]! }] : []));
}

// ---------------- Fundamental (quoteSummary) ----------------

interface YahooSession {
  cookie: string;
  crumb: string;
}
let cachedSession: YahooSession | null = null;
let sessionPromise: Promise<YahooSession | null> | null = null;

/** Ikuti redirect fc.yahoo.com manual sambil mengumpulkan Set-Cookie di setiap hop. */
async function primeCookie(): Promise<string> {
  const cookies: string[] = [];
  let url = "https://fc.yahoo.com";
  for (let hop = 0; hop < 5; hop++) {
    let res: Response;
    try {
      res = await fetch(url, {
        headers: { "User-Agent": USER_AGENT, Cookie: cookies.join("; ") },
        redirect: "manual",
        cache: "no-store",
      });
    } catch {
      break;
    }
    for (const c of res.headers.getSetCookie?.() ?? []) cookies.push(c.split(";")[0]);
    const location = res.headers.get("location");
    if (!location || res.status < 300 || res.status >= 400) break;
    url = new URL(location, url).toString();
  }
  return cookies.join("; ");
}

async function fetchCrumb(cookie: string): Promise<string | null> {
  try {
    const res = await fetch("https://query2.finance.yahoo.com/v1/test/getcrumb", {
      headers: { "User-Agent": USER_AGENT, Cookie: cookie },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const text = (await res.text()).trim();
    return !text || text.startsWith("{") ? null : text;
  } catch {
    return null;
  }
}

async function getSession(forceRefresh: boolean): Promise<YahooSession | null> {
  if (forceRefresh) {
    cachedSession = null;
    sessionPromise = null;
  }
  if (cachedSession) return cachedSession;
  sessionPromise ??= (async () => {
    const cookie = await primeCookie();
    const crumb = cookie ? await fetchCrumb(cookie) : null;
    cachedSession = cookie && crumb ? { cookie, crumb } : null;
    sessionPromise = null;
    return cachedSession;
  })();
  return sessionPromise;
}

const raw = (node: unknown): number | null => {
  const v = (node as { raw?: unknown } | undefined)?.raw;
  return typeof v === "number" && Number.isFinite(v) ? v : null;
};
const pct = (v: number | null) => (v == null ? null : v * 100);

export interface YahooFundamentals {
  dividendYield: number | null;
  payoutRatio: number | null;
  dividendPerShare: number | null;
  dividendHistory: { date: string; amount: number }[];
  der: number | null;
  currentRatio: number | null;
  netMargin: number | null;
  revenueGrowth: number | null;
  earningsGrowth: number | null;
  /** Arus kas operasi TTM (mata uang laporan, bisa USD untuk emiten tertentu) */
  operatingCashflow: number | null;
  /** Free cash flow TTM (mata uang laporan) */
  freeCashflow: number | null;
  /** Return on assets TTM (%) */
  returnOnAssets: number | null;
  /** EPS 12 bulan terakhir (mata uang laporan) */
  trailingEps: number | null;
  /** Akhir kuartal laporan terakhir (YYYY-MM-DD) */
  mostRecentQuarter: string | null;
  /** Akhir tahun buku terakhir (YYYY-MM-DD) */
  lastFiscalYearEnd: string | null;
  /** Porsi saham dimiliki orang dalam/pengendali (%) */
  heldInsiders: number | null;
  /** Pendapatan & laba bersih tahunan, urut naik (hingga 5 tahun terakhir) */
  yearly: { year: number; revenue: number | null; earnings: number | null }[];
  /** Mata uang laporan keuangan (mis. IDR atau USD) */
  financialCurrency: string | null;
  /** Profil perusahaan Yahoo (assetProfile) — bisnis terkini, bisa berbeda dari klasifikasi BEI. */
  profile: YahooProfile | null;
}

export interface YahooProfile {
  /** Sektor & industri versi Yahoo (bahasa Inggris), mis. "Industrials" / "Engineering & Construction" */
  sector: string | null;
  industry: string | null;
  /** Deskripsi bisnis (bahasa Inggris) */
  summary: string | null;
  website: string | null;
}

/** Riwayat dividen 5 tahun (endpoint chart, tanpa crumb). */
async function fetchDividendHistory(code: string): Promise<{ date: string; amount: number }[]> {
  try {
    const res = await fetch(
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSymbol(code))}?range=5y&interval=1mo&events=div`,
      { headers: { "User-Agent": USER_AGENT }, next: { revalidate: 21600 } },
    );
    if (!res.ok) return [];
    const result = (await res.json())?.chart?.result?.[0];
    const divs = result?.events?.dividends as Record<string, { amount: number; date: number }> | undefined;
    if (!divs) return [];
    const off = result.meta?.gmtoffset ?? 0;
    return Object.values(divs)
      .map((d) => ({ date: toDateString(d.date, off), amount: d.amount }))
      .sort((a, b) => (a.date < b.date ? 1 : -1));
  } catch {
    return [];
  }
}

/**
 * DPS 12 bulan terakhir dari riwayat pembagian dividen. trailingAnnualDividendRate Yahoo
 * sering bernilai 0 untuk saham BEI meski riwayatnya ada, jadi riwayat didahulukan.
 * null bila tidak ada pembagian dalam 12 bulan terakhir.
 */
function ttmDividend(history: { date: string; amount: number }[]): number | null {
  const since = new Date(Date.now() - 365 * 86_400_000).toISOString().slice(0, 10);
  const sum = history.filter((d) => d.date >= since && d.amount > 0).reduce((t, d) => t + d.amount, 0);
  return sum > 0 ? Math.round(sum * 100) / 100 : null;
}

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

function toProfile(ap: any): YahooProfile | null {
  if (!ap) return null;
  const p = { sector: str(ap.sector), industry: str(ap.industry), summary: str(ap.longBusinessSummary)?.slice(0, 3000) ?? null, website: str(ap.website) };
  return p.sector || p.industry || p.summary ? p : null;
}

/**
 * Dividen & rasio neraca untuk satu saham. null = data tidak tersedia (bukan nol).
 * Catatan skema Yahoo: dividendYield/payoutRatio/profitMargins/*Growth berupa pecahan,
 * sedangkan debtToEquity (sudah %) dan currentRatio (sudah x) tidak.
 */
export async function fetchYahooFundamentals(code: string): Promise<YahooFundamentals | null> {
  const symbol = yahooSymbol(code);
  const historyPromise = fetchDividendHistory(code);

  for (let attempt = 0; attempt < 2; attempt++) {
    const session = await getSession(attempt > 0);
    if (!session) continue;
    let res: Response;
    try {
      res = await fetch(
        `https://query1.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(symbol)}?modules=summaryDetail,financialData,defaultKeyStatistics,earnings,incomeStatementHistory,assetProfile&crumb=${encodeURIComponent(session.crumb)}`,
        { headers: { "User-Agent": USER_AGENT, Cookie: session.cookie }, next: { revalidate: 21600 } },
      );
    } catch {
      return null;
    }
    if (res.status === 401) continue; // crumb basi — ulangi sekali dengan session baru
    if (!res.ok) return null;
    let payload: any;
    try {
      payload = await res.json();
    } catch {
      return null;
    }
    const result = payload?.quoteSummary?.result?.[0];
    if (!result) return null;
    const sd = result.summaryDetail;
    const fd = result.financialData;
    const ks = result.defaultKeyStatistics;
    const dividendHistory = await historyPromise;
    const yearlyMap = new Map<number, { year: number; revenue: number | null; earnings: number | null }>();
    for (const stmt of (result.incomeStatementHistory?.incomeStatementHistory ?? []) as any[]) {
      const endFmt = typeof stmt?.endDate?.fmt === "string" ? stmt.endDate.fmt : null;
      const year = endFmt ? Number(endFmt.slice(0, 4)) : NaN;
      if (!Number.isFinite(year)) continue;
      yearlyMap.set(year, {
        year,
        revenue: raw(stmt?.totalRevenue) || null,
        earnings: raw(stmt?.netIncome) || null,
      });
    }
    for (const y of (result.earnings?.financialsChart?.yearly ?? []) as any[]) {
      const year = Number(y?.date);
      if (!Number.isFinite(year)) continue;
      const existing = yearlyMap.get(year);
      // Nilai tepat 0 di data tahunan Yahoo adalah data kosong (mis. DSSA), bukan pendapatan/laba nol.
      const rev = raw(y?.revenue) || existing?.revenue || null;
      const earn = raw(y?.earnings) || existing?.earnings || null;
      yearlyMap.set(year, { year, revenue: rev, earnings: earn });
    }
    const yearly = [...yearlyMap.values()].sort((a, b) => a.year - b.year).slice(-5);
    return {
      dividendYield: pct(raw(sd?.dividendYield)),
      payoutRatio: pct(raw(sd?.payoutRatio)),
      dividendPerShare: ttmDividend(dividendHistory) ?? raw(sd?.trailingAnnualDividendRate),
      dividendHistory,
      der: raw(fd?.debtToEquity),
      currentRatio: raw(fd?.currentRatio),
      netMargin: pct(raw(fd?.profitMargins)),
      revenueGrowth: pct(raw(fd?.revenueGrowth)),
      earningsGrowth: pct(raw(fd?.earningsGrowth)),
      operatingCashflow: raw(fd?.operatingCashflow),
      freeCashflow: raw(fd?.freeCashflow),
      returnOnAssets: pct(raw(fd?.returnOnAssets)),
      trailingEps: raw(ks?.trailingEps),
      mostRecentQuarter: ks?.mostRecentQuarter?.fmt ?? null,
      lastFiscalYearEnd: ks?.lastFiscalYearEnd?.fmt ?? null,
      heldInsiders: pct(raw(ks?.heldPercentInsiders)),
      yearly,
      financialCurrency: typeof fd?.financialCurrency === "string" ? fd.financialCurrency : null,
      profile: toProfile(result.assetProfile),
    };
  }
  return null;
}
