"use client";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { TrendingUp } from "lucide-react";
import { formatFinancialAmount, type YearlyFinancialPoint } from "@/lib/fundamentalInsights";

interface FinancialTrendChartProps {
  points: YearlyFinancialPoint[];
  currency?: string | null;
}

export function FinancialTrendChart({ points, currency }: FinancialTrendChartProps) {
  if (!points.length) {
    return (
      <div className="rounded-xl border bg-muted/30 p-4 text-xs leading-relaxed text-muted-foreground">
        Riwayat pendapatan dan laba bersih tahunan belum tersedia dari sumber data (Yahoo Finance) untuk emiten ini.
      </div>
    );
  }

  const latest = points.at(-1)!;
  const hasNegative = points.some((p) => (p.earnings ?? 0) < 0);

  return (
    <div className="space-y-3 rounded-xl border bg-card p-3.5 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm bg-[#3b82f6]" aria-hidden /> Pendapatan
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm bg-[#16a34a]" aria-hidden /> Laba bersih
          </span>
          {hasNegative && (
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm bg-[#dc2626]" aria-hidden /> Rugi
            </span>
          )}
        </div>
        <span className="text-[11px] text-muted-foreground">
          {points.length} tahun terakhir {currency ? `(${currency})` : ""}
        </span>
      </div>

      <div className="h-56 w-full sm:h-64" role="img" aria-label="Grafik tren pendapatan dan laba bersih tahunan">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={points} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={4}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
            <XAxis
              dataKey="label"
              tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
              axisLine={{ stroke: "var(--border)" }}
              tickLine={false}
            />
            <YAxis
              width={66}
              tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v) => formatFinancialAmount(Number(v), currency).replace(/^(Rp|USD )/, "")}
            />
            {hasNegative && <ReferenceLine y={0} stroke="var(--border)" />}
            <Tooltip
              cursor={{ fill: "var(--muted)", opacity: 0.45 }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const pt = payload[0]?.payload as YearlyFinancialPoint | undefined;
                if (!pt) return null;
                return (
                  <div className="max-w-64 space-y-1.5 rounded-lg border bg-card p-3 text-xs shadow-lg">
                    <p className="font-semibold text-foreground">Tahun {pt.year}</p>
                    <div className="space-y-0.5">
                      <p className="flex items-center justify-between gap-3">
                        <span className="text-muted-foreground">Pendapatan</span>
                        <span className="font-semibold tabular-nums">
                          {formatFinancialAmount(pt.revenue, currency)}
                        </span>
                      </p>
                      <p className="text-[11px] text-muted-foreground">{pt.revenueSummary}</p>
                    </div>
                    <div className="space-y-0.5 border-t pt-1.5">
                      <p className="flex items-center justify-between gap-3">
                        <span className="text-muted-foreground">Laba bersih</span>
                        <span
                          className={`font-semibold tabular-nums ${
                            (pt.earnings ?? 0) < 0 ? "text-down" : "text-up"
                          }`}
                        >
                          {formatFinancialAmount(pt.earnings, currency)}
                        </span>
                      </p>
                      <p className="text-[11px] text-muted-foreground">{pt.earningsSummary}</p>
                    </div>
                  </div>
                );
              }}
            />
            <Bar dataKey="revenue" name="Pendapatan" fill="#3b82f6" radius={[4, 4, 0, 0]} maxBarSize={32} />
            <Bar dataKey="earnings" name="Laba bersih" radius={[4, 4, 0, 0]} maxBarSize={32}>
              {points.map((p) => (
                <Cell key={p.year} fill={(p.earnings ?? 0) < 0 ? "#dc2626" : "#16a34a"} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Ringkasan teks langsung di bawah grafik agar mudah dibaca pengguna mobile tanpa hover */}
      <div className="flex items-start gap-2 rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
        <TrendingUp className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
        <p>
          <span className="font-semibold text-foreground">Tahun {latest.year}:</span>{" "}
          {latest.revenueSummary} {latest.earningsSummary}
        </p>
      </div>
    </div>
  );
}
