/**
 * Backtest EzySaham Early Warning System (docs/EWS.md Tahap 14).
 * Jalankan: npx jiti scripts/ews-backtest.ts [KODE ...]
 * Data: candle harian Yahoo Finance 2 tahun (.JK). Skor hari t hanya memakai candle ≤ t (tanpa look-ahead).
 * Komponen pasar/berita & order book tidak ikut (tidak tersedia historis) — skor = price action, volume, momentum, support.
 * Hasil ditulis ke docs/EWS_BACKTEST.md.
 */
import { writeFileSync } from "node:fs";
import { backtestEws, earlyWarning } from "../src/lib/ews/index";
import type { Candle } from "../src/lib/types";

const DEFAULT = ["BULL", "PSAB", "BBCA", "TLKM", "ANTM", "GOTO", "ADRO", "UNVR"];
const symbols = process.argv.slice(2).length ? process.argv.slice(2).map((s) => s.toUpperCase()) : DEFAULT;

async function history(code: string): Promise<Candle[]> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${code}.JK?range=2y&interval=1d`;
  const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (backtest)" } });
  if (!res.ok) throw new Error(`${code}: HTTP ${res.status}`);
  const j = (await res.json()) as any;
  const r = j?.chart?.result?.[0];
  if (!r) throw new Error(`${code}: data kosong`);
  const q = r.indicators.quote[0];
  const off = r.meta.gmtoffset ?? 25200;
  const out: Candle[] = [];
  r.timestamp.forEach((t: number, i: number) => {
    const [o, h, l, c, v] = [q.open[i], q.high[i], q.low[i], q.close[i], q.volume[i]];
    if ([o, h, l, c].some((x) => x == null)) return;
    out.push({ time: new Date((t + off) * 1000).toISOString().slice(0, 10), open: o, high: h, low: l, close: c, volume: v ?? 0 });
  });
  return out;
}

const pct = (v: number | null) => (v == null ? "-" : `${(v * 100).toFixed(1)}%`);

async function main() {
  const lines: string[] = [];
  const agg = new Map<string, { alerts: number; tp: number; events: number; rows: number }>();
  lines.push("# Backtest Early Warning System", "");
  lines.push(`Dijalankan ${new Date().toISOString().slice(0, 10)} · data harian Yahoo Finance 2 tahun · horizon 5 hari bursa · warmup 60 hari.`, "");
  lines.push(
    "Metode: untuk setiap hari t, Downside Risk Score dihitung dari candle ≤ t. Kejadian = low terendah 5 hari berikutnya ≥ X% di bawah close t.",
    "Precision = alert yang diikuti kejadian ÷ semua alert. Recall = kejadian yang didahului alert ÷ semua kejadian. Base rate = peluang kejadian tanpa syarat.",
    "Komponen pasar/berita & order book tidak ikut. Fee, gap, dan slippage tidak memengaruhi metrik deteksi ini (bukan simulasi transaksi).",
    "Keterbatasan: survivorship bias (hanya saham yang masih tercatat), sampel kecil, satu periode pasar.",
    "",
  );

  for (const sym of symbols) {
    let cs: Candle[];
    try {
      cs = await history(sym);
    } catch (e) {
      lines.push(`## ${sym}`, "", `Gagal mengambil data: ${(e as Error).message}`, "");
      continue;
    }
    const bt = backtestEws(cs);
    lines.push(`## ${sym} (${bt.days} hari dinilai, ${cs[0]?.time} – ${cs.at(-1)?.time})`, "");
    lines.push("| Ambang skor | Turun ≥ | Alert | Kejadian | Precision | Recall | False positive rate | Base rate | Jeda rata-rata (hari) |", "|---|---|---|---|---|---|---|---|---|");
    for (const s of bt.stats) {
      lines.push(`| ≥ ${s.threshold} | ${s.drop}% | ${s.alerts} | ${s.events} | ${pct(s.precision)} | ${pct(s.recall)} | ${pct(s.falsePositiveRate)} | ${pct(s.baseRate)} | ${s.avgLead?.toFixed(1) ?? "-"} |`);
      const k = `${s.threshold}|${s.drop}`;
      const a = agg.get(k) ?? { alerts: 0, tp: 0, events: 0, rows: 0 };
      a.alerts += s.alerts;
      a.tp += s.precision != null ? Math.round(s.precision * s.alerts) : 0;
      a.events += s.events;
      a.rows += bt.days;
      agg.set(k, a);
    }
    lines.push("");

    if (sym === "BULL") {
      const ew = earlyWarning({ candles: cs, historyDays: 15 });
      lines.push("### BULL — status per tanggal (15 hari bursa terakhir)", "", "| Tanggal | Close | Skor | Level |", "|---|---|---|---|");
      for (const h of ew.history) lines.push(`| ${h.date} | ${Math.round(h.close)} | ${h.score ?? "-"} | ${h.level ?? "-"} |`);
      lines.push("", `Peringatan (dedup): ${ew.alerts.map((a) => `${a.date} ${a.type}`).join("; ") || "tidak ada"}.`, "");
    }
  }

  lines.push("## Gabungan semua saham", "", "| Ambang skor | Turun ≥ | Alert | Precision | Recall | Base rate |", "|---|---|---|---|---|---|");
  for (const [k, a] of agg) {
    const [th, d] = k.split("|");
    lines.push(`| ≥ ${th} | ${d}% | ${a.alerts} | ${pct(a.alerts ? a.tp / a.alerts : null)} | ${pct(a.events ? a.tp / a.events : null)} | ${pct(a.rows ? a.events / a.rows : null)} |`);
  }
  lines.push("", "Kesimpulan otomatis tidak dibuat: bandingkan precision dengan base rate. Skor baru bermakna bila precision jelas di atas base rate; bobot belum dikalibrasi.");
  writeFileSync("docs/EWS_BACKTEST.md", lines.join("\n") + "\n");
  console.log(lines.join("\n"));
}

main();
