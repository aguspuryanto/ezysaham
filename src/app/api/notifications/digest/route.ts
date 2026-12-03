import { NextResponse, type NextRequest } from "next/server";
import { formatPercent, formatPrice } from "@/lib/format";
import { generateDailyDigestData } from "@/lib/notifications/digestServer";
import { buildDailyDigestNotification } from "@/lib/notifications/engine";
import {
  NOTIFICATION_DISCLAIMER,
  SCREENER_PROFILE_LABELS,
  type PriceAlert,
  type ScreenerProfile,
} from "@/lib/notifications/types";
import { getSupabaseServer } from "@/lib/supabase/server";

function parseProfile(raw: string | null | undefined): ScreenerProfile {
  if (raw === "fundamental" || raw === "accumulation" || raw === "momentum" || raw === "dividend") return raw;
  return "fundamental";
}

export async function GET(req: NextRequest) {
  const profile = parseProfile(req.nextUrl.searchParams.get("profile"));
  try {
    const data = await generateDailyDigestData(profile);
    return NextResponse.json(
      {
        ...data,
        channels: {
          inAppAvailable: true,
          emailConfigured: Boolean(process.env.RESEND_API_KEY && process.env.RESEND_FROM_EMAIL),
          whatsappConfigured: Boolean(process.env.WHATSAPP_WEBHOOK_URL),
        },
      },
      { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } },
    );
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Gagal menyusun ringkasan harian." },
      { status: 502 },
    );
  }
}

/**
 * Buat payload ringkasan harian dan kirim email bila penyedia email (Resend) dikonfigurasi.
 * Jika email belum tersedia, tetap mengembalikan notifikasi in-app sebagai fallback.
 */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as {
    profile?: string;
    email?: string;
    sendEmail?: boolean;
    triggeredAlerts?: PriceAlert[];
  };

  const profile = parseProfile(body.profile);
  try {
    const data = await generateDailyDigestData(profile);
    const triggeredAlerts = Array.isArray(body.triggeredAlerts) ? body.triggeredAlerts.slice(0, 10) : [];
    const notification = buildDailyDigestNotification({
      marketSummary: data.marketSummary,
      screenerProfile: profile,
      picks: data.picks,
      triggeredAlerts,
    });

    const resendKey = process.env.RESEND_API_KEY;
    const resendFrom = process.env.RESEND_FROM_EMAIL;
    let emailSent = false;
    let emailNotice = "Layanan email belum aktif; ringkasan dikirim ke notifikasi in-app.";

    if (body.sendEmail && resendKey && resendFrom) {
      const supabase = await getSupabaseServer();
      const { data: authData } = (await supabase?.auth.getUser()) ?? { data: { user: null } };
      const recipient = authData.user?.email || body.email?.trim();

      if (!authData.user) {
        emailNotice = "Silakan masuk terlebih dahulu untuk mengirim ringkasan ke email.";
      } else if (!recipient) {
        emailNotice = "Alamat email belum tersedia.";
      } else {
        const profileInfo = SCREENER_PROFILE_LABELS[profile];
        const htmlPicks = data.picks.length
          ? `<ul>${data.picks
              .map(
                (p) =>
                  `<li><strong>${p.symbol}</strong> (${p.name}) — Rp${formatPrice(p.price)} (${formatPercent(p.change, 1)}) · ${p.highlight}</li>`,
              )
              .join("")}</ul>`
          : "<p>Belum ada saham yang memenuhi kriteria profil hari ini.</p>";
        const htmlAlerts = triggeredAlerts.length
          ? `<ul>${triggeredAlerts
              .map(
                (a) =>
                  `<li><strong>${a.symbol}</strong> menyentuh target Rp${formatPrice(a.targetPrice)}</li>`,
              )
              .join("")}</ul>`
          : "<p>Tidak ada alarm harga yang terpicu hari ini.</p>";

        const res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${resendKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: resendFrom,
            to: [recipient],
            subject: notification.title,
            html: `
              <div style="font-family:sans-serif;max-width:560px;line-height:1.6;color:#0f172a">
                <h2>${notification.title}</h2>
                <p><strong>Kondisi Pasar:</strong> ${data.marketSummary.summaryText}</p>
                <h3>Screener Sesuai Profil (${profileInfo.label})</h3>
                ${htmlPicks}
                <h3>Alarm Harga Terpicu</h3>
                ${htmlAlerts}
                <hr style="margin:20px 0;border:none;border-top:1px solid #e2e8f0" />
                <p style="font-size:12px;color:#64748b">${NOTIFICATION_DISCLAIMER}</p>
              </div>
            `,
          }),
        });

        if (res.ok) {
          emailSent = true;
          emailNotice = `Ringkasan harian berhasil dikirim ke ${recipient}.`;
        } else {
          emailNotice = "Gagal mengirim email; ringkasan tetap tersimpan di notifikasi in-app.";
        }
      }
    }

    return NextResponse.json({
      notification,
      digest: data,
      emailSent,
      emailNotice,
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Gagal memproses ringkasan harian." },
      { status: 502 },
    );
  }
}
