"use client";
import { usePortfolio } from "@/hooks/usePortfolio";
import type { EwsResult } from "@/lib/ews";
import { cn } from "@/lib/utils";

/**
 * Early Exit Warning: panduan dibedakan untuk pemegang saham (bila emiten ada di portofolio)
 * dan calon pembeli. Bukan perintah jual.
 */
export function ExitGuidance({ symbol, exit, guidance }: { symbol: string; exit: EwsResult["exit"]; guidance: EwsResult["guidance"] }) {
  const { holdings, ready } = usePortfolio();
  const owned = ready && holdings.some((h) => h.symbol === symbol);
  const toneCls = exit.tone === "bad" ? "border-down/40 bg-down-soft" : exit.tone === "warn" ? "border-warn/40 bg-warn-soft" : "border-up/40 bg-up-soft";

  return (
    <div className={cn("space-y-1.5 rounded-lg border p-3 text-xs", owned ? toneCls : "bg-muted/40")}>
      {owned ? (
        <>
          <p className="font-semibold text-foreground">Early Exit Warning — kamu memiliki {symbol}: {exit.label}</p>
          {exit.reasons.length > 0 && (
            <ul className="list-disc space-y-0.5 pl-4 text-foreground">
              {exit.reasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          )}
          <p className="text-muted-foreground">{guidance.holder}</p>
        </>
      ) : (
        <>
          <p className="font-semibold text-foreground">Untuk calon pembeli</p>
          <p className="text-muted-foreground">{guidance.buyer}</p>
        </>
      )}
      <p className="text-[11px] text-muted-foreground">Bukan perintah jual/beli — alat bantu disiplin mengelola risiko.</p>
    </div>
  );
}
