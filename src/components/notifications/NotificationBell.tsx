"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell, CheckCheck, Newspaper, Settings, Sparkles, TrendingUp } from "lucide-react";
import { useNotifications } from "@/hooks/useNotifications";
import { NOTIFICATION_DISCLAIMER, type NotificationItem, type NotificationType } from "@/lib/notifications/types";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/misc";
import { cn } from "@/lib/utils";

const TYPE_META: Record<NotificationType, { label: string; icon: React.ReactNode; variant: "up" | "warn" | "outline" }> = {
  price_alert: { label: "Alarm Harga", icon: <TrendingUp className="size-3.5" />, variant: "up" },
  verdict_change: { label: "Perubahan Verdict", icon: <Sparkles className="size-3.5" />, variant: "warn" },
  daily_digest: { label: "Ringkasan Harian", icon: <Newspaper className="size-3.5" />, variant: "outline" },
};

function formatTimeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return "Baru saja";
  if (mins < 60) return `${mins} mnt lalu`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} jam lalu`;
  return new Date(iso).toLocaleDateString("id-ID", { day: "numeric", month: "short" });
}

export function NotificationBell() {
  const { notifications, unreadCount, activeAlertsCount, markRead, markAllRead } = useNotifications();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const recent = notifications.slice(0, 6);

  return (
    <div ref={ref} className="relative">
      <Button
        variant="ghost"
        size="icon"
        aria-label={unreadCount > 0 ? `Notifikasi (${unreadCount} belum dibaca)` : "Notifikasi"}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="relative"
      >
        <Bell />
        {unreadCount > 0 && (
          <span
            aria-hidden
            className="absolute top-1 right-1 grid min-w-4.5 place-items-center rounded-full bg-down px-1 text-[10px] leading-4 font-bold text-white tabular-nums"
          >
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </Button>

      {open && (
        <div
          role="dialog"
          aria-label="Pusat notifikasi"
          className="fixed inset-x-3 top-16 z-50 rounded-xl border bg-card shadow-lg sm:absolute sm:inset-x-auto sm:top-auto sm:right-0 sm:mt-2 sm:w-96"
        >
          <div className="flex items-center justify-between gap-2 border-b px-4 py-3">
            <div>
              <p className="text-sm font-semibold">Notifikasi</p>
              <p className="text-xs text-muted-foreground">
                {unreadCount > 0 ? `${unreadCount} belum dibaca` : "Semua sudah dibaca"} · {activeAlertsCount} alarm aktif
              </p>
            </div>
            <div className="flex items-center gap-1">
              {unreadCount > 0 && (
                <Button size="sm" variant="ghost" onClick={markAllRead} title="Tandai semua sudah dibaca">
                  <CheckCheck className="size-4" />
                  <span className="hidden sm:inline">Baca semua</span>
                </Button>
              )}
              <Link
                href="/notifikasi?tab=preferences"
                onClick={() => setOpen(false)}
                className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
                aria-label="Pengaturan notifikasi"
                title="Pengaturan notifikasi"
              >
                <Settings className="size-4" />
              </Link>
            </div>
          </div>

          <div className="max-h-96 overflow-y-auto divide-y">
            {recent.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <p className="text-sm font-medium">Belum ada notifikasi</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Pasang alarm harga di halaman saham atau aktifkan ringkasan harian agar tidak perlu memantau layar terus-menerus.
                </p>
              </div>
            ) : (
              recent.map((n) => (
                <BellNotificationRow key={n.id} item={n} onSelect={() => { markRead(n.id); setOpen(false); }} />
              ))
            )}
          </div>

          <div className="flex items-center justify-between border-t px-4 py-2.5 text-xs">
            <Link
              href="/notifikasi"
              onClick={() => setOpen(false)}
              className="font-medium text-primary hover:underline"
            >
              Lihat semua & atur alarm →
            </Link>
            <Link
              href="/notifikasi?tab=alerts"
              onClick={() => setOpen(false)}
              className="text-muted-foreground hover:text-foreground"
            >
              Alarm ({activeAlertsCount})
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

function BellNotificationRow({ item, onSelect }: { item: NotificationItem; onSelect: () => void }) {
  const meta = TYPE_META[item.type];
  const href = item.symbol ? `/stock/${item.symbol}` : "/notifikasi?tab=digest";
  return (
    <Link
      href={href}
      onClick={onSelect}
      className={cn(
        "block space-y-1.5 px-4 py-3 text-left transition-colors hover:bg-accent/60",
        !item.read && "bg-primary/5",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <Badge variant={meta.variant} className="text-[11px]">
          {meta.icon}
          {meta.label}
        </Badge>
        <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          {!item.read && <span className="size-2 rounded-full bg-primary" aria-label="Belum dibaca" />}
          {formatTimeAgo(item.createdAt)}
        </span>
      </div>
      <p className="text-sm font-semibold leading-snug">{item.title}</p>
      <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">{item.message}</p>
      <p className="text-[10px] text-muted-foreground/80">{item.disclaimer || NOTIFICATION_DISCLAIMER}</p>
    </Link>
  );
}
