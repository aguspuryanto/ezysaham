"use client";
import { useEffect, useState } from "react";
import { BellRing, CheckCircle2 } from "lucide-react";
import type { AlertLevel, ProtectionAlert } from "@/lib/protection";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";

const LEVEL: Record<AlertLevel, { label: string; cls: string; border: string; action: string }> = {
  CRITICAL: { label: "KRITIS", cls: "bg-down text-white", border: "border-l-down", action: "Hentikan penambahan posisi" },
  HIGH: { label: "TINGGI", cls: "bg-down-soft text-down", border: "border-l-down/60", action: "Tinjau ulang kepemilikan" },
  MEDIUM: { label: "SEDANG", cls: "bg-warn-soft text-warn", border: "border-l-warn", action: "Pantau lebih dekat" },
};

const CERT: Record<ProtectionAlert["certainty"], string> = {
  verified: "Terverifikasi",
  computed: "Dihitung dari data",
  not_checked: "Belum diperiksa",
};

type Snapshot = { ids: string[]; titles: Record<string, string>; asOf: string | null };
type Stored = Snapshot & { previous?: Snapshot | null };
const key = (symbol: string) => `ezysaham.protection.v1.${symbol}`;

/**
 * Daftar peringatan + perubahan sejak pemeriksaan data sebelumnya di perangkat ini (localStorage):
 * peringatan baru diberi label "Baru", yang hilang ditampilkan sebagai "sudah tidak aktif".
 * Snapshot berganti hanya saat tanggal data berganti, jadi perbandingan selalu terhadap hari data sebelumnya.
 */
export function ProtectionAlerts({ symbol, alerts, asOf }: { symbol: string; alerts: ProtectionAlert[]; asOf: string | null }) {
  const [prev, setPrev] = useState<Snapshot | null>(null);

  useEffect(() => {
    let stored: Stored | null = null;
    try {
      const raw = localStorage.getItem(key(symbol));
      stored = raw ? (JSON.parse(raw) as Stored) : null;
    } catch {
      stored = null;
    }
    let previous: Snapshot | null = stored?.previous ?? null;
    if (!stored || stored.asOf !== asOf) {
      previous = stored ? { ids: stored.ids, titles: stored.titles, asOf: stored.asOf } : null;
      const next: Stored = { ids: alerts.map((a) => a.id), titles: Object.fromEntries(alerts.map((a) => [a.id, a.title])), asOf, previous };
      try {
        localStorage.setItem(key(symbol), JSON.stringify(next));
      } catch {
        // penyimpanan penuh/diblokir: lewati pelacakan perubahan
      }
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage hanya tersedia di browser
    setPrev(previous);
  }, [symbol, asOf, alerts]);

  const current = new Set(alerts.map((a) => a.id));
  const resolved = prev ? prev.ids.filter((id) => !current.has(id)) : [];

  return (
    <Card className="space-y-3 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold">
          <BellRing className="size-4 text-primary" aria-hidden /> Peringatan risiko
        </h3>
        {prev && <span className="text-[11px] text-muted-foreground">Dibanding pemeriksaan data {prev.asOf ? formatDate(prev.asOf) : "sebelumnya"}</span>}
      </div>
      {alerts.length === 0 ? (
        <p className="flex items-center gap-2 text-[13px] text-muted-foreground">
          <CheckCircle2 className="size-4 text-up" aria-hidden /> Tidak ada peringatan dari data yang tersedia. Ini bukan jaminan bebas risiko — informasi korporasi tetap perlu diperiksa.
        </p>
      ) : (
        <ul className="space-y-2">
          {alerts.map((a) => {
            const lv = LEVEL[a.level];
            const isNew = prev != null && !prev.ids.includes(a.id);
            return (
              <li key={a.id} className={cn("rounded-lg border border-l-4 p-3 text-xs", lv.border)}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={cn("rounded px-1.5 py-0.5 text-[10px] font-bold tracking-wide", lv.cls)}>{lv.label}</span>
                  <span className="text-[13px] font-semibold text-foreground">{a.title}</span>
                  {isNew && <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">Baru</span>}
                </div>
                <p className="mt-1 text-foreground">{a.cause}</p>
                <p className="mt-1 text-muted-foreground">
                  <span className="font-medium text-foreground">Mengapa penting: </span>
                  {a.impact}
                </p>
                <p className="mt-1 text-muted-foreground">
                  <span className="font-medium text-foreground">{lv.action}: </span>
                  {a.guidance}
                </p>
                <p className="mt-1 text-[11px] text-muted-foreground/80">
                  {a.source} · {CERT[a.certainty]}
                  {a.detectedAt ? ` · data ${formatDate(a.detectedAt)}` : ""}
                </p>
              </li>
            );
          })}
        </ul>
      )}
      {resolved.length > 0 && (
        <p className="text-xs text-muted-foreground">
          Sudah tidak aktif sejak pemeriksaan sebelumnya: {resolved.map((id) => prev?.titles[id] ?? id).join(", ")}.
        </p>
      )}
      <p className="text-[11px] text-muted-foreground">Peringatan bukan perintah jual. Untuk saham yang disuspensi, menjual bahkan mungkin tidak dapat dilakukan.</p>
    </Card>
  );
}
