import { NextResponse, type NextRequest } from "next/server";
import { fetchFundamentals, fetchHistory, fetchStocks } from "@/lib/api";
import { analyzeStock } from "@/lib/stockAnalysis";
import { fairValues } from "@/lib/valuation";
import { priceCheck } from "@/lib/priceCheck";
import { investorProtection } from "@/lib/protection";
import { earlyWarning } from "@/lib/ews";
import { detectSuspension } from "@/lib/suspension";
import { getSupabaseServer } from "@/lib/supabase/server";
import { AskUnavailable, askAi, askContext, consumeQuota, quotaLimit, quotaUsed } from "@/lib/ai/askAi";
import { HISTORY_MAX, QUESTION_MAX, findPreset } from "@/lib/ai/askPresets";

/**
 * POST /api/stocks/:symbol/ask — Tanya AI tentang satu saham.
 * Body: { question?: string, presetId?: string, history?: {role:"user"|"ai", text}[] }
 * Wajib login. Kuota harian: Starter 5, Pro 30 pertanyaan bebas; pertanyaan saran tidak memotong kuota.
 * Data konteks dibangun di server (data penutupan EOD), bukan dari browser.
 */
export async function POST(req: NextRequest, ctx: { params: Promise<{ symbol: string }> }) {
  const { symbol: raw } = await ctx.params;
  const symbol = raw.toUpperCase();
  if (!/^[A-Z0-9]{2,8}$/.test(symbol)) return NextResponse.json({ error: "Kode saham tidak valid" }, { status: 400 });

  const supabase = await getSupabaseServer();
  const { data: auth } = (await supabase?.auth.getUser()) ?? { data: { user: null } };
  const user = auth.user;
  if (!supabase || !user) return NextResponse.json({ error: "Masuk dulu untuk memakai Tanya AI.", code: "login" }, { status: 401 });

  let body: { question?: unknown; presetId?: unknown; history?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Format permintaan tidak valid" }, { status: 400 });
  }

  const preset = findPreset(body.presetId);
  const question = preset ? preset.text(symbol) : typeof body.question === "string" ? body.question.trim().slice(0, QUESTION_MAX) : "";
  if (question.length < 3) return NextResponse.json({ error: "Tulis pertanyaanmu dulu." }, { status: 400 });
  const history = (Array.isArray(body.history) ? body.history : [])
    .filter((h): h is { role: "user" | "ai"; text: string } => (h?.role === "user" || h?.role === "ai") && typeof h?.text === "string")
    .slice(-HISTORY_MAX)
    .map((h) => ({ role: h.role, text: h.text.slice(0, 600) }));

  const { data: m } = await supabase.from("memberships").select("expires_at").eq("user_id", user.id).maybeSingle();
  const isPro = Boolean(m?.expires_at && new Date(m.expires_at as string) > new Date());
  const limit = quotaLimit(isPro);
  // Pertanyaan saran tanpa riwayat → di-cache, tidak memotong kuota
  const counts = !(preset && !history.length);
  if (counts && quotaUsed(user.id) >= limit) {
    return NextResponse.json(
      { error: `Kuota ${limit} pertanyaan hari ini sudah habis${isPro ? "" : " (Pro: 30/hari)"}. Pertanyaan saran tetap bisa dipakai.`, code: "quota", remaining: 0, limit },
      { status: 429 },
    );
  }

  const [all, fundamentals, history1y] = await Promise.all([fetchStocks(), fetchFundamentals(symbol), fetchHistory(symbol, "1y")]);
  const stock = all.find((s) => s.symbol === symbol);
  if (!stock) return NextResponse.json({ error: "Saham tidak ditemukan" }, { status: 404 });
  const analysis = analyzeStock({ stock, fundamentals, candles: history1y });
  const price = priceCheck(stock, fairValues(stock, all));
  const protection = investorProtection({ stock, fundamentals, analysis, candles: history1y, suspension: detectSuspension(stock, history1y), price });
  const eod = stock.lastDate ? history1y.filter((c) => c.time.slice(0, 10) <= stock.lastDate!.slice(0, 10)) : history1y;
  const ews = earlyWarning({ candles: eod, market: { protection: { critical: protection.counts.CRITICAL, high: protection.counts.HIGH } } });

  try {
    const result = await askAi({
      symbol,
      date: stock.lastDate?.slice(0, 10) ?? "-",
      context: askContext(stock, fundamentals, analysis, price, protection, ews),
      question,
      presetId: preset?.id ?? null,
      history,
    });
    if (counts) consumeQuota(user.id);
    return NextResponse.json({ question, ...result, asOf: stock.lastDate, remaining: Math.max(0, limit - quotaUsed(user.id)), limit });
  } catch (e) {
    const message = e instanceof AskUnavailable ? e.message : "AI sementara tidak tersedia";
    return NextResponse.json({ error: message, code: "unavailable" }, { status: 503 });
  }
}
