import "server-only";
import { unstable_cache } from "next/cache";
import type { Fundamentals, Stock } from "../types";
import type { StockAnalysis } from "../stockAnalysis";
import type { PriceCheck } from "../priceCheck";
import type { ProtectionResult } from "../protection";
import type { EwsResult } from "../ews";
import { isFinancial } from "../entrySignal";
import {
  TOKENKODING_MODEL,
  TokenKodingError,
  blockTokenKoding,
  chatJson,
  getTokenKodingCredits,
  isTokenKodingBlocked,
  isTokenKodingConfigured,
} from "../sources/tokenkoding";
import { hasAdviceLanguage } from "./guard";
import { ASK_LIMITS } from "./askPresets";

/**
 * TANYA AI — tanya-jawab satu saham, dijawab HANYA dari data EzySaham yang dikirim di prompt.
 * Pagar: tanpa rekomendasi beli/jual/target harga, data kosong tidak dikarang, kenaikan harga ≠ fundamental membaik,
 * volume besar ≠ bukti akumulasi. Jawaban yang melanggar diganti pesan aman.
 */

const PROMPT_VERSION = "ask-v4";
/** Sisa kredit minimum untuk memanggil AI (1 jawaban ≈ 1–2 kredit). */
const MIN_CREDITS = 25;

const SYSTEM_PROMPT = `Anda adalah asisten edukasi "Tanya AI" di aplikasi EzySaham. Pengguna adalah investor PEMULA yang bertanya tentang SATU saham.

ATURAN WAJIB:
- Jawab HANYA dari DATA yang diberikan. Nilai null = data tidak tersedia: katakan "datanya tidak tersedia", jangan mengarang angka atau berita.
- Jangan menyimpulkan kenaikan harga sebagai perbaikan fundamental. Jangan menyimpulkan volume besar sebagai bukti akumulasi/"bandar masuk".
- Bedakan fakta (angka dari data) dan tafsiran. Untuk tafsiran gunakan kata "mengindikasikan", "bisa berarti".
- Untuk bank/lembaga keuangan (sektor_keuangan: true), DER dan current ratio tidak relevan.
- "proteksi_investor" adalah hasil hitung Investor Protection System EzySaham. JANGAN mengubah skor/status/peringatannya; jelaskan saja. Peringatan KRITIS mengalahkan skor.
- Informasi korporasi berstatus "belum diperiksa" artinya EzySaham belum punya datanya: katakan belum diperiksa dan sarankan mengecek keterbukaan informasi BEI. Jangan menganggapnya aman, jangan mengarang berita, jangan menyebut rumor sebagai fakta. UMA bukan bukti pelanggaran.
- Jangan memberi probabilitas untung, jangan menyebut saham aman/bebas risiko, jangan menyarankan average down hanya karena harga lebih rendah dari harga beli.
- "peringatan_dini" adalah Downside Risk Score EzySaham (tekanan risiko 0–100, data EOD). Itu BUKAN probabilitas turun atau ARB; jangan mengklaim saham akan ARB. Order book tidak tersedia. Batas ARB dengan aturan_terverifikasi false harus disebut belum terverifikasi.
- Untuk pertanyaan risiko/proteksi, susun jawaban: kesimpulan singkat → fakta → risiko utama → hal yang perlu dipantau; sebut tanggal data bila relevan.
- Bila pertanyaan tidak berkaitan dengan saham ini atau edukasi investasi, tolak dengan sopan (off_topic: true).
- Bahasa Indonesia sederhana, tanpa jargon; bila memakai istilah, jelaskan singkat. Angka gaya Indonesia (koma desimal).
- Jawaban singkat: maksimal 120 kata, boleh 2–4 poin.

OUTPUT: HANYA JSON valid:
{"answer":"jawaban untuk pengguna (boleh baris baru dan poin '- ')","basis":["angka/fakta dari DATA yang dipakai, maks 4, mis. 'ROE 20,1%'"],"off_topic":false}`;

/* 
- DILARANG memberi rekomendasi beli/jual/tahan, target harga, waktu masuk/keluar, atau ajakan bertransaksi. Bila diminta, jelaskan dengan sopan bahwa EzySaham tidak memberi rekomendasi, lalu jelaskan data yang relevan agar pengguna bisa menilai sendiri.
*/

const round = (v: number | null | undefined, d = 1) => (v == null || !Number.isFinite(v) ? null : Math.round(v * 10 ** d) / 10 ** d);

/** Ringkasan data untuk AI — semuanya hasil analisis EzySaham yang juga tampil di halaman. */
export function askContext(stock: Stock, f: Fundamentals | null, a: StockAnalysis, price: PriceCheck, protection?: ProtectionResult | null, ews?: EwsResult | null) {
  const s = a.momentum.snapshot;
  const r = stock.returns;
  return {
    kode: stock.symbol,
    nama: stock.name,
    sektor: stock.sector,
    sektor_keuangan: isFinancial(stock),
    tanggal_data: stock.lastDate?.slice(0, 10) ?? null,
    laporan_keuangan_sampai: a.fundamental.reportDate,
    harga: stock.price,
    kesimpulan_ezysaham: { kategori: a.verdict.verdict, penjelasan: a.verdict.description, keyakinan_data: a.verdict.confidence },
    skor: {
      fundamental: a.fundamental.score,
      fundamental_label: a.fundamental.label,
      momentum: a.momentum.score,
      momentum_label: a.momentum.label,
      risiko: a.risk.score,
      risiko_label: a.risk.level,
    },
    valuasi: {
      status: price.label,
      nilai_wajar_tengah: round(price.fair, 0),
      rentang_metode: price.low != null ? [round(price.low, 0), round(price.high, 0)] : null,
      selisih_pct: round(price.diffPct),
    },
    rasio: {
      per: round(stock.peRatio),
      pbv: round(stock.pbv, 2),
      roe_pct: round(stock.roe),
      roa_pct: round(f?.returnOnAssets),
      net_margin_pct: round(f?.netMargin),
      der_pct: round(f?.der, 0),
      current_ratio: round(f?.currentRatio, 2),
      pertumbuhan_pendapatan_pct: round(f?.revenueGrowth),
      pertumbuhan_laba_pct: round(f?.earningsGrowth),
      arus_kas_operasi_positif: f?.operatingCashflow == null ? null : f.operatingCashflow > 0,
      dividend_yield_pct: round(f?.dividendYield, 2),
      payout_ratio_pct: round(f?.payoutRatio, 0),
    },
    harga_dan_tren: {
      return_pct: { "1_hari": round(s.ret1d), "1_minggu": round(r.week), "1_bulan": round(r.month), "3_bulan": round(r.threeMonth), ytd: round(r.ytd), "1_tahun": round(r.year) },
      rsi14: round(s.rsi, 0),
      ema8: round(s.ema8, 0),
      ema18: round(s.ema18, 0),
      ema200: round(s.ema200, 0),
      volume_relatif: round(s.rvol, 2),
      support_terdekat: s.support,
      resistance_terdekat: s.resistance,
      breakout: s.breakout,
      atr_pct: round(s.atrPct),
    },
    risiko_per_kategori: Object.fromEntries(a.risk.items.map((i) => [i.label, { skor: i.score, level: i.level }])),
    proteksi_investor: protection
      ? {
          skor: protection.score,
          status: protection.statusLabel,
          kelengkapan_data_pct: protection.completeness,
          skor_pilar: Object.fromEntries(protection.pillars.map((p) => [p.label, { skor: p.score, kelengkapan_pct: p.coverage }])),
          peringatan: protection.alerts.map((x) => ({ level: x.level, judul: x.title, penyebab: x.cause, dampak: x.impact, kepastian: x.certainty })),
          risiko_terbesar: protection.topRisks,
          informasi_korporasi: protection.corporate.map((c) => ({ topik: c.label, status: c.state === "not_checked" ? "belum diperiksa" : c.state === "detected" ? "terdeteksi" : "tidak terdeteksi", keterangan: c.detail })),
          data_bertentangan: protection.conflicts,
          data_tidak_tersedia: protection.dataGaps,
          perbedaan_skor: protection.consistency,
        }
      : null,
    peringatan_dini: ews
      ? {
          skor_risiko_turun: ews.score,
          level: ews.level,
          data_per: ews.asOf,
          temuan: ews.findings.slice(0, 8),
          komponen: Object.fromEntries(ews.components.map((c) => [c.label, c.enabled ? c.score : "nonaktif"])),
          support: { status: ews.support.state, level: ews.support.level, jarak_pct: round(ews.support.distancePct) },
          arb_sesi_berikutnya: ews.arb.next ? { harga_acuan: ews.arb.next.limits.reference, batas_arb: ews.arb.next.limits.arb, batas_ara: ews.arb.next.limits.ara, aturan_terverifikasi: ews.arb.next.verified } : null,
          riwayat: ews.history.map((h) => ({ tanggal: h.date, skor: h.score, level: h.level })),
          yang_dipantau: ews.monitor,
        }
      : null,
    beta: round(stock.beta, 2),
    free_float_pct: round(stock.freeFloat),
    kapitalisasi_rp: stock.marketCap,
  };
}

export interface AskAnswer {
  answer: string;
  basis: string[];
  offTopic: boolean;
}

export class AskUnavailable extends Error { }
class InvalidAnswer extends Error { }

const SAFE_ANSWER =
  "Maaf, EzySaham tidak memberi rekomendasi beli/jual atau target harga. Yang bisa saya bantu: menjelaskan kondisi bisnis, valuasi, tren harga, dan risiko saham ini berdasarkan data, supaya kamu bisa menilai sendiri. Coba tanyakan, misalnya, \"Apa risiko terbesarnya?\"";

function parseAnswer(raw: string): AskAnswer {
  let json: { answer?: unknown; basis?: unknown; off_topic?: unknown };
  try {
    json = JSON.parse(raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, ""));
  } catch {
    throw new InvalidAnswer("bukan JSON");
  }
  const answer = typeof json.answer === "string" ? json.answer.trim() : "";
  if (answer.length < 10 || answer.length > 1500) throw new InvalidAnswer("panjang jawaban tidak wajar");
  const basis = Array.isArray(json.basis) ? json.basis.filter((b): b is string => typeof b === "string" && b.length <= 120).slice(0, 4) : [];
  if (hasAdviceLanguage(answer) || basis.some(hasAdviceLanguage)) return { answer: SAFE_ANSWER, basis: [], offTopic: false };
  return { answer, basis, offTopic: json.off_topic === true };
}

async function generate(contextJson: string, question: string, history: { role: "user" | "ai"; text: string }[]): Promise<AskAnswer> {
  if (isTokenKodingBlocked()) throw new AskUnavailable("AI sementara tidak tersedia");
  const credits = await getTokenKodingCredits();
  if (credits != null && credits < MIN_CREDITS) {
    blockTokenKoding("credits");
    throw new AskUnavailable("Kuota AI EzySaham sedang habis");
  }
  const convo = history.length ? `\n\nPERCAKAPAN SEBELUMNYA:\n${history.map((h) => `${h.role === "user" ? "Pengguna" : "AI"}: ${h.text}`).join("\n")}` : "";
  const user = `DATA:\n${contextJson}${convo}\n\nPERTANYAAN: ${question}`;
  try {
    const { content } = await chatJson(SYSTEM_PROMPT, user, { maxTokens: 700, timeoutMs: 25_000 });
    return parseAnswer(content);
  } catch (e) {
    if (e instanceof TokenKodingError) {
      blockTokenKoding(e.kind);
      throw new AskUnavailable(e.kind === "credits" ? "Kuota AI EzySaham sedang habis" : "AI sementara tidak tersedia");
    }
    throw e;
  }
}

/** Pertanyaan saran: di-cache per saham per tanggal data, jadi paling banyak 1 panggilan AI per hari per pertanyaan. */
function generatePresetCached(symbol: string, date: string, presetId: string, contextJson: string, question: string) {
  return unstable_cache(() => generate(contextJson, question, []), ["ask-ai", PROMPT_VERSION, TOKENKODING_MODEL, symbol, date, presetId], {
    revalidate: 60 * 60 * 36,
    tags: ["ask-ai", `ask-ai:${symbol}`],
  })();
}

export async function askAi(input: {
  symbol: string;
  date: string;
  context: ReturnType<typeof askContext>;
  question: string;
  presetId: string | null;
  history: { role: "user" | "ai"; text: string }[];
}): Promise<AskAnswer> {
  if (!isTokenKodingConfigured) throw new AskUnavailable("Tanya AI belum dikonfigurasi");
  const contextJson = JSON.stringify(input.context);
  try {
    return input.presetId && !input.history.length
      ? await generatePresetCached(input.symbol, input.date, input.presetId, contextJson, input.question)
      : await generate(contextJson, input.question, input.history);
  } catch (e) {
    if (e instanceof AskUnavailable) throw e;
    console.warn(`[ask-ai] ${input.symbol}: ${(e as Error).message}`);
    throw new AskUnavailable("AI belum bisa menjawab pertanyaan ini. Coba ulangi dengan kalimat lain.");
  }
}

// ── Kuota harian per user (per instance server; reset saat restart) ─────────

const usage = new Map<string, { day: string; count: number }>();
const today = () => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10); // tanggal WIB

export function quotaLimit(isPro: boolean) {
  return isPro ? ASK_LIMITS.pro : ASK_LIMITS.starter;
}

export function quotaUsed(userId: string): number {
  const u = usage.get(userId);
  return u && u.day === today() ? u.count : 0;
}

export function consumeQuota(userId: string) {
  const day = today();
  const u = usage.get(userId);
  usage.set(userId, { day, count: u && u.day === day ? u.count + 1 : 1 });
}
