"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { Search, SearchX } from "lucide-react";
import type { GuideStatus, GuideStyleKey } from "@/lib/styleGuide";
import type { StyleScreenRow } from "@/lib/styleScreen";
import type { Tone } from "@/lib/stockAnalysis";
import { formatPercent, formatPrice, formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Input, Select } from "@/components/ui/misc";
import { InfoTip } from "@/components/ui/TermTooltip";
import { StatusChip, TONE_TEXT } from "@/components/stock/detail/ui";

const STYLES: { key: GuideStyleKey; label: string; horizon: string }[] = [
  { key: "intraday", label: "Intraday", horizon: "sesi berikutnya" },
  { key: "swing", label: "Swing", horizon: "1–4 minggu" },
  { key: "investasi", label: "Jangka Panjang", horizon: "tahunan / dividen" },
];

const STATUS_TONE: Record<GuideStatus, Tone> = { "Layak dipertimbangkan": "good", Tunggu: "warn", "Tidak cocok": "bad" };
const STATUS_RANK: Record<GuideStatus, number> = { "Layak dipertimbangkan": 0, Tunggu: 1, "Tidak cocok": 2 };

type Filter = "layak" | "tunggu" | "all";
const FILTERS: { value: Filter; label: string }[] = [
  { value: "layak", label: "Layak dipertimbangkan" },
  { value: "tunggu", label: "Layak + Tunggu" },
  { value: "all", label: "Semua status" },
];

type SortKey = "fit" | "value" | "cap" | "change";
const SORTS: { value: SortKey; label: string }[] = [
  { value: "fit", label: "Kecocokan gaya tertinggi" },
  { value: "value", label: "Nilai transaksi terbesar" },
  { value: "cap", label: "Kapitalisasi terbesar" },
  { value: "change", label: "Kenaikan terbesar" },
];

export function StyleScreener({
  rows,
  universe,
  analyzed,
  failed,
  asOf,
}: {
  rows: StyleScreenRow[];
  universe: number;
  analyzed: number;
  failed: number;
  asOf: string | null;
}) {
  const [style, setStyle] = useState<GuideStyleKey>("swing");
  const [filter, setFilter] = useState<Filter>("layak");
  const [sort, setSort] = useState<SortKey>("fit");
  const [q, setQ] = useState("");

  const counts = useMemo(
    () =>
      Object.fromEntries(
        STYLES.map((s) => [s.key, { layak: rows.filter((r) => r.styles[s.key].status === "Layak dipertimbangkan").length, tunggu: rows.filter((r) => r.styles[s.key].status === "Tunggu").length }]),
      ) as Record<GuideStyleKey, { layak: number; tunggu: number }>,
    [rows],
  );

  const list = useMemo(() => {
    const term = q.trim().toUpperCase();
    const filtered = rows.filter((r) => {
      if (term && !r.symbol.includes(term) && !r.name.toUpperCase().includes(term)) return false;
      const st = r.styles[style].status;
      if (filter === "layak") return st === "Layak dipertimbangkan";
      if (filter === "tunggu") return st !== "Tidak cocok";
      return true;
    });
    const key = (r: StyleScreenRow) => {
      switch (sort) {
        case "fit": return -r.styles[style].fitScore;
        case "value": return -r.value;
        case "cap": return -r.marketCap;
        case "change": return -r.change;
      }
    };
    return [...filtered].sort((a, b) => STATUS_RANK[a.styles[style].status] - STATUS_RANK[b.styles[style].status] || key(a) - key(b) || b.value - a.value);
  }, [rows, style, filter, sort, q]);

  const current = STYLES.find((s) => s.key === style)!;

  return (
    <div className="space-y-4">
      {/* Pilihan gaya + jumlah yang layak */}
      <div role="tablist" aria-label="Gaya" className="grid grid-cols-3 gap-2 sm:gap-3">
        {STYLES.map((s) => (
          <button
            key={s.key}
            type="button"
            role="tab"
            aria-selected={style === s.key}
            onClick={() => setStyle(s.key)}
            className={cn(
              "rounded-xl border bg-card p-3 text-left shadow-xs transition-colors",
              style === s.key ? "border-primary ring-1 ring-primary" : "hover:border-foreground/30",
            )}
          >
            <p className="text-sm font-semibold">{s.label}</p>
            <p className="text-[11px] text-muted-foreground">{s.horizon}</p>
            <p className="mt-1.5 text-xl font-bold text-up tabular-nums">{counts[s.key].layak}</p>
            <p className="text-[11px] text-muted-foreground">layak · {counts[s.key].tunggu} tunggu</p>
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari kode atau nama…" className="pl-9" aria-label="Cari saham" />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <Select value={filter} onChange={(e) => setFilter(e.target.value as Filter)} aria-label="Filter status" className="sm:w-48">
            {FILTERS.map((f) => (
              <option key={f.value} value={f.value}>{f.label}</option>
            ))}
          </Select>
          <Select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label="Urutkan" className="sm:w-56">
            {SORTS.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </Select>
        </div>
      </div>

      {list.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed p-10 text-center">
          <SearchX className="size-6 text-muted-foreground" aria-hidden />
          <p className="font-semibold">Belum ada saham untuk {current.label.toLowerCase()} dengan filter ini</p>
          <p className="max-w-md text-sm text-muted-foreground">
            {filter === "layak" ? "Coba filter “Layak + Tunggu” untuk melihat saham yang tinggal menunggu momen. " : ""}Tidak ada setup juga jawaban — menunggu adalah keputusan.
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
                  <th className="px-3 py-2.5 font-medium">Status</th>
                  <th className="px-3 py-2.5 font-medium">Angka kunci</th>
                  <th className="px-3 py-2.5 font-medium">Alasan &amp; yang perlu diperhatikan</th>
                </tr>
              </thead>
              <tbody>
                {list.map((r, i) => {
                  const c = r.styles[style];
                  return (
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
                        <StatusChip tone={STATUS_TONE[c.status]}>{c.status}</StatusChip>
                      </td>
                      <td className="px-3 py-2.5">
                        <Levels levels={c.levels} />
                      </td>
                      <td className="max-w-md px-3 py-2.5 text-xs">
                        <p>{c.headline}</p>
                        {c.watch && (
                          <p className="mt-0.5 text-muted-foreground">
                            <span className="font-semibold text-foreground">{c.watchLabel}:</span> {c.watch}
                          </p>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile */}
          <ul className="divide-y rounded-xl border bg-card md:hidden">
            {list.map((r) => {
              const c = r.styles[style];
              return (
                <li key={r.symbol}>
                  <Link href={`/stock/${r.symbol}`} className="block space-y-1.5 px-4 py-3">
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
                    <StatusChip tone={STATUS_TONE[c.status]}>{c.status}</StatusChip>
                    <p className="text-xs">{c.headline}</p>
                    <Levels levels={c.levels} />
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}

      <p className="flex flex-wrap items-center gap-1 text-xs leading-relaxed text-muted-foreground">
        {list.length} dari {analyzed} saham ditampilkan · data penutupan {asOf ?? "—"}. Hanya saham yang bertransaksi ≥ Rp1 M yang dianalisis ({analyzed} dari {universe} saham aktif
        {failed > 0 ? `; ${failed} gagal dimuat` : ""}). Status sama dengan Panduan per gaya di halaman tiap saham. Bukan rekomendasi beli/jual.
        <InfoTip
          icon
          title="Cara membaca"
          body="Layak dipertimbangkan = karakter saham cocok dan kondisinya mendukung sekarang. Tunggu = cocok, tetapi harga atau momennya belum pas. Tidak cocok = karakter atau risikonya tidak sesuai gaya ini. Intraday dihitung dari data penutupan dan hanya berlaku untuk sesi berikutnya."
        />
      </p>
    </div>
  );
}

function Levels({ levels }: { levels: StyleScreenRow["styles"][GuideStyleKey]["levels"] }) {
  if (!levels.length) return <span className="text-xs text-muted-foreground">—</span>;
  return (
    <dl className="space-y-0.5 text-xs whitespace-nowrap">
      {levels.map((l) => (
        <div key={l.label} className="flex justify-between gap-3">
          <dt className="text-muted-foreground">{l.label}</dt>
          <dd className={cn("font-semibold tabular-nums", l.tone && TONE_TEXT[l.tone])}>{l.value}</dd>
        </div>
      ))}
    </dl>
  );
}
