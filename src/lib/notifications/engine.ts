import { formatNumber, formatPercent, formatPrice } from "@/lib/format";
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  NOTIFICATION_DISCLAIMER,
  SCREENER_PROFILE_LABELS,
  type DigestMarketSummary,
  type DigestStockPick,
  type NotificationItem,
  type NotificationPreferences,
  type NotificationType,
  type PriceAlert,
  type ScreenerProfile,
  type VerdictChangeEvent,
  type VerdictSnapshot,
} from "./types";

/** Tanggal WIB (YYYY-MM-DD) untuk pengelompokan rate limit & ringkasan harian. */
export function wibDateKey(date = new Date()): string {
  const wib = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  return wib.toISOString().slice(0, 10);
}

/** Jam WIB (0–23). */
export function wibHour(date = new Date()): number {
  const wib = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  return wib.getUTCHours();
}

/** Key minggu ISO sederhana dalam WIB (YYYY-Wnn) untuk mode frekuensi mingguan. */
export function wibWeekKey(date = new Date()): string {
  const wib = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  const target = new Date(Date.UTC(wib.getUTCFullYear(), wib.getUTCMonth(), wib.getUTCDate()));
  const dayNum = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((target.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${target.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

export function newId(prefix = "ntf"): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/** Normalisasi preferensi agar aman dari data lama atau input sebagian. */
export function normalizePreferences(raw?: Partial<NotificationPreferences> | null): NotificationPreferences {
  const base = DEFAULT_NOTIFICATION_PREFERENCES;
  if (!raw) return { ...base };
  const maxDaily = Number(raw.maxDailyNotifications);
  const cooldown = Number(raw.cooldownMinutes);
  const digestHour = Number(raw.digestHourWib);

  return {
    enabledTypes: {
      price_alert: raw.enabledTypes?.price_alert ?? base.enabledTypes.price_alert,
      verdict_change: raw.enabledTypes?.verdict_change ?? base.enabledTypes.verdict_change,
      daily_digest: raw.enabledTypes?.daily_digest ?? base.enabledTypes.daily_digest,
    },
    channels: {
      in_app: raw.channels?.in_app ?? base.channels.in_app,
      email: raw.channels?.email ?? base.channels.email,
      whatsapp: raw.channels?.whatsapp ?? base.channels.whatsapp,
    },
    frequency:
      raw.frequency === "realtime" || raw.frequency === "daily" || raw.frequency === "weekly"
        ? raw.frequency
        : base.frequency,
    digestHourWib: Number.isInteger(digestHour) && digestHour >= 0 && digestHour <= 23 ? digestHour : base.digestHourWib,
    screenerProfile:
      raw.screenerProfile === "fundamental" ||
      raw.screenerProfile === "accumulation" ||
      raw.screenerProfile === "momentum" ||
      raw.screenerProfile === "dividend"
        ? raw.screenerProfile
        : base.screenerProfile,
    emailAddress: raw.emailAddress?.trim() || null,
    whatsappNumber: raw.whatsappNumber?.trim() || null,
    maxDailyNotifications:
      Number.isFinite(maxDaily) && maxDaily >= 1 && maxDaily <= 30 ? Math.round(maxDaily) : base.maxDailyNotifications,
    cooldownMinutes:
      Number.isFinite(cooldown) && cooldown >= 5 && cooldown <= 1440 ? Math.round(cooldown) : base.cooldownMinutes,
    updatedAt: raw.updatedAt || base.updatedAt,
  };
}

/**
 * Cek rate limit & preferensi sebelum membuat notifikasi baru agar investor pemula
 * tidak kebanjiran pesan atau panik karena fluktuasi harga sesaat.
 */
export function canSendNotification(params: {
  type: NotificationType;
  symbol?: string | null;
  notifications: NotificationItem[];
  prefs: NotificationPreferences;
  now?: Date;
}): { allowed: boolean; reason?: string } {
  const { type, symbol, notifications, prefs, now = new Date() } = params;

  if (!prefs.enabledTypes[type]) {
    return { allowed: false, reason: "Jenis notifikasi ini sedang dimatikan di pengaturan." };
  }
  if (!prefs.channels.in_app && !prefs.channels.email && !prefs.channels.whatsapp) {
    return { allowed: false, reason: "Semua saluran notifikasi sedang dimatikan." };
  }

  const today = wibDateKey(now);
  const todayCount = notifications.filter((n) => wibDateKey(new Date(n.createdAt)) === today).length;
  if (todayCount >= prefs.maxDailyNotifications) {
    return {
      allowed: false,
      reason: `Batas harian (${prefs.maxDailyNotifications} notifikasi/hari) sudah tercapai untuk mencegah notifikasi berlebihan.`,
    };
  }

  if (type === "daily_digest") {
    const alreadyToday = notifications.some(
      (n) => n.type === "daily_digest" && wibDateKey(new Date(n.createdAt)) === today,
    );
    if (alreadyToday) {
      return { allowed: false, reason: "Ringkasan harian hari ini sudah dikirim." };
    }
    if (prefs.frequency === "weekly") {
      const week = wibWeekKey(now);
      const alreadyWeek = notifications.some(
        (n) => n.type === "daily_digest" && wibWeekKey(new Date(n.createdAt)) === week,
      );
      if (alreadyWeek) {
        return { allowed: false, reason: "Frekuensi mingguan aktif; ringkasan minggu ini sudah diterima." };
      }
    }
    return { allowed: true };
  }

  const sym = symbol?.toUpperCase() ?? null;
  const cooldownMs = prefs.cooldownMinutes * 60_000;
  const recentSame = notifications.find((n) => {
    if (n.type !== type) return false;
    if ((n.symbol?.toUpperCase() ?? null) !== sym) return false;
    return now.getTime() - new Date(n.createdAt).getTime() < cooldownMs;
  });
  if (recentSame) {
    return {
      allowed: false,
      reason: `Masih dalam jeda cooldown ${prefs.cooldownMinutes} menit untuk ${sym ?? "notifikasi ini"}.`,
    };
  }

  return { allowed: true };
}

/** Evaluasi apakah kondisi alarm harga terpenuhi. */
export function isAlertTriggered(alert: PriceAlert, currentPrice: number): boolean {
  if (alert.status !== "active") return false;
  if (!Number.isFinite(currentPrice) || currentPrice <= 0) return false;
  if (!Number.isFinite(alert.targetPrice) || alert.targetPrice <= 0) return false;

  if (alert.direction === "above") return currentPrice >= alert.targetPrice;
  return currentPrice <= alert.targetPrice;
}

/** Bangun notifikasi alarm harga dengan bahasa netral (bukan ajakan transaksi). */
export function buildPriceAlertNotification(
  alert: PriceAlert,
  currentPrice: number,
  now = new Date(),
): NotificationItem {
  const dirText = alert.direction === "above" ? "naik menyentuh / melewati" : "turun menyentuh / di bawah";
  const pctFromBase =
    alert.baselinePrice > 0 ? ((currentPrice - alert.baselinePrice) / alert.baselinePrice) * 100 : null;
  const baseNote =
    pctFromBase != null
      ? ` Perubahan dari harga saat alarm dibuat (${formatPrice(alert.baselinePrice)}): ${formatPercent(pctFromBase, 1)}.`
      : "";

  return {
    id: newId("ntf"),
    type: "price_alert",
    symbol: alert.symbol,
    title: `Alarm Harga ${alert.symbol}: ${formatPrice(currentPrice)}`,
    message: `Harga ${alert.symbol}${alert.stockName ? ` (${alert.stockName})` : ""} ${dirText} target pantauan ${formatPrice(alert.targetPrice)} (harga terpantau ${formatPrice(currentPrice)}).${baseNote}`,
    reason: alert.note
      ? `Catatan pribadimu: "${alert.note}". Periksa kembali kondisi fundamental & risiko sebelum bertindak.`
      : "Ini pengingat level harga pantauanmu, bukan sinyal beli atau jual otomatis.",
    disclaimer: NOTIFICATION_DISCLAIMER,
    read: false,
    createdAt: now.toISOString(),
    meta: {
      alertId: alert.id,
      direction: alert.direction,
      targetPrice: alert.targetPrice,
      triggeredPrice: currentPrice,
    },
  };
}

const SCORE_DELTA_THRESHOLD = 10;
const VALUATION_DELTA_THRESHOLD = 10;
const PRICE_MOVE_FOR_REASON = 5;
const LEGACY_VERDICT_LABELS = ["Kondisi Positif", "Perlu Konfirmasi", "Waspada Risiko"];

/**
 * Deteksi perubahan signifikan pada verdict dan 4 pilar skor (fundamental, teknikal, valuasi, risiko),
 * lalu jelaskan dalam bahasa awam yang mudah dipahami pemula.
 */
export function detectVerdictChanges(prev: VerdictSnapshot, next: VerdictSnapshot): VerdictChangeEvent[] {
  if (prev.symbol !== next.symbol) return [];
  const events: VerdictChangeEvent[] = [];

  const priceDeltaPct = prev.price > 0 ? ((next.price - prev.price) / prev.price) * 100 : 0;

  // Label verdict lama (sebelum Stock Analysis Engine) → abaikan perpindahan pertama ke label baru agar tidak memicu notifikasi palsu.
  const migrated = LEGACY_VERDICT_LABELS.includes(prev.overallLabel) && !LEGACY_VERDICT_LABELS.includes(next.overallLabel);
  if (prev.overallLabel !== next.overallLabel && !migrated) {
    events.push({
      category: "verdict",
      headline: `Status verdict berubah dari "${prev.overallLabel}" ke "${next.overallLabel}"`,
      detail: `Kesimpulan otomatis ${next.symbol} bergeser berdasarkan kombinasi data fundamental, valuasi, teknikal, dan risiko terbaru.`,
    });
  }

  if (prev.valuationMargin != null && next.valuationMargin != null) {
    const valDiff = next.valuationMargin - prev.valuationMargin;
    if (Math.abs(valDiff) >= VALUATION_DELTA_THRESHOLD) {
      if (valDiff <= -VALUATION_DELTA_THRESHOLD) {
        const moveText =
          next.weekReturn != null && next.weekReturn >= PRICE_MOVE_FOR_REASON
            ? `karena harga naik ${formatNumber(next.weekReturn, 0)}% dalam sepekan`
            : priceDeltaPct >= PRICE_MOVE_FOR_REASON
              ? `karena harga naik ${formatNumber(priceDeltaPct, 0)}% sejak pantauan terakhir`
              : "karena harga semakin mendekati atau melampaui estimasi nilai wajarnya";
        events.push({
          category: "valuation",
          headline: `Skor valuasi ${next.symbol} turun`,
          detail: `Skor valuasi turun ${moveText} (margin diskon berubah dari ${formatPercent(prev.valuationMargin, 1)} menjadi ${formatPercent(next.valuationMargin, 1)}).`,
        });
      } else {
        const moveText =
          next.weekReturn != null && next.weekReturn <= -PRICE_MOVE_FOR_REASON
            ? `karena harga terkoreksi ${formatNumber(Math.abs(next.weekReturn), 0)}% dalam sepekan`
            : priceDeltaPct <= -PRICE_MOVE_FOR_REASON
              ? `karena harga turun ${formatNumber(Math.abs(priceDeltaPct), 0)}% sejak pantauan terakhir`
              : "karena jarak harga terhadap estimasi nilai wajar semakin lebar";
        events.push({
          category: "valuation",
          headline: `Skor valuasi ${next.symbol} membaik`,
          detail: `Skor valuasi naik ${moveText} (margin diskon berubah dari ${formatPercent(prev.valuationMargin, 1)} menjadi ${formatPercent(next.valuationMargin, 1)}).`,
        });
      }
    }
  }

  if (prev.fundamentalScore != null && next.fundamentalScore != null) {
    const fundDiff = next.fundamentalScore - prev.fundamentalScore;
    if (Math.abs(fundDiff) >= SCORE_DELTA_THRESHOLD) {
      events.push({
        category: "fundamental",
        headline:
          fundDiff > 0
            ? `Skor fundamental ${next.symbol} naik (+${fundDiff} poin)`
            : `Skor fundamental ${next.symbol} turun (${fundDiff} poin)`,
        detail: `Skor fundamental berubah dari ${prev.fundamentalScore} menjadi ${next.fundamentalScore} akibat pembaruan rasio profitabilitas atau valuasi.`,
      });
    }
  } else if (prev.qualityScore != null && next.qualityScore != null) {
    const qDiff = next.qualityScore - prev.qualityScore;
    if (Math.abs(qDiff) >= SCORE_DELTA_THRESHOLD) {
      events.push({
        category: "fundamental",
        headline:
          qDiff > 0
            ? `Skor kualitas keuangan ${next.symbol} naik (+${qDiff} poin)`
            : `Skor kualitas keuangan ${next.symbol} turun (${qDiff} poin)`,
        detail: `Skor checklist kualitas berubah dari ${prev.qualityScore} menjadi ${next.qualityScore}.`,
      });
    }
  }

  if (prev.technicalStatus !== next.technicalStatus) {
    events.push({
      category: "technical",
      headline: `Kondisi teknikal ${next.symbol}: ${prev.technicalStatus} → ${next.technicalStatus}`,
      detail:
        next.rsi != null
          ? `Posisi harga terhadap rata-rata bergerak berubah dengan RSI kini di ${Math.round(next.rsi)}.`
          : `Posisi tren harga terhadap rata-rata bergerak mengalami perubahan.`,
    });
  } else if (
    next.rsi != null &&
    prev.rsi != null &&
    ((prev.rsi < 70 && next.rsi >= 70) || (prev.rsi > 30 && next.rsi <= 30))
  ) {
    events.push({
      category: "technical",
      headline:
        next.rsi >= 70
          ? `RSI ${next.symbol} masuk area jenuh beli (${Math.round(next.rsi)})`
          : `RSI ${next.symbol} masuk area jenuh jual (${Math.round(next.rsi)})`,
      detail:
        next.rsi >= 70
          ? "Kenaikan jangka pendek mulai jenuh sehingga rawan koreksi wajar."
          : "Penurunan jangka pendek mulai dalam dan berpotensi mengalami pantulan teknikal.",
    });
  }

  if (prev.riskLevel !== next.riskLevel) {
    events.push({
      category: "risk",
      headline: `Tingkat risiko ${next.symbol} berubah: ${prev.riskLevel} → ${next.riskLevel}`,
      detail: `Detektor risiko mencatat perubahan profil risiko dari ${prev.riskLevel.toLowerCase()} menjadi ${next.riskLevel.toLowerCase()}.`,
    });
  }

  return events;
}

export function buildVerdictChangeNotification(
  symbol: string,
  changes: VerdictChangeEvent[],
  now = new Date(),
): NotificationItem {
  const primary = changes[0];
  const extraCount = changes.length > 1 ? ` (+${changes.length - 1} perubahan lain)` : "";
  const combinedDetail = changes.map((c) => c.detail).join(" ");

  return {
    id: newId("ntf"),
    type: "verdict_change",
    symbol,
    title: `${primary.headline}${extraCount}`,
    message: combinedDetail,
    reason: "Perubahan skor dihitung otomatis dari pembaruan harga dan laporan data pasar.",
    disclaimer: NOTIFICATION_DISCLAIMER,
    read: false,
    createdAt: now.toISOString(),
    meta: { changes },
  };
}

export function buildDailyDigestNotification(input: {
  marketSummary: DigestMarketSummary;
  screenerProfile: ScreenerProfile;
  picks: DigestStockPick[];
  triggeredAlerts: PriceAlert[];
  now?: Date;
}): NotificationItem {
  const { marketSummary, screenerProfile, picks, triggeredAlerts, now = new Date() } = input;
  const profileInfo = SCREENER_PROFILE_LABELS[screenerProfile];
  const picksText = picks.length
    ? picks.map((p) => `${p.symbol} (${formatPrice(p.price)}, ${formatPercent(p.change, 1)})`).join(", ")
    : "Belum ada saham yang memenuhi kriteria profil hari ini.";
  const alertText = triggeredAlerts.length
    ? `${triggeredAlerts.length} alarm harga terpicu (${triggeredAlerts.map((a) => a.symbol).join(", ")}).`
    : "Tidak ada alarm harga yang terpicu hari ini.";

  return {
    id: newId("ntf"),
    type: "daily_digest",
    symbol: null,
    title: `Ringkasan Pasar Harian · ${marketSummary.dateLabel}`,
    message: `${marketSummary.summaryText} Fokus "${profileInfo.label}": ${picksText}. ${alertText}`,
    reason: `Disusun sesuai profil pilihanmu (${profileInfo.label}) agar kamu cukup memantau inti pasar sekali sehari.`,
    disclaimer: NOTIFICATION_DISCLAIMER,
    read: false,
    createdAt: now.toISOString(),
    meta: {
      screenerProfile,
      marketSummary,
      picks,
      triggeredAlertSymbols: triggeredAlerts.map((a) => a.symbol),
    },
  };
}
