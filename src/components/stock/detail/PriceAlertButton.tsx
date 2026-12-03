"use client";
import { useState } from "react";
import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, BellPlus, BellRing, Check, RotateCcw, Trash2, X } from "lucide-react";
import { useNotifications } from "@/hooks/useNotifications";
import { NOTIFICATION_DISCLAIMER, type AlertDirection } from "@/lib/notifications/types";
import { formatDate, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge, Input, Label } from "@/components/ui/misc";

/**
 * Tombol & panel ringkas "Alarm Harga" di halaman detail saham.
 * Memungkinkan pemula memasang pengingat harga naik/turun beserta daftar alarm aktif & riwayatnya.
 */
export function PriceAlertButton({
  symbol,
  stockName,
  currentPrice,
}: {
  symbol: string;
  stockName: string;
  currentPrice: number;
}) {
  const { ready, alerts, createAlert, deleteAlert, reactivateAlert } = useNotifications();
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState(() => (currentPrice > 0 ? String(Math.round(currentPrice * 0.95)) : ""));
  const [direction, setDirection] = useState<AlertDirection>("below");
  const [directionTouched, setDirectionTouched] = useState(false);
  const [note, setNote] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const symbolAlerts = alerts.filter((a) => a.symbol === symbol);
  const activeAlerts = symbolAlerts.filter((a) => a.status === "active");
  const historyAlerts = symbolAlerts.filter((a) => a.status !== "active");

  const handleTargetChange = (raw: string) => {
    setTarget(raw);
    setErr(null);
    setSavedMsg(null);
    if (!directionTouched) {
      const parsed = Number(raw.replace(/\./g, "").replace(",", "."));
      if (Number.isFinite(parsed) && parsed > 0 && currentPrice > 0) {
        setDirection(parsed >= currentPrice ? "above" : "below");
      }
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(target.replace(/\./g, "").replace(",", "."));
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setErr("Masukkan harga target yang valid (lebih dari 0).");
      return;
    }
    createAlert({
      symbol,
      stockName,
      targetPrice: parsed,
      direction,
      baselinePrice: currentPrice,
      note,
    });
    setNote("");
    setErr(null);
    setSavedMsg(`Alarm ${symbol} (${direction === "above" ? "naik ≥" : "turun ≤"} ${formatPrice(parsed)}) disimpan.`);
  };

  return (
    <>
      <Button
        size="sm"
        variant={open ? "secondary" : activeAlerts.length > 0 ? "outline" : "outline"}
        disabled={!ready}
        onClick={() => {
          setOpen((v) => !v);
          setErr(null);
          setSavedMsg(null);
        }}
        aria-expanded={open}
      >
        {open ? <X /> : activeAlerts.length > 0 ? <BellRing className="text-primary" /> : <BellPlus />}
        {open ? "Tutup Alarm" : activeAlerts.length > 0 ? `Alarm (${activeAlerts.length})` : "Alarm Harga"}
      </Button>

      {open && (
        <Card className="w-full basis-full space-y-4 p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold">Alarm Harga {symbol}</h2>
              <p className="text-xs text-muted-foreground">
                Beri tahu saya jika harga {symbol} (saat ini{" "}
                <span className="font-semibold text-foreground tabular-nums">{formatPrice(currentPrice)}</span>) menyentuh target.
              </p>
            </div>
            <Link href="/notifikasi?tab=alerts" className="text-xs font-medium text-primary hover:underline">
              Kelola semua alarm →
            </Link>
          </div>

          <form onSubmit={submit} noValidate className="space-y-3 rounded-lg bg-muted/50 p-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor={`alert-price-${symbol}`} className="text-xs">
                  Target harga (Rp)
                </Label>
                <Input
                  id={`alert-price-${symbol}`}
                  inputMode="decimal"
                  value={target}
                  onChange={(e) => handleTargetChange(e.target.value)}
                  placeholder="mis. 9500"
                />
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-medium">Kondisi pemicu</span>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setDirection("above");
                      setDirectionTouched(true);
                    }}
                    className={cn(
                      "flex h-10 items-center justify-center gap-1 rounded-lg border px-2 text-xs font-medium transition-colors",
                      direction === "above"
                        ? "border-primary bg-primary/10 text-primary"
                        : "bg-card text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <ArrowUpRight className="size-3.5" /> Di atas (≥)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDirection("below");
                      setDirectionTouched(true);
                    }}
                    className={cn(
                      "flex h-10 items-center justify-center gap-1 rounded-lg border px-2 text-xs font-medium transition-colors",
                      direction === "below"
                        ? "border-primary bg-primary/10 text-primary"
                        : "bg-card text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <ArrowDownRight className="size-3.5" /> Di bawah (≤)
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor={`alert-note-${symbol}`} className="text-xs">
                  Catatan pengingat (opsional)
                </Label>
                <Input
                  id={`alert-note-${symbol}`}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={300}
                  placeholder="mis. Cek laporan keuangan dulu"
                />
              </div>
            </div>

            {err && <p className="text-xs text-down">{err}</p>}
            {savedMsg && (
              <p className="flex items-center gap-1.5 text-xs font-medium text-up">
                <Check className="size-3.5" /> {savedMsg}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] text-muted-foreground">{NOTIFICATION_DISCLAIMER}</p>
              <Button type="submit" size="sm">
                <BellPlus /> Pasang Alarm
              </Button>
            </div>
          </form>

          {activeAlerts.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Alarm Aktif ({activeAlerts.length})
              </h3>
              <ul className="divide-y rounded-lg border">
                {activeAlerts.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-3 px-3 py-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-medium">
                        {a.direction === "above" ? "Naik menyentuh ≥" : "Turun menyentuh ≤"}{" "}
                        <span className="font-semibold tabular-nums">{formatPrice(a.targetPrice)}</span>
                      </p>
                      {a.note && <p className="truncate text-muted-foreground">{a.note}</p>}
                    </div>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Hapus alarm ${formatPrice(a.targetPrice)}`}
                      onClick={() => deleteAlert(a.id)}
                    >
                      <Trash2 />
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {historyAlerts.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Riwayat Alarm ({historyAlerts.length})
              </h3>
              <ul className="divide-y rounded-lg border">
                {historyAlerts.slice(0, 5).map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-3 px-3 py-2 text-xs">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant={a.status === "triggered" ? "up" : "outline"} className="text-[10px]">
                          {a.status === "triggered" ? "Terpicu" : "Dibatalkan"}
                        </Badge>
                        <span className="font-medium tabular-nums">
                          Target {a.direction === "above" ? "≥" : "≤"} {formatPrice(a.targetPrice)}
                        </span>
                      </div>
                      <p className="text-muted-foreground">
                        {a.triggeredPrice != null ? `Harga terpantau ${formatPrice(a.triggeredPrice)} · ` : ""}
                        {formatDate(a.triggeredAt || a.createdAt)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Aktifkan ulang alarm"
                        title="Aktifkan ulang"
                        onClick={() => reactivateAlert(a.id)}
                      >
                        <RotateCcw />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Hapus riwayat alarm"
                        onClick={() => deleteAlert(a.id)}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      )}
    </>
  );
}
