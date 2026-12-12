"use client";
import { useState } from "react";
import Link from "next/link";
import type { SwingMarket, SwingSetup } from "@/lib/swingScreen";
import { formatNumber, formatRupiah } from "@/lib/format";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/misc";
import { InfoTip } from "@/components/ui/TermTooltip";
import { CAPITALS, MarketBanner, Notes, Plan, Position, Sources } from "@/components/screener/SwingScreener";

/**
 * Rencana transaksi di halaman detail saham — sama persis dengan baris saham ini di tab Screener "Swing 10%"
 * (Rencana · Modal · Catatan), dari logika yang sama (lib/swingScreen.ts, data penutupan).
 */
export function SwingPlanCard({ setup, market, asOf }: { setup: SwingSetup | null; market: SwingMarket | null; asOf: string | null }) {
  const [capital, setCapital] = useState(1_000_000);

  return (
    <div className="space-y-3">
      <MarketBanner market={market} />
      <Card className="space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            <h3 className="flex items-center gap-1 text-sm font-semibold">
              Rencana Swing 10%
              <InfoTip
                icon
                title="Kriteria Swing 10%"
                body="Nilai transaksi ≥ Rp5 M · bukan HSC, Gorengan?, atau FOMO · tren naik (harga > rata-rata 20 hari > rata-rata 50 hari) · ayunan harian (ATR) 2,5–5,5% · RSI < 70 · ruang ke harga tertinggi 6 bulan ≥ 10% atau sedang menembusnya · stop-loss di bawah titik terendah 10 hari, maksimal 6% · target ±10% bersih · untung:rugi minimal 2:1."
              />
            </h3>
            <p className="text-xs text-muted-foreground">
              Sama dengan tab{" "}
              <Link href="/screener?tab=swing" className="font-medium text-primary hover:underline">
                Swing 10%
              </Link>{" "}
              di Screener · data penutupan {asOf ?? "—"}.
            </p>
            {setup && <Sources sources={setup.sources} />}
          </div>
          {setup && (
            <Select value={capital} onChange={(e) => setCapital(Number(e.target.value))} aria-label="Modal per posisi" className="w-auto">
              {CAPITALS.map((c) => (
                <option key={c} value={c}>
                  Modal {formatRupiah(c, true)}
                </option>
              ))}
            </Select>
          )}
        </div>

        {setup ? (
          <div className="grid gap-4 sm:grid-cols-[auto_auto_auto_minmax(0,1fr)] sm:gap-6">
            <section aria-label="Rencana" className="min-w-0 space-y-1.5">
              <h4 className="text-xs font-medium text-muted-foreground">Rencana</h4>
              <Plan r={setup} />
            </section>
            <section aria-label="Untung banding rugi" className="space-y-1.5">
              <h4 className="text-xs font-medium text-muted-foreground">Untung:rugi</h4>
              <p className="text-sm font-semibold tabular-nums">{formatNumber(setup.rr, 1)}:1</p>
            </section>
            <section aria-label={`Modal ${formatRupiah(capital, true)}`} className="min-w-0 space-y-1.5">
              <h4 className="text-xs font-medium text-muted-foreground">Modal {formatRupiah(capital, true)}</h4>
              <Position r={setup} capital={capital} />
            </section>
            <section aria-label="Catatan" className="min-w-0 space-y-1.5 text-xs">
              <h4 className="text-xs font-medium text-muted-foreground">Catatan</h4>
              <Notes r={setup} />
            </section>
          </div>
        ) : (
          <p className="rounded-lg bg-muted px-3 py-2.5 text-[13px] text-muted-foreground">
            Riwayat harga kurang dari 60 hari bursa — rencana Swing 10% belum bisa dihitung.
          </p>
        )}

        <p className="text-[11px] leading-relaxed text-muted-foreground">
          Untung/rugi sudah termasuk fee beli 0,15% &amp; jual 0,25%. Pasang stop-loss sebelum membeli dan jangan pakai seluruh modal di satu saham. Bahan belajar, bukan
          rekomendasi beli/jual.
        </p>
      </Card>
    </div>
  );
}
