import { ChevronDown, CircleCheck, CircleX, Crosshair, TriangleAlert } from "lucide-react";
import type { DataStatus, Indicator, QlsResult } from "@/lib/qls/types";
import { formatDate, formatPercent, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { InfoTip, TermTooltip } from "@/components/ui/TermTooltip";
import { VerdictChip } from "./QlsScreener";
import { FOMO_STYLE, LIQ_STYLE } from "./styles";
import { PositionSizer } from "./PositionSizer";

const STATUS_LABEL: Record<DataStatus, { text: string; className: string }> = {
  OK: { text: "OK", className: "text-muted-foreground" },
  NOT_APPLICABLE: { text: "Tidak relevan", className: "text-muted-foreground" },
  "N/A": { text: "N/A", className: "text-warn" },
  UNVERIFIED: { text: "UNVERIFIED", className: "text-warn" },
};

const pts = (p: number | null) => (p == null ? "—" : Number.isInteger(p) ? String(p) : p.toFixed(1).replace(".", ","));

/** Tabel indikator: nilai, kriteria, poin, status data, dan sumber/periode/metode di tooltip. */
function IndicatorTable({ items, scored = true }: { items: Indicator[]; scored?: boolean }) {
  return (
    <ul className="divide-y text-[13px]">
      {items.map((i) => {
        const st = STATUS_LABEL[i.status];
        const full = scored && i.points != null && i.points >= i.weight;
        const zero = scored && i.points === 0;
        return (
          <li key={i.key} className="flex items-start justify-between gap-3 py-2">
            <div className="min-w-0">
              <p className="flex items-center gap-1 font-medium">
                {i.label}
                <InfoTip
                  icon
                  title={i.label}
                  body={
                    <span className="block space-y-1 text-xs">
                      <span className="block">Kriteria: {i.criterion}</span>
                      <span className="block">Metode: {i.method}</span>
                      <span className="block">Sumber: {i.source} · Periode: {i.period}</span>
                      <span className="block">Status data: {st.text}</span>
                      {i.note && <span className="block">{i.note}</span>}
                    </span>
                  }
                />
              </p>
              <p className="text-xs text-muted-foreground">{i.criterion}</p>
            </div>
            <div className="shrink-0 text-right">
              <p className={cn("font-semibold tabular-nums", i.status !== "OK" && "text-muted-foreground", full && "text-up", zero && "text-down")}>{i.value}</p>
              <p className={cn("text-[11px] tabular-nums", st.className)}>
                {scored && i.status === "OK" ? `${pts(i.points)}/${i.weight} poin` : st.text}
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function Layer({
  title,
  status,
  statusClass,
  score,
  children,
  open,
}: {
  title: string;
  status: string;
  statusClass?: string;
  score: number | null;
  children: React.ReactNode;
  open?: boolean;
}) {
  return (
    <details open={open} className="group rounded-xl border">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
        <span className="flex-1 text-sm font-semibold">{title}</span>
        <span className={cn("text-xs font-semibold", statusClass)}>{status}</span>
        <span className="w-10 text-right text-sm font-bold tabular-nums">{score ?? "—"}</span>
        <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="space-y-3 border-t px-4 pt-3 pb-4">{children}</div>
    </details>
  );
}

function Reasons({ items }: { items: string[] }) {
  if (!items.length) return null;
  return (
    <ul className="list-disc space-y-1 pl-4 text-[13px] text-muted-foreground">
      {items.slice(0, 5).map((r) => (
        <li key={r}>{r}</li>
      ))}
    </ul>
  );
}

/** Tab "QLS & Entry" di halaman detail saham: skor, breakdown 4 lapisan, entry plan, position sizing. */
export function QlsPanel({ result: r, price }: { result: QlsResult; price: number }) {
  const plan = r.entry.plan;
  return (
    <div className="space-y-5">
      {/* Ringkasan */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 max-w-2xl space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <VerdictChip verdict={r.verdict} />
            {r.partialData && (
              <span className="rounded-md bg-warn-soft px-2 py-0.5 text-xs font-semibold text-warn">PARTIAL DATA</span>
            )}
          </div>
          <p className="text-[13px] text-foreground">{r.verdictReason}</p>
          <p className="text-xs text-muted-foreground">
            Data EOD per {formatDate(r.asOf)} · laporan keuangan s/d {r.quality.reportDate ? formatDate(r.quality.reportDate) : "N/A"}
          </p>
        </div>
        <div className="text-right">
          <p className="text-xs text-muted-foreground">
            <TermTooltip term="qls">QLS</TermTooltip>
          </p>
          <p className="text-4xl leading-none font-bold tabular-nums">{r.qls ?? "—"}</p>
          <p className="mt-1 text-xs text-muted-foreground">{r.category ?? "—"}</p>
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {r.breakdown.map((b) => (
          <div key={b.key} className="rounded-lg border p-3">
            <dt className="flex items-center justify-between text-xs text-muted-foreground">
              <span>{b.label}</span>
              <span>{b.weight}%</span>
            </dt>
            <dd className="mt-1">
              <span className="text-lg font-bold tabular-nums">{b.score ?? "N/A"}</span>
              <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-muted">
                <span className="block h-full rounded-full bg-primary" style={{ width: `${b.score ?? 0}%` }} />
              </span>
            </dd>
          </div>
        ))}
      </dl>

      <div className="space-y-2">
        <Layer
          title="1 · Quality Filter"
          status={r.quality.status === "OK" ? (r.quality.category ?? "OK") : r.quality.status}
          statusClass={r.quality.status === "OK" ? "text-muted-foreground" : "text-warn"}
          score={r.quality.score}
        >
          <p className="text-xs text-muted-foreground">
            Cakupan data {r.quality.coverage}% · tahun buku terakhir {r.quality.fiscalYearEnd ? formatDate(r.quality.fiscalYearEnd) : "N/A"}. Indikator
            tanpa data tidak dihitung.
          </p>
          <IndicatorTable items={r.quality.indicators} />
          <Reasons items={r.quality.gates} />
        </Layer>

        <Layer title="2 · Liquidity & Integrity" status={r.liquidity.status} statusClass={LIQ_STYLE[r.liquidity.status]} score={r.liquidity.score}>
          <IndicatorTable items={r.liquidity.indicators} />
          <Reasons items={r.liquidity.reasons} />
          <p className="text-xs text-muted-foreground">Ambang Rp10 M ADV & free float 15% adalah kebijakan screening EzySaham, bukan batas resmi BEI atau jaminan keamanan.</p>
        </Layer>

        <Layer
          title="3 · Anti-FOMO"
          status={r.fomo.status}
          statusClass={FOMO_STYLE[r.fomo.status]}
          score={r.breakdown.find((b) => b.key === "fomo")?.score ?? null}
        >
          <p className="text-xs text-muted-foreground">
            FOMO risk score {r.fomo.risk ?? "N/A"}/100 (makin tinggi makin tidak ideal untuk entry). Skor lapisan = 100 − risiko, maksimal 40 bila
            tren melemah dan 80 bila menunggu pullback.
            {r.fomo.flags.length > 0 && <> Peringatan: {r.fomo.flags.join(", ")}.</>}
          </p>
          <IndicatorTable items={r.fomo.indicators} scored={false} />
          <Reasons items={r.fomo.reasons} />
        </Layer>

        <Layer
          title="4 · Entry Finder"
          status={plan ? plan.strategy : r.entry.eligible ? "Belum ada setup" : "Tidak memenuhi syarat"}
          statusClass={plan ? "text-up" : "text-muted-foreground"}
          score={r.entry.score}
          open
        >
          {r.entry.blockers.length > 0 && (
            <div className="flex gap-2 rounded-lg bg-muted px-3 py-2 text-[13px]">
              <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden />
              <div>
                <p className="font-medium">Entry Finder tidak dijalankan</p>
                <ul className="mt-0.5 list-disc pl-4 text-muted-foreground">
                  {r.entry.blockers.map((b) => (
                    <li key={b}>{b}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {plan && (
            <div className="space-y-3 rounded-lg border border-up/40 bg-up-soft/50 p-3">
              <p className="flex items-center gap-2 text-sm font-semibold text-up">
                <Crosshair className="size-4" aria-hidden /> {plan.strategy}
              </p>
              <p className="text-[13px] text-foreground">{plan.reason}</p>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4">
                <Cell label="Entry zone" value={`${formatPrice(plan.zoneLow)} – ${formatPrice(plan.zoneHigh)}`} />
                <Cell label="Entry price" value={formatPrice(plan.entry)} />
                <Cell label="Stop loss" value={formatPrice(plan.stopLoss)} sub={`−${formatPercent(plan.riskPct, 1, false)}`} tone="text-down" />
                <Cell label="Risk/Reward" value="1 : 1,5 / 2 / 3" />
                <Cell label="TP1 (1,5R)" value={formatPrice(plan.tp1)} tone="text-up" />
                <Cell label="TP2 (2R)" value={formatPrice(plan.tp2)} tone="text-up" />
                <Cell label="TP3 (3R)" value={formatPrice(plan.tp3)} tone="text-up" />
                <Cell label="Risiko per lembar" value={formatPrice(plan.risk)} />
              </dl>
              <div>
                <p className="text-xs font-semibold">Sinyal batal bila</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[13px] text-muted-foreground">
                  {plan.invalidation.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
          {r.entry.notes.map((n) => (
            <p key={n} className="text-[13px] text-muted-foreground">{n}</p>
          ))}

          {r.entry.checks.length > 0 && (
            <div className="grid gap-3 lg:grid-cols-3">
              {r.entry.checks.map((c) => (
                <div key={c.strategy} className="rounded-lg border p-3">
                  <p className="flex items-center justify-between text-sm font-semibold">
                    {c.strategy} <span className="text-xs text-muted-foreground tabular-nums">{c.score}%</span>
                  </p>
                  <ul className="mt-2 space-y-1 text-xs">
                    {c.conditions.map((x) => (
                      <li key={x.label} className="flex gap-1.5">
                        {x.met ? <CircleCheck className="size-3.5 shrink-0 text-up" aria-hidden /> : <CircleX className="size-3.5 shrink-0 text-muted-foreground/60" aria-hidden />}
                        <span className={x.met ? "text-foreground" : "text-muted-foreground"}>{x.label}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
          {r.fomo.tech && (
            <p className="text-xs text-muted-foreground">
              Support terdekat {formatPrice(r.fomo.tech.support)} · resistance terdekat {formatPrice(r.fomo.tech.resistance)} (pivot harga 120 hari) · ATR14{" "}
              {formatPrice(r.fomo.tech.atr14)}
            </p>
          )}
        </Layer>
      </div>

      <PositionSizer entry={plan?.entry ?? Math.round(price)} stop={plan?.stopLoss ?? null} />

      <p className="text-xs leading-relaxed text-muted-foreground">
        QLS v1 · perhitungan deterministik dari data EOD (Pasardana & Yahoo Finance). QLS adalah skor kualitas kandidat, bukan probabilitas
        keuntungan, dan belum divalidasi dengan backtest. Bukan rekomendasi jual/beli.
      </p>
    </div>
  );
}

function Cell({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={cn("font-semibold tabular-nums", tone)}>{value}</dd>
      {sub && <dd className={cn("text-xs", tone)}>{sub}</dd>}
    </div>
  );
}
