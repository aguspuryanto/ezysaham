"use client";
import { useSyncExternalStore } from "react";
import { getSupabaseBrowser } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import {
  buildPriceAlertNotification,
  buildVerdictChangeNotification,
  canSendNotification,
  detectVerdictChanges,
  isAlertTriggered,
  newId,
  normalizePreferences,
} from "@/lib/notifications/engine";
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  NOTIFICATION_DISCLAIMER,
  type AlertDirection,
  type NotificationItem,
  type NotificationPreferences,
  type PriceAlert,
  type VerdictSnapshot,
} from "@/lib/notifications/types";

const ALERTS_KEY = "ezysaham.alerts.v1";
const NOTIFS_KEY = "ezysaham.notifications.v1";
const PREFS_KEY = "ezysaham.notificationPrefs.v1";
const SNAPSHOTS_KEY = "ezysaham.verdictSnapshots.v1";

const ALERTS_TABLE = "price_alerts";
const NOTIFS_TABLE = "notifications";
const PREFS_TABLE = "notification_preferences";
const SNAPSHOTS_TABLE = "verdict_snapshots";

const MAX_NOTIFICATIONS_STORED = 100;

export interface NotificationsState {
  mode: "local" | "remote";
  userId: string | null;
  alerts: PriceAlert[];
  notifications: NotificationItem[];
  preferences: NotificationPreferences;
  snapshots: Record<string, VerdictSnapshot>;
  ready: boolean;
  syncing: boolean;
  error: string | null;
}

const SERVER_STATE: NotificationsState = {
  mode: "local",
  userId: null,
  alerts: [],
  notifications: [],
  preferences: DEFAULT_NOTIFICATION_PREFERENCES,
  snapshots: {},
  ready: false,
  syncing: false,
  error: null,
};

// ---------- localStorage helpers ----------
function readJson<T>(key: string, fallback: T): T {
  try {
    if (typeof localStorage === "undefined") return fallback;
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage penuh / diblokir */
  }
}

function readLocalAll() {
  const rawAlerts = readJson<PriceAlert[]>(ALERTS_KEY, []);
  const alerts = Array.isArray(rawAlerts)
    ? rawAlerts.filter((a) => a && typeof a.id === "string" && typeof a.symbol === "string" && a.targetPrice > 0)
    : [];

  const rawNotifs = readJson<NotificationItem[]>(NOTIFS_KEY, []);
  const notifications = Array.isArray(rawNotifs)
    ? rawNotifs
        .filter((n) => n && typeof n.id === "string" && typeof n.title === "string")
        .map((n) => ({ ...n, disclaimer: n.disclaimer || NOTIFICATION_DISCLAIMER }))
        .slice(0, MAX_NOTIFICATIONS_STORED)
    : [];

  const prefs = normalizePreferences(readJson<Partial<NotificationPreferences> | null>(PREFS_KEY, null));
  const rawSnaps = readJson<Record<string, VerdictSnapshot>>(SNAPSHOTS_KEY, {});
  const snapshots = rawSnaps && typeof rawSnaps === "object" ? rawSnaps : {};

  return { alerts, notifications, preferences: prefs, snapshots };
}

// ---------- store ----------
let state: NotificationsState | null = null;
const listeners = new Set<() => void>();
let loadSeq = 0;
let remoteUnavailable = false;

function getState(): NotificationsState {
  if (!state) {
    if (!isSupabaseConfigured) {
      const local = readLocalAll();
      state = { ...SERVER_STATE, ...local, ready: true };
    } else {
      state = { ...SERVER_STATE };
    }
  }
  return state;
}

function setState(patch: Partial<NotificationsState>) {
  state = { ...getState(), ...patch };
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (
      (e.key === ALERTS_KEY || e.key === NOTIFS_KEY || e.key === PREFS_KEY || e.key === SNAPSHOTS_KEY) &&
      getState().mode === "local"
    ) {
      setState(readLocalAll());
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

// ---------- Supabase row mappers ----------
interface AlertRow {
  id: string;
  symbol: string;
  stock_name: string | null;
  target_price: number | string;
  direction: AlertDirection;
  baseline_price: number | string;
  note: string | null;
  status: "active" | "triggered" | "cancelled";
  triggered_at: string | null;
  triggered_price: number | string | null;
  created_at: string;
}

interface NotifRow {
  id: string;
  type: "price_alert" | "verdict_change" | "daily_digest";
  symbol: string | null;
  title: string;
  message: string;
  reason: string | null;
  disclaimer: string;
  read: boolean;
  meta: NotificationItem["meta"] | null;
  created_at: string;
}

interface PrefRow {
  enabled_types: NotificationPreferences["enabledTypes"];
  channels: NotificationPreferences["channels"];
  frequency: NotificationPreferences["frequency"];
  digest_hour_wib: number;
  screener_profile: NotificationPreferences["screenerProfile"];
  email_address: string | null;
  whatsapp_number: string | null;
  max_daily_notifications: number;
  cooldown_minutes: number;
  updated_at: string;
}

interface SnapRow {
  symbol: string;
  price: number | string;
  week_return: number | string | null;
  fundamental_score: number | null;
  quality_score: number | null;
  valuation_margin: number | string | null;
  technical_status: string;
  rsi: number | string | null;
  risk_level: string;
  overall_label: string;
  captured_at: string;
}

function toAlertRow(uid: string, a: PriceAlert) {
  return {
    id: a.id,
    user_id: uid,
    symbol: a.symbol,
    stock_name: a.stockName ?? null,
    target_price: a.targetPrice,
    direction: a.direction,
    baseline_price: a.baselinePrice,
    note: a.note ?? null,
    status: a.status,
    triggered_at: a.triggeredAt ?? null,
    triggered_price: a.triggeredPrice ?? null,
    created_at: a.createdAt,
  };
}

function toNotifRow(uid: string, n: NotificationItem) {
  return {
    id: n.id,
    user_id: uid,
    type: n.type,
    symbol: n.symbol ?? null,
    title: n.title,
    message: n.message,
    reason: n.reason ?? null,
    disclaimer: n.disclaimer || NOTIFICATION_DISCLAIMER,
    read: n.read,
    meta: n.meta ?? {},
    created_at: n.createdAt,
  };
}

function toSnapRow(uid: string, s: VerdictSnapshot) {
  return {
    user_id: uid,
    symbol: s.symbol,
    price: s.price,
    week_return: s.weekReturn,
    fundamental_score: s.fundamentalScore,
    quality_score: s.qualityScore,
    valuation_margin: s.valuationMargin,
    technical_status: s.technicalStatus,
    rsi: s.rsi,
    risk_level: s.riskLevel,
    overall_label: s.overallLabel,
    captured_at: s.capturedAt,
  };
}

function isMissingRelation(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  return err.code === "PGRST205" || err.code === "42P01" || /does not exist|could not find the table/i.test(err.message ?? "");
}

async function loadRemote(uid: string) {
  const supabase = getSupabaseBrowser();
  if (!supabase) return;
  const seq = ++loadSeq;
  setState({ syncing: true, error: null });

  const [alertsRes, notifsRes, prefsRes, snapsRes] = await Promise.all([
    supabase.from(ALERTS_TABLE).select("*").order("created_at", { ascending: false }),
    supabase.from(NOTIFS_TABLE).select("*").order("created_at", { ascending: false }).limit(MAX_NOTIFICATIONS_STORED),
    supabase.from(PREFS_TABLE).select("*").eq("user_id", uid).maybeSingle(),
    supabase.from(SNAPSHOTS_TABLE).select("*"),
  ]);

  if (seq !== loadSeq || getState().userId !== uid) return;

  const firstErr = alertsRes.error || notifsRes.error || prefsRes.error || snapsRes.error;
  if (firstErr) {
    if (isMissingRelation(firstErr)) {
      // Migrasi 0006 belum dijalankan — fallback aman ke penyimpanan lokal browser.
      remoteUnavailable = true;
      const local = readLocalAll();
      setState({ ...local, mode: "local", ready: true, syncing: false, error: null });
      return;
    }
    setState({ syncing: false, ready: true, error: `Gagal memuat notifikasi: ${firstErr.message}` });
    return;
  }

  remoteUnavailable = false;
  const alerts: PriceAlert[] = ((alertsRes.data ?? []) as AlertRow[]).map((r) => ({
    id: r.id,
    symbol: r.symbol,
    stockName: r.stock_name,
    targetPrice: Number(r.target_price),
    direction: r.direction,
    baselinePrice: Number(r.baseline_price),
    note: r.note,
    status: r.status,
    createdAt: r.created_at,
    triggeredAt: r.triggered_at,
    triggeredPrice: r.triggered_price == null ? null : Number(r.triggered_price),
  }));

  const notifications: NotificationItem[] = ((notifsRes.data ?? []) as NotifRow[]).map((r) => ({
    id: r.id,
    type: r.type,
    symbol: r.symbol,
    title: r.title,
    message: r.message,
    reason: r.reason,
    disclaimer: r.disclaimer || NOTIFICATION_DISCLAIMER,
    read: Boolean(r.read),
    createdAt: r.created_at,
    meta: r.meta ?? undefined,
  }));

  const prefRow = prefsRes.data as PrefRow | null;
  const preferences = prefRow
    ? normalizePreferences({
        enabledTypes: prefRow.enabled_types,
        channels: prefRow.channels,
        frequency: prefRow.frequency,
        digestHourWib: prefRow.digest_hour_wib,
        screenerProfile: prefRow.screener_profile,
        emailAddress: prefRow.email_address,
        whatsappNumber: prefRow.whatsapp_number,
        maxDailyNotifications: prefRow.max_daily_notifications,
        cooldownMinutes: prefRow.cooldown_minutes,
        updatedAt: prefRow.updated_at,
      })
    : DEFAULT_NOTIFICATION_PREFERENCES;

  const snapshots: Record<string, VerdictSnapshot> = {};
  for (const r of (snapsRes.data ?? []) as SnapRow[]) {
    snapshots[r.symbol] = {
      symbol: r.symbol,
      price: Number(r.price),
      weekReturn: r.week_return == null ? null : Number(r.week_return),
      fundamentalScore: r.fundamental_score,
      qualityScore: r.quality_score,
      valuationMargin: r.valuation_margin == null ? null : Number(r.valuation_margin),
      technicalStatus: r.technical_status,
      rsi: r.rsi == null ? null : Number(r.rsi),
      riskLevel: r.risk_level,
      overallLabel: r.overall_label,
      capturedAt: r.captured_at,
    };
  }

  setState({ alerts, notifications, preferences, snapshots, ready: true, syncing: false, error: null });
}

/** Dipanggil saat status auth berubah (PortfolioSync). */
export function attachNotificationsUser(userId: string | null) {
  const cur = getState();
  if (!userId || remoteUnavailable) {
    if (cur.mode === "local" && cur.ready) return;
    loadSeq++;
    const local = readLocalAll();
    setState({ ...local, mode: "local", userId: null, ready: true, syncing: false, error: null });
    return;
  }
  if (cur.mode === "remote" && cur.userId === userId) return;
  setState({ mode: "remote", userId, ready: false, error: null });
  void loadRemote(userId);
}

async function runRemote(op: (uid: string) => PromiseLike<{ error: { message: string; code?: string } | null }>) {
  const { mode, userId } = getState();
  if (mode !== "remote" || !userId || remoteUnavailable) return;
  const { error } = await op(userId);
  if (error) {
    if (isMissingRelation(error)) {
      remoteUnavailable = true;
      return;
    }
    setState({ error: `Gagal menyinkronkan notifikasi: ${error.message}` });
  }
}

function persistLocal() {
  const s = getState();
  writeJson(ALERTS_KEY, s.alerts);
  writeJson(NOTIFS_KEY, s.notifications);
  writeJson(PREFS_KEY, s.preferences);
  writeJson(SNAPSHOTS_KEY, s.snapshots);
}

// ---------- Actions ----------
const actions = {
  createAlert(input: {
    symbol: string;
    stockName?: string | null;
    targetPrice: number;
    direction: AlertDirection;
    baselinePrice: number;
    note?: string | null;
  }): PriceAlert {
    const s = getState();
    const alert: PriceAlert = {
      id: newId("al"),
      symbol: input.symbol.toUpperCase(),
      stockName: input.stockName ?? null,
      targetPrice: Math.round(input.targetPrice * 100) / 100,
      direction: input.direction,
      baselinePrice: input.baselinePrice,
      note: input.note?.trim() || null,
      status: "active",
      createdAt: new Date().toISOString(),
    };
    const nextAlerts = [alert, ...s.alerts];
    setState({ alerts: nextAlerts });
    if (s.mode === "local") writeJson(ALERTS_KEY, nextAlerts);
    else void runRemote((uid) => getSupabaseBrowser()!.from(ALERTS_TABLE).insert(toAlertRow(uid, alert)));
    return alert;
  },

  deleteAlert(id: string) {
    const s = getState();
    const nextAlerts = s.alerts.filter((a) => a.id !== id);
    setState({ alerts: nextAlerts });
    if (s.mode === "local") writeJson(ALERTS_KEY, nextAlerts);
    else void runRemote((uid) => getSupabaseBrowser()!.from(ALERTS_TABLE).delete().eq("user_id", uid).eq("id", id));
  },

  reactivateAlert(id: string) {
    const s = getState();
    const nextAlerts = s.alerts.map((a) =>
      a.id === id ? { ...a, status: "active" as const, triggeredAt: null, triggeredPrice: null } : a,
    );
    setState({ alerts: nextAlerts });
    if (s.mode === "local") writeJson(ALERTS_KEY, nextAlerts);
    else {
      void runRemote((uid) =>
        getSupabaseBrowser()!
          .from(ALERTS_TABLE)
          .update({ status: "active", triggered_at: null, triggered_price: null })
          .eq("user_id", uid)
          .eq("id", id),
      );
    }
  },

  addNotification(item: NotificationItem, bypassRateLimit = false): { added: boolean; reason?: string } {
    const s = getState();
    if (!bypassRateLimit) {
      const gate = canSendNotification({
        type: item.type,
        symbol: item.symbol,
        notifications: s.notifications,
        prefs: s.preferences,
      });
      if (!gate.allowed) return { added: false, reason: gate.reason };
    }
    const normalized: NotificationItem = {
      ...item,
      disclaimer: item.disclaimer || NOTIFICATION_DISCLAIMER,
    };
    const nextNotifs = [normalized, ...s.notifications].slice(0, MAX_NOTIFICATIONS_STORED);
    setState({ notifications: nextNotifs });
    if (s.mode === "local") writeJson(NOTIFS_KEY, nextNotifs);
    else void runRemote((uid) => getSupabaseBrowser()!.from(NOTIFS_TABLE).insert(toNotifRow(uid, normalized)));
    return { added: true };
  },

  markRead(id: string) {
    const s = getState();
    const nextNotifs = s.notifications.map((n) => (n.id === id ? { ...n, read: true } : n));
    setState({ notifications: nextNotifs });
    if (s.mode === "local") writeJson(NOTIFS_KEY, nextNotifs);
    else {
      void runRemote((uid) =>
        getSupabaseBrowser()!.from(NOTIFS_TABLE).update({ read: true }).eq("user_id", uid).eq("id", id),
      );
    }
  },

  markAllRead() {
    const s = getState();
    const nextNotifs = s.notifications.map((n) => (n.read ? n : { ...n, read: true }));
    setState({ notifications: nextNotifs });
    if (s.mode === "local") writeJson(NOTIFS_KEY, nextNotifs);
    else {
      void runRemote((uid) =>
        getSupabaseBrowser()!.from(NOTIFS_TABLE).update({ read: true }).eq("user_id", uid).eq("read", false),
      );
    }
  },

  deleteNotification(id: string) {
    const s = getState();
    const nextNotifs = s.notifications.filter((n) => n.id !== id);
    setState({ notifications: nextNotifs });
    if (s.mode === "local") writeJson(NOTIFS_KEY, nextNotifs);
    else void runRemote((uid) => getSupabaseBrowser()!.from(NOTIFS_TABLE).delete().eq("user_id", uid).eq("id", id));
  },

  clearNotifications() {
    const s = getState();
    setState({ notifications: [] });
    if (s.mode === "local") writeJson(NOTIFS_KEY, []);
    else void runRemote((uid) => getSupabaseBrowser()!.from(NOTIFS_TABLE).delete().eq("user_id", uid));
  },

  updatePreferences(patch: Partial<NotificationPreferences>) {
    const s = getState();
    const merged = normalizePreferences({
      ...s.preferences,
      ...patch,
      enabledTypes: { ...s.preferences.enabledTypes, ...patch.enabledTypes },
      channels: { ...s.preferences.channels, ...patch.channels },
      updatedAt: new Date().toISOString(),
    });
    setState({ preferences: merged });
    if (s.mode === "local") {
      writeJson(PREFS_KEY, merged);
    } else {
      void runRemote((uid) =>
        getSupabaseBrowser()!.from(PREFS_TABLE).upsert(
          {
            user_id: uid,
            enabled_types: merged.enabledTypes,
            channels: merged.channels,
            frequency: merged.frequency,
            digest_hour_wib: merged.digestHourWib,
            screener_profile: merged.screenerProfile,
            email_address: merged.emailAddress,
            whatsapp_number: merged.whatsappNumber,
            max_daily_notifications: merged.maxDailyNotifications,
            cooldown_minutes: merged.cooldownMinutes,
          },
          { onConflict: "user_id" },
        ),
      );
    }
    return merged;
  },

  /**
   * Evaluasi daftar harga terkini terhadap semua alarm aktif.
   * Mengembalikan jumlah alarm yang baru terpicu.
   */
  evaluatePrices(priceMap: Map<string, number>): number {
    const s = getState();
    if (!s.ready) return 0;
    const now = new Date();
    let triggeredCount = 0;
    let nextAlerts = s.alerts;
    let nextNotifs = s.notifications;
    const changedAlerts: PriceAlert[] = [];
    const createdNotifs: NotificationItem[] = [];

    for (const alert of s.alerts) {
      if (alert.status !== "active") continue;
      const currentPrice = priceMap.get(alert.symbol);
      if (currentPrice == null || !isAlertTriggered(alert, currentPrice)) continue;

      const gate = canSendNotification({
        type: "price_alert",
        symbol: alert.symbol,
        notifications: nextNotifs,
        prefs: s.preferences,
        now,
      });

      const updated: PriceAlert = {
        ...alert,
        status: "triggered",
        triggeredAt: now.toISOString(),
        triggeredPrice: currentPrice,
      };
      changedAlerts.push(updated);
      nextAlerts = nextAlerts.map((a) => (a.id === alert.id ? updated : a));
      triggeredCount++;

      if (gate.allowed) {
        const ntf = buildPriceAlertNotification(alert, currentPrice, now);
        createdNotifs.push(ntf);
        nextNotifs = [ntf, ...nextNotifs].slice(0, MAX_NOTIFICATIONS_STORED);
      }
    }

    if (!changedAlerts.length && !createdNotifs.length) return 0;

    setState({ alerts: nextAlerts, notifications: nextNotifs });
    if (s.mode === "local") {
      persistLocal();
    } else {
      for (const a of changedAlerts) {
        void runRemote((uid) =>
          getSupabaseBrowser()!
            .from(ALERTS_TABLE)
            .update({ status: "triggered", triggered_at: a.triggeredAt, triggered_price: a.triggeredPrice })
            .eq("user_id", uid)
            .eq("id", a.id),
        );
      }
      if (createdNotifs.length) {
        void runRemote((uid) =>
          getSupabaseBrowser()!.from(NOTIFS_TABLE).insert(createdNotifs.map((n) => toNotifRow(uid, n))),
        );
      }
    }
    return triggeredCount;
  },

  /**
   * Catat snapshot verdict terbaru untuk satu saham; bila berbeda signifikan dari snapshot
   * sebelumnya dan lolos rate limit, buat notifikasi perubahan verdict berbahasa awam.
   */
  recordVerdictSnapshot(snapshot: VerdictSnapshot) {
    const s = getState();
    if (!s.ready) return;
    const prev = s.snapshots[snapshot.symbol];
    const nextSnapshots = { ...s.snapshots, [snapshot.symbol]: snapshot };
    let nextNotifs = s.notifications;
    let newNotif: NotificationItem | null = null;

    if (prev) {
      const changes = detectVerdictChanges(prev, snapshot);
      if (changes.length > 0) {
        const gate = canSendNotification({
          type: "verdict_change",
          symbol: snapshot.symbol,
          notifications: s.notifications,
          prefs: s.preferences,
        });
        if (gate.allowed) {
          newNotif = buildVerdictChangeNotification(snapshot.symbol, changes);
          nextNotifs = [newNotif, ...s.notifications].slice(0, MAX_NOTIFICATIONS_STORED);
        }
      }
    }

    setState({ snapshots: nextSnapshots, notifications: nextNotifs });
    if (s.mode === "local") {
      writeJson(SNAPSHOTS_KEY, nextSnapshots);
      if (newNotif) writeJson(NOTIFS_KEY, nextNotifs);
    } else {
      void runRemote((uid) =>
        getSupabaseBrowser()!.from(SNAPSHOTS_TABLE).upsert(toSnapRow(uid, snapshot), { onConflict: "user_id,symbol" }),
      );
      if (newNotif) {
        const created = newNotif;
        void runRemote((uid) => getSupabaseBrowser()!.from(NOTIFS_TABLE).insert(toNotifRow(uid, created)));
      }
    }
  },

  retry() {
    const { userId } = getState();
    if (userId) void loadRemote(userId);
  },
};

export function useNotifications() {
  const s = useSyncExternalStore(subscribe, getState, () => SERVER_STATE);
  const unreadCount = s.notifications.reduce((acc, n) => acc + (n.read ? 0 : 1), 0);
  const activeAlertsCount = s.alerts.reduce((acc, a) => acc + (a.status === "active" ? 1 : 0), 0);
  return { ...s, unreadCount, activeAlertsCount, ...actions };
}
