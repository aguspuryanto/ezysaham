import Link from "next/link";
import { Activity, AlertOctagon, ArrowDownToLine, BarChart3, ExternalLink, LifeBuoy, ShieldAlert } from "lucide-react";
import { EWS_LEVELS, IDX_RULES_URL, type ArbView, type EwsLevel, type EwsResult } from "@/lib/ews";
import { formatDate, formatNumber, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { InfoTip } from "@/components/ui/TermTooltip";
import { MoreDetails } from "@/components/stock/detail/ReportSections";
import { StatusChip, TONE_DOT, TONE_TEXT } from "@/components/stock/detail/ui";
import { ExitGuidance } from "./ExitGuidance";
import { MarketRegimeCard } from "./MarketRegimeCard";
import type { MarketRegimeResult } from "@/lib/ews/marketRegime";

type Tone = "good" | "warn" | "bad" | "neutral";

export const EWS_TONE: Record<EwsLevel, Tone> = { NORMAL: "good", WATCH: "warn", "HIGH RISK": "bad", DANGER: "bad", EXTREME: "bad" };
const LEVEL_ID: Record<EwsLevel, string> = { NORMAL: "Normal", WATCH: "Waspada", "HIGH RISK": "Risiko tinggi", DANGER: "Bahaya", EXTREME: "Ekstrem" };

/**
 * Early Warning Center (docs/EWS.md): Downside Risk Score, peringatan, tekanan jual, support,
 * ARB/ARA, penjelasan, dan keterbatasan. Mode EOD — jujur bahwa ini bukan pemantauan real-time.
 */
export function EarlyWarningCenter({ ews: e, symbol, market }: { ews: EwsResult; symbol: string; market?: MarketRegimeResult | null }) {
  const tone: Tone = e.level ? EWS_TONE[e.level] : "neutral";
  const comp = (k: string) => e.components.find((c) => c.key === k)!;

  return (
    <div className="space-y-4">
      {/* A. Dashboard */}
      <Card className="space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold">
              <Activity className="size-4 text-primary" aria-hidden /> Downside Risk Score
              <InfoTip
                icon
                title="Cara membaca"
                body="Ukuran tekanan risiko penurunan 0–100 dari price action, volume, momentum, support, dan kondisi pasar. Makin tinggi makin berisiko. Ini BUKAN probabilitas saham turun atau ARB."
              />
            </h3>
            <div className="flex items-baseline gap-3">
              <span className={cn("text-4xl font-bold tabular-nums", TONE_TEXT[tone])}>{e.score ?? "–"}</span>
              <span className="text-xs text-muted-foreground">/100</span>
              {e.level && (
                <StatusChip tone={tone} className="px-2.5 py-1 text-sm">
                  {e.level} · {LEVEL_ID[e.level]}
                </StatusChip>
              )}
            </div>
            <p className="text-[13px]">{e.levelMeaning}</p>
          </div>
          <dl className="grid grid-cols-3 gap-2 text-xs">
            <Mini label="Mode data" value="EOD" />
            <Mini label="Data per" value={e.asOf ? formatDate(e.asOf) : "-"} />
            <Mini label="Cakupan" value={`${e.coverage}%`} />
          </dl>
        </div>
        <ScoreScale score={e.score} />
        {e.findings.length > 0 && (
          <div>
            <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Terdeteksi</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[13px]">
              {e.findings.slice(0, 6).map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          </div>
        )}
        <ExitGuidance symbol={symbol} exit={e.exit} guidance={e.guidance} />
      </Card>

      {/* Kondisi pasar: risiko saham dibaca bersama ketidakpastian IHSG */}
      {market !== undefined && <MarketRegimeCard result={market} />}

      {/* Riwayat & peringatan */}
      <Card className="space-y-3 p-4 sm:p-5">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold">
          <AlertOctagon className="size-4 text-primary" aria-hidden /> Riwayat status &amp; peringatan
        </h3>
        <HistoryStrip history={e.history} />
        {e.alerts.length ? (
          <ul className="divide-y text-xs">
            {e.alerts.map((a) => (
              <li key={a.id} className="flex flex-wrap items-start gap-x-3 gap-y-1 py-2">
                <span className={cn("rounded px-1.5 py-0.5 text-[10px] font-bold tracking-wide", a.type === "RECOVERY" || a.type === "BULLISH REVERSAL" ? "bg-up-soft text-up" : a.type === "WATCH" ? "bg-warn-soft text-warn" : "bg-down-soft text-down")}>
                  {a.type}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="text-foreground">{a.cause}</span>
                  {a.supporting.length > 0 && <span className="block text-muted-foreground">Pendukung: {a.supporting.join(", ")}.</span>}
                </span>
                <span className="text-muted-foreground tabular-nums">
                  {formatDate(a.date)} · {formatPrice(a.price)}
                  {a.score != null ? ` · skor ${a.score}` : ""}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-muted-foreground">Tidak ada perubahan level dalam {e.history.length} hari bursa terakhir.</p>
        )}
        <p className="text-[11px] text-muted-foreground">Peringatan hanya muncul saat level naik atau tekanan mereda — tidak diulang setiap hari pada kondisi yang sama. Peringatan bukan kepastian saham akan turun atau ARB.</p>
      </Card>

      <div className="grid gap-4 @2xl:grid-cols-2">
        {/* B. Selling pressure */}
        <Card className="space-y-3 p-4 sm:p-5">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold">
            <BarChart3 className="size-4 text-primary" aria-hidden /> Tekanan jual
          </h3>
          <SignalList signals={comp("volume").signals} />
          <p className="text-[11px] text-muted-foreground">Volume tidak membuktikan siapa yang menjual. Antrean bid/offer belum tersedia di EzySaham.</p>
        </Card>

        {/* C. Support */}
        <Card className="space-y-3 p-4 sm:p-5">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold">
            <LifeBuoy className="size-4 text-primary" aria-hidden /> Support
          </h3>
          <dl className="grid grid-cols-2 gap-2 text-xs">
            <Mini label="Status" value={e.support.state} tone={e.support.state === "Aman" ? "good" : e.support.state.startsWith("Breakdown") || e.support.state === "Gagal pulih" ? "bad" : "warn"} />
            <Mini label="Support (swing low 20 hari)" value={e.support.level != null ? formatPrice(e.support.level) : "-"} />
            <Mini label="Jarak ke support" value={e.support.distancePct != null ? `${formatNumber(e.support.distancePct, 1)}%` : "-"} />
            <Mini label="Konfirmasi volume" value={e.support.confirmedByVolume ? "Ya (≥ 1,2× rata-rata)" : "Belum"} />
            <Mini label="Low kemarin" value={e.support.prevDayLow != null ? formatPrice(e.support.prevDayLow) : "-"} />
            <Mini label="Low 5 hari" value={e.support.prevWeekLow != null ? formatPrice(e.support.prevWeekLow) : "-"} />
          </dl>
          <SignalList signals={comp("support").signals.filter((s) => s.key !== "support")} />
        </Card>
      </div>

      {/* D. ARB/ARA */}
      <Card className="space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold">
            <ArrowDownToLine className="size-4 text-primary" aria-hidden /> Batas ARB / ARA
          </h3>
          <InfoTip
            icon
            title="Auto rejection"
            body="Batas harga terendah (ARB) dan tertinggi (ARA) dalam satu sesi, dihitung dari harga acuan dan dibulatkan ke fraksi harga. Persentase dibaca dari tabel aturan bertanggal, bukan angka tetap."
          />
        </div>
        <div className="grid gap-3 @2xl:grid-cols-2">
          {[e.arb.today, e.arb.next].filter((v): v is ArbView => v != null).map((v) => (
            <ArbCard key={v.session} v={v} />
          ))}
        </div>
        {e.ara.level && e.ara.level !== "AMAN" && <p className={cn("text-xs", e.ara.healthy ? "text-up" : "text-warn")}>ARA {e.ara.level}: {e.ara.note}</p>}
        {(e.arb.next && !e.arb.next.verified) && (
          <p className="rounded-lg border border-warn/40 bg-warn-soft px-3 py-2 text-xs text-warn">
            <span className="font-semibold">RULE DATA UNVERIFIED</span> — aturan &ldquo;{e.arb.next.limits.rule.name}&rdquo; ({e.arb.next.limits.rule.source}) belum dicocokkan dengan dokumen resmi. Papan perdagangan
            diasumsikan Utama/Pengembangan.{" "}
            <Link href={IDX_RULES_URL} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 underline">
              Cek pengumuman BEI <ExternalLink className="size-3" aria-hidden />
            </Link>
          </p>
        )}
      </Card>

      {/* Rincian komponen */}
      <MoreDetails summary="Rincian skor per komponen" hint="Nilai, ambang, bobot, dan poin tiap indikator">
        <div className="space-y-4">
          {e.components.map((c) => (
            <div key={c.key} className="space-y-1.5">
              <p className="flex flex-wrap items-baseline justify-between gap-2 text-sm font-semibold">
                <span>
                  {c.label} <span className="text-xs font-normal text-muted-foreground">· bobot {c.weight}</span>
                </span>
                <span className="text-xs tabular-nums">{c.enabled ? `risiko ${c.score}/100` : "Nonaktif"}</span>
              </p>
              {c.note && <p className="text-xs text-muted-foreground">{c.note}</p>}
              {c.enabled && <SignalList signals={c.signals} showAll />}
            </div>
          ))}
        </div>
      </MoreDetails>

      {/* E. Penjelasan */}
      <Card className="space-y-2 p-4 sm:p-5">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold">
          <ShieldAlert className="size-4 text-primary" aria-hidden /> Yang perlu dipantau sesi berikutnya
        </h3>
        <ul className="list-disc space-y-0.5 pl-4 text-xs leading-relaxed text-muted-foreground">
          {e.monitor.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
        <p className="text-[11px] text-muted-foreground">Pertanyaan lanjutan (mengapa melemah, indikator paling berbahaya): tombol Tanya AI.</p>
      </Card>

      <MoreDetails summary="Keterbatasan data & metode">
        <ul className="list-disc space-y-1 pl-4 text-xs text-muted-foreground">
          {e.limitations.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      </MoreDetails>
    </div>
  );
}

function Mini({ label, value, tone }: { label: string; value: string; tone?: Tone }) {
  return (
    <div className="rounded-lg border px-2.5 py-1.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={cn("font-semibold tabular-nums", tone && TONE_TEXT[tone])}>{value}</dd>
    </div>
  );
}

/** Skala 0–100 dengan pita level dan penanda skor saat ini. */
function ScoreScale({ score }: { score: number | null }) {
  const bands = [...EWS_LEVELS].reverse();
  return (
    <div aria-hidden>
      <div className="relative flex h-2 gap-0.5 overflow-hidden rounded-full">
        {bands.map((b, i) => {
          const end = bands[i + 1]?.min ?? 100;
          return <span key={b.level} className={cn("h-full opacity-60", TONE_DOT[EWS_TONE[b.level]])} style={{ width: `${end - b.min}%` }} />;
        })}
      </div>
      {score != null && (
        <div className="relative h-3">
          <span className="absolute -translate-x-1/2 text-[10px] leading-none text-foreground" style={{ left: `${score}%` }}>
            ▲
          </span>
        </div>
      )}
      <div className="flex justify-between text-[10px] text-muted-foreground">
        {bands.map((b) => (
          <span key={b.level}>{b.level}</span>
        ))}
      </div>
    </div>
  );
}

function HistoryStrip({ history }: { history: EwsResult["history"] }) {
  if (!history.length) return null;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[480px] text-center text-[11px] tabular-nums">
        <caption className="sr-only">Downside Risk Score per hari bursa</caption>
        <tbody>
          <tr className="text-muted-foreground">
            {history.map((h) => (
              <th key={h.date} scope="col" className="px-0.5 pb-1 font-normal">
                {new Date(h.date).toLocaleDateString("id-ID", { day: "numeric", month: "short" })}
              </th>
            ))}
          </tr>
          <tr>
            {history.map((h) => {
              const t: Tone = h.level ? EWS_TONE[h.level] : "neutral";
              return (
                <td key={h.date} className="px-0.5" title={`${h.date}: ${h.score ?? "-"} ${h.level ?? ""} · close ${formatPrice(h.close)}`}>
                  <span className="flex h-10 items-end justify-center">
                    <span className={cn("w-3 rounded-t-[4px]", TONE_DOT[t])} style={{ height: `${Math.max(6, h.score ?? 0)}%` }} />
                  </span>
                  <span className="block font-semibold">{h.score ?? "-"}</span>
                  <span className="block text-[9px] text-muted-foreground">{formatPrice(h.close)}</span>
                </td>
              );
            })}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function SignalList({ signals, showAll = false }: { signals: EwsResult["components"][number]["signals"]; showAll?: boolean }) {
  const list = showAll ? signals : signals;
  return (
    <ul className="divide-y text-xs">
      {list.map((s) => (
        <li key={s.key} className="flex items-start justify-between gap-3 py-1.5">
          <span className="min-w-0">
            <span className="flex items-center gap-1.5 font-medium text-foreground">
              <span className={cn("size-1.5 shrink-0 rounded-full", s.risk == null ? TONE_DOT.neutral : s.risk >= 0.5 ? TONE_DOT.bad : s.risk > 0 ? TONE_DOT.warn : TONE_DOT.good)} aria-hidden />
              {s.label}
            </span>
            <span className="block text-muted-foreground">{s.active ? s.explanation : `Ambang: ${s.threshold}`}</span>
          </span>
          <span className="shrink-0 text-right tabular-nums">
            <span className="block">{s.value}</span>
            {showAll && <span className="block text-[11px] text-muted-foreground">{s.points == null ? "N/A" : `${s.points}/${s.weight}`}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

const LIMIT_TONE: Record<string, Tone> = { TOUCH: "bad", DANGER: "bad", WARNING: "warn", WATCH: "warn", AMAN: "good" };

function ArbCard({ v }: { v: ArbView }) {
  return (
    <div className="space-y-2 rounded-xl border p-3 text-xs">
      <p className="font-semibold capitalize">
        {v.session} <span className="font-normal text-muted-foreground">· acuan {formatPrice(v.limits.reference)}</span>
      </p>
      <dl className="grid grid-cols-2 gap-2">
        <Mini label={`ARB (−${v.limits.arbPct}%)`} value={formatPrice(v.limits.arb)} tone="bad" />
        <Mini label={`ARA (+${v.limits.araPct}%)`} value={formatPrice(v.limits.ara)} tone="good" />
        <Mini label="Jarak ke ARB" value={`${formatNumber(v.distanceArbPct, 1)}% · ${v.arbLevel}`} tone={LIMIT_TONE[v.arbLevel]} />
        <Mini label="Jarak ke ARA" value={`${formatNumber(v.distanceAraPct, 1)}% · ${v.araLevel}`} tone={LIMIT_TONE[v.araLevel]} />
      </dl>
      <p className="text-muted-foreground">
        Harga {v.session === "hari ini" ? "terkini (tertunda ±10 menit)" : "penutupan"} {formatPrice(v.price)} · fraksi ARB Rp{v.limits.tickArb} · berlaku sejak {formatDate(v.limits.rule.effectiveFrom)}
        {v.withinAtr ? " · ARB masih dalam ayunan harian normal (ATR)." : "."}
      </p>
    </div>
  );
}
