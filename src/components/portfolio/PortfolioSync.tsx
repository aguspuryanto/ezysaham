"use client";
import { useEffect } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { attachPortfolioUser } from "@/hooks/usePortfolio";
import { attachWatchlistUser } from "@/hooks/useWatchlist";
import { attachNotificationsUser } from "@/hooks/useNotifications";

/** Menghubungkan status login ke store portofolio, watchlist, dan notifikasi (localStorage ↔ Supabase). */
export function PortfolioSync() {
  const { user, loading, configured } = useAuth();
  const uid = user?.id ?? null;
  useEffect(() => {
    if (!configured || loading) return;
    attachPortfolioUser(uid);
    attachWatchlistUser(uid);
    attachNotificationsUser(uid);
  }, [uid, loading, configured]);
  return null;
}
