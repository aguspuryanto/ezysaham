import { ShieldAlert } from "lucide-react";
import type { AnomalyReport } from "@/lib/anomaly";
import { RISK_LABEL, RISK_TIER_LABEL, type RiskCategory } from "@/lib/stockVerdict";
import { cn } from "@/lib/utils";
import { SectionHeading, StatusChip, TONE_BORDER } from "./ui";

/** Section 7: risiko per kategori, dipetakan dari analisis yang sudah ada (lib/stockVerdict.ts). */
export function RiskAnalysis({ categories, report }: { categories: RiskCategory[]; report: AnomalyReport }) {
  const overall = RISK_LABEL[report.risk.level];
  return (
    <section aria-labelledby="risk-title" className="space-y-3">
      <SectionHeading
        id="risk-title"
        icon={ShieldAlert}
        title="Analisis Risiko"
        description="Tingkat risiko per aspek, alasan, dan sumber datanya."
        right={<StatusChip tone={overall.tone}>Risiko keseluruhan: {overall.label}</StatusChip>}
      />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {categories.map((c) => {
          const t = RISK_TIER_LABEL[c.tier];
          return (
            <article key={c.key} className={cn("flex flex-col rounded-xl border border-l-4 bg-card p-4 shadow-xs", TONE_BORDER[t.tone])}>
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-sm font-semibold">{c.title}</h3>
                <StatusChip tone={t.tone}>{t.label}</StatusChip>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">{c.description}</p>
              {c.reasons.length > 0 && (
                <ul className="mt-2 list-disc space-y-1 pl-4 text-[13px] text-foreground/90">
                  {c.reasons.slice(0, 3).map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              )}
              <p className="mt-auto pt-3 text-[11px] text-muted-foreground">Sumber: {c.source}</p>
            </article>
          );
        })}
      </div>
      {report.missing.length > 0 && (
        <details className="group text-xs text-muted-foreground">
          <summary className="inline-flex cursor-pointer list-none items-center gap-1 font-medium hover:text-foreground [&::-webkit-details-marker]:hidden">
            Data yang tidak tersedia ({report.missing.length}) · keyakinan data {report.confidence.level.toLowerCase()} ({report.confidence.pct}%)
            <span className="transition-transform group-open:rotate-90" aria-hidden>›</span>
          </summary>
          <p className="mt-1.5 leading-relaxed">{report.missing.join(", ")}.</p>
        </details>
      )}
    </section>
  );
}
