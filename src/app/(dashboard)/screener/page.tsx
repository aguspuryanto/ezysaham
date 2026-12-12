import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Info, Loader2, TriangleAlert } from "lucide-react";
import { fetchStocks } from "@/lib/api";
import { DIVIDEND_UNIVERSE, fetchTopDividends } from "@/lib/dividends";
import { SCREENERS, fundamentalScore } from "@/lib/screener";
import { toRow } from "@/lib/rows";
import { StockTable } from "@/components/dashboard/StockTable";
import { DividendFormat, ScoreFormat } from "./formats";
import { runQlsScreen } from "@/lib/qlsScreen";
import { QlsScreener } from "@/components/quality/QlsScreener";
import { runStyleScreen } from "@/lib/styleScreen";
import { StyleScreener } from "@/components/screener/StyleScreener";
import { runSwingScreen } from "@/lib/swingScreenServer";
import { SwingScreener } from "@/components/screener/SwingScreener";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/misc";
import { TermTooltip } from "@/components/ui/TermTooltip";
import type { TermId } from "@/lib/glossary";

export const metadata: Metadata = { title: "Screener Saham" };
export const revalidate = 300;

const TABS = [
  { key: "all", label: "Semua" },
  { key: "gaya", label: "Layak per Gaya" },
  { key: "qls", label: "Quality (QLS)" },
  { key: "swing", label: "Swing 10%" },
  { key: "gainer", label: "Top Gainer" },
  { key: "momentum", label: "Momentum" },
  { key: "breakout", label: "Breakout" },
  { key: "pullback", label: "Pullback" },
  { key: "dividend", label: "Dividen" },
  { key: "fundamental", label: "Fundamental" },
  { key: "accumulation", label: "Akumulasi" },
  { key: "active", label: "Teraktif" },
  { key: "loser", label: "Top Loser" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

/** Tab yang dinonaktifkan sementara (belum diperlukan). Hapus dari daftar ini untuk menampilkannya lagi. */
const DISABLED_TABS: ReadonlySet<TabKey> = new Set<TabKey>(["gaya", "qls"]);
const ACTIVE_TABS = TABS.filter((t) => !DISABLED_TABS.has(t.key));

/** Tab yang berisi saham yang sudah naik — rawan memicu FOMO, jadi diberi peringatan. */
const FOMO_TABS: TabKey[] = ["gainer", "momentum", "breakout"];

/** Istilah yang perlu dipahami untuk membaca tiap tab. */
const TAB_TERMS: Record<TabKey, TermId[]> = {
  all: ["per", "roe", "kapitalisasi", "nilai-transaksi"],
  gaya: ["nilai-transaksi", "momentum", "value-trap"],
  qls: ["qls", "nilai-transaksi", "free-float", "fomo"],
  swing: ["momentum", "nilai-transaksi", "saham-gorengan", "fomo"],
  gainer: ["ara-arb", "fomo", "nilai-transaksi"],
  momentum: ["momentum", "fomo", "saham-gorengan", "nilai-transaksi"],
  breakout: ["momentum", "fomo", "nilai-transaksi"],
  pullback: ["momentum", "fomo", "nilai-transaksi"],
  dividend: ["dividend-yield", "payout-ratio", "cum-date", "dividend-trap"],
  fundamental: ["skor-fundamental", "per", "roe", "pbv", "value-trap"],
  accumulation: ["akumulasi", "nilai-transaksi", "saham-gorengan"],
  active: ["nilai-transaksi", "volume"],
  loser: ["value-trap", "ara-arb"],
};

export default async function ScreenerPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab: rawTab } = await searchParams;
  // Tab nonaktif (mis. dari tautan lama) kembali ke "Semua".
  const tab: TabKey = ACTIVE_TABS.some((t) => t.key === rawTab) ? (rawTab as TabKey) : "all";
  const def = SCREENERS.find((s) => s.key === tab);
  const title = tab === "dividend" ? "Top Dividen" : tab === "qls" ? "Quality Screener (QLS)" : tab === "gaya" ? "Layak per Gaya" : (def?.title ?? "Semua Saham");
  const description =
    tab === "dividend"
      ? `Dividend yield (12 bulan terakhir) tertinggi dari ${DIVIDEND_UNIVERSE} saham berkapitalisasi terbesar dengan nilai transaksi ≥ Rp1 M hari ini. Yield tinggi belum tentu berulang — cek konsistensi riwayat dividennya.`
      : (def?.description ?? "Seluruh saham BEI yang aktif diperdagangkan. Gunakan filter dan urutan untuk menyaring sendiri.");

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Screener Saham</h1>
        <p className="text-sm text-muted-foreground">Saring saham berdasarkan momentum, fundamental, dividen, dan akumulasi.</p>
      </div>

      <nav aria-label="Kategori screener" className="-mx-4 overflow-x-auto px-4 scrollbar-none sm:mx-0 sm:px-0">
        <div className="flex w-max gap-2">
          {ACTIVE_TABS.map((t) => (
            <Link
              key={t.key}
              href={t.key === "all" ? "/screener" : `/screener?tab=${t.key}`}
              scroll={false}
              aria-current={tab === t.key ? "page" : undefined}
              className={cn(
                "rounded-full border px-3.5 py-1.5 text-sm font-medium whitespace-nowrap transition-colors",
                tab === t.key ? "border-primary bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              {t.label}
            </Link>
          ))}
        </div>
      </nav>

      {/* <div className="flex gap-3 rounded-xl border bg-card p-4">
        <Info className="mt-0.5 size-4 shrink-0 text-primary" />
        <div>
          <h2 className="font-semibold">{title}</h2>
          <p className="text-sm text-muted-foreground">{description}</p>
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span>Istilah terkait:</span>
            {TAB_TERMS[tab].map((id) => (
              <TermTooltip key={id} term={id} className="font-medium text-foreground" />
            ))}
            <Link href="/glosarium" className="font-medium text-primary hover:underline">Semua istilah</Link>
          </p>
        </div>
      </div> */}

      {FOMO_TABS.includes(tab) && (
        <p role="note" className="flex gap-2 rounded-xl border border-warn/40 bg-warn-soft px-4 py-3 text-sm">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden />
          <span>
            <strong className="font-semibold">Daftar ini berisi saham yang sudah naik.</strong> Momentum harian bisa berbalik cepat,
            terutama saat pasar sedang merah dan yang naik justru saham kecil. Perhatikan label{" "}
            <strong className="font-semibold text-down">Gorengan?</strong> dan <strong className="font-semibold text-warn">FOMO</strong>,
            cek penyebab kenaikan di keterbukaan informasi BEI, dan jangan mengejar harga di akhir lonjakan.
          </span>
        </p>
      )}

      {/* Judul & tab tampil langsung; tabel di-stream. key={tab} agar skeleton muncul lagi saat pindah tab
          (Top Dividen butuh fundamental ±150 saham dari Yahoo, bisa beberapa detik saat cache kosong). */}
      <Suspense
        key={tab}
        fallback={
          <TableSkeleton
            note={
              tab === "dividend"
                ? `Menghitung dividend yield ${DIVIDEND_UNIVERSE} saham…`
                : tab === "qls"
                  ? "Menganalisis kualitas, likuiditas, risiko FOMO & peluang entry seluruh saham likuid…"
                  : tab === "gaya"
                    ? "Menilai kelayakan intraday, swing & jangka panjang seluruh saham likuid…"
                    : tab === "swing"
                      ? "Mencari setup swing ±10% (tren, ruang naik, stop-loss) dari saham likuid…"
                      : undefined
            }
          />
        }
      >
        <ScreenerResults tab={tab} />
      </Suspense>
    </div>
  );
}

/** Data tabel per tab. Dipisah dari halaman agar bisa dibungkus Suspense. */
async function ScreenerResults({ tab }: { tab: TabKey }) {
  const stocks = await fetchStocks();
  if (tab === "all") return <StockTable key={tab} rows={stocks.filter((s) => s.volume > 0).map((s) => toRow(s))} ranked={false} />;
  if (tab === "qls") {
    const r = await runQlsScreen();
    return <QlsScreener rows={r.rows} universe={r.universe} analyzed={r.analyzed} failed={r.failed} asOf={r.asOf} />;
  }
  if (tab === "gaya") {
    const r = await runStyleScreen();
    return <StyleScreener rows={r.rows} universe={r.universe} analyzed={r.analyzed} failed={r.failed} asOf={r.asOf} />;
  }
  if (tab === "swing") {
    const r = await runSwingScreen();
    return <SwingScreener rows={r.rows} market={r.market} universe={r.universe} analyzed={r.analyzed} failed={r.failed} asOf={r.asOf} />;
  }
  if (tab === "dividend") {
    const picks = await fetchTopDividends(stocks);
    return <DividendFormat rows={picks.map((p) => toRow(p.stock, Math.round(p.dividendYield * 100) / 100))} />;
  }
  const result = SCREENERS.find((s) => s.key === tab)!.run(stocks).slice(0, 100);
  if (tab === "fundamental") return <ScoreFormat rows={result.map((s) => toRow(s, fundamentalScore(s)))} />;
  return <StockTable key={tab} rows={result.map((s) => toRow(s))} ranked />;
}

/** Skeleton menyerupai StockTable: baris filter + header tabel + baris data. */
function TableSkeleton({ note }: { note?: string }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Memuat data screener">
      <div className="flex flex-col gap-2 sm:flex-row">
        <Skeleton className="h-10 flex-1" />
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <Skeleton className="h-10 sm:w-40" />
          <Skeleton className="h-10 sm:w-40" />
        </div>
      </div>
      {note && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden /> {note}
        </p>
      )}
      <div className="overflow-hidden rounded-xl border bg-card">
        <Skeleton className="h-10 rounded-none" />
        <div className="divide-y">
          {Array.from({ length: 10 }).map((_, i) => (
            <div key={i} className="flex items-center gap-4 px-4 py-3">
              <Skeleton className="h-4 w-6" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-4 w-16" />
                <Skeleton className="h-3 w-40 max-w-full" />
              </div>
              <Skeleton className="hidden h-4 w-20 sm:block" />
              <Skeleton className="h-4 w-16" />
              <Skeleton className="h-6 w-14" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
