import { Ban, Briefcase, LineChart, TrendingDown, TrendingUp } from "lucide-react";
import type { EngineResult, EvidenceKind, RiskResult, Statement, StockAnalysis } from "@/lib/stockAnalysis";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { TONE_DOT } from "./ui";

/**
 * Isi tab "Skor & Skenario": rincian Stock Analysis Engine untuk pengguna yang ingin mendalami —
 * tabel indikator, 6 kategori risiko, skenario bullish/bearish, invalidasi, kesimpulan investor & trader,
 * serta timestamp dan sumber data. Ringkasannya ada di VerdictCard.
 */

const KIND_STYLE: Record<EvidenceKind, { label: string; cls: string }> = {
  fakta: { label: "Fakta", cls: "bg-muted text-foreground/80" },
  indikasi: { label: "Indikasi", cls: "bg-warn-soft text-warn" },
  hipotesis: { label: "Hipotesis", cls: "bg-primary/10 text-primary" },
};

const fmtWib = (iso: string) => `${new Date(iso).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" })} WIB`;

export function VerdictDetail({ analysis, isLive }: { analysis: StockAnalysis; isLive: boolean }) {
  const { fundamental: F, momentum: M, risk: R, verdict: V, meta } = analysis;
  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-sm font-semibold">Mengapa verdict-nya {V.verdict}?</h3>
        <Statements items={V.reasons} className="mt-2" />
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <EngineDetails title={`Fundamental · ${F.score ?? "—"}/100`} result={F} />
        <EngineDetails title={`Momentum · ${M.score ?? "—"}/100`} result={M} />
        <RiskDetails risk={R} />
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div>
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-up">
            <TrendingUp className="size-4" aria-hidden /> Skenario naik (bullish)
          </h3>
          <Statements items={V.bullish} className="mt-2" />
        </div>
        <div>
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-down">
            <TrendingDown className="size-4" aria-hidden /> Skenario turun (bearish)
          </h3>
          <Statements items={V.bearish} className="mt-2" />
        </div>
        <div>
          <h3 className="flex items-center gap-1.5 text-sm font-semibold">
            <Ban className="size-4 text-muted-foreground" aria-hidden /> Kapan skenario batal
          </h3>
          <ul className="mt-2 list-disc space-y-1 pl-4 text-[13px] leading-relaxed text-foreground/90">
            {[...V.invalidation.bullish, ...V.invalidation.bearish].map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <div className="rounded-lg bg-muted/50 p-3">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold">
            <Briefcase className="size-4 text-primary" aria-hidden /> Untuk investor (jangka panjang)
          </h3>
          <p className="mt-1 text-[13px] leading-relaxed text-foreground/90">{V.investor}</p>
        </div>
        <div className="rounded-lg bg-muted/50 p-3">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold">
            <LineChart className="size-4 text-primary" aria-hidden /> Untuk trader (jangka pendek)
          </h3>
          <p className="mt-1 text-[13px] leading-relaxed text-foreground/90">{V.trader}</p>
        </div>
      </div>

      <footer className="space-y-1 border-t pt-3 text-[11px] leading-relaxed text-muted-foreground">
        <p className="flex flex-wrap items-center gap-1.5">
          Label: <Kind kind="fakta" /> angka dari data · <Kind kind="indikasi" /> tafsiran aturan, bisa keliru · <Kind kind="hipotesis" /> skenario bersyarat, belum terjadi.
        </p>
        <p>
          Harga (EOD) per {formatDate(meta.priceAsOf)}
          {isLive ? " (harga di header: intraday Yahoo, tertunda ±10 mnt)" : ""} · Rasio Pasardana per {formatDate(meta.closeAsOf)} · Laporan keuangan s.d.{" "}
          {formatDate(meta.reportDate)} · Fundamental diambil {meta.fundamentalsFetchedAt ? fmtWib(meta.fundamentalsFetchedAt) : "-"} · Dihitung {fmtWib(meta.generatedAt)}.
        </p>
        <p>Sumber: {meta.sources.map((s) => `${s.label} (${s.detail})`).join("; ")}.</p>
        <p>Indikator yang datanya tidak tersedia ditandai N/A dan tidak dihitung.</p>
      </footer>
    </div>
  );
}

function Kind({ kind }: { kind: EvidenceKind }) {
  const k = KIND_STYLE[kind];
  return <span className={cn("mt-0.5 inline-block shrink-0 rounded px-1.5 py-px text-[10px] font-semibold tracking-wide uppercase", k.cls)}>{k.label}</span>;
}

function Statements({ items, className }: { items: Statement[]; className?: string }) {
  if (!items.length) return null;
  return (
    <ul className={cn("space-y-1.5 text-[13px] leading-relaxed", className)}>
      {items.map((s) => (
        <li key={s.text} className="flex items-start gap-2">
          <Kind kind={s.kind} />
          <span className="text-foreground/90">{s.text}</span>
        </li>
      ))}
    </ul>
  );
}

function Collapsible({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="group rounded-lg border">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-sm font-medium [&::-webkit-details-marker]:hidden">
        {title}
        <span className="text-xs text-muted-foreground transition-transform group-open:rotate-90" aria-hidden>
          ›
        </span>
      </summary>
      <div className="border-t p-3">{children}</div>
    </details>
  );
}

function EngineDetails({ title, result }: { title: string; result: EngineResult }) {
  return (
    <Collapsible title={title}>
      <div className="space-y-3">
        <div className="overflow-x-auto">
          <table className="w-full text-[12px]">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th className="py-1 pr-2 font-medium">Indikator</th>
                <th className="py-1 pr-2 font-medium">Nilai</th>
                <th className="py-1 pr-2 text-right font-medium">Poin</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {result.items.map((i) => (
                <tr key={i.key} className={cn(i.status !== "OK" && "text-muted-foreground")}>
                  <td className="py-1.5 pr-2">
                    {i.label}
                    <span className="block text-[11px] text-muted-foreground">
                      {i.criterion} · {i.source}
                      {i.note ? ` · ${i.note}` : ""}
                    </span>
                  </td>
                  <td className="py-1.5 pr-2 tabular-nums">{i.value}</td>
                  <td className="py-1.5 pr-2 text-right tabular-nums">{i.points == null ? "—" : `${i.points}/${i.weight}`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Statements items={result.notes} />
      </div>
    </Collapsible>
  );
}

function RiskDetails({ risk }: { risk: RiskResult }) {
  return (
    <Collapsible title="Rincian risiko (6 kategori)">
      <div className="space-y-3">
        {risk.items.map((r) => (
          <div key={r.key} className="rounded-md border p-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[13px] font-semibold">{r.label}</p>
              <span className="flex items-center gap-1.5 text-xs font-medium tabular-nums">
                <span className={cn("size-2 rounded-full", TONE_DOT[r.tone])} aria-hidden />
                {r.score ?? "—"} · {r.level}
              </span>
            </div>
            <p className="text-[11px] text-muted-foreground">{r.description}</p>
            <Statements items={r.reasons} className="mt-1.5 text-[12px]" />
            <p className="mt-1.5 text-[10px] text-muted-foreground">Sumber: {r.source}</p>
          </div>
        ))}
      </div>
    </Collapsible>
  );
}
