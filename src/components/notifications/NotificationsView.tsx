"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowDownRight,
  ArrowUpRight,
  Bell,
  BellPlus,
  BellRing,
  Check,
  CheckCheck,
  Cloud,
  HardDrive,
  Mail,
  MessageSquare,
  Newspaper,
  RefreshCw,
  RotateCcw,
  Settings,
  ShieldAlert,
  Sparkles,
  Trash2,
  TrendingUp,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { useNotifications } from "@/hooks/useNotifications";
import { useStockList } from "@/hooks/useStockList";
import { formatDate, formatPercent, formatPrice } from "@/lib/format";
import { buildDailyDigestNotification, canSendNotification, wibDateKey } from "@/lib/notifications/engine";
import {
  NOTIFICATION_DISCLAIMER,
  SCREENER_PROFILE_LABELS,
  type AlertDirection,
  type DigestMarketSummary,
  type DigestStockPick,
  type NotificationFrequency,
  type NotificationType,
  type ScreenerProfile,
} from "@/lib/notifications/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, Input, Label, Select, Skeleton } from "@/components/ui/misc";

type TabKey = "inbox" | "alerts" | "digest" | "preferences";

const TABS: { key: TabKey; label: string; icon: React.ReactNode }[] = [
  { key: "inbox", label: "Notifikasi", icon: <Bell className="size-4" /> },
  { key: "alerts", label: "Alarm Harga", icon: <BellRing className="size-4" /> },
  { key: "digest", label: "Ringkasan Harian", icon: <Newspaper className="size-4" /> },
  { key: "preferences", label: "Preferensi", icon: <Settings className="size-4" /> },
];

const TYPE_LABEL: Record<NotificationType, { label: string; variant: "up" | "warn" | "outline" }> = {
  price_alert: { label: "Alarm Harga", variant: "up" },
  verdict_change: { label: "Perubahan Verdict", variant: "warn" },
  daily_digest: { label: "Ringkasan Harian", variant: "outline" },
};

function parseTab(raw: string | null): TabKey {
  if (raw === "alerts" || raw === "digest" || raw === "preferences") return raw;
  return "inbox";
}

export function NotificationsView() {
  const searchParams = useSearchParams();
  const initialTab = parseTab(searchParams.get("tab"));
  const [tab, setTab] = useState<TabKey>(initialTab);

  useEffect(() => {
    setTab(parseTab(searchParams.get("tab")));
  }, [searchParams]);

  const { user, configured } = useAuth();
  const notif = useNotifications();

  if (!notif.ready) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const today = wibDateKey();
  const todayCount = notif.notifications.filter((n) => wibDateKey(new Date(n.createdAt)) === today).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Notifikasi & Alarm</h1>
          <p className="text-sm text-muted-foreground">
            Pantau level harga, perubahan skor saham, dan ringkasan pasar harian tanpa harus membuka layar terus-menerus.
          </p>
        </div>
        <div className="text-xs text-muted-foreground">
          Kuota hari ini:{" "}
          <span className="font-semibold text-foreground tabular-nums">
            {todayCount}/{notif.preferences.maxDailyNotifications}
          </span>
        </div>
      </div>

      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
        {notif.mode === "remote" ? (
          <>
            <Cloud className="size-3.5 text-up" />
            Tersimpan di akun <span className="font-medium text-foreground">{user?.email}</span>.
          </>
        ) : (
          <>
            <HardDrive className="size-3.5" />
            Tersimpan di browser ini.
            {configured && (
              <Link href="/login" className="font-medium text-primary hover:underline">
                Masuk agar alarm & preferensi tersinkron di semua perangkat.
              </Link>
            )}
          </>
        )}
      </p>

      {notif.error && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-xl bg-down-soft p-3 text-sm text-down">
          <span>{notif.error}</span>
          <Button size="sm" variant="outline" onClick={notif.retry}>
            Coba lagi
          </Button>
        </div>
      )}

      {/* Tab navigation */}
      <div role="tablist" aria-label="Bagian notifikasi" className="flex gap-1.5 overflow-x-auto border-b pb-2 scrollbar-none">
        {TABS.map((t) => {
          const active = tab === t.key;
          const badge =
            t.key === "inbox" && notif.unreadCount > 0
              ? notif.unreadCount
              : t.key === "alerts" && notif.activeAlertsCount > 0
                ? notif.activeAlertsCount
                : null;
          return (
            <button
              key={t.key}
              role="tab"
              aria-selected={active}
              type="button"
              onClick={() => setTab(t.key)}
              className={cn(
                "inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                active ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-accent hover:text-foreground",
              )}
            >
              {t.icon}
              <span>{t.label}</span>
              {badge != null && (
                <span className="rounded-full bg-primary/15 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-primary">
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {tab === "inbox" && <InboxTab />}
      {tab === "alerts" && <AlertsTab />}
      {tab === "digest" && <DigestTab />}
      {tab === "preferences" && <PreferencesTab />}

      <div className="rounded-xl border bg-muted/40 p-3 text-xs text-muted-foreground">
        <strong className="text-foreground">Catatan penting:</strong> {NOTIFICATION_DISCLAIMER}
      </div>
    </div>
  );
}

// ── Tab 1: In-App Notification Center ────────────────────────────────────────
function InboxTab() {
  const { notifications, unreadCount, markRead, markAllRead, deleteNotification, clearNotifications } =
    useNotifications();
  const [filter, setFilter] = useState<"all" | "unread">("all");

  const visible = useMemo(
    () => (filter === "unread" ? notifications.filter((n) => !n.read) : notifications),
    [notifications, filter],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Button size="sm" variant={filter === "all" ? "secondary" : "ghost"} onClick={() => setFilter("all")}>
            Semua ({notifications.length})
          </Button>
          <Button size="sm" variant={filter === "unread" ? "secondary" : "ghost"} onClick={() => setFilter("unread")}>
            Belum dibaca ({unreadCount})
          </Button>
        </div>

        <div className="flex items-center gap-2">
          {unreadCount > 0 && (
            <Button size="sm" variant="outline" onClick={markAllRead}>
              <CheckCheck /> Tandai semua dibaca
            </Button>
          )}
          {notifications.length > 0 && (
            <Button
              size="sm"
              variant="ghost"
              className="text-muted-foreground"
              onClick={() => confirm("Hapus semua riwayat notifikasi?") && clearNotifications()}
            >
              Bersihkan
            </Button>
          )}
        </div>
      </div>

      {visible.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 p-10 text-center">
          <span className="grid size-12 place-items-center rounded-full bg-primary/10 text-primary">
            <Bell className="size-6" />
          </span>
          <p className="font-semibold">
            {filter === "unread" ? "Tidak ada notifikasi yang belum dibaca" : "Belum ada notifikasi masuk"}
          </p>
          <p className="max-w-md text-sm text-muted-foreground">
            Buat alarm harga di halaman detail saham atau di tab Alarm Harga, maupun aktifkan ringkasan harian agar kamu tetap terinfo tanpa panik memantau grafik setiap menit.
          </p>
        </Card>
      ) : (
        <ul className="space-y-3">
          {visible.map((n) => {
            const meta = TYPE_LABEL[n.type];
            return (
              <li key={n.id}>
                <Card className={cn("p-4 transition-colors", !n.read && "border-primary/40 bg-primary/5")}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={meta.variant}>{meta.label}</Badge>
                        {n.symbol && (
                          <Link
                            href={`/stock/${n.symbol}`}
                            onClick={() => markRead(n.id)}
                            className="rounded-md bg-muted px-2 py-0.5 text-xs font-semibold hover:text-primary"
                          >
                            {n.symbol}
                          </Link>
                        )}
                        {!n.read && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary">
                            <span className="size-2 rounded-full bg-primary" /> Baru
                          </span>
                        )}
                        <span className="text-xs text-muted-foreground">
                          {new Date(n.createdAt).toLocaleString("id-ID", {
                            day: "numeric",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>

                      <h3 className="text-base font-semibold leading-snug">{n.title}</h3>
                      <p className="text-sm leading-relaxed text-foreground/90">{n.message}</p>
                      {n.reason && <p className="text-xs leading-relaxed text-muted-foreground">{n.reason}</p>}
                      <p className="pt-1 text-[11px] text-muted-foreground">
                        {n.disclaimer || NOTIFICATION_DISCLAIMER}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      {!n.read && (
                        <Button size="sm" variant="ghost" onClick={() => markRead(n.id)} title="Tandai sudah dibaca">
                          <Check /> Tandai dibaca
                        </Button>
                      )}
                      {n.symbol && (
                        <Link
                          href={`/stock/${n.symbol}`}
                          onClick={() => markRead(n.id)}
                          className="inline-flex h-8 items-center rounded-lg border px-2.5 text-xs font-medium hover:bg-accent"
                        >
                          Buka saham
                        </Link>
                      )}
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label="Hapus notifikasi"
                        onClick={() => deleteNotification(n.id)}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

// ── Tab 2: Price Alerts (Create, Active, History) ────────────────────────────
function AlertsTab() {
  const { alerts, createAlert, deleteAlert, reactivateAlert } = useNotifications();
  const { data: market } = useStockList();

  const [symbol, setSymbol] = useState("");
  const [target, setTarget] = useState("");
  const [direction, setDirection] = useState<AlertDirection>("below");
  const [dirTouched, setDirTouched] = useState(false);
  const [note, setNote] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);

  const stockMap = useMemo(() => new Map((market ?? []).map((s) => [s.symbol, s])), [market]);
  const selectedStock = stockMap.get(symbol.trim().toUpperCase());

  const activeAlerts = alerts.filter((a) => a.status === "active");
  const historyAlerts = alerts.filter((a) => a.status !== "active");

  const handleTargetChange = (raw: string) => {
    setTarget(raw);
    setErr(null);
    setOkMsg(null);
    if (!dirTouched && selectedStock) {
      const parsed = Number(raw.replace(/\./g, "").replace(",", "."));
      if (Number.isFinite(parsed) && parsed > 0) {
        setDirection(parsed >= selectedStock.price ? "above" : "below");
      }
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const sym = symbol.trim().toUpperCase();
    if (!/^[A-Z0-9]{2,8}$/.test(sym)) return setErr("Masukkan kode saham yang valid (mis. BBCA).");
    if (market && !stockMap.has(sym)) return setErr(`Saham ${sym} tidak ditemukan di daftar bursa.`);
    const parsed = Number(target.replace(/\./g, "").replace(",", "."));
    if (!Number.isFinite(parsed) || parsed <= 0) return setErr("Masukkan target harga yang valid (> 0).");

    const refStock = stockMap.get(sym);
    createAlert({
      symbol: sym,
      stockName: refStock?.name ?? null,
      targetPrice: parsed,
      direction,
      baselinePrice: refStock?.price ?? parsed,
      note,
    });
    setSymbol("");
    setTarget("");
    setNote("");
    setDirTouched(false);
    setErr(null);
    setOkMsg(`Alarm ${sym} (${direction === "above" ? "di atas ≥" : "di bawah ≤"} ${formatPrice(parsed)}) berhasil dibuat.`);
  };

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Buat Alarm Harga Baru</CardTitle>
          <CardDescription>
            Pilih saham dan target harga. Kamu bisa memasang alarm baik saat harga naik menembus batas atas maupun turun ke area pantauan.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} noValidate className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1.5">
                <Label htmlFor="new-alert-symbol">Kode saham</Label>
                <Input
                  id="new-alert-symbol"
                  list="alert-symbols"
                  value={symbol}
                  onChange={(e) => {
                    setSymbol(e.target.value.toUpperCase());
                    setErr(null);
                    setOkMsg(null);
                  }}
                  placeholder="mis. BBCA"
                  maxLength={8}
                />
                <datalist id="alert-symbols">
                  {(market ?? []).slice(0, 1000).map((s) => (
                    <option key={s.symbol} value={s.symbol}>
                      {s.name}
                    </option>
                  ))}
                </datalist>
                {selectedStock && (
                  <p className="text-xs text-muted-foreground">
                    Harga saat ini: <span className="font-semibold text-foreground">{formatPrice(selectedStock.price)}</span>
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="new-alert-price">Target harga (Rp)</Label>
                <Input
                  id="new-alert-price"
                  inputMode="decimal"
                  value={target}
                  onChange={(e) => handleTargetChange(e.target.value)}
                  placeholder="mis. 9500"
                />
              </div>

              <div className="space-y-1.5">
                <span className="block text-sm font-medium">Arah kondisi</span>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setDirection("above");
                      setDirTouched(true);
                    }}
                    className={cn(
                      "flex h-10 items-center justify-center gap-1 rounded-lg border px-2 text-xs font-medium",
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
                      setDirTouched(true);
                    }}
                    className={cn(
                      "flex h-10 items-center justify-center gap-1 rounded-lg border px-2 text-xs font-medium",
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
                <Label htmlFor="new-alert-note">Catatan (opsional)</Label>
                <Input
                  id="new-alert-note"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={300}
                  placeholder="mis. Dekat area diskon"
                />
              </div>
            </div>

            {err && <p className="text-xs text-down">{err}</p>}
            {okMsg && (
              <p className="flex items-center gap-1.5 text-xs font-medium text-up">
                <Check className="size-3.5" /> {okMsg}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground">{NOTIFICATION_DISCLAIMER}</p>
              <Button type="submit">
                <BellPlus /> Simpan Alarm
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Active Alerts */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Alarm Aktif ({activeAlerts.length})</CardTitle>
          <CardDescription>
            Dipantau otomatis selama aplikasi terbuka saat jam bursa menggunakan data harga tertunda ±10 menit.
          </CardDescription>
        </CardHeader>
        <CardContent className="px-0 sm:px-0">
          {activeAlerts.length === 0 ? (
            <p className="px-6 pb-6 text-sm text-muted-foreground">Belum ada alarm harga yang aktif.</p>
          ) : (
            <ul className="divide-y border-t">
              {activeAlerts.map((a) => {
                const live = stockMap.get(a.symbol);
                const gapPct = live && live.price > 0 ? ((a.targetPrice - live.price) / live.price) * 100 : null;
                return (
                  <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link href={`/stock/${a.symbol}`} className="font-semibold hover:text-primary">
                          {a.symbol}
                        </Link>
                        <Badge variant={a.direction === "above" ? "up" : "warn"}>
                          {a.direction === "above" ? "Naik ≥" : "Turun ≤"} {formatPrice(a.targetPrice)}
                        </Badge>
                        {live && (
                          <span className="text-xs text-muted-foreground tabular-nums">
                            Harga sekarang {formatPrice(live.price)}
                            {gapPct != null && ` (${formatPercent(gapPct, 1)})`}
                          </span>
                        )}
                      </div>
                      {a.stockName && <p className="text-xs text-muted-foreground">{a.stockName}</p>}
                      {a.note && <p className="text-xs text-foreground/80">Catatan: {a.note}</p>}
                    </div>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Hapus alarm ${a.symbol}`}
                      onClick={() => deleteAlert(a.id)}
                    >
                      <Trash2 />
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Alert History */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Riwayat Alarm ({historyAlerts.length})</CardTitle>
          <CardDescription>Daftar alarm yang sudah pernah terpicu atau dibatalkan.</CardDescription>
        </CardHeader>
        <CardContent className="px-0 sm:px-0">
          {historyAlerts.length === 0 ? (
            <p className="px-6 pb-6 text-sm text-muted-foreground">Belum ada riwayat alarm terpicu.</p>
          ) : (
            <ul className="divide-y border-t">
              {historyAlerts.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/stock/${a.symbol}`} className="font-semibold hover:text-primary">
                        {a.symbol}
                      </Link>
                      <Badge variant={a.status === "triggered" ? "up" : "outline"}>
                        {a.status === "triggered" ? "Terpicu" : "Dibatalkan"}
                      </Badge>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        Target {a.direction === "above" ? "≥" : "≤"} {formatPrice(a.targetPrice)}
                        {a.triggeredPrice != null ? ` · Terpantau ${formatPrice(a.triggeredPrice)}` : ""}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {formatDate(a.triggeredAt || a.createdAt)}
                      {a.note ? ` · ${a.note}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => reactivateAlert(a.id)}
                      title="Aktifkan ulang alarm ini"
                    >
                      <RotateCcw /> Aktifkan lagi
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Hapus riwayat ${a.symbol}`}
                      onClick={() => deleteAlert(a.id)}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

// ── Tab 3: Daily Digest Preview & Manual Trigger ─────────────────────────────
interface DigestApiResponse {
  marketSummary: DigestMarketSummary;
  profile: ScreenerProfile;
  picks: DigestStockPick[];
  disclaimer: string;
  channels: {
    inAppAvailable: boolean;
    emailConfigured: boolean;
    whatsappConfigured: boolean;
  };
}

function DigestTab() {
  const { alerts, notifications, preferences, addNotification } = useNotifications();
  const [data, setData] = useState<DigestApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadDigest = useCallback(async () => {
    setLoading(true);
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/notifications/digest?profile=${preferences.screenerProfile}`);
      if (!res.ok) throw new Error("Gagal memuat ringkasan harian");
      const json = (await res.json()) as DigestApiResponse;
      setData(json);
    } catch (e) {
      setStatusMsg(e instanceof Error ? e.message : "Gagal memuat ringkasan pasar.");
    } finally {
      setLoading(false);
    }
  }, [preferences.screenerProfile]);

  useEffect(() => {
    void loadDigest();
  }, [loadDigest]);

  const today = wibDateKey();
  const triggeredToday = alerts.filter(
    (a) => a.status === "triggered" && a.triggeredAt && wibDateKey(new Date(a.triggeredAt)) === today,
  );

  const sendNow = async () => {
    if (!data) return;
    const gate = canSendNotification({
      type: "daily_digest",
      notifications,
      prefs: preferences,
    });
    if (!gate.allowed) {
      setStatusMsg(gate.reason || "Ringkasan harian tidak dapat dikirim saat ini.");
      return;
    }

    setSending(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/notifications/digest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          profile: preferences.screenerProfile,
          sendEmail: preferences.channels.email,
          email: preferences.emailAddress,
          triggeredAlerts: triggeredToday,
        }),
      });
      const json = (await res.json()) as {
        notification?: ReturnType<typeof buildDailyDigestNotification>;
        emailSent?: boolean;
        emailNotice?: string;
        error?: string;
      };
      if (!res.ok || !json.notification) {
        setStatusMsg(json.error || "Gagal memproses ringkasan harian.");
        return;
      }
      const resAdd = addNotification(json.notification);
      if (!resAdd.added) {
        setStatusMsg(resAdd.reason || "Melewati batas rate limit.");
      } else {
        setStatusMsg(
          json.emailSent
            ? `Ringkasan tersimpan ke notifikasi in-app dan terkirim ke email.`
            : `Ringkasan tersimpan di Notifikasi In-App. (${json.emailNotice ?? "Saluran email belum aktif."})`,
        );
      }
    } catch {
      const item = buildDailyDigestNotification({
        marketSummary: data.marketSummary,
        screenerProfile: data.profile,
        picks: data.picks,
        triggeredAlerts: triggeredToday,
      });
      const resAdd = addNotification(item);
      setStatusMsg(
        resAdd.added
          ? "Ringkasan berhasil disimpan ke Notifikasi In-App."
          : resAdd.reason || "Gagal menyimpan notifikasi.",
      );
    } finally {
      setSending(false);
    }
  };

  const profileInfo = SCREENER_PROFILE_LABELS[preferences.screenerProfile];

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex-row flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="text-base">Ringkasan Pasar Harian</CardTitle>
            <CardDescription>
              Ringkasan otomatis kondisi pasar, saham screener sesuai profil ({profileInfo.label}), dan alarm yang terpicu.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" onClick={loadDigest} disabled={loading}>
              <RefreshCw className={cn(loading && "animate-spin")} /> Segarkan
            </Button>
            <Button size="sm" onClick={sendNow} disabled={loading || sending || !data}>
              <Sparkles /> Simpan ke Notifikasi
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {statusMsg && (
            <div className="rounded-lg bg-primary/10 px-3 py-2 text-xs font-medium text-primary">{statusMsg}</div>
          )}

          <div className="flex flex-wrap gap-2 text-xs">
            <Badge variant="up">In-App: Aktif</Badge>
            <Badge variant={data?.channels.emailConfigured ? "up" : "outline"}>
              <Mail className="size-3" />
              Email: {data?.channels.emailConfigured ? "Siap kirim" : "Belum dikonfigurasi (pakai in-app dulu)"}
            </Badge>
            <Badge variant={data?.channels.whatsappConfigured ? "up" : "outline"}>
              <MessageSquare className="size-3" />
              WhatsApp: {data?.channels.whatsappConfigured ? "Aktif" : "Segera (butuh webhook bisnis)"}
            </Badge>
          </div>

          {loading ? (
            <div className="space-y-3">
              <Skeleton className="h-16" />
              <Skeleton className="h-32" />
            </div>
          ) : data ? (
            <div className="space-y-4">
              <div className="rounded-xl border bg-muted/40 p-4">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Kondisi Pasar · {data.marketSummary.dateLabel}
                </p>
                <p className="mt-1 text-base font-semibold">{data.marketSummary.summaryText}</p>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold">Saham Sesuai Profil: {profileInfo.label}</h3>
                  <Link href="/notifikasi?tab=preferences" className="text-xs text-primary hover:underline">
                    Ubah profil
                  </Link>
                </div>
                <p className="text-xs text-muted-foreground">{profileInfo.description}</p>
                {data.picks.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Belum ada saham yang lolos kriteria hari ini.</p>
                ) : (
                  <ul className="divide-y rounded-xl border">
                    {data.picks.map((p) => (
                      <li key={p.symbol} className="flex items-center justify-between gap-3 px-4 py-3">
                        <Link href={`/stock/${p.symbol}`} className="min-w-0 flex-1">
                          <p className="font-semibold hover:text-primary">{p.symbol}</p>
                          <p className="truncate text-xs text-muted-foreground">
                            {p.name} · {p.highlight}
                          </p>
                        </Link>
                        <div className="text-right tabular-nums">
                          <p className="font-semibold">{formatPrice(p.price)}</p>
                          <p className={cn("text-xs font-medium", p.change >= 0 ? "text-up" : "text-down")}>
                            {formatPercent(p.change, 1)}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="space-y-2">
                <h3 className="text-sm font-semibold">Alarm Harga Terpicu Hari Ini ({triggeredToday.length})</h3>
                {triggeredToday.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Belum ada alarm harga yang terpicu hari ini.</p>
                ) : (
                  <ul className="divide-y rounded-xl border">
                    {triggeredToday.map((a) => (
                      <li key={a.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                        <Link href={`/stock/${a.symbol}`} className="font-semibold hover:text-primary">
                          {a.symbol}
                        </Link>
                        <span className="text-xs text-muted-foreground tabular-nums">
                          Target {formatPrice(a.targetPrice)} · Terpantau {formatPrice(a.triggeredPrice)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}

// ── Tab 4: Notification Preferences ──────────────────────────────────────────
function PreferencesTab() {
  const { preferences, updatePreferences } = useNotifications();
  const { user } = useAuth();

  const [priceAlert, setPriceAlert] = useState(preferences.enabledTypes.price_alert);
  const [verdictChange, setVerdictChange] = useState(preferences.enabledTypes.verdict_change);
  const [dailyDigest, setDailyDigest] = useState(preferences.enabledTypes.daily_digest);

  const [inApp, setInApp] = useState(preferences.channels.in_app);
  const [emailCh, setEmailCh] = useState(preferences.channels.email);
  const [waCh, setWaCh] = useState(preferences.channels.whatsapp);

  const [frequency, setFrequency] = useState<NotificationFrequency>(preferences.frequency);
  const [digestHour, setDigestHour] = useState(String(preferences.digestHourWib));
  const [profile, setProfile] = useState<ScreenerProfile>(preferences.screenerProfile);
  const [emailAddress, setEmailAddress] = useState(preferences.emailAddress ?? user?.email ?? "");
  const [whatsappNumber, setWhatsappNumber] = useState(preferences.whatsappNumber ?? "");
  const [maxDaily, setMaxDaily] = useState(String(preferences.maxDailyNotifications));
  const [cooldown, setCooldown] = useState(String(preferences.cooldownMinutes));
  const [saved, setSaved] = useState(false);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    updatePreferences({
      enabledTypes: {
        price_alert: priceAlert,
        verdict_change: verdictChange,
        daily_digest: dailyDigest,
      },
      channels: {
        in_app: inApp,
        email: emailCh,
        whatsapp: waCh,
      },
      frequency,
      digestHourWib: Number(digestHour),
      screenerProfile: profile,
      emailAddress: emailAddress.trim() || null,
      whatsappNumber: whatsappNumber.trim() || null,
      maxDailyNotifications: Number(maxDaily),
      cooldownMinutes: Number(cooldown),
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 4000);
  };

  return (
    <form onSubmit={submit} className="space-y-5">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Jenis Notifikasi</CardTitle>
          <CardDescription>Pilih informasi yang ingin kamu terima. Semua notifikasi bersifat informatif.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <ToggleRow
            icon={<TrendingUp className="size-4 text-up" />}
            title="Alarm harga"
            description="Mengingatkan ketika harga saham menyentuh level atas atau bawah yang kamu tetapkan."
            checked={priceAlert}
            onChange={setPriceAlert}
          />
          <ToggleRow
            icon={<Sparkles className="size-4 text-warn" />}
            title="Perubahan verdict & skor"
            description="Memberi tahu perubahan signifikan pada skor fundamental, valuasi, teknikal, atau risiko."
            checked={verdictChange}
            onChange={setVerdictChange}
          />
          <ToggleRow
            icon={<Newspaper className="size-4 text-primary" />}
            title="Ringkasan harian"
            description="Rekap kondisi IHSG, saham sesuai profil belajarmu, dan alarm yang terpicu hari ini."
            checked={dailyDigest}
            onChange={setDailyDigest}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Saluran & Frekuensi</CardTitle>
          <CardDescription>
            In-app notification selalu tersedia gratis. Email & WhatsApp aktif bila layanan pengiriman sudah dikonfigurasi.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-3">
            <ToggleRow
              icon={<Bell className="size-4 text-primary" />}
              title="In-App Notification Center"
              description="Tampil di ikon lonceng bagian atas aplikasi."
              checked={inApp}
              onChange={setInApp}
            />
            <ToggleRow
              icon={<Mail className="size-4 text-muted-foreground" />}
              title="Email Ringkasan"
              description="Kirim ringkasan harian ke email akun (otomatis fallback ke in-app bila email belum aktif)."
              checked={emailCh}
              onChange={setEmailCh}
            />
            {emailCh && (
              <div className="pl-7 space-y-1.5">
                <Label htmlFor="pref-email" className="text-xs">
                  Alamat email tujuan
                </Label>
                <Input
                  id="pref-email"
                  type="email"
                  value={emailAddress}
                  onChange={(e) => setEmailAddress(e.target.value)}
                  placeholder="nama@email.com"
                  className="max-w-sm"
                />
              </div>
            )}
            <ToggleRow
              icon={<MessageSquare className="size-4 text-muted-foreground" />}
              title="WhatsApp (Segera)"
              description="Catat nomor WhatsApp untuk integrasi ringkasan harian saat saluran resmi tersedia."
              checked={waCh}
              onChange={setWaCh}
            />
            {waCh && (
              <div className="pl-7 space-y-1.5">
                <Label htmlFor="pref-wa" className="text-xs">
                  Nomor WhatsApp
                </Label>
                <Input
                  id="pref-wa"
                  type="tel"
                  value={whatsappNumber}
                  onChange={(e) => setWhatsappNumber(e.target.value)}
                  placeholder="08xxxxxxxxxx"
                  className="max-w-sm"
                />
              </div>
            )}
          </div>

          <div className="grid gap-4 border-t pt-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="pref-freq">Frekuensi ringkasan & pantauan</Label>
              <Select
                id="pref-freq"
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as NotificationFrequency)}
              >
                <option value="realtime">Real-time (saat kondisi terpenuhi)</option>
                <option value="daily">Harian (1x sehari)</option>
                <option value="weekly">Mingguan (rekap 1x seminggu)</option>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pref-hour">Jam ringkasan harian (WIB)</Label>
              <Select id="pref-hour" value={digestHour} onChange={(e) => setDigestHour(e.target.value)}>
                <option value="9">09:00 WIB (Pembukaan sesi 1)</option>
                <option value="12">12:00 WIB (Jeda siang)</option>
                <option value="17">17:00 WIB (Setelah tutup bursa)</option>
                <option value="19">19:00 WIB (Evaluasi malam)</option>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pref-profile">Profil screener ringkasan</Label>
              <Select
                id="pref-profile"
                value={profile}
                onChange={(e) => setProfile(e.target.value as ScreenerProfile)}
              >
                {(Object.keys(SCREENER_PROFILE_LABELS) as ScreenerProfile[]).map((k) => (
                  <option key={k} value={k}>
                    {SCREENER_PROFILE_LABELS[k].label}
                  </option>
                ))}
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldAlert className="size-4 text-warn" /> Pembatasan Notifikasi (Anti-Spam)
          </CardTitle>
          <CardDescription>
            Mencegah notifikasi berlebihan agar kamu tetap tenang dan tidak terpancing keputusan impulsif.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="pref-max-daily">Maksimal notifikasi per hari</Label>
            <Input
              id="pref-max-daily"
              type="number"
              min={1}
              max={30}
              value={maxDaily}
              onChange={(e) => setMaxDaily(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">Disarankan 5–10 notifikasi per hari (maks. 30).</p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pref-cooldown">Jeda cooldown per saham (menit)</Label>
            <Input
              id="pref-cooldown"
              type="number"
              min={5}
              max={1440}
              value={cooldown}
              onChange={(e) => setCooldown(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Menahan notifikasi berulang untuk saham dan jenis yang sama (default 60 menit).
            </p>
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          {saved && (
            <p className="flex items-center gap-1.5 text-sm font-medium text-up">
              <Check className="size-4" /> Preferensi notifikasi tersimpan.
            </p>
          )}
        </div>
        <Button type="submit">Simpan Preferensi</Button>
      </div>
    </form>
  );
}

function ToggleRow({
  icon,
  title,
  description,
  checked,
  onChange,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-3 rounded-lg border p-3 hover:bg-accent/40">
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 shrink-0">{icon}</span>
        <div>
          <p className="text-sm font-medium">{title}</p>
          <p className="text-xs text-muted-foreground">{description}</p>
        </div>
      </div>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-1 size-4 accent-primary"
      />
    </label>
  );
}
