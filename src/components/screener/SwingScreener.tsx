"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { Search, SearchX, TriangleAlert, TrendingUp } from "lucide-react";
import type { SwingMarket, SwingSetup } from "@/lib/swingScreen";
import { swingPosition } from "@/lib/swingScreen";
import { formatNumber, formatPercent, formatPrice, formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Input, Select } from "@/components/ui/misc";
import { InfoTip } from "@/components/ui/TermTooltip";
import { StatusChip } from "@/components/stock/detail/ui";

const CAPITALS = [500_000, 1_000_000, 2_000_000, 5_000_000];

type Filter = "pass" | "near";
type SortKey = "rr" | "value" | "room";

/** Ringkas rupiah untuk untung/rugi kecil: +Rp57 rb. */
function rb(v: number) {
  const sign = v > 0 ? "+" : v < 0 ? "−" : "";
  const abs = Math.abs(v);
  return abs >= 1e6 ? `${sign}Rp${formatNumber(abs / 1e6, 2)} jt` : `${sign}Rp${Math.round(abs / 1000)} rb`;
}

export function SwingScreener({
  rows,
  market,
  universe,
  analyzed,
  failed,
  asOf,
}: {
  rows: SwingSetup[];
  market: SwingMarket | null;
  universe: number;
  analyzed: number;
  failed: number;
  asOf: string | null;
}) {
  const [capital, setCapital] = useState(1_000_000);
  const [filter, setFilter] = useState<Filter>("pass");
  const [sort, setSort] = useState<SortKey>("rr");
  const [q, setQ] = useState("");

  const passCount = useMemo(() => rows.filter((r) => !r.fails.length).length, [rows]);
  const nearCount = useMemo(() => rows.filter((r) => r.fails.length === 1).length, [rows]);

  const list = useMemo(() => {
    const term = q.trim().toUpperCase();
    return rows
      .filter((r) => (filter === "pass" ? !r.fails.length : r.fails.length <= 1))
      .filter((r) => !term || r.symbol.includes(term) || r.name.toUpperCase().includes(term))
      .sort((a, b) => a.fails.length - b.fails.length || (sort === "rr" ? b.rr - a.rr : sort === "value" ? b.value - a.value : b.room - a.room));
  }, [rows, filter, sort, q]);

  return (
    <div className="space-y-4">
      <MarketBanner market={market} />

      <div className="grid grid-cols-2 gap-2 sm:gap-3">
        <button
          type="button"
          onClick={() => setFilter("pass")}
          aria-pressed={filter === "pass"}
          className={cn("rounded-xl border bg-card p-3 text-left shadow-xs transition-colors", filter === "pass" ? "border-primary ring-1 ring-primary" : "hover:border-foreground/30")}
        >
          <p className="text-sm font-semibold">Lolos semua kriteria</p>
          <p className="mt-1 text-xl font-bold text-up tabular-nums">{passCount}</p>
          <p className="text-[11px] text-muted-foreground">setup siap dipertimbangkan</p>
        </button>
        <button
          type="button"
          onClick={() => setFilter("near")}
          aria-pressed={filter === "near"}
          className={cn("rounded-xl border bg-card p-3 text-left shadow-xs transition-colors", filter === "near" ? "border-primary ring-1 ring-primary" : "hover:border-foreground/30")}
        >
          <p className="text-sm font-semibold">+ Hampir lolos</p>
          <p className="mt-1 text-xl font-bold text-warn tabular-nums">{nearCount}</p>
          <p className="text-[11px] text-muted-foreground">gagal 1 kriteria — pantau dulu</p>
        </button>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari kode atau nama…" className="pl-9" aria-label="Cari saham" />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <Select value={capital} onChange={(e) => setCapital(Number(e.target.value))} aria-label="Modal per posisi" className="sm:w-44">
            {CAPITALS.map((c) => (
              <option key={c} value={c}>Modal {formatRupiah(c, true)}</option>
            ))}
          </Select>
          <Select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label="Urutkan" className="sm:w-52">
            <option value="rr">Untung:rugi terbaik</option>
            <option value="value">Nilai transaksi terbesar</option>
            <option value="room">Ruang naik terbesar</option>
          </Select>
        </div>
      </div>

      {list.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed p-10 text-center">
          <SearchX className="size-6 text-muted-foreground" aria-hidden />
          <p className="font-semibold">Belum ada setup swing yang memenuhi semua kriteria</p>
          <p className="max-w-md text-sm text-muted-foreground">
            {filter === "pass" ? "Lihat “Hampir lolos” untuk saham yang tinggal menunggu satu syarat. " : ""}Tidak ada setup juga jawaban — menunggu adalah keputusan.
          </p>
        </div>
      ) : (
        <>
          {/* Desktop */}
          <div className="hidden overflow-x-auto rounded-xl border bg-card md:block">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/50 text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2.5 font-medium">#</th>
                  <th className="px-3 py-2.5 font-medium">Saham</th>
                  <th className="px-3 py-2.5 text-right font-medium">Penutupan</th>
                  <th className="px-3 py-2.5 font-medium">Rencana</th>
                  <th className="px-3 py-2.5 text-right font-medium">Untung:rugi</th>
                  <th className="px-3 py-2.5 font-medium">Modal {formatRupiah(capital, true)}</th>
                  <th className="px-3 py-2.5 font-medium">Catatan</th>
                </tr>
              </thead>
              <tbody>
                {list.map((r, i) => (
                  <tr key={r.symbol} className="border-b align-top last:border-0 hover:bg-muted/40">
                    <td className="px-3 py-2.5 text-muted-foreground tabular-nums">{i + 1}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <Link href={`/stock/${r.symbol}`} className="font-semibold hover:text-primary">{r.symbol}</Link>
                      <p className="max-w-44 truncate text-xs text-muted-foreground">{r.name}</p>
                      <p className="text-[11px] text-muted-foreground">{formatRupiah(r.value, true)}/hari</p>
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap tabular-nums">
                      <p className="font-semibold">{formatPrice(r.price)}</p>
                      <p className={cn("text-xs", r.change > 0 ? "text-up" : r.change < 0 ? "text-down" : "text-muted-foreground")}>{formatPercent(r.change)}</p>
                    </td>
                    <td className="px-3 py-2.5">
                      <Plan r={r} />
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{formatNumber(r.rr, 1)}:1</td>
                    <td className="px-3 py-2.5">
                      <Position r={r} capital={capital} />
                    </td>
                    <td className="max-w-xs px-3 py-2.5 text-xs">
                      <Notes r={r} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile */}
          <ul className="divide-y rounded-xl border bg-card md:hidden">
            {list.map((r) => (
              <li key={r.symbol}>
                <Link href={`/stock/${r.symbol}`} className="block space-y-2 px-4 py-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold">{r.symbol}</p>
                      <p className="truncate text-xs text-muted-foreground">{r.name}</p>
                    </div>
                    <div className="text-right tabular-nums">
                      <p className="font-semibold">{formatPrice(r.price)}</p>
                      <p className={cn("text-xs", r.change > 0 ? "text-up" : r.change < 0 ? "text-down" : "text-muted-foreground")}>{formatPercent(r.change)}</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <Plan r={r} />
                    <Position r={r} capital={capital} />
                  </div>
                  <div className="text-xs">
                    <Notes r={r} />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}

      <p className="flex flex-wrap items-center gap-1 text-xs leading-relaxed text-muted-foreground">
        {list.length} saham ditampilkan · data penutupan {asOf ?? "—"}. Dianalisis {analyzed} dari {universe} saham aktif: hanya yang bertransaksi ≥ Rp5 M dan bukan HSC,
        Gorengan?, atau FOMO{failed > 0 ? `; ${failed} gagal dimuat` : ""}. Untung/rugi sudah termasuk fee beli 0,15% &amp; jual 0,25%. Bahan belajar, bukan rekomendasi beli/jual.
        <InfoTip
          icon
          title="Kriteria Swing 10%"
          body="Tren naik (harga > rata-rata 20 hari > rata-rata 50 hari) · ayunan harian (ATR) 2,5–5,5% · RSI < 70 · ruang ke harga tertinggi 6 bulan ≥ 10% atau sedang menembusnya · stop-loss di bawah titik terendah 10 hari, maksimal 6% · target ±10% bersih · untung:rugi minimal 2:1. Pasang stop-loss sebelum membeli dan jangan pakai seluruh modal di satu saham."
        />
      </p>
    </div>
  );
}

function MarketBanner({ market }: { market: SwingMarket | null }) {
  if (!market) return null;
  const breadth = `${market.advancers} saham naik · ${market.decliners} turun`;
  const ihsg = `IHSG ${formatNumber(market.close, 0)} (${formatPercent(market.changePct)})`;
  if (market.supportive)
    return (
      <p role="note" className="flex gap-2 rounded-xl border border-up/30 bg-up-soft px-4 py-3 text-sm">
        <TrendingUp className="mt-0.5 size-4 shrink-0 text-up" aria-hidden />
        <span>
          <strong className="font-semibold">Pasar mendukung.</strong> {ihsg} di atas rata-rata 20 harinya ({formatNumber(market.sma20, 0)}); {breadth}. Tetap pasang stop-loss di setiap
          posisi.
        </span>
      </p>
    );
  return (
    <p role="note" className="flex gap-2 rounded-xl border border-warn/40 bg-warn-soft px-4 py-3 text-sm">
      <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden />
      <span>
        <strong className="font-semibold">Pasar belum mendukung swing.</strong> {ihsg} di bawah rata-rata 20 harinya ({formatNumber(market.sma20, 0)}); {breadth}. Saat pasar
        turun, kebanyakan setup gagal — tunggu IHSG kembali di atas rata-ratanya, atau masuk dengan porsi kecil.
      </span>
    </p>
  );
}

function Plan({ r }: { r: SwingSetup }) {
  return (
    <dl className="space-y-0.5 text-xs whitespace-nowrap">
      <div className="flex justify-between gap-3">
        <dt className="text-muted-foreground">Masuk</dt>
        <dd className="font-semibold tabular-nums">{formatPrice(r.price)}</dd>
      </div>
      <div className="flex justify-between gap-3">
        <dt className="text-muted-foreground">Stop-loss</dt>
        <dd className="font-semibold text-down tabular-nums">
          {formatPrice(r.stop)} <span className="font-normal">({formatPercent(-r.stopPct, 1)})</span>
        </dd>
      </div>
      <div className="flex justify-between gap-3">
        <dt className="text-muted-foreground">Target</dt>
        <dd className="font-semibold text-up tabular-nums">
          {formatPrice(r.target)} <span className="font-normal">({formatPercent(r.targetPct, 1)})</span>
        </dd>
      </div>
    </dl>
  );
}

function Position({ r, capital }: { r: SwingSetup; capital: number }) {
  const p = swingPosition(r, capital);
  if (!p.lots) return <p className="text-xs text-muted-foreground">1 lot ({formatRupiah(r.price * 100, true)}) melebihi modal</p>;
  return (
    <dl className="space-y-0.5 text-xs whitespace-nowrap">
      <div className="flex justify-between gap-3">
        <dt className="text-muted-foreground">Beli</dt>
        <dd className="font-semibold tabular-nums">{p.lots} lot</dd>
      </div>
      <div className="flex justify-between gap-3">
        <dt className="text-muted-foreground">Jika target</dt>
        <dd className="font-semibold text-up tabular-nums">{rb(p.gain)}</dd>
      </div>
      <div className="flex justify-between gap-3">
        <dt className="text-muted-foreground">Jika stop</dt>
        <dd className="font-semibold text-down tabular-nums">{rb(p.loss)}</dd>
      </div>
    </dl>
  );
}

function Notes({ r }: { r: SwingSetup }) {
  return (
    <div className="space-y-1">
      {r.fails.length > 0 ? (
        <StatusChip tone="warn">Belum: {r.fails.join("; ")}</StatusChip>
      ) : (
        <StatusChip tone="good">{r.breakout ? "Menembus resistance" : "Lolos semua kriteria"}</StatusChip>
      )}
      <p className="text-muted-foreground">
        {r.breakout ? "Di harga tertinggi 6 bulan" : `Ruang ke resistance ${formatPercent(r.room, 1, false)}`} · ATR {formatPercent(r.atrPct, 1, false)}
        {r.rsi != null ? ` · RSI ${formatNumber(r.rsi, 0)}` : ""}
        {r.rvol >= 1.5 ? ` · volume ${formatNumber(r.rvol, 1)}× rata-rata` : ""}
      </p>
    </div>
  );
}
