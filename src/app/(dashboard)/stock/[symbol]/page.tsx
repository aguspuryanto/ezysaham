import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Inter } from "next/font/google";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { fetchFundamentals, fetchHistory, fetchIntraday, fetchMonthlyCloses, fetchQuotes, fetchStock, fetchStocks, periodReturns, withQuotes } from "@/lib/api";
import { summarizeTechnicals } from "@/lib/indicators";
import { capTier, fundamentalScore } from "@/lib/screener";
import { fairValues } from "@/lib/valuation";
import { priceCheck } from "@/lib/priceCheck";
import { entrySignal } from "@/lib/entrySignal";
import { phaseFlag } from "@/lib/phaseFlag";
import { accumulationQualityScore } from "@/lib/aqs";
import { fomoDetector } from "@/lib/fomoDetector";
import { detectSuspension } from "@/lib/suspension";
import { riskProfile, stockVerdict } from "@/lib/stockVerdict";
import { analyzeQls } from "@/lib/qls";
import { analyzeStock } from "@/lib/stockAnalysis";
import { dividendTrap } from "@/lib/dividendTrap";
import { stockReport } from "@/lib/stockReport";
import { bedahContext, bedahData } from "@/lib/bedahData";
import { anomalyRules, avgTradedValue, type AnomalyContext, type AnomalyReport } from "@/lib/anomaly";
import { getAnomalyReport } from "@/lib/anomalyAi";
import { getProfileAi } from "@/lib/ai/profileAi";
import type { StockReport } from "@/lib/stockReport";
import type { Fundamentals, Stock } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { AutoRefresh } from "@/components/dashboard/AutoRefresh";
import { StockChartPanel } from "@/components/charts/StockChartPanel";
import { BedahDataCard } from "@/components/stock/BedahDataCard";
import { AskAiCard } from "@/components/stock/detail/AskAiCard";
import { AnomalyCard } from "@/components/stock/AnomalyCard";
import { StockHeader } from "@/components/stock/detail/StockHeader";
import { VerdictDetail } from "@/components/stock/detail/VerdictDetail";
import { QuickMetrics } from "@/components/stock/detail/QuickMetrics";
import { PriceCheckCard } from "@/components/stock/detail/PriceCheckCard";
import { DividendSection } from "@/components/stock/detail/DividendSection";
import { AnalysisTabs } from "@/components/stock/detail/AnalysisTabs";
import { RiskAnalysis } from "@/components/stock/detail/RiskAnalysis";
import { VerdictSnapshotRecorder } from "@/components/stock/detail/VerdictSnapshotRecorder";
import { QlsPanel } from "@/components/quality/QlsPanel";
import { ConclusionCard, FundamentalSummaryCard, ProfileCard, ReportNav, ReportSection, StyleFitCards, TechnicalSideCard } from "@/components/stock/detail/ReportSections";
import {
  AccumulationPanel,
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
 * Halaman detail saham — mengikuti template laporan docs/ANALISA_SAHAM_AI.md:
 * Header + ringkasan → 1 Profil & katalis → 2 Fundamental (+ valuasi, dividen) → 3 Teknikal & likuiditas (+ chart)
 * → 4 Kecocokan gaya investasi → 5 Kesimpulan & strategi (+ skor, risiko, QLS, berita) → Bedah data. Tanya AI melayang di kanan.
 * Detail lama tetap ada di tab tiap bagian. Backup: backup/stock-detail-2026-12-06/ (sebelumnya 2026-12-03).
 */
export default async function StockDetailPage({ params }: Props) {
  const { symbol: raw } = await params;
  const symbol = raw.toUpperCase();
  if (!/^[A-Z0-9]{2,8}$/.test(symbol)) notFound();

  const [all, history, fundamentals, quotes, monthly, intraday1d, history5y] = await Promise.all([
    fetchStocks(),
    fetchHistory(symbol, "1y"),
    fetchFundamentals(symbol),
    fetchQuotes([symbol]).catch(() => []),
    fetchMonthlyCloses(symbol),
    // Chart dibuka di 1 hari (intraday); bila tidak tersedia kembali ke candle harian 1 tahun.
    fetchIntraday(symbol, "1d").catch(() => null),
    // 5 tahun harian untuk reaksi harga di sekitar ex-date (cek jebakan dividen). Cache 6 jam.
    fetchHistory(symbol, "5y", 21600).catch(() => []),
  ]);
  const hasIntraday = Boolean(intraday1d?.points.length);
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
  // Satu status valuasi (Murah/Wajar/Mahal) untuk pilar kesimpulan, kartu samping chart, dan garis chart.
  const price = priceCheck(stock, valuation);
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
  // Fundamental · Momentum · Risk dinilai terpisah (EOD) — lihat docs/FUNDAMENTAL_MOMENTUM.md.
  const analysis = analyzeStock({ stock: closing, fundamentals, candles: history });
  // Jebakan dividen (docs/DIVIDEN_TRAP.md) — data penutupan EOD.
  const trap = dividendTrap({ stock: closing, fundamentals, candles: history5y, support: analysis.momentum.snapshot.support });
  // Laporan 5 bagian (docs/ANALISA_SAHAM_AI.md): profil, fundamental, teknikal, gaya investasi, kesimpulan.
  const report = stockReport({ stock: closing, fundamentals, analysis, price, valuation, trap, candles: history, suspension });
  const risks = riskProfile({ stock, signal, tech, flag, fomo, report: anomalyFallback, avgValue20: anomalyCtx.avgValue20 });
  const verdictSnapshot = {
    symbol: stock.symbol,
    price: stock.price,
    weekReturn: stock.returns.week,
    fundamentalScore: score,
    qualityScore: signal.checks.length ? signal.quality : null,
    valuationMargin: signal.marginOfSafety,
    technicalStatus: verdict.conditions.find((c) => c.label === "Teknikal")?.value ?? "Data kurang",
    rsi: tech?.rsi ?? null,
    riskLevel: verdict.conditions.find((c) => c.label === "Risiko")?.value ?? "Sedang",
    // Label verdict yang tampil di halaman (Stock Analysis Engine).
    overallLabel: analysis.verdict.verdict,
    capturedAt: new Date().toISOString(),
  };

  return (
    <div className={cn(inter.className, "stock-detail space-y-8 text-sm")}>
      <AutoRefresh />
      <VerdictSnapshotRecorder snapshot={verdictSnapshot} />
      <div className="space-y-4">
        <Link href="/screener" className="inline-flex min-h-8 items-center gap-1 text-[13px] text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Kembali ke screener
        </Link>
        <StockHeader stock={stock} tier={tier} suspension={suspension} isLive={isLive} />
        {/* Ringkasan + navigasi 5 bagian (docs/ANALISA_SAHAM_AI.md) */}
        <ReportNav report={report} verdict={analysis.verdict.verdict} />
      </div>

      {/* 1. Profil & katalis */}
      <ReportSection id="profil" description="Apa bisnisnya, apa yang menggerakkan pendapatannya, dan agenda yang bisa memengaruhi harga.">
        {/* Ringkasan bisnis oleh AI dari profil Yahoo (klasifikasi BEI bisa tertinggal, mis. FUTR). Versi aturan tampil dulu. */}
        <Suspense fallback={<ProfileCard report={report} symbol={stock.symbol} yahooIndustry={fundamentals?.profile?.industry} pending={Boolean(fundamentals?.profile?.summary)} />}>
          <ProfileAsync report={report} stock={closing} fundamentals={fundamentals} />
        </Suspense>
      </ReportSection>

      {/* 2. Fundamental singkat + valuasi */}
      <ReportSection id="fundamental" description="Kinerja keuangan, kesehatan neraca, valuasi dibanding sektor, dan dividen.">
        <Suspense fallback={null}>
          <PeerNoteAsync stock={closing} fundamentals={fundamentals} />
        </Suspense>
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="min-w-0 lg:col-span-2">
            <FundamentalSummaryCard report={report} />
          </div>
          <PriceCheckCard check={price} asOf={closing.lastDate} />
        </div>
        <Card className="p-4 sm:p-5">
          <AnalysisTabs
            tabs={[
              {
                key: "fundamental",
                label: "Detail fundamental",
                content: (
                  <div className="space-y-6">
                    <QuickMetrics stock={stock} fundamentals={fundamentals} />
                    <FundamentalPanel stock={stock} fundamentals={fundamentals} signal={signal} score={score} valuation={valuation} />
                  </div>
                ),
              },
              { key: "dividen", label: "Dividen & Anti-Dividen Trap", content: <DividendSection trap={trap} fundamentals={fundamentals} price={stock.price} symbol={stock.symbol} /> },
            ]}
          />
        </Card>
      </ReportSection>

      {/* 3. Teknikal & likuiditas */}
      <ReportSection id="teknikal" description="Arah tren harian & mingguan, level penting, dan seberapa mudah keluar-masuk posisi.">
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="min-w-0 space-y-3 p-4 sm:p-5 lg:col-span-2">
            <p className="text-[13px] text-muted-foreground">Tampil 1 hari terakhir; pilih 1T untuk melihat tren. Garis putus-putus = batas murah, nilai wajar, batas mahal.</p>
            <StockChartPanel
              symbol={stock.symbol}
              initialData={history}
              initialRange="1y"
              initialIntraday={hasIntraday ? intraday1d : null}
              defaultRange={hasIntraday ? "1d" : "1y"}
              returns={returns}
              valuationLevels={{ fairMedian: valuation.median }}
            />
          </Card>
          <TechnicalSideCard report={report} price={stock.price} />
        </div>
        <Card className="p-4 sm:p-5">
          <AnalysisTabs
            tabs={[
              { key: "teknikal", label: "Indikator teknikal", content: <TechnicalPanel stock={stock} tech={tech} signal={signal} fomo={fomo} /> },
              { key: "akumulasi", label: "Akumulasi", content: <AccumulationPanel aqs={aqs} flag={flag} /> },
            ]}
          />
        </Card>
      </ReportSection>

      {/* 4. Kecocokan gaya investasi */}
      <ReportSection id="gaya" description="Sangat Cocok / Cukup Cocok / Kurang Cocok untuk tiap gaya, beserta alasannya.">
        <StyleFitCards styles={report.styles} />
      </ReportSection>

      {/* 5. Kesimpulan & strategi */}
      <ReportSection id="kesimpulan" description="Gaya yang paling sesuai saat ini, risiko utama, dan tabel perbandingan.">
        <ConclusionCard report={report} />
        <Card className="p-4 sm:p-5">
          <AnalysisTabs
            tabs={[
              { key: "skor", label: "Skor & Skenario", content: <VerdictDetail analysis={analysis} isLive={isLive} /> },
              { key: "risiko", label: "Risiko", content: <RiskAnalysis categories={risks} report={anomalyFallback} /> },
              { key: "qls", label: "QLS & Entry", content: <QlsPanel result={qls} price={stock.price} /> },
              { key: "berita", label: "Berita & Aksi Korporasi", content: <NewsPanel symbol={stock.symbol} suspension={suspension} /> },
            ]}
          />
        </Card>
      </ReportSection>

      {/* Tanya AI — tombol melayang di tepi kanan (tengah layar), membuka panel tanya-jawab */}
      <AskAiCard symbol={stock.symbol} />

      {/* Bedah data — versi aturan (narasi AI dinonaktifkan; lihat lib/bedahAi.ts untuk mengaktifkan lagi) */}
      <BedahDataCard symbol={stock.symbol} result={{ source: "rules", sections: bedahRules, reason: "AI dinonaktifkan" }} asOf={stock.lastDate} />

      {/* Deteksi anomali oleh AI bila kredit tersedia; otomatis kembali ke versi aturan bila tidak. */}
      {/* <Suspense fallback={<AnomalySkeleton symbol={stock.symbol} />}>
        <AnomalyAsync stock={closing} fundamentals={fundamentals} ctx={anomalyCtx} rules={anomalyFallback} />
      </Suspense> */}
    </div>
  );
}

/** Profil bisnis: ringkasan AI dari Yahoo bila tersedia, selain itu versi aturan dari klasifikasi BEI. */
async function ProfileAsync({ report, stock, fundamentals }: { report: StockReport; stock: Stock; fundamentals: Fundamentals | null }) {
  const ai = await getProfileAi(stock, fundamentals);
  return <ProfileCard report={report} symbol={stock.symbol} ai={ai} yahooIndustry={fundamentals?.profile?.industry} />;
}

/** Catatan di bagian Fundamental bila bisnis terkini berbeda dari sektor BEI (pembanding PER/PBV tetap sektor BEI). */
async function PeerNoteAsync({ stock, fundamentals }: { stock: Stock; fundamentals: Fundamentals | null }) {
  const ai = await getProfileAi(stock, fundamentals);
  if (!ai?.differsFromIdx) return null;
  return (
    <p className="rounded-lg border border-warn/40 bg-warn-soft px-3 py-2 text-[13px] text-warn">
      <span className="font-semibold">Catatan pembanding:</span> bisnis terkini {stock.symbol} berbeda dari sektor BEI-nya ({stock.subSector}). PER, PBV, dan nilai wajar di bawah tetap
      dibandingkan dengan sektor BEI tersebut, jadi bisa kurang relevan.
    </p>
  );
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
