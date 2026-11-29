import { ChevronDown, CircleAlert, CircleCheck, CircleMinus, CircleX, Crosshair, Flag, Gauge, Siren, TriangleAlert } from "lucide-react";
import type { FomoResult } from "@/lib/fomoDetector";
import type { PhaseCriterion, PhaseFlag, PhaseStatus } from "@/lib/phaseFlag";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { CheckStatus, EntrySignal, Verdict } from "@/lib/entrySignal";
import { formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";
import { InfoTip, TermTooltip } from "@/components/ui/TermTooltip";
import { AQS_COMPONENT_INFO, type AqsConfidence, type AqsResult } from "@/lib/aqs";
import type { StrategyFit } from "@/lib/strategyFit";
import { StrategyFitBadges } from "./StrategyFitBadges";

type BoxStyle = { box: string; text: string };

const VERDICT_STYLE: Record<Verdict, BoxStyle> = {
  buy: { box: "border-up/40 bg-up-soft", text: "text-up" },
  accumulate: { box: "border-up/30 bg-up-soft", text: "text-up" },
  hold: { box: "border-warn/40 bg-warn-soft", text: "text-warn" },
  expensive: { box: "border-down/30 bg-down-soft", text: "text-down" },
  avoid: { box: "border-down/40 bg-down-soft", text: "text-down" },
};

const GREY_STYLE: BoxStyle = { box: "border-border bg-muted/40", text: "text-muted-foreground" };

/**
 * Ringkasan kondisi per verdict — bahasa informatif, bukan instruksi transaksi
 * (lihat docs/VERDICT_LABEL.md). Logika verdict tetap di lib/entrySignal.ts.
 */
const VERDICT_LABEL: Record<Verdict, string> = {
  buy: "Fundamental Kuat, Valuasi Diskon",
  accumulate: "Valuasi Diskon",
  hold: "Valuasi Wajar",
  expensive: "Valuasi Premium",
  avoid: "Fundamental Lemah",
};

/** Label kualitas, ambang sama dengan entrySignal (≥ 60 bagus, < 40 lemah). */
function qualityLabel(signal: EntrySignal) {
  if (!signal.checks.length) return "Data Kualitas Terbatas";
  if (signal.quality >= 60) return "Kualitas Tinggi";
  if (signal.quality >= 40) return "Kualitas Cukup";
  return "Kualitas Rendah";
}

/** Harga wajar tak bisa dihitung (laba/ekuitas negatif) → abu-abu, belum dapat dievaluasi. */
function headline(signal: EntrySignal): { title: string; style: BoxStyle } {
  if (signal.marginOfSafety == null) return { title: "Belum Dapat Dievaluasi", style: GREY_STYLE };
  return { title: VERDICT_LABEL[signal.verdict], style: VERDICT_STYLE[signal.verdict] };
}

const CHECK_ICON: Record<CheckStatus, React.ReactNode> = {
  pass: <CircleCheck className="size-4 shrink-0 text-up" />,
  warn: <CircleMinus className="size-4 shrink-0 text-warn" />,
  fail: <CircleX className="size-4 shrink-0 text-down" />,
};

const FLAG_STYLE: Record<PhaseStatus, BoxStyle & { label: string }> = {
  accumulation: { box: "border-up/40 bg-up-soft", text: "text-up", label: "KONDISI POSITIF · Pola Akumulasi Terdeteksi" },
  neutral: { box: "border-warn/40 bg-warn-soft", text: "text-warn", label: "PERLU KONFIRMASI · Momentum Belum Kuat" },
  fomo: { box: "border-down/40 bg-down-soft", text: "text-down", label: "WASPADA FOMO · Harga Sudah Menguat" },
  unknown: { ...GREY_STYLE, label: "DATA BELUM MEMADAI · Belum Dapat Dievaluasi" },
};

function CriteriaList({ title, items }: { title: string; items: PhaseCriterion[] }) {
  return (
    <div className="space-y-1">
      <p className="font-semibold text-foreground">{title}</p>
      <ul className="space-y-1">
        {items.map((c) => (
          <li key={c.label} className="flex gap-2">
            {c.met == null ? (
              <CircleMinus className="size-4 shrink-0 text-muted-foreground" />
            ) : c.met ? (
              <CircleCheck className="size-4 shrink-0 text-foreground" />
            ) : (
              <CircleX className="size-4 shrink-0 text-muted-foreground/60" />
            )}
            <span className="min-w-0">
              <span className={cn("font-medium", c.met ? "text-foreground" : "text-muted-foreground")}>{c.label}</span>
              <span className="text-muted-foreground"> — {c.text}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Status kondisi: pola akumulasi vs waspada FOMO, berbasis harga, volume, RSI & free float. */
function PhaseFlagBox({ flag }: { flag: PhaseFlag }) {
  const style = FLAG_STYLE[flag.status];
  if (flag.status === "unknown") {
    return (
      <div className={cn("rounded-xl border px-4 py-3 text-xs", style.box)}>
        <p className={cn("flex items-center gap-2 text-sm font-bold", style.text)}>
          <Flag className="size-4" /> {style.label}
        </p>
        <p className="mt-2 text-muted-foreground">{flag.action}</p>
      </div>
    );
  }
  return (
    <details className={cn("group rounded-xl border px-4 py-3 text-xs", style.box)}>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
        <span className={cn("flex items-center gap-2 text-sm font-bold", style.text)}>
          <Flag className="size-4" /> {style.label}
        </span>
        <span className="flex items-center gap-1 text-muted-foreground tabular-nums">
          <span className="text-up">{flag.greenCount}/5</span>·<span className="text-down">{flag.redCount}/5</span>
          <ChevronDown className="size-4 transition-transform group-open:rotate-180" />
        </span>
      </summary>
      <p className="mt-2 text-foreground">{flag.action}</p>
      <div className="mt-3 space-y-3">
        <CriteriaList title={`Pola akumulasi (${flag.greenCount}/5, butuh ≥ 3)`} items={flag.green} />
        <CriteriaList title={`Waspada FOMO (${flag.redCount}/5, butuh ≥ 2)`} items={flag.red} />
      </div>
    </details>
  );
}

const AQS_CONFIDENCE_LABEL: Record<AqsConfidence, string> = { HIGH: "Tinggi", MEDIUM: "Sedang", LOW: "Rendah" };

function aqsTone(score: number) {
  if (score >= 65) return { text: "text-up", bar: "bg-up" };
  if (score >= 50) return { text: "text-warn", bar: "bg-warn" };
  return { text: "text-down", bar: "bg-down" };
}

/** Accumulation Quality Score: ringkas di baris atas, rincian 6 komponen saat dibuka. */
function AqsBox({ aqs }: { aqs: AqsResult }) {
  const tone = aqs.score != null ? aqsTone(aqs.score) : null;
  return (
    <details className="group rounded-xl border px-4 py-3 text-xs">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
        <span className="flex min-w-0 items-center gap-2">
          <Gauge className="size-4 shrink-0 text-primary" />
          <TermTooltip term="aqs" className="text-sm font-bold">AQS</TermTooltip>
          {aqs.score != null ? (
            <span className={cn("truncate text-sm font-bold", tone!.text)}>
              <span className="tabular-nums">{aqs.score}</span> · {aqs.category}
              {aqs.display === "provisional" && <span className="font-normal text-muted-foreground"> (sementara)</span>}
            </span>
          ) : (
            <span className="text-sm font-semibold text-muted-foreground">Data belum cukup</span>
          )}
        </span>
        <span className="flex shrink-0 items-center gap-1 text-muted-foreground tabular-nums">
          <InfoTip
            title="Coverage & keyakinan data"
            body={
              <>
                Coverage {aqs.coverage}% = bobot komponen yang datanya tersedia. Keyakinan data{" "}
                {AQS_CONFIDENCE_LABEL[aqs.dataConfidence].toLowerCase()} — dinilai dari coverage, panjang riwayat
                harga, dan ketersediaan free float.
              </>
            }
          >
            {aqs.coverage}% · {AQS_CONFIDENCE_LABEL[aqs.dataConfidence]}
          </InfoTip>
          <ChevronDown className="size-4 transition-transform group-open:rotate-180" />
        </span>
      </summary>

      <p className="mt-2 text-foreground">{aqs.summary}</p>
      {aqs.riskFlags.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {aqs.riskFlags.map((f) => (
            <span key={f} className="inline-flex items-center gap-1 rounded-full bg-down-soft px-2 py-0.5 text-down">
              <TriangleAlert className="size-3" /> {f}
            </span>
          ))}
        </div>
      )}

      <ul className="mt-3 space-y-2">
        {aqs.components.map((c) => {
          const info = AQS_COMPONENT_INFO[c.key];
          return (
            <li key={c.key} className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1 font-medium text-foreground">
                  {c.label}
                  <span className="font-normal text-muted-foreground">({c.weight})</span>
                  <InfoTip icon title={info.label} body={info.info} />
                </span>
                <span className={cn("tabular-nums", c.score != null ? aqsTone(c.score).text : "text-muted-foreground")}>
                  {c.score != null ? c.score : "Data tidak tersedia"}
                </span>
              </div>
              {c.score != null && (
                <>
                  <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                    <div className={cn("h-full rounded-full", aqsTone(c.score).bar)} style={{ width: `${c.score}%` }} />
                  </div>
                  <p className="text-muted-foreground">{c.explanation}</p>
                </>
              )}
            </li>
          );
        })}
      </ul>

      <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
        Data EOD per {aqs.asOf ?? "—"} · metodologi v{aqs.methodologyVersion}. AQS adalah indikator kuantitatif pola
        harga-volume, bukan kepastian aktivitas bandar.
        {aqs.limitations.length > 0 && (
          <>
            {" "}
            <InfoTip
              title="Keterbatasan data"
              body={
                <ul className="list-disc space-y-1 pl-4">
                  {aqs.limitations.map((l) => (
                    <li key={l}>{l}</li>
                  ))}
                </ul>
              }
            >
              Keterbatasan data
            </InfoTip>
          </>
        )}
      </p>
    </details>
  );
}

/** Peringatan saat harga sudah terlalu tinggi atau bergerak terlalu cepat. */
function FomoDetectorList({ fomo }: { fomo: FomoResult }) {
  return (
    <div className="space-y-2">
      <p className="flex items-center gap-2 text-sm font-semibold">
        <Siren className="size-4 text-down" /> FOMO Detector
      </p>
      {fomo.warnings.length ? (
        <ul className="space-y-1.5 text-sm">
          {fomo.warnings.map((w) => (
            <li key={w.key} className="flex gap-2">
              {w.tone === "bad" ? (
                <TriangleAlert className="size-4 shrink-0 text-down" />
              ) : (
                <CircleAlert className="size-4 shrink-0 text-warn" />
              )}
              <span className="min-w-0">
                <span className="font-medium">{w.title}</span>
                <span className="text-xs text-muted-foreground"> — {w.text}</span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="flex gap-2 text-sm text-muted-foreground">
          <CircleCheck className="size-4 shrink-0 text-up" />
          Tidak ada tanda FOMO dari {fomo.checked} pemeriksaan harga, volume & momentum.
        </p>
      )}
    </div>
  );
}

/** Ringkasan kondisi saham berbasis fundamental: status, checklist, dan catatan timing. */
export function EntrySignalCard({
  signal,
  fits,
  flag,
  fomo,
  aqs,
}: {
  signal: EntrySignal;
  fits?: StrategyFit[];
  flag?: PhaseFlag;
  fomo?: FomoResult | null;
  aqs?: AqsResult;
}) {
  const { title, style } = headline(signal);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Crosshair className="size-4 text-primary" /> Analisis Saham
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className={cn("flex items-center justify-between gap-3 rounded-xl border px-4 py-3", style.box)}>
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground">{qualityLabel(signal)}</p>
            <p className={cn("text-xl font-bold leading-tight", style.text)}>{title}</p>
          </div>
          <div className="shrink-0 text-right text-xs text-muted-foreground tabular-nums">
            <p>Skor kualitas <span className="font-semibold text-foreground">{signal.quality}</span></p>
            {signal.marginOfSafety != null && (
              <p>
                <TermTooltip term="margin-of-safety">
                  {signal.marginOfSafety >= 0 ? "Estimasi diskon valuasi" : "Estimasi premium valuasi"}
                </TermTooltip>{" "}
                <span className={cn("font-semibold", signal.marginOfSafety >= 0 ? "text-up" : "text-down")}>
                  {formatPercent(Math.abs(signal.marginOfSafety), 1, false)}
                </span>
              </p>
            )}
          </div>
        </div>

        {fits && fits.length > 0 && (
          <div className="space-y-2">
            <StrategyFitBadges fits={fits} />
          </div>
        )}

        {flag && <PhaseFlagBox flag={flag} />}

        {aqs && <AqsBox aqs={aqs} />}

        {/* {fomo && fomo.checked > 0 && <FomoDetectorList fomo={fomo} />} */}

        <div className="space-y-2">
          <p className="text-sm font-semibold">Checklist Fundamental</p>
          {signal.checks.length ? (
            <ul className="space-y-1.5 text-sm">
              {signal.checks.map((c) => (
                <li key={c.label} className="flex gap-2" title={c.text}>
                  {CHECK_ICON[c.status]}
                  <span className="min-w-0">
                    <span className="font-medium">{c.label}</span>
                    <span className="text-xs text-muted-foreground"> — {c.text}</span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Data rasio keuangan belum tersedia.</p>
          )}
        </div>

        {signal.timing.length > 0 && (
          <div className="space-y-2">
            <p className="text-sm font-semibold">Timing (Teknikal)</p>
            <ul className="space-y-1.5 text-sm">
              {signal.timing.map((t) => (
                <li key={t.text} className="flex gap-2">
                  <span
                    className={cn(
                      "mt-1.5 size-2 shrink-0 rounded-full",
                      t.tone === "good" ? "bg-up" : t.tone === "bad" ? "bg-down" : "bg-warn",
                    )}
                  />
                  <span className="text-muted-foreground">{t.text}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <p className="text-[11px] leading-relaxed text-muted-foreground">
          Analisis otomatis berdasarkan data keuangan, valuasi, dan indikator teknikal. Informasi ini merupakan bahan
          pertimbangan, bukan rekomendasi jual atau beli.
        </p>
      </CardContent>
    </Card>
  );
}
