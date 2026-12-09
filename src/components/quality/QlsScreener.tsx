"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { Search, SearchX } from "lucide-react";
import type { QlsRow, QlsVerdict } from "@/lib/qls/types";
import { FOMO_STYLE, LIQ_STYLE, VERDICT_HELP, VERDICT_STYLE } from "./styles";
import { formatPrice, formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Input, Select } from "@/components/ui/misc";
import { InfoTip, TermTooltip } from "@/components/ui/TermTooltip";

type SortKey = "qls" | "liquidity" | "quality" | "fomo" | "entry";
const SORTS: { value: SortKey; label: string }[] = [
  { value: "qls", label: "QLS tertinggi" },
  { value: "liquidity", label: "Likuiditas tertinggi" },
  { value: "quality", label: "Fundamental terbaik" },
  { value: "fomo", label: "Risiko FOMO terendah" },
  { value: "entry", label: "Peluang entry terbaik" },
];

type Filter = "qualified" | "entry" | QlsVerdict | "all";
const FILTERS: { value: Filter; label: string }[] = [
  { value: "qualified", label: "Lolos screening" },
  { value: "entry", label: "Kandidat entry" },
  { value: "PANTAU", label: "Pantau" },
  { value: "TUNGGU", label: "Tunggu" },
  { value: "TIDAK LOLOS", label: "Tidak lolos" },
  { value: "all", label: "Semua" },
];

const VERDICT_RANK: Record<QlsVerdict, number> = { "KANDIDAT ENTRY": 0, PANTAU: 1, TUNGGU: 2, "TIDAK LOLOS": 3 };
const nz = (v: number | null | undefined, fallback: number) => (v == null ? fallback : v);

export function QlsScreener({
  rows,
  universe,
  analyzed,
  failed,
  asOf,
}: {
  rows: QlsRow[];
  universe: number;
  analyzed: number;
  failed: number;
  asOf: string | null;
}) {
  const [sort, setSort] = useState<SortKey>("qls");
  const [filter, setFilter] = useState<Filter>("qualified");
  const [q, setQ] = useState("");

  const summary = useMemo(
    () => ({
      quality: rows.filter((r) => (r.quality.score ?? 0) >= 65 && r.quality.status !== "UNVERIFIED" && r.quality.status !== "GATE FAIL").length,
      liquidity: rows.filter((r) => r.liquidity.status === "PASS").length,
      fomo: rows.filter((r) => r.fomo.status === "HIGH FOMO RISK" || r.fomo.status === "EXTENDED").length,
      entry: rows.filter((r) => r.verdict === "KANDIDAT ENTRY").length,
    }),
    [rows],
  );

  const list = useMemo(() => {
    const term = q.trim().toUpperCase();
    const filtered = rows.filter((r) => {
      if (term && !r.symbol.includes(term) && !r.name.toUpperCase().includes(term)) return false;
      if (filter === "all") return true;
      if (filter === "qualified") return r.verdict !== "TIDAK LOLOS";
      if (filter === "entry") return r.verdict === "KANDIDAT ENTRY";
      return r.verdict === filter;
    });
    const key = (r: QlsRow): number => {
      switch (sort) {
        case "qls": return -nz(r.qls, -1);
        case "liquidity": return -nz(r.liquidity.adv20, -1);
        case "quality": return -nz(r.quality.score, -1);
        case "fomo": return nz(r.fomo.risk, 999);
        case "entry": return VERDICT_RANK[r.verdict] * 1000 - nz(r.entry.score, 0);
      }
    };
    return [...filtered].sort((a, b) => key(a) - key(b) || nz(b.qls, -1) - nz(a.qls, -1));
  }, [rows, sort, filter, q]);

  return (
    <div className="space-y-4">
      <section aria-label="Ringkasan screening" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Stat label="Dianalisis" value={`${analyzed}`} sub={`dari ${universe} saham aktif`} />
        <Stat label="Lolos Quality (≥ 65)" value={`${summary.quality}`} />
        <Stat label="Liquidity PASS" value={`${summary.liquidity}`} />
        <Stat label="Risiko FOMO" value={`${summary.fomo}`} sub="Extended / High" tone="text-warn" />
        <Stat label="Peluang entry" value={`${summary.entry}`} sub="Kandidat entry" tone="text-up" />
      </section>

      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari kode atau nama…" className="pl-9" aria-label="Cari saham" />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <Select value={filter} onChange={(e) => setFilter(e.target.value as Filter)} aria-label="Filter verdict" className="sm:w-44">
            {FILTERS.map((f) => (
              <option key={f.value} value={f.value}>{f.label}</option>
            ))}
          </Select>
          <Select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label="Urutkan" className="sm:w-52">
            {SORTS.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </Select>
        </div>
      </div>

      {list.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed p-10 text-center">
          <SearchX className="size-6 text-muted-foreground" aria-hidden />
          <p className="font-semibold">NO QUALIFIED STOCKS</p>
          <p className="max-w-md text-sm text-muted-foreground">
            Tidak ada saham yang memenuhi filter ini hari ini. EzySaham tidak memaksakan rekomendasi — menunggu juga keputusan.
          </p>
        </div>
      ) : (
        <>
          {/* Desktop */}
          <div className="hidden overflow-x-auto rounded-xl border bg-card md:block">
            <table className="w-full text-sm whitespace-nowrap">
              <thead className="border-b bg-muted/50 text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2.5 font-medium">#</th>
                  <th className="px-3 py-2.5 font-medium">Saham</th>
                  <th className="px-3 py-2.5 text-right font-medium"><TermTooltip term="qls">QLS</TermTooltip></th>
                  <th className="px-3 py-2.5 font-medium">Quality</th>
                  <th className="px-3 py-2.5 font-medium">Liquidity</th>
                  <th className="px-3 py-2.5 font-medium">Anti-FOMO</th>
                  <th className="px-3 py-2.5 font-medium">Entry</th>
                  <th className="px-3 py-2.5 font-medium">Verdict</th>
                </tr>
              </thead>
              <tbody>
                {list.map((r, i) => (
                  <tr key={r.symbol} className="border-b last:border-0 hover:bg-muted/40">
                    <td className="px-3 py-2.5 text-muted-foreground tabular-nums">{i + 1}</td>
                    <td className="px-3 py-2.5">
                      <Link href={`/stock/${r.symbol}#analisis-rencana`} className="font-semibold hover:text-primary">{r.symbol}</Link>
                      <p className="max-w-44 truncate text-xs text-muted-foreground">{r.name}</p>
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <p className="text-base font-bold tabular-nums">{r.qls ?? "—"}</p>
                      <p className="text-[11px] text-muted-foreground">{r.category ?? "—"}{r.partialData ? " · partial" : ""}</p>
                    </td>
                    <td className="px-3 py-2.5">
                      <p className="font-semibold tabular-nums">{r.quality.score ?? "—"}</p>
                      <p className="text-[11px] text-muted-foreground">{r.quality.status === "OK" ? (r.quality.category ?? "") : r.quality.status}</p>
                    </td>
                    <td className="px-3 py-2.5">
                      <p className={cn("font-semibold", LIQ_STYLE[r.liquidity.status])}>{r.liquidity.status}</p>
                      <p className="text-[11px] text-muted-foreground">ADV {r.liquidity.adv20 == null ? "N/A" : formatRupiah(r.liquidity.adv20, true)}</p>
                    </td>
                    <td className="px-3 py-2.5">
                      <p className={cn("text-xs font-semibold", FOMO_STYLE[r.fomo.status])}>{r.fomo.status}</p>
                      <p className="text-[11px] text-muted-foreground">Risiko {r.fomo.risk ?? "N/A"}</p>
                    </td>
                    <td className="px-3 py-2.5">
                      {r.entry.strategy ? (
                        <>
                          <p className="text-xs font-semibold">{r.entry.strategy}</p>
                          <p className="text-[11px] text-muted-foreground tabular-nums">Entry {formatPrice(r.entry.entry)}</p>
                        </>
                      ) : (
                        <p className="text-xs text-muted-foreground">Setup {r.entry.score ?? "—"}%</p>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <VerdictChip verdict={r.verdict} />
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
                <Link href={`/stock/${r.symbol}#analisis-rencana`} className="block px-4 py-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold">{r.symbol}</p>
                      <p className="truncate text-xs text-muted-foreground">{r.name}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-lg leading-none font-bold tabular-nums">{r.qls ?? "—"}</p>
                      <VerdictChip verdict={r.verdict} className="mt-1" help={false} />
                    </div>
                  </div>
                  <p className="mt-2 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                    <span>Quality <b className="text-foreground">{r.quality.score ?? "—"}</b></span>
                    <span className={LIQ_STYLE[r.liquidity.status]}>{r.liquidity.status}</span>
                    <span className={FOMO_STYLE[r.fomo.status]}>{r.fomo.status}</span>
                    {r.entry.strategy && <span className="text-up">{r.entry.strategy}</span>}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}

      <p className="text-xs leading-relaxed text-muted-foreground">
        {list.length} dari {analyzed} saham ditampilkan · data EOD per {asOf ?? "—"}. Hanya saham yang hari ini bertransaksi ≥ Rp1 M yang
        dianalisis penuh{failed > 0 ? `; ${failed} saham gagal dimuat dari sumber data` : ""}. QLS adalah skor kualitas kandidat, bukan
        probabilitas keuntungan, dan belum divalidasi dengan backtest. Bukan rekomendasi jual/beli.
      </p>
    </div>
  );
}

/** help=false bila chip berada di dalam link (tombol tooltip tidak boleh bersarang di <a>). */
export function VerdictChip({ verdict, className, help = true }: { verdict: QlsVerdict; className?: string; help?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold whitespace-nowrap", VERDICT_STYLE[verdict], className)}>
      {verdict}
      {help && <InfoTip icon title={verdict} body={VERDICT_HELP[verdict]} className="size-4 text-current" />}
    </span>
  );
}

function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: string }) {
  return (
    <div className="rounded-xl border bg-card p-3 shadow-xs">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn("mt-0.5 text-xl font-bold tabular-nums", tone)}>{value}</p>
      {sub && <p className="text-[11px] text-muted-foreground">{sub}</p>}
    </div>
  );
}
