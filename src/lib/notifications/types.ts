export const NOTIFICATION_DISCLAIMER =
  "Bukan rekomendasi investasi. Lakukan riset mandiri atau konsultasi dengan penasihat keuangan.";

export type AlertDirection = "above" | "below";
export type AlertStatus = "active" | "triggered" | "cancelled";

export interface PriceAlert {
  id: string;
  symbol: string;
  stockName?: string | null;
  targetPrice: number;
  direction: AlertDirection;
  baselinePrice: number;
  note?: string | null;
  status: AlertStatus;
  createdAt: string;
  triggeredAt?: string | null;
  triggeredPrice?: number | null;
}

export interface VerdictSnapshot {
  /** Versi isi snapshot (lib/notifications/verdictSnapshot.ts). Tanpa v = format lama (v1). */
  v?: number;
  symbol: string;
  price: number;
  weekReturn: number | null;
  fundamentalScore: number | null;
  qualityScore: number | null;
  valuationMargin: number | null;
  technicalStatus: string;
  rsi: number | null;
  riskLevel: string;
  overallLabel: string;
  capturedAt: string;
}

export interface VerdictChangeEvent {
  category: "verdict" | "fundamental" | "valuation" | "technical" | "risk";
  headline: string;
  detail: string;
}

export type NotificationType = "price_alert" | "verdict_change" | "daily_digest";
export type NotificationFrequency = "realtime" | "daily" | "weekly";
export type ScreenerProfile = "fundamental" | "accumulation" | "momentum" | "dividend";

export interface DigestStockPick {
  symbol: string;
  name: string;
  price: number;
  change: number;
  highlight: string;
}

export interface DigestMarketSummary {
  dateLabel: string;
  ihsgPrice: number | null;
  ihsgChangePct: number | null;
  advancers: number;
  decliners: number;
  unchanged: number;
  summaryText: string;
}

export interface NotificationItem {
  id: string;
  type: NotificationType;
  symbol?: string | null;
  title: string;
  message: string;
  reason?: string | null;
  disclaimer: string;
  read: boolean;
  createdAt: string;
  meta?: {
    alertId?: string;
    direction?: AlertDirection;
    targetPrice?: number;
    triggeredPrice?: number;
    changes?: VerdictChangeEvent[];
    screenerProfile?: ScreenerProfile;
    marketSummary?: DigestMarketSummary;
    picks?: DigestStockPick[];
    triggeredAlertSymbols?: string[];
  };
}

export interface NotificationPreferences {
  enabledTypes: {
    price_alert: boolean;
    verdict_change: boolean;
    daily_digest: boolean;
  };
  channels: {
    in_app: boolean;
    email: boolean;
    whatsapp: boolean;
  };
  frequency: NotificationFrequency;
  /** Jam pengiriman ringkasan harian dalam WIB (0–23), default 17 (setelah pasar tutup). */
  digestHourWib: number;
  screenerProfile: ScreenerProfile;
  emailAddress: string | null;
  whatsappNumber: string | null;
  /** Rate limit: maksimal notifikasi baru per hari WIB per pengguna. */
  maxDailyNotifications: number;
  /** Rate limit: jeda minimal (menit) untuk simbol & jenis notifikasi yang sama. */
  cooldownMinutes: number;
  updatedAt: string;
}

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  enabledTypes: {
    price_alert: true,
    verdict_change: true,
    daily_digest: true,
  },
  channels: {
    in_app: true,
    email: false,
    whatsapp: false,
  },
  frequency: "realtime",
  digestHourWib: 17,
  screenerProfile: "fundamental",
  emailAddress: null,
  whatsappNumber: null,
  maxDailyNotifications: 10,
  cooldownMinutes: 60,
  updatedAt: "1970-01-01T00:00:00.000Z",
};

export const SCREENER_PROFILE_LABELS: Record<ScreenerProfile, { label: string; description: string }> = {
  fundamental: {
    label: "Fundamental Sehat",
    description: "Perusahaan ber-ROE tinggi dan valuasi wajar (cocok untuk investasi jangka menengah-panjang).",
  },
  accumulation: {
    label: "Pola Akumulasi",
    description: "Harga masih tenang namun mulai ramai ditransaksikan mendekati level tinggi harian.",
  },
  momentum: {
    label: "Top Momentum",
    description: "Saham yang menguat dengan nilai transaksi min. Rp2 M dan di atas median pasar (perhatikan risiko volatilitas).",
  },
  dividend: {
    label: "Dividen Menarik",
    description: "Saham dengan pembagian dividen rutin dan imbal hasil relatif menarik.",
  },
};
