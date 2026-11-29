import type { Fundamentals, Stock } from "@/lib/types";
import type { TermId } from "@/lib/glossary";
import type { Tone } from "@/lib/stockVerdict";
import { isFinancial } from "@/lib/entrySignal";
import { formatNumber, formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";
import { TermTooltip } from "@/components/ui/TermTooltip";
import { TONE_TEXT } from "./ui";

interface Metric {
  term: TermId;
  label: string;
  value: string;
  status: string;
  tone: Tone;
}

/**
 * Section 3: 8 metrik kunci. Ambang warna sama dengan kartu Fundamental lama (patokan umum
 * untuk pemula). Metrik yang datanya tidak tersedia tidak ditampilkan.
 */
export function QuickMetrics({ stock, fundamentals }: { stock: Stock; fundamentals: Fundamentals | null }) {
  const bank = isFinancial(stock);
  const per = stock.peRatio;
  const eps = per != null && per !== 0 && stock.price > 0 ? stock.price / per : null;
  const items: (Metric | null)[] = [
    per == null
      ? null
      : {
          term: "per",
          label: "PER",
          value: `${formatNumber(per, 1)}x`,
          ...(per <= 0 ? { status: "Laba negatif", tone: "bad" } : per < 15 ? { status: "Relatif murah", tone: "good" } : per < 25 ? { status: "Wajar", tone: "warn" } : { status: "Relatif mahal", tone: "bad" }),
        },
    stock.pbv == null
      ? null
      : {
          term: "pbv",
          label: "PBV",
          value: `${formatNumber(stock.pbv, 2)}x`,
          ...(stock.pbv <= 0 ? { status: "Ekuitas negatif", tone: "bad" } : stock.pbv < 1.5 ? { status: "Relatif murah", tone: "good" } : stock.pbv < 3 ? { status: "Wajar", tone: "warn" } : { status: "Relatif mahal", tone: "bad" }),
        },
    stock.roe == null
      ? null
      : {
          term: "roe",
          label: "ROE",
          value: formatPercent(stock.roe, 1, false),
          ...(stock.roe >= 15 ? { status: "Tinggi", tone: "good" } : stock.roe >= 8 ? { status: "Sedang", tone: "warn" } : { status: "Rendah", tone: "bad" }),
        },
    fundamentals?.der == null
      ? null
      : {
          term: "der",
          label: "DER",
          value: formatPercent(fundamentals.der, 0, false),
          ...(bank
            ? { status: "Tidak relevan untuk bank", tone: "neutral" }
            : fundamentals.der < 50
              ? { status: "Utang rendah", tone: "good" }
              : fundamentals.der < 100
                ? { status: "Utang sedang", tone: "warn" }
                : { status: "Utang tinggi", tone: "bad" }),
        },
    eps == null
      ? null
      : { term: "eps", label: "EPS", value: `Rp${formatNumber(eps, Math.abs(eps) < 10 ? 2 : 0)}`, ...(eps > 0 ? { status: "Laba positif", tone: "good" } : { status: "Rugi", tone: "bad" }) },
    fundamentals?.dividendYield == null
      ? null
      : {
          term: "dividend-yield",
          label: "Dividend yield",
          value: formatPercent(fundamentals.dividendYield, 2, false),
          ...(fundamentals.dividendYield >= 6 ? { status: "Tinggi", tone: "good" } : fundamentals.dividendYield >= 3 ? { status: "Sedang", tone: "warn" } : { status: "Rendah", tone: "neutral" }),
        },
    fundamentals?.netMargin == null
      ? null
      : {
          term: "net-margin",
          label: "Net margin",
          value: formatPercent(fundamentals.netMargin, 1, false),
          ...(fundamentals.netMargin >= 15 ? { status: "Tinggi", tone: "good" } : fundamentals.netMargin >= 5 ? { status: "Sedang", tone: "warn" } : { status: "Tipis", tone: "bad" }),
        },
    stock.freeFloat == null
      ? null
      : {
          term: "free-float",
          label: "Free float",
          value: formatPercent(stock.freeFloat, 1, false),
          ...(stock.freeFloat < 10 ? { status: "Tipis", tone: "bad" } : stock.freeFloat < 20 ? { status: "Rendah", tone: "warn" } : { status: "Memadai", tone: "good" }),
        },
  ] as (Metric | null)[];
  const metrics = items.filter((m): m is Metric => m != null);
  if (!metrics.length) return null;

  return (
    <section aria-label="Metrik utama" className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-8">
      {metrics.map((m) => (
        <div key={m.term} className="rounded-xl border bg-card p-3 shadow-xs">
          <p className="text-xs text-muted-foreground">
            <TermTooltip term={m.term}>{m.label}</TermTooltip>
          </p>
          <p className="mt-1 text-lg font-bold tabular-nums">{m.value}</p>
          <p className={cn("text-xs font-medium", TONE_TEXT[m.tone])}>{m.status}</p>
        </div>
      ))}
    </section>
  );
}
