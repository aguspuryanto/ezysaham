import Link from "next/link";
import { ClipboardList, Hand, TriangleAlert } from "lucide-react";
import { REGIME_GUIDANCE, type Regime } from "./MarketStats";
import { LOW_PRICE, SCALP, liquidLowPrice, scalpingScreen } from "@/lib/scalpingScreen";
import { formatDate, formatNumber, formatPercent, formatPrice, formatRupiah } from "@/lib/format";
import type { Stock } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, Skeleton } from "@/components/ui/misc";

/**
 * Kriteria Screening Harian Sebelum Pasar Buka (scalping) — lib/scalpingScreen.ts.
 * Kriteria 1–3 dihitung dari data penutupan terakhir; kriteria 4 (spread) dicek manual
 * di aplikasi sekuritas pukul 09.00–09.30 WIB karena data bid/offer tidak tersedia.
 */
export function DailyWorkflowCard({ stocks, regime }: { stocks: Stock[]; regime: Regime }) {
  const r = scalpingScreen(stocks);
  const low = liquidLowPrice(stocks);
  const month = r.asOf ? new Date(r.asOf).toLocaleDateString("id-ID", { month: "long", year: "numeric" }) : null;
  const regimeInfo = REGIME_GUIDANCE[regime];
  const fee = `${formatNumber(SCALP.feeRoundTrip.min, 2)}%–${formatNumber(SCALP.feeRoundTrip.max, 2)}%`;

  const criteria = [
    { label: `Nilai transaksi ≥ ${formatRupiah(SCALP.minValue, true)}`, detail: "Cukup banyak pelaku pasar, mudah keluar tanpa menggerakkan harga.", count: r.passed.value },
    {
      label: `Naik ${SCALP.minChange}%–${SCALP.maxChange}% hari ini`,
      detail: `Jangan kejar yang sudah naik > ${SCALP.avoidChange}%: rawan aksi ambil untung.`,
      count: r.passed.change,
    },
    { label: "Harga di atas VWAP", detail: "Harga bertahan di atas rata-rata transaksi hari itu = momentum masih kuat.", count: r.passed.vwap },
    { label: "Spread maks. 1–2 tick", detail: `Cek manual di antrean bid/offer; fee beli + jual ±${fee}.`, count: null },
  ];

  return (
    <Card>
      <CardHeader className="flex-row flex-wrap items-start justify-between gap-3">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <ClipboardList className="size-4 text-primary" aria-hidden /> Kriteria Screening Harian Sebelum Pasar Buka
          </CardTitle>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Saham primadona scalping berganti tiap pagi. Hasil di bawah dari penutupan {formatDate(r.asOf)} — cek ulang di aplikasi sekuritasmu pukul
            09.00–09.30 WIB.
          </p>
        </div>
        <Badge variant={regime === "BULLISH" ? "up" : regime === "BEARISH" ? "down" : "outline"}>{regimeInfo.label}</Badge>
      </CardHeader>

      <CardContent className="space-y-5">
        <ol className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {criteria.map((c, i) => (
            <li key={c.label} className="flex flex-col gap-1 rounded-xl border bg-muted/25 p-3">
              <div className="flex items-start justify-between gap-2">
                <span className="text-[13px] font-semibold">
                  {i + 1}. {c.label}
                </span>
                {c.count == null ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded bg-warn-soft px-1.5 py-0.5 text-[10px] font-semibold text-warn">
                    <Hand className="size-3" aria-hidden /> Manual
                  </span>
                ) : (
                  <span className="shrink-0 rounded bg-card px-1.5 py-0.5 text-[11px] font-semibold tabular-nums" title="Saham yang lolos sampai kriteria ini">
                    {c.count}
                  </span>
                )}
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">{c.detail}</p>
            </li>
          ))}
        </ol>

        {r.candidates.length === 0 ? (
          <div className="rounded-xl border border-dashed p-5 text-center text-sm text-muted-foreground">
            <p className="font-medium text-foreground">Belum ada saham yang memenuhi kriteria 1–3.</p>
            <p className="mt-1 text-xs">Tidak ada setup = tidak perlu transaksi. Menunggu juga keputusan.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-[13px] tabular-nums">
              <thead className="text-xs text-muted-foreground">
                <tr className="text-left">
                  <th className="py-1.5 pr-3 font-medium">Saham</th>
                  <th className="py-1.5 pr-3 text-right font-medium">Harga</th>
                  <th className="py-1.5 pr-3 text-right font-medium">Naik</th>
                  <th className="py-1.5 pr-3 text-right font-medium">Nilai transaksi</th>
                  <th className="py-1.5 pr-3 text-right font-medium">VWAP</th>
                  <th className="py-1.5 text-right font-medium" title="Biaya 1 tick dibanding harga — bandingkan dengan fee beli + jual">
                    1 tick
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {r.candidates.map((c) => (
                  <tr key={c.symbol}>
                    <td className="py-2 pr-3">
                      <Link href={`/stock/${c.symbol}`} className="font-semibold hover:text-primary">
                        {c.symbol}
                      </Link>
                      <span className="block max-w-[180px] truncate text-xs text-muted-foreground">{c.name}</span>
                    </td>
                    <td className="py-2 pr-3 text-right font-semibold">{formatPrice(c.price)}</td>
                    <td className="py-2 pr-3 text-right font-semibold text-up">{formatPercent(c.change, 1)}</td>
                    <td className="py-2 pr-3 text-right">
                      {formatRupiah(c.value, true)}
                      {c.veryLiquid && <span className="block text-[11px] text-up">sangat likuid</span>}
                    </td>
                    <td className="py-2 pr-3 text-right">
                      {formatPrice(Math.round(c.vwap))}
                      <span className="block text-[11px] text-up">{formatPercent(c.aboveVwapPct, 1)}</span>
                    </td>
                    <td className="py-2 text-right">
                      Rp{c.tick}
                      <span className={cn("block text-[11px]", c.tickPct > SCALP.feeRoundTrip.max ? "text-warn" : "text-muted-foreground")}>
                        {formatNumber(c.tickPct, 2)}%
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Daftar saham likuid harga di bawah Rp500 */}
        <section aria-labelledby="low-price-title" className="space-y-2.5 border-t pt-4">
          <div>
            <h3 id="low-price-title" className="text-sm font-semibold">
              Daftar Saham Likuid Harga di Bawah Rp{LOW_PRICE.maxPrice}
              {month && <span className="font-normal text-muted-foreground"> ({month})</span>}
            </h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Emiten aktif dengan likuiditas tinggi (nilai ≥ {formatRupiah(LOW_PRICE.minValue, true)}, frekuensi ≥ {LOW_PRICE.minFrequency.toLocaleString("id-ID")}×),
              sehingga antrean bid & offer umumnya ramai di pasar reguler.
              {low.total > low.items.length && ` Menampilkan ${low.items.length} dari ${low.total} saham.`}
            </p>
          </div>
          {low.items.length === 0 ? (
            <p className="rounded-xl border border-dashed p-4 text-center text-xs text-muted-foreground">Tidak ada saham di bawah Rp{LOW_PRICE.maxPrice} yang memenuhi syarat likuiditas.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-[13px] tabular-nums">
                <thead className="text-xs text-muted-foreground">
                  <tr className="text-left">
                    <th className="py-1.5 pr-3 font-medium">Saham</th>
                    <th className="py-1.5 pr-3 text-right font-medium">Harga</th>
                    <th className="py-1.5 pr-3 text-right font-medium">Perubahan</th>
                    <th className="py-1.5 pr-3 text-right font-medium">Nilai transaksi</th>
                    <th className="py-1.5 pr-3 text-right font-medium">Frekuensi</th>
                    <th className="py-1.5 text-right font-medium" title="Biaya 1 tick dibanding harga — bandingkan dengan fee beli + jual">
                      1 tick
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {low.items.map((s) => (
                    <tr key={s.symbol}>
                      <td className="py-2 pr-3">
                        <Link href={`/stock/${s.symbol}`} className="font-semibold hover:text-primary">
                          {s.symbol}
                        </Link>
                        <span className="block max-w-[180px] truncate text-xs text-muted-foreground">{s.name}</span>
                      </td>
                      <td className="py-2 pr-3 text-right font-semibold">{formatPrice(s.price)}</td>
                      <td className={cn("py-2 pr-3 text-right font-semibold", s.change > 0 ? "text-up" : s.change < 0 ? "text-down" : "text-muted-foreground")}>
                        {formatPercent(s.change, 1)}
                      </td>
                      <td className="py-2 pr-3 text-right">{formatRupiah(s.value, true)}</td>
                      <td className="py-2 pr-3 text-right">{s.frequency.toLocaleString("id-ID")}×</td>
                      <td className="py-2 text-right">
                        Rp{s.tick}
                        <span className={cn("block text-[11px]", s.tickPct > SCALP.feeRoundTrip.max ? "text-warn" : "text-muted-foreground")}>
                          {formatNumber(s.tickPct, 2)}%
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <div className="space-y-1 border-t pt-3 text-[11px] leading-relaxed text-muted-foreground">
          {r.overextended > 0 && (
            <p className="flex items-start gap-1.5 text-warn">
              <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              {r.overextended} saham likuid sudah naik &gt; {SCALP.avoidChange}% — tidak ditampilkan karena risk-reward sudah tidak seimbang.
            </p>
          )}
          <p>
            VWAP = nilai transaksi ÷ volume hari itu. 1 tick berwarna kuning bila lebih besar dari fee beli + jual (±{fee}), artinya spread 1 tick saja sudah
            memakan potensi profit. Bahan belajar, bukan rekomendasi beli/jual.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

export function DailyWorkflowSkeleton() {
  return (
    <Card aria-busy="true">
      <CardHeader>
        <Skeleton className="h-5 w-72" />
        <Skeleton className="mt-1 h-4 w-96 max-w-full" />
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-20" />
          ))}
        </div>
        <Skeleton className="h-48" />
      </CardContent>
    </Card>
  );
}
