"use client";
import { useEffect, useRef } from "react";
import type { VerdictSnapshot } from "@/lib/notifications/types";
import { useNotifications } from "@/hooks/useNotifications";

/**
 * Menyimpan snapshot verdict saat halaman detail saham dibuka.
 * Jika ada perubahan signifikan dari snapshot sebelumnya (mis. skor valuasi turun karena harga naik),
 * notifikasi perubahan verdict otomatis dibuat dengan rate limiting.
 */
export function VerdictSnapshotRecorder({ snapshot }: { snapshot: VerdictSnapshot }) {
  const { ready, recordVerdictSnapshot } = useNotifications();
  const recordedKey = useRef<string | null>(null);

  useEffect(() => {
    if (!ready) return;
    const key = `${snapshot.symbol}:${snapshot.price}:${snapshot.overallLabel}:${snapshot.valuationMargin}`;
    if (recordedKey.current === key) return;
    recordedKey.current = key;
    recordVerdictSnapshot(snapshot);
  }, [ready, snapshot, recordVerdictSnapshot]);

  return null;
}
