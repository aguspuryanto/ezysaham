"use client";
import { useEffect, useRef } from "react";
import { isMarketOpen } from "@/lib/market";
import { buildDailyDigestNotification, canSendNotification, wibDateKey, wibHour } from "@/lib/notifications/engine";
import type { DigestMarketSummary, DigestStockPick, ScreenerProfile, VerdictSnapshot } from "@/lib/notifications/types";
import { useNotifications } from "@/hooks/useNotifications";
import { useWatchlist } from "@/hooks/useWatchlist";

const WATCH_POLL_MS = 60_000;
const VERDICT_CHECK_KEY = "ezysaham.lastVerdictCheck.v1";
const VERDICT_CHECK_INTERVAL_MS = 30 * 60_000;

/**
 * Pengamat ringan di latar belakang saat aplikasi dibuka:
 * 1. Mengecek harga live (/api/stocks/quotes) untuk semua saham yang punya alarm aktif.
 * 2. Mengambil snapshot verdict berkala (maks. tiap 30 mnt, maks. 3 saham teratas di watchlist/alarm).
 * 3. Menyiapkan ringkasan harian in-app bila jam WIB >= digestHourWib dan belum dikirim hari ini.
 * Semua pengiriman tunduk pada rate limit & preferensi pengguna.
 */
export function NotificationWatcher() {
  const {
    ready,
    alerts,
    notifications,
    preferences,
    evaluatePrices,
    recordVerdictSnapshot,
    addNotification,
  } = useNotifications();
  const { items: watchlist, ready: wlReady } = useWatchlist();
  const busyRef = useRef(false);

  const activeSymbolsKey = [...new Set(alerts.filter((a) => a.status === "active").map((a) => a.symbol))]
    .sort()
    .join(",");

  // 1. Cek alarm harga aktif via /api/stocks/quotes
  useEffect(() => {
    if (!ready || !activeSymbolsKey) return;

    const checkPrices = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch(`/api/stocks/quotes?symbols=${encodeURIComponent(activeSymbolsKey)}`);
        if (!res.ok) return;
        const quotes = (await res.json()) as { symbol: string; price: number }[];
        if (!quotes.length) return;
        evaluatePrices(new Map(quotes.map((q) => [q.symbol, q.price])));
      } catch {
        // Diamkan saat offline/rate-limited; cek ulang di siklus berikutnya.
      }
    };

    void checkPrices();
    const id = window.setInterval(() => {
      if (isMarketOpen()) void checkPrices();
    }, WATCH_POLL_MS);

    const onVisible = () => {
      if (document.visibilityState === "visible") void checkPrices();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [ready, activeSymbolsKey, evaluatePrices]);

  // 2. Cek perubahan verdict berkala untuk saham watchlist / beralarm (maks. 3 simbol per 30 menit)
  useEffect(() => {
    if (!ready || !wlReady || !preferences.enabledTypes.verdict_change) return;
    const symbols = [
      ...new Set([
        ...alerts.filter((a) => a.status === "active").map((a) => a.symbol),
        ...watchlist.map((w) => w.symbol),
      ]),
    ].slice(0, 3);
    if (!symbols.length) return;

    try {
      const last = Number(localStorage.getItem(VERDICT_CHECK_KEY) || "0");
      if (Date.now() - last < VERDICT_CHECK_INTERVAL_MS) return;
      localStorage.setItem(VERDICT_CHECK_KEY, String(Date.now()));
    } catch {
      return;
    }

    let cancelled = false;
    void (async () => {
      for (const sym of symbols) {
        if (cancelled) return;
        try {
          const res = await fetch(`/api/stocks/${sym}/verdict-snapshot`);
          if (!res.ok) continue;
          const snap = (await res.json()) as VerdictSnapshot;
          if (!cancelled && snap?.symbol) recordVerdictSnapshot(snap);
        } catch {
          // Lewati simbol yang gagal tanpa mengganggu aplikasi.
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [ready, wlReady, preferences.enabledTypes.verdict_change, alerts, watchlist, recordVerdictSnapshot]);

  // 3. Ringkasan harian otomatis (in-app) saat jam WIB melewati preferensi user
  useEffect(() => {
    if (!ready || busyRef.current) return;
    const now = new Date();
    if (wibHour(now) < preferences.digestHourWib) return;

    const gate = canSendNotification({
      type: "daily_digest",
      notifications,
      prefs: preferences,
      now,
    });
    if (!gate.allowed) return;

    busyRef.current = true;
    void (async () => {
      try {
        const res = await fetch(`/api/notifications/digest?profile=${preferences.screenerProfile}`);
        if (!res.ok) return;
        const data = (await res.json()) as {
          marketSummary: DigestMarketSummary;
          profile: ScreenerProfile;
          picks: DigestStockPick[];
        };
        const today = wibDateKey(now);
        const triggeredToday = alerts.filter(
          (a) => a.status === "triggered" && a.triggeredAt && wibDateKey(new Date(a.triggeredAt)) === today,
        );
        const item = buildDailyDigestNotification({
          marketSummary: data.marketSummary,
          screenerProfile: data.profile,
          picks: data.picks,
          triggeredAlerts: triggeredToday,
          now,
        });
        addNotification(item);
      } catch {
        // Diamkan bila gagal mengambil data pasar.
      } finally {
        busyRef.current = false;
      }
    })();
  }, [ready, notifications, preferences, alerts, addNotification]);

  return null;
}
