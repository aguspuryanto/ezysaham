import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Inter } from "next/font/google";
import { Suspense } from "react";
import { ArrowLeft, Layers, LineChart } from "lucide-react";
import { fetchFundamentals, fetchHistory, fetchMonthlyCloses, fetchQuotes, fetchStock, fetchStocks, periodReturns, withQuotes } from "@/lib/api";
import { summarizeTechnicals } from "@/lib/indicators";
import { capTier, fundamentalScore } from "@/lib/screener";
import { fairValues } from "@/lib/valuation";
import { entrySignal } from "@/lib/entrySignal";
import { strategyFit } from "@/lib/strategyFit";
import { phaseFlag } from "@/lib/phaseFlag";
import { accumulationQualityScore } from "@/lib/aqs";
import { fomoDetector } from "@/lib/fomoDetector";
import { detectSuspension } from "@/lib/suspension";
import { riskProfile, stockVerdict } from "@/lib/stockVerdict";
import { analyzeQls } from "@/lib/qls";
import { bedahContext, bedahData, type BedahContext, type BedahSection } from "@/lib/bedahData";
import { getBedahNarrative } from "@/lib/bedahAi";
import { anomalyRules, avgTradedValue, type AnomalyContext, type AnomalyReport } from "@/lib/anomaly";
import { getAnomalyReport } from "@/lib/anomalyAi";
import type { Fundamentals, Stock } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { AutoRefresh } from "@/components/dashboard/AutoRefresh";
import { StockChartPanel } from "@/components/charts/StockChartPanel";
import { BedahDataCard, BedahDataSkeleton } from "@/components/stock/BedahDataCard";
import { AnomalyCard } from "@/components/stock/AnomalyCard";
import { StockHeader } from "@/components/stock/detail/StockHeader";
import { VerdictCard } from "@/components/stock/detail/VerdictCard";
import { QuickMetrics } from "@/components/stock/detail/QuickMetrics";
import { TradingPlanCard } from "@/components/stock/detail/TradingPlanCard";
import { AnalysisTabs } from "@/components/stock/detail/AnalysisTabs";
import { RiskAnalysis } from "@/components/stock/detail/RiskAnalysis";
import { QlsPanel } from "@/components/quality/QlsPanel";
import { SectionHeading } from "@/components/stock/detail/ui";
import {
  AccumulationPanel,
  DividendPanel,
  FundamentalPanel,
  NewsPanel,
  TechnicalPanel,
} from "@/components/stock/detail/panels";

// 60 detik agar harga intraday (Yahoo) ikut segar saat AutoRefresh berjalan.
export const revalidate = 60;

// Font khusus halaman detail saham (scoped, lihat next/font: font berlaku di komponen yang memakainya).
const inter = Inter({ subsets: ["latin"], display: "swap" });

type Props = { params: Promise<{ symbol: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { symbol } = await params;
  const s = await fetchStock(symbol);
  return { title: s ? `${s.symbol} — ${s.name}` : symbol.toUpperCase() };
}

/**
 * Halaman detail saham — "Stock Decision Assistant":
 * Header → Verdict → Metrik utama → Chart + Skenario → Analysis Center → Risiko → Analisis mendalam.
 * Prinsip: kesimpulan dulu, bukti kedua, detail saat dibutuhkan.
 */
export default async function StockDetailPage({ params }: Props) {
  const { symbol: raw } = await params;
  const symbol = raw.toUpperCase();
  if (!/^[A-Z0-9]{2,8}$/.test(symbol)) notFound();

  const [all, history, fundamentals, quotes, monthly] = await Promise.all([
    fetchStocks(),
    fetchHistory(symbol, "1y"),
    fetchFundamentals(symbol),
    fetchQuotes([symbol]).catch(() => []),
    fetchMonthlyCloses(symbol),
  ]);
  const closing = all.find((s) => s.symbol === symbol);
  if (!closing) notFound();
  // Pasardana hanya berisi harga penutupan hari bursa sebelumnya; timpa harga dengan
  // harga intraday Yahoo (tertunda ±10 menit) bila tersedia. Data lain tetap dari Pasardana.
  const [stock] = withQuotes([closing], quotes);
  const isLive = quotes.length > 0;

  const returns = periodReturns(stock, monthly, history);
  const tech = summarizeTechnicals(history);
  const score = fundamentalScore(stock);
  const tier = capTier(stock.marketCap);
  const valuation = fairValues(stock, all);
  const signal = entrySignal(stock, fundamentals, valuation.median, tech);
  const fits = strategyFit(stock, fundamentals, tech, signal);
  const flag = phaseFlag(stock, fundamentals, history);
  const fomo = fomoDetector(stock, history, signal);
  // EOD only: abaikan candle intraday setelah tanggal penutupan Pasardana.
  const aqs = accumulationQualityScore({ candles: history, freeFloat: stock.freeFloat, asOf: closing.lastDate });
  const suspension = detectSuspension(stock, history);
  const bedahCtx = bedahContext(stock, all, history);
  const bedahRules = bedahData(stock, fundamentals, bedahCtx);
  const anomalyCtx: AnomalyContext = {
    ...bedahCtx,
    peers: valuation.peers,
    fairMedian: valuation.median,
    avgValue20: avgTradedValue(history),
  };
  const anomalyFallback = anomalyRules(closing, fundamentals, anomalyCtx);
  const verdict = stockVerdict({ signal, tech, flag, fomo, aqs, report: anomalyFallback });
  // QLS memakai data penutupan (EOD), bukan harga intraday.
  const qls = analyzeQls(closing, fundamentals, history, { asOf: closing.lastDate });
  const risks = riskProfile({ stock, signal, tech, flag, fomo, report: anomalyFallback, avgValue20: anomalyCtx.avgValue20 });

  return (
    <div className={cn(inter.className, "stock-detail space-y-6 text-sm")}>
      <AutoRefresh />
      <Link href="/screener" className="inline-flex min-h-8 items-center gap-1 text-[13px] text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Kembali ke screener
      </Link>

      {/* 1. Header */}
      <StockHeader stock={stock} tier={tier} suspension={suspension} isLive={isLive} />

      {/* 2. Verdict — informasi utama pertama */}
      <VerdictCard verdict={verdict} signal={signal} fundamentalScore={score} aqs={aqs} asOf={stock.lastDate} isLive={isLive} />

      {/* 3. Metrik utama */}
      <QuickMetrics stock={stock} fundamentals={fundamentals} />

      {/* 4–5. Chart (area utama) + skenario harga */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="min-w-0 space-y-3 p-4 sm:p-5 lg:col-span-2">
          <SectionHeading icon={LineChart} title="Chart Harga" description="Intraday 1–5 hari atau candlestick harian dengan volume, moving average, RSI & MACD." />
          <StockChartPanel symbol={stock.symbol} initialData={history} initialRange="1y" returns={returns} />
        </Card>
        <TradingPlanCard signal={signal} price={stock.price} fits={fits} invalidation={verdict.invalidation} />
      </div>

      {/* 6. Analysis Center */}
      <Card className="p-4 sm:p-5">
        <SectionHeading id="analysis-title" icon={Layers} title="Analysis Center" description="Detail lengkap per kategori. Pilih tab yang ingin dipelajari." />
        <div className="mt-3">
          <AnalysisTabs
            tabs={[
              {
                key: "fundamental",
                label: "Fundamental",
                content: <FundamentalPanel stock={stock} fundamentals={fundamentals} signal={signal} score={score} valuation={valuation} />,
              },
              { key: "teknikal", label: "Teknikal", content: <TechnicalPanel stock={stock} tech={tech} signal={signal} fomo={fomo} /> },
              { key: "akumulasi", label: "Akumulasi", content: <AccumulationPanel aqs={aqs} flag={flag} /> },
              { key: "qls", label: "QLS & Entry", content: <QlsPanel result={qls} price={stock.price} /> },
              { key: "dividen", label: "Dividen", content: <DividendPanel fundamentals={fundamentals} price={stock.price} /> },
              { key: "berita", label: "Berita & Aksi Korporasi", content: <NewsPanel symbol={stock.symbol} suspension={suspension} /> },
            ]}
          />
        </div>
      </Card>

      {/* 7. Risiko */}
      <RiskAnalysis categories={risks} report={anomalyFallback} />

      {/* 8. Analisis mendalam (AI bila kredit tersedia, otomatis kembali ke versi aturan) */}
      <Suspense fallback={<BedahDataSkeleton symbol={stock.symbol} />}>
        {/* AI memakai data penutupan harian (bukan harga intraday) agar cache per hari stabil */}
        <BedahDataAsync stock={closing} fundamentals={fundamentals} ctx={bedahCtx} rules={bedahRules} />
      </Suspense>

      {/* Deteksi anomali oleh AI bila kredit tersedia; otomatis kembali ke versi aturan bila tidak. */}
      {/* <Suspense fallback={<AnomalySkeleton symbol={stock.symbol} />}>
        <AnomalyAsync stock={closing} fundamentals={fundamentals} ctx={anomalyCtx} rules={anomalyFallback} />
      </Suspense> */}
    </div>
  );
}

/** Narasi AI (TokenKoding) bila kredit tersedia; otomatis kembali ke versi aturan bila tidak. */
async function BedahDataAsync({
  stock,
  fundamentals,
  ctx,
  rules,
}: {
  stock: Stock;
  fundamentals: Fundamentals | null;
  ctx: BedahContext;
  rules: BedahSection[];
}) {
  const result = await getBedahNarrative(stock, fundamentals, ctx, rules);
  return <BedahDataCard symbol={stock.symbol} result={result} asOf={stock.lastDate} />;
}

/** Deteksi anomali oleh AI bila kredit tersedia; otomatis kembali ke versi aturan bila tidak. */
async function AnomalyAsync({
  stock,
  fundamentals,
  ctx,
  rules,
}: {
  stock: Stock;
  fundamentals: Fundamentals | null;
  ctx: AnomalyContext;
  rules: AnomalyReport;
}) {
  const result = await getAnomalyReport(stock, fundamentals, ctx, rules);
  return <AnomalyCard symbol={stock.symbol} result={result} asOf={stock.lastDate} />;
}
