import "server-only";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import type { Fundamentals, Stock } from "../types";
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

/**
 * PROFIL BISNIS AI — meringkas deskripsi perusahaan dari Yahoo Finance (bahasa Inggris) menjadi
 * 1–2 kalimat bahasa Indonesia + penggerak pendapatan, dan menandai bila bisnis terkini berbeda dari
 * klasifikasi sektor BEI (IDX-IC, via Pasardana) — mis. FUTR: tercatat Media/Periklanan, kini energi & konstruksi.
 * Disimpan 30 hari per saham (kunci ikut isi deskripsi, jadi deskripsi baru = ringkasan baru).
 * Gagal/AI tidak tersedia → null (tidak di-cache), halaman memakai versi aturan.
 */

const PROMPT_VERSION = "profile-v1";
const MIN_CREDITS = 25;

const SYSTEM_PROMPT = `Anda meringkas profil bisnis SATU emiten Bursa Efek Indonesia untuk investor PEMULA di aplikasi EzySaham.

ATURAN:
- Gunakan HANYA informasi pada DESKRIPSI dan KLASIFIKASI yang diberikan. Jangan menambah angka, nama anak usaha, atau fakta lain.
- "business": 1–2 kalimat bahasa Indonesia sederhana (maks 45 kata) tentang apa yang dikerjakan perusahaan SEKARANG. Sebut segmen utamanya.
- "drivers": 3–4 penggerak utama pendapatan yang lazim untuk segmen-segmen tersebut (pengetahuan umum industri), masing-masing maks 10 kata.
- "differs_from_idx": true bila bisnis pada deskripsi jelas berbeda dari klasifikasi BEI (sektor/sub-sektor/industri), false bila sejalan atau ragu.
- "idx_note": bila differs_from_idx true, 1 kalimat singkat yang menjelaskan perbedaannya; selain itu "".
- Tanpa rekomendasi beli/jual, tanpa penilaian prospek.

OUTPUT: HANYA JSON valid:
{"business":"...","drivers":["..."],"differs_from_idx":false,"idx_note":""}`;

export interface ProfileAi {
  business: string;
  drivers: string[];
  differsFromIdx: boolean;
  idxNote: string | null;
  /** Industri versi Yahoo (bahasa Inggris), untuk keterangan sumber */
  yahooIndustry: string | null;
}

class InvalidProfile extends Error {}

function parse(raw: string, yahooIndustry: string | null): ProfileAi {
  let j: { business?: unknown; drivers?: unknown; differs_from_idx?: unknown; idx_note?: unknown };
  try {
    j = JSON.parse(raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, ""));
  } catch {
    throw new InvalidProfile("bukan JSON");
  }
  const business = typeof j.business === "string" ? j.business.trim() : "";
  if (business.length < 20 || business.length > 500) throw new InvalidProfile("ringkasan tidak wajar");
  const drivers = (Array.isArray(j.drivers) ? j.drivers : [])
    .filter((d): d is string => typeof d === "string" && d.trim().length > 2 && d.length <= 100)
    .map((d) => d.trim())
    .slice(0, 4);
  const differs = j.differs_from_idx === true;
  const note = differs && typeof j.idx_note === "string" && j.idx_note.trim() ? j.idx_note.trim().slice(0, 300) : null;
  if ([business, note ?? "", ...drivers].some(hasAdviceLanguage)) throw new InvalidProfile("bahasa rekomendasi");
  return { business, drivers, differsFromIdx: differs, idxNote: note, yahooIndustry };
}

async function generate(inputJson: string, yahooIndustry: string | null): Promise<ProfileAi> {
  if (isTokenKodingBlocked()) throw new Error("AI diblokir sementara");
  const credits = await getTokenKodingCredits();
  if (credits != null && credits < MIN_CREDITS) {
    blockTokenKoding("credits");
    throw new Error("kredit AI habis");
  }
  try {
    const { content } = await chatJson(SYSTEM_PROMPT, inputJson, { maxTokens: 500, timeoutMs: 20_000 });
    return parse(content, yahooIndustry);
  } catch (e) {
    if (e instanceof TokenKodingError) blockTokenKoding(e.kind);
    throw e;
  }
}

/** Hash pendek isi deskripsi untuk kunci cache. */
function hash(s: string) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/** Satu kali per request (React cache) dan per 30 hari per saham (unstable_cache). */
export const getProfileAi = cache(async (stock: Stock, f: Fundamentals | null): Promise<ProfileAi | null> => {
  const p = f?.profile;
  if (!isTokenKodingConfigured || !p?.summary) return null;
  const input = JSON.stringify({
    KODE: stock.symbol,
    NAMA: stock.name,
    KLASIFIKASI_BEI: { sektor: stock.sector, sub_sektor: stock.subSector, industri: stock.industry },
    KLASIFIKASI_YAHOO: { sector: p.sector, industry: p.industry },
    DESKRIPSI: p.summary,
  });
  try {
    return await unstable_cache(() => generate(input, p.industry), ["profile-ai", PROMPT_VERSION, TOKENKODING_MODEL, stock.symbol, hash(input)], {
      revalidate: 60 * 60 * 24 * 30,
      tags: ["profile-ai", `profile-ai:${stock.symbol}`],
    })();
  } catch (e) {
    console.warn(`[profile-ai] ${stock.symbol}: ${(e as Error).message}`);
    return null;
  }
});
