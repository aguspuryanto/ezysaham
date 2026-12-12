import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Inter } from "next/font/google";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { fetchFundamentals, fetchHistory, fetchIntraday, fetchMarketIndex, fetchMonthlyCloses, fetchQuotes, fetchStock, fetchStocks, periodReturns, withQuotes } from "@/lib/api";
import { summarizeTechnicals } from "@/lib/indicators";
import { capTier, fundamentalScore, riskFlags } from "@/lib/screener";
import { fairValues } from "@/lib/valuation";
import { priceCheck } from "@/lib/priceCheck";
import { entrySignal } from "@/lib/entrySignal";
import { phaseFlag } from "@/lib/phaseFlag";
import { accumulationQualityScore } from "@/lib/aqs";
import { fomoDetector } from "@/lib/fomoDetector";
import { detectSuspension } from "@/lib/suspension";
import { buildVerdictSnapshot } from "@/lib/notifications/verdictSnapshot";
import { analyzeQls } from "@/lib/qls";
import { analyzeStock } from "@/lib/stockAnalysis";
import { dividendTrap } from "@/lib/dividendTrap";
import { stockReport } from "@/lib/stockReport";
import { buildTradingPlan } from "@/lib/tradingPlan";
import { analyzeSwing, swingMarket, swingUniverse } from "@/lib/swingScreen";
import { investorProtection } from "@/lib/protection";
import { earlyWarning } from "@/lib/ews";
import { analyzeGuide, eodOnly, sectorWeekReturn } from "@/lib/styleGuidePipeline";
import { bedahContext, bedahData } from "@/lib/bedahData";
import { anomalyRules, avgTradedValue, type AnomalyContext, type AnomalyReport } from "@/lib/anomaly";
import { getAnomalyReport } from "@/lib/anomalyAi";
import { getProfileAi } from "@/lib/ai/profileAi";
import type { StockReport } from "@/lib/stockReport";
import type { Fundamentals, Stock } from "@/lib/types";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/format";
import { Card } from "@/components/ui/card";
import { AutoRefresh } from "@/components/dashboard/AutoRefresh";
import { StockChartPanel } from "@/components/charts/StockChartPanel";
import { BedahDataCard } from "@/components/stock/BedahDataCard";
import { AskAiCard } from "@/components/stock/detail/AskAiCard";
import { AnomalyCard } from "@/components/stock/AnomalyCard";
import { StockHeader } from "@/components/stock/detail/StockHeader";
import { VerdictDetail } from "@/components/stock/detail/VerdictDetail";
import { PriceCheckCard } from "@/components/stock/detail/PriceCheckCard";
import { DividendSection } from "@/components/stock/detail/DividendSection";
import { AnalysisTabs } from "@/components/stock/detail/AnalysisTabs";
import { VerdictSnapshotRecorder } from "@/components/stock/detail/VerdictSnapshotRecorder";
import { TradingPlanSection } from "@/components/stock/detail/TradingPlanSection";
import { SwingPlanCard } from "@/components/stock/detail/SwingPlanCard";
import { QlsPanel } from "@/components/quality/QlsPanel";
import { ProtectionCenter, ProtectionSideCard } from "@/components/stock/protection/ProtectionCenter";
import { EarlyWarningCenter } from "@/components/stock/ews/EarlyWarningCenter";
import { StyleGuideCard } from "@/components/stock/detail/StyleGuideCard";
import { FundamentalSummaryCard, MoreDetails, ProfileCard, SummaryCard, TechnicalSideCard } from "@/components/stock/detail/ReportSections";
import { AccumulationPanel, FundamentalPanel, TechnicalPanel } from "@/components/stock/detail/panels";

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
 * Halaman detail saham untuk investor pemula (template docs/ANALISA_SAHAM_AI.md), dua kolom:
 * - Kiri: chart di paling atas, Panduan per gaya (Intraday · Swing · Jangka Panjang; rincian skor & skenario dilipat di bawahnya),
 *   lalu satu set tab (Proteksi Investor · Peringatan Dini · Keuangan · Teknikal · Rencana transaksi · Dividen · Bisnis · Bedah data).
 * - Kanan (sidebar): kesimpulan + 4 jawaban singkat + risiko, Proteksi Investor, Murah/Mahal, tren & level penting.
 * Di layar kecil urutannya: chart → panduan per gaya → sidebar → tab. Tiap informasi tampil sekali; rincian lanjutan dilipat.
 * Backup: backup/stock-detail-2026-12-09/ (sebelumnya 2026-12-06, 2026-12-03).
 */
export default async function StockDetailPage({ params }: Props) {
  const { symbol: raw } = await params;
  const symbol = raw.toUpperCase();
  if (!/^[A-Z0-9]{2,8}$/.test(symbol)) notFound();

  const [all, history, fundamentals, quotes, monthly, intraday1d, history5y, ihsg] = await Promise.all([
    fetchStocks(),
    fetchHistory(symbol, "1y"),
    fetchFundamentals(symbol),
    fetchQuotes([symbol]).catch(() => []),
    fetchMonthlyCloses(symbol),
    // Chart dibuka di 1 hari (intraday); bila tidak tersedia kembali ke candle harian 1 tahun.
    fetchIntraday(symbol, "1d").catch(() => null),
    // 5 tahun harian untuk reaksi harga di sekitar ex-date (cek jebakan dividen). Cache 6 jam.
    fetchHistory(symbol, "5y", 21600).catch(() => []),
    // IHSG untuk komponen kondisi pasar Early Warning System.
    fetchMarketIndex("^JKSE", "IHSG", "6mo").catch(() => null),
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
  // Label Gorengan?/FOMO — aturan yang sama dengan tabel screener; memakai harga yang ditampilkan di header.
  const risk = riskFlags(stock);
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
  // Versi aturan Deteksi Anomali — dipakai AnomalyAsync (saat ini dinonaktifkan, lihat bagian bawah halaman).
  const anomalyFallback = anomalyRules(closing, fundamentals, anomalyCtx);
  // QLS memakai data penutupan (EOD), bukan harga intraday.
  const qls = analyzeQls(closing, fundamentals, history, { asOf: closing.lastDate });
  // Fundamental · Momentum · Risk dinilai terpisah (EOD) — lihat docs/FUNDAMENTAL_MOMENTUM.md.
  const analysis = analyzeStock({ stock: closing, fundamentals, candles: history });
  // Jebakan dividen (docs/DIVIDEN_TRAP.md) — data penutupan EOD.
  const trap = dividendTrap({ stock: closing, fundamentals, candles: history5y, support: analysis.momentum.snapshot.support });
  // Laporan 5 bagian (docs/ANALISA_SAHAM_AI.md): profil, fundamental, teknikal, gaya investasi, kesimpulan.
  const report = stockReport({ stock: closing, fundamentals, analysis, price, valuation, trap, candles: history, suspension });
  // Rencana Swing 10% — logika & data (penutupan) yang sama dengan tab Screener "Swing 10%".
  const swingAsOf = closing.lastDate?.slice(0, 10) ?? null;
  const swingBase = analyzeSwing(closing, history, swingAsOf);
  const swingSetup = swingBase && { ...swingBase, sources: swingUniverse(all).find((u) => u.stock.symbol === symbol)?.sources };
  const swingMkt = swingMarket((ihsg?.points ?? []).filter((p) => !swingAsOf || p.time <= swingAsOf).map((p) => p.value), all);
  const tradingPlan = buildTradingPlan({ stock: closing, currentPrice: stock.price, analysis, qls, report, suspension, candles: history });
  // Investor Protection System (docs/INVESTOR_PROTECTION.md) — deterministik, data EOD.
  const protection = investorProtection({
    stock: closing,
    fundamentals,
    analysis,
    candles: history,
    suspension,
    price,
    qls,
    aqsScore: aqs.score,
    nextExDate: trap.nextExEstimate,
  });
  // Early Warning System (docs/EWS.md) — mode EOD: hanya candle s.d. tanggal penutupan Pasardana.
  const eodCandles = eodOnly(history, closing.lastDate);
  const sectorWeek = sectorWeekReturn(closing, all);
  const ews = earlyWarning({
    candles: eodCandles,
    market: { ihsg: ihsg?.points ?? null, sectorWeek, sectorName: closing.sector, protection: { critical: protection.counts.CRITICAL, high: protection.counts.HIGH } },
    // Sesi berjalan: harga Yahoo tertunda ±10 menit, acuan = penutupan sebelumnya.
    live: isLive ? { price: stock.price, prevClose: stock.price - stock.changeValue, date: new Date().toISOString() } : null,
  });
  // Kartu Kondisi Pasar (docs/EWS.md bagian 6) dinonaktifkan sementara. Untuk mengaktifkan lagi: ambil USD/IDR 1 tahun,
  // hitung marketUncertainty({ ihsg, usdIdr, breadth: { ...marketBreadth(all), ...monthBreadth(all) } }) dan kirim ke EarlyWarningCenter lewat prop `market`.
  // Panduan per gaya (Intraday · Swing · Jangka Panjang) — jalur yang sama dengan screener "Layak per Gaya",
  // seluruhnya EOD (harga penutupan). Engine yang inputnya sudah EOD dipakai ulang.
  const guide = analyzeGuide(
    { stock: closing, all, history, history5y, fundamentals, ihsg: ihsg?.points ?? null },
    { analysis, qls, aqs, trap },
  );
  // Snapshot notifikasi perubahan verdict — builder yang sama dengan pemantau watchlist (API verdict-snapshot).
  const verdictSnapshot = buildVerdictSnapshot({ stock, closing, allStocks: all, history, fundamentals, analysis });

  return (
    <div className={cn(inter.className, "stock-detail space-y-6 text-sm")}>
      <AutoRefresh />
      <VerdictSnapshotRecorder snapshot={verdictSnapshot} />
      <div className="space-y-4">
        <Link href="/screener" className="inline-flex min-h-8 items-center gap-1 text-[13px] text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Kembali ke screener
        </Link>
        <StockHeader stock={stock} tier={tier} suspension={suspension} isLive={isLive} risk={risk} />
      </div>

      {/* Dua kolom mulai xl: konten utama (kiri) + sidebar (kanan). Di bawah xl: chart → panduan → sidebar → tab. */}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        {/* Chart — paling atas */}
        <Card className="min-w-0 p-4 sm:p-5 xl:col-start-1 xl:row-start-1">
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

        {/* Panduan per gaya — jawaban utama "layak untuk gaya apa", tepat di bawah chart */}
        <div className="@container min-w-0 xl:col-start-1 xl:row-start-2">
          <StyleGuideCard guide={guide} details={<VerdictDetail analysis={analysis} isLive={isLive} />} />
        </div>

        {/* Sidebar kanan */}
        <aside aria-label="Ringkasan" className="grid min-w-0 content-start gap-4 md:grid-cols-2 lg:grid-cols-3 xl:col-start-2 xl:row-span-3 xl:row-start-1 xl:grid-cols-1">
          <SummaryCard report={report} verdict={analysis.verdict} price={price} guide={guide} />
          <ProtectionSideCard result={protection} ews={ews} verdictTone={analysis.verdict.tone} />
          <PriceCheckCard check={price} asOf={closing.lastDate} />
          <TechnicalSideCard report={report} price={stock.price} />
        </aside>

        {/* Analisis per topik — @container: grid di dalam tab mengikuti lebar kolom ini, bukan lebar layar. */}
        <div className="@container min-w-0 xl:col-start-1 xl:row-start-3">
          <AnalysisTabs
            flush
            tabs={[
              {
                key: "proteksi",
                label: "Proteksi Investor",
                content: (
                  <ProtectionCenter result={protection} currentPrice={stock.price} stopLoss={tradingPlan.levels?.stopLoss ?? null} sector={stock.sector} />
                ),
              },
              {
                key: "peringatan",
                label: "Peringatan Dini",
                content: <EarlyWarningCenter ews={ews} symbol={stock.symbol} />,
              },
              {
                key: "keuangan",
                label: "Keuangan",
                content: (
                  <div className="space-y-4">
                    <Suspense fallback={null}>
                      <PeerNoteAsync stock={closing} fundamentals={fundamentals} />
                    </Suspense>
                    <FundamentalSummaryCard report={report} />
                    <MoreDetails summary="Tren laba & kualitas bisnis">
                      <FundamentalPanel stock={stock} fundamentals={fundamentals} signal={signal} score={score} />
                    </MoreDetails>
                  </div>
                ),
              },
              {
                key: "teknikal",
                label: "Teknikal",
                content: (
                  <div className="space-y-4">
                    <Card className="p-4 sm:p-5">
                      <TechnicalPanel stock={stock} tech={tech} signal={signal} fomo={fomo} />
                    </Card>
                    <MoreDetails summary="Akumulasi">
                      <AccumulationPanel aqs={aqs} flag={flag} />
                    </MoreDetails>
                  </div>
                ),
              },
              {
                key: "rencana",
                label: "Rencana transaksi",
                content: (
                  <div className="space-y-4">
                    <SwingPlanCard setup={swingSetup} market={swingMkt} asOf={swingAsOf} />
                    <MoreDetails summary="Rencana lanjutan" hint="Area beli bertahap, target bertingkat & kalkulator posisi — level berbeda dari Swing 10%">
                      <TradingPlanSection plan={tradingPlan} currentPrice={stock.price} swing={guide.items.find((g) => g.key === "swing")} />
                    </MoreDetails>
                    <MoreDetails summary="Rincian skor QLS" hint="Skor pendukung; status Swing di atas memakai hasil ini">
                      <QlsPanel result={qls} />
                    </MoreDetails>
                  </div>
                ),
              },
              {
                key: "dividen",
                label: "Dividen",
                content: (
                  <Card className="p-4 sm:p-5">
                    <DividendSection trap={trap} fundamentals={fundamentals} price={stock.price} symbol={stock.symbol} />
                  </Card>
                ),
              },
              {
                key: "bisnis",
                label: "Bisnis",
                content: (
                  // Ringkasan bisnis oleh AI dari profil Yahoo (klasifikasi BEI bisa tertinggal, mis. FUTR). Versi aturan tampil dulu.
                  <Suspense fallback={<ProfileCard report={report} symbol={stock.symbol} yahooIndustry={fundamentals?.profile?.industry} pending={Boolean(fundamentals?.profile?.summary)} />}>
                    <ProfileAsync report={report} stock={closing} fundamentals={fundamentals} />
                  </Suspense>
                ),
              },
              {
                key: "bedah",
                label: "Bedah data",
                // Versi aturan (narasi AI dinonaktifkan; lihat lib/bedahAi.ts untuk mengaktifkan lagi)
                content: <BedahDataCard symbol={stock.symbol} result={{ source: "rules", sections: bedahRules, reason: "AI dinonaktifkan" }} asOf={stock.lastDate} />,
              },
            ]}
          />
        </div>
      </div>

      {/* Tanya AI — tombol melayang di tepi kanan (tengah layar), membuka panel tanya-jawab */}
      <AskAiCard symbol={stock.symbol} />

      {/* Satu-satunya disclaimer halaman. */}
      <p className="text-[11px] leading-relaxed text-muted-foreground">
        Disusun otomatis dari data penutupan{closing.lastDate ? ` ${formatDate(closing.lastDate)}` : ""} (Pasardana &amp; Yahoo Finance). Bahan belajar, bukan
        rekomendasi beli/jual.
      </p>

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
