import { isFinancial, type EntrySignal } from "./entrySignal";
import { formatCompact, formatNumber, formatPercent, formatPrice } from "./format";
import type { Fundamentals, Stock } from "./types";
import type { PeerMultiples } from "./valuation";

export const FUNDAMENTAL_DISCLAIMER =
  "Rasio keuangan dan estimasi nilai wajar berasal dari data masa lalu dan bukan satu-satunya dasar keputusan. Bukan rekomendasi investasi. Lakukan riset mandiri atau konsultasi dengan penasihat keuangan.";

export const RATIO_EXPLANATIONS = {
  pbv: "PBV = harga saham dibanding nilai buku. Semakin rendah, relatif semakin murah, tetapi perlu dilihat kualitas bisnisnya.",
  per: "PER = harga saham dibagi laba per saham. Semakin rendah berarti perkiraan balik modal lebih cepat, namun pastikan labanya bukan laba sementara.",
  roe: "ROE = laba bersih dibagi modal sendiri. Mengukur seberapa efisien perusahaan menghasilkan laba dari modal pemegang saham.",
  der: "DER = total utang dibanding modal sendiri. Semakin rendah umumnya lebih tahan terhadap kenaikan suku bunga (kecuali bank).",
  netMargin: "Net margin = porsi laba bersih dari setiap penjualan. Margin tebal menandakan daya saing atau efisiensi biaya yang baik.",
  currentRatio: "Current ratio = aset lancar dibanding utang lancar. Di atas 1,5x menandakan kemampuan bayar utang jangka pendek cukup longgar.",
  beta: "Beta = seberapa liar ayunan harga saham dibanding pasar (IHSG). Di atas 1,0 artinya lebih bergejolak dari pasar.",
  freeFloat: "Free float = porsi saham yang beredar di publik. Terlalu kecil (<10%) membuat saham rawan bergejolak dan kurang likuid.",
} as const;

export interface YearlyFinancialPoint {
  year: number;
  label: string;
  revenue: number | null;
  earnings: number | null;
  revenueYoY: number | null;
  earningsYoY: number | null;
  revenueSummary: string;
  earningsSummary: string;
}

function calcYoY(curr: number | null, prev: number | null): number | null {
  if (curr == null || prev == null || prev === 0) return null;
  if (prev < 0) return null; // hindari persentase membingungkan ketika tahun lalu rugi
  return ((curr - prev) / Math.abs(prev)) * 100;
}

function describeYoY(metric: "Pendapatan" | "Laba", curr: number | null, prev: number | null, yoy: number | null): string {
  if (curr == null) return `${metric} tahun ini belum tersedia.`;
  if (prev == null) return `Data ${metric.toLowerCase()} tahun sebelumnya belum tersedia.`;
  if (prev < 0 && curr >= 0) return `${metric} berbalik positif dari posisi rugi tahun lalu.`;
  if (prev >= 0 && curr < 0) return `${metric} berbalik menjadi rugi dibanding tahun lalu.`;
  if (yoy == null) return `${metric} dibandingkan dengan tahun sebelumnya.`;
  const rounded = Math.round(Math.abs(yoy));
  if (rounded === 0) return `${metric} relatif stabil dibanding tahun lalu.`;
  return yoy > 0
    ? `${metric} naik ${rounded}% dari tahun lalu.`
    : `${metric} turun ${rounded}% dari tahun lalu.`;
}

/**
 * Olah data pendapatan & laba tahunan (hingga 5 tahun terakhir) beserta perubahan YoY
 * dan ringkasan tooltip yang mudah dipahami investor pemula.
 */
export function prepareYearlyFinancials(
  yearly: { year: number; revenue: number | null; earnings: number | null }[] | undefined,
): YearlyFinancialPoint[] {
  if (!yearly?.length) return [];
  const sorted = [...yearly].sort((a, b) => a.year - b.year).slice(-5);
  return sorted.map((row, idx) => {
    const prev = idx > 0 ? sorted[idx - 1] : null;
    const revYoY = calcYoY(row.revenue, prev?.revenue ?? null);
    const earnYoY = calcYoY(row.earnings, prev?.earnings ?? null);
    return {
      year: row.year,
      label: String(row.year),
      revenue: row.revenue,
      earnings: row.earnings,
      revenueYoY: revYoY,
      earningsYoY: earnYoY,
      revenueSummary: describeYoY("Pendapatan", row.revenue, prev?.revenue ?? null, revYoY),
      earningsSummary: describeYoY("Laba", row.earnings, prev?.earnings ?? null, earnYoY),
    };
  });
}

export type ComparisonTone = "good" | "ok" | "bad" | "neutral";

export interface IndustryRatioComparison {
  key: "pbv" | "per" | "roe" | "der";
  label: string;
  companyValue: number | null;
  companyFormatted: string;
  benchmarkValue: number | null;
  benchmarkFormatted: string;
  benchmarkLabel: string;
  statusLabel: string;
  tone: ComparisonTone;
  explanation: string;
  detail: string;
  /** Rasio relatif 0..100 untuk bar pembanding visual sederhana */
  companyBarPct: number | null;
  benchmarkBarPct: number | null;
}

function relativeBars(a: number | null, b: number | null): { aPct: number | null; bPct: number | null } {
  if (a == null || b == null || a < 0 || b < 0 || (a === 0 && b === 0)) return { aPct: null, bPct: null };
  const max = Math.max(a, b, 0.0001);
  return {
    aPct: Math.max(8, Math.round((a / max) * 100)),
    bPct: Math.max(8, Math.round((b / max) * 100)),
  };
}

/**
 * Bandingkan PBV, PER, ROE, dan DER saham terhadap median industri/sektor (jika tersedia)
 * atau patokan kesehatan umum untuk DER.
 */
export function buildIndustryComparisons(input: {
  stock: Stock;
  fundamentals: Fundamentals | null;
  peers: PeerMultiples | null;
}): IndustryRatioComparison[] {
  const { stock, fundamentals, peers } = input;
  const bank = isFinancial(stock);
  const groupText = peers ? `median ${peers.level} (${peers.count} emiten)` : "median industri";

  const items: IndustryRatioComparison[] = [];

  // 1. PBV (lebih rendah = lebih murah, selama > 0)
  {
    const val = stock.pbv;
    const med = peers?.pbv ?? null;
    const bars = relativeBars(val, med);
    let statusLabel = "Data belum cukup";
    let tone: ComparisonTone = "neutral";
    let detail = "Perbandingan menunggu data PBV emiten dan industri.";

    if (val != null && val <= 0) {
      statusLabel = "Ekuitas negatif";
      tone = "bad";
      detail = "PBV negatif menandakan ekuitas negatif, bukan berarti saham murah.";
    } else if (val != null && med != null && med > 0) {
      const diffPct = ((val - med) / med) * 100;
      if (diffPct <= -15) {
        statusLabel = "Lebih murah dari rata-rata industri";
        tone = "good";
        detail = `PBV ${formatNumber(Math.abs(diffPct), 0)}% di bawah ${groupText}. Tetap cek ROE agar terhindar dari jebakan valuasi.`;
      } else if (diffPct <= 15) {
        statusLabel = "Setara rata-rata industri";
        tone = "ok";
        detail = `PBV bergerak di sekitar ${groupText} (selisih ${formatPercent(diffPct, 0)}).`;
      } else {
        statusLabel = "Lebih mahal dari rata-rata industri";
        tone = "bad";
        detail = `PBV ${formatNumber(diffPct, 0)}% di atas ${groupText}. Wajar hanya jika profitabilitasnya juga jauh di atas rata-rata.`;
      }
    }

    items.push({
      key: "pbv",
      label: "PBV",
      companyValue: val,
      companyFormatted: val == null ? "—" : `${formatNumber(val, 2)}x`,
      benchmarkValue: med,
      benchmarkFormatted: med == null ? "—" : `${formatNumber(med, 2)}x`,
      benchmarkLabel: peers ? `Median ${peers.level}` : "Median industri",
      statusLabel,
      tone,
      explanation: RATIO_EXPLANATIONS.pbv,
      detail,
      companyBarPct: bars.aPct,
      benchmarkBarPct: bars.bPct,
    });
  }

  // 2. PER (lebih rendah = lebih murah, selama > 0)
  {
    const val = stock.peRatio;
    const med = peers?.per ?? null;
    const bars = relativeBars(val, med);
    let statusLabel = "Data belum cukup";
    let tone: ComparisonTone = "neutral";
    let detail = "Perbandingan menunggu data PER emiten dan industri.";

    if (val != null && val <= 0) {
      statusLabel = "Perusahaan merugi";
      tone = "bad";
      detail = "PER negatif karena laba bersih negatif; rasio ini belum dapat dipakai menilai murah/mahal.";
    } else if (val != null && med != null && med > 0) {
      const diffPct = ((val - med) / med) * 100;
      if (diffPct <= -15) {
        statusLabel = "Lebih murah dari rata-rata industri";
        tone = "good";
        detail = `PER ${formatNumber(Math.abs(diffPct), 0)}% di bawah ${groupText}. Pastikan laba berasal dari bisnis inti, bukan laba sesaat.`;
      } else if (diffPct <= 15) {
        statusLabel = "Setara rata-rata industri";
        tone = "ok";
        detail = `PER berada di kisaran ${groupText} (selisih ${formatPercent(diffPct, 0)}).`;
      } else {
        statusLabel = "Lebih mahal dari rata-rata industri";
        tone = "bad";
        detail = `PER ${formatNumber(diffPct, 0)}% lebih tinggi dari ${groupText}. Ekspektasi pasar terhadap pertumbuhan laba sudah cukup tinggi.`;
      }
    }

    items.push({
      key: "per",
      label: "PER",
      companyValue: val,
      companyFormatted: val == null ? "—" : `${formatNumber(val, 1)}x`,
      benchmarkValue: med,
      benchmarkFormatted: med == null ? "—" : `${formatNumber(med, 1)}x`,
      benchmarkLabel: peers ? `Median ${peers.level}` : "Median industri",
      statusLabel,
      tone,
      explanation: RATIO_EXPLANATIONS.per,
      detail,
      companyBarPct: bars.aPct,
      benchmarkBarPct: bars.bPct,
    });
  }

  // 3. ROE (lebih tinggi = lebih efisien)
  {
    const val = stock.roe;
    const med = peers?.roe ?? null;
    const bars = relativeBars(val, med);
    let statusLabel = "Data belum cukup";
    let tone: ComparisonTone = "neutral";
    let detail = "Data ROE atau pembanding industri belum tersedia.";

    if (val != null && val < 0) {
      statusLabel = "Di bawah rata-rata (rugi)";
      tone = "bad";
      detail = "ROE negatif berarti perusahaan sedang membukukan rugi terhadap modalnya.";
    } else if (val != null && med != null && med > 0) {
      const diffPct = ((val - med) / med) * 100;
      if (diffPct >= 15) {
        statusLabel = "Lebih tinggi dari rata-rata industri";
        tone = "good";
        detail = `ROE lebih unggul dibanding ${groupText}. Cek juga DER agar memastikan laba tidak ditopang utang berlebihan.`;
      } else if (diffPct >= -15) {
        statusLabel = "Setara rata-rata industri";
        tone = "ok";
        detail = `Efisiensi modal relatif sejalan dengan ${groupText}.`;
      } else {
        statusLabel = "Lebih rendah dari rata-rata industri";
        tone = "bad";
        detail = `Profitabilitas atas modal masih tertinggal dari ${groupText}.`;
      }
    } else if (val != null) {
      statusLabel = val >= 15 ? "Efisiensi baik (≥15%)" : val >= 8 ? "Efisiensi cukup" : "Efisiensi rendah";
      tone = val >= 15 ? "good" : val >= 8 ? "ok" : "bad";
      detail = "Menunggu pembanding median ROE industri.";
    }

    items.push({
      key: "roe",
      label: "ROE",
      companyValue: val,
      companyFormatted: val == null ? "—" : `${formatNumber(val, 1)}%`,
      benchmarkValue: med,
      benchmarkFormatted: med == null ? "—" : `${formatNumber(med, 1)}%`,
      benchmarkLabel: peers ? `Median ${peers.level}` : "Median industri",
      statusLabel,
      tone,
      explanation: RATIO_EXPLANATIONS.roe,
      detail,
      companyBarPct: bars.aPct,
      benchmarkBarPct: bars.bPct,
    });
  }

  // 4. DER (utang vs modal — median industri DER tidak tersedia di sumber pasar massal, gunakan acuan sehat transparan)
  {
    const val = fundamentals?.der ?? null;
    const benchmark = bank ? null : 100;
    const bars = relativeBars(val, benchmark);
    let statusLabel = "Data belum tersedia";
    let tone: ComparisonTone = "neutral";
    let detail = "Data DER belum tersedia dari sumber laporan keuangan.";

    if (bank) {
      statusLabel = "Karakteristik khusus bank/keuangan";
      tone = "neutral";
      detail = "Emiten bank & keuangan wajar ber-DER tinggi karena mengelola dana pihak ketiga; tidak disamakan dengan industri umum.";
    } else if (val != null) {
      if (val < 50) {
        statusLabel = "Utang lebih rendah dari batas aman";
        tone = "good";
        detail = "DER di bawah 50% (acuan sehat umum <100%). Beban utang relatif ringan.";
      } else if (val <= 100) {
        statusLabel = "Setara batas wajar (<100%)";
        tone = "ok";
        detail = "Utang masih sebanding atau lebih kecil dari modal sendiri (acuan umum ≤100%).";
      } else {
        statusLabel = "Utang lebih tinggi dari batas wajar";
        tone = "bad";
        detail = "Utang melampaui modal sendiri (>100%). Perhatikan kemampuan bayar bunga saat kondisi ekonomi melambat.";
      }
    }

    items.push({
      key: "der",
      label: "DER",
      companyValue: val,
      companyFormatted: val == null ? "—" : `${formatNumber(val, 1)}%`,
      benchmarkValue: benchmark,
      benchmarkFormatted: bank ? "N/A (Bank)" : "≤ 100%",
      benchmarkLabel: bank ? "Khusus keuangan" : "Patokan sehat umum",
      statusLabel,
      tone,
      explanation: RATIO_EXPLANATIONS.der,
      detail,
      companyBarPct: bars.aPct,
      benchmarkBarPct: bars.bPct,
    });
  }

  return items;
}

export interface PlainSummaryPoint {
  topic: "Profitabilitas" | "Utang" | "Pertumbuhan" | "Valuasi" | "Risiko";
  tone: ComparisonTone;
  text: string;
}

/**
 * Susun 5 poin ringkasan fundamental dalam bahasa awam yang tetap jujur terhadap risiko.
 */
export function summarizeFundamentalsPlainLanguage(input: {
  stock: Stock;
  fundamentals: Fundamentals | null;
  peers: PeerMultiples | null;
  signal: EntrySignal;
}): PlainSummaryPoint[] {
  const { stock, fundamentals: f, peers, signal } = input;
  const bank = isFinancial(stock);
  const points: PlainSummaryPoint[] = [];

  // 1. Profitabilitas
  if (stock.roe == null && f?.netMargin == null) {
    points.push({
      topic: "Profitabilitas",
      tone: "neutral",
      text: "Data ROE dan margin laba belum lengkap; belum bisa menilai efisiensi bisnis secara menyeluruh.",
    });
  } else if ((stock.roe ?? 0) >= 15 && (f?.netMargin == null || f.netMargin >= 10)) {
    points.push({
      topic: "Profitabilitas",
      tone: "good",
      text: `Bisnis menghasilkan laba dengan efisien (ROE ${formatNumber(stock.roe, 1)}%${f?.netMargin != null ? `, margin bersih ${formatNumber(f.netMargin, 1)}%` : ""}).`,
    });
  } else if ((stock.roe ?? 0) < 0) {
    points.push({
      topic: "Profitabilitas",
      tone: "bad",
      text: `Perusahaan sedang mencatat rugi terhadap modal (ROE ${formatNumber(stock.roe, 1)}%). Perlu kehati-hatian ekstra.`,
    });
  } else {
    points.push({
      topic: "Profitabilitas",
      tone: "ok",
      text: `Profitabilitas berada di tingkat moderat (ROE ${stock.roe != null ? `${formatNumber(stock.roe, 1)}%` : "—"}${f?.netMargin != null ? `, margin bersih ${formatNumber(f.netMargin, 1)}%` : ""}).`,
    });
  }

  // 2. Utang & likuiditas
  if (bank) {
    points.push({
      topic: "Utang",
      tone: "neutral",
      text: "Emiten sektor keuangan/bank mengelola dana nasabah sehingga rasio utang (DER) tidak dipakai seperti perusahaan non-bank.",
    });
  } else if (f?.der == null) {
    points.push({
      topic: "Utang",
      tone: "neutral",
      text: "Data rasio utang (DER) belum tersedia; periksa laporan keuangan resmi sebelum mengambil keputusan.",
    });
  } else if (f.der < 50) {
    points.push({
      topic: "Utang",
      tone: "good",
      text: `Utang tergolong ringan (DER ${formatNumber(f.der, 1)}%), sehingga tekanan beban bunga relatif kecil.`,
    });
  } else if (f.der <= 100) {
    points.push({
      topic: "Utang",
      tone: "ok",
      text: `Utang dalam batas moderat (DER ${formatNumber(f.der, 1)}%)${f.currentRatio != null ? ` dengan rasio kas/aset lancar ${formatNumber(f.currentRatio, 2)}x` : ""}.`,
    });
  } else {
    points.push({
      topic: "Utang",
      tone: "bad",
      text: `Utang lebih besar dari modal sendiri (DER ${formatNumber(f.der, 1)}%). Kinerja bisa lebih rentan jika suku bunga naik atau penjualan turun.`,
    });
  }

  // 3. Pertumbuhan
  if (f?.revenueGrowth == null && f?.earningsGrowth == null) {
    points.push({
      topic: "Pertumbuhan",
      tone: "neutral",
      text: "Data pertumbuhan pendapatan dan laba tahunan belum tersedia dari sumber data.",
    });
  } else {
    const rev = f?.revenueGrowth;
    const earn = f?.earningsGrowth;
    if ((rev ?? 0) >= 5 && (earn ?? 0) >= 5) {
      points.push({
        topic: "Pertumbuhan",
        tone: "good",
        text: `Kinerja bertumbuh positif: pendapatan ${formatPercent(rev, 1)} dan laba ${formatPercent(earn, 1)} dibanding tahun sebelumnya.`,
      });
    } else if ((earn ?? 0) < 0 || (rev ?? 0) < 0) {
      points.push({
        topic: "Pertumbuhan",
        tone: "bad",
        text: `Pertumbuhan sedang melambat/turun (pendapatan ${formatPercent(rev, 1)}, laba ${formatPercent(earn, 1)} YoY).`,
      });
    } else {
      points.push({
        topic: "Pertumbuhan",
        tone: "ok",
        text: `Pertumbuhan relatif stabil (pendapatan ${formatPercent(rev, 1)}, laba ${formatPercent(earn, 1)} YoY).`,
      });
    }
  }

  // 4. Valuasi
  const mos = signal.marginOfSafety;
  if (mos == null) {
    points.push({
      topic: "Valuasi",
      tone: "bad",
      text: "Estimasi harga wajar belum bisa dihitung karena laba atau ekuitas negatif — tidak dapat dinilai murah hanya dari harga nominal.",
    });
  } else if (mos >= 15) {
    points.push({
      topic: "Valuasi",
      tone: "good",
      text: `Harga saat ini masih berada ${formatNumber(mos, 1)}% di bawah perkiraan nilai wajarnya${peers ? ` (dibanding ${peers.level} ${peers.group})` : ""}.`,
    });
  } else if (mos >= -10) {
    points.push({
      topic: "Valuasi",
      tone: "ok",
      text: `Harga saat ini berada di kisaran perkiraan nilai wajar (selisih ${formatPercent(mos, 1)}).`,
    });
  } else {
    points.push({
      topic: "Valuasi",
      tone: "bad",
      text: `Harga saat ini sudah ${formatNumber(-mos, 1)}% lebih mahal dari perkiraan nilai wajarnya; ruang aman terhadap penurunan lebih sempit.`,
    });
  }

  // 5. Risiko & Nuansa (wajib hadir)
  const riskNotes: string[] = [];
  if (mos != null && mos >= 15 && (f?.earningsGrowth ?? 0) < 0) {
    riskNotes.push("harga tampak diskon tetapi laba sedang turun (waspada jebakan valuasi / value trap)");
  }
  if (!bank && f?.der != null && f.der > 100) {
    riskNotes.push("rasio utang tinggi meningkatkan sensitivitas terhadap suku bunga");
  }
  if (stock.freeFloat != null && stock.freeFloat < 10) {
    riskNotes.push(`free float tipis (${formatNumber(stock.freeFloat, 1)}%) membuat harga mudah bergejolak`);
  }
  if (stock.beta != null && stock.beta > 1.5) {
    riskNotes.push(`volatilitas di atas pasar (beta ${formatNumber(stock.beta, 2)})`);
  }
  if (!riskNotes.length) {
    riskNotes.push("laporan keuangan mencerminkan masa lalu dan belum tentu menjamin kinerja kuartal berikutnya");
  }

  points.push({
    topic: "Risiko",
    tone: riskNotes.some((r) => /jebakan|utang tinggi|free float/.test(r)) ? "bad" : "ok",
    text: `Hal yang perlu diperhatikan: ${riskNotes.join("; ")}.`,
  });

  return points;
}

export interface ValuationZoneSummary {
  status: "deep_discount" | "discount" | "fair" | "premium" | "unavailable";
  label: string;
  tone: "up" | "warn" | "down" | "outline";
  diffPct: number | null;
  explanation: string;
}

/**
 * Jelaskan posisi harga terhadap area diskon / wajar / premium tanpa istilah asing yang membingungkan.
 */
export function describeValuationZone(input: {
  price: number;
  fairMedian: number | null;
  zoneHigh?: number | null;
  idealPrice?: number | null;
}): ValuationZoneSummary {
  const { price, fairMedian, zoneHigh, idealPrice } = input;
  if (!fairMedian || fairMedian <= 0 || !price || price <= 0) {
    return {
      status: "unavailable",
      label: "Estimasi valuasi belum tersedia",
      tone: "outline",
      diffPct: null,
      explanation:
        "Area diskon atau premium belum dapat digambarkan karena laba atau ekuitas negatif sehingga perkiraan harga wajar tidak bisa dihitung.",
    };
  }

  const diffPct = ((price - fairMedian) / fairMedian) * 100; // negatif = diskon
  const discCutoff = zoneHigh ?? fairMedian * 0.9;
  const idealCutoff = idealPrice ?? fairMedian * 0.75;

  if (price <= idealCutoff) {
    return {
      status: "deep_discount",
      label: "Area Diskon Lebar",
      tone: "up",
      diffPct,
      explanation: `Harga saat ini (${formatPrice(price)}) berada ${formatNumber(-diffPct, 1)}% di bawah perkiraan harga wajar (${formatPrice(fairMedian)}). Meski tampak murah dibanding rasio historis/industri, tetap pastikan laba perusahaan tidak sedang menurun.`,
    };
  }
  if (price <= discCutoff) {
    return {
      status: "discount",
      label: "Area Diskon Valuasi",
      tone: "up",
      diffPct,
      explanation: `Harga saat ini (${formatPrice(price)}) berada ${formatNumber(-diffPct, 1)}% di bawah perkiraan harga wajar (${formatPrice(fairMedian)}). Area ini memberi bantalan harga dibanding perkiraan nilai wajarnya.`,
    };
  }
  if (diffPct <= 10) {
    return {
      status: "fair",
      label: "Sekitar Harga Wajar",
      tone: "warn",
      diffPct,
      explanation: `Harga saat ini (${formatPrice(price)}) bergerak di sekitar perkiraan harga wajar (${formatPrice(fairMedian)}, selisih ${formatPercent(diffPct, 1)}). Tidak tergolong murah ekstrem maupun mahal ekstrem.`,
    };
  }
  return {
    status: "premium",
    label: "Area Harga Premium",
    tone: "down",
    diffPct,
    explanation: `Harga saat ini (${formatPrice(price)}) sudah ${formatNumber(diffPct, 1)}% di atas perkiraan harga wajar (${formatPrice(fairMedian)}). Artinya pasar memberi harga lebih mahal daripada rata-rata historis/sektornya — risiko koreksi lebih besar jika pertumbuhan melambat.`,
  };
}

/** Format ringkas nilai laporan keuangan sesuai mata uang pelaporan (IDR vs USD/lainnya). */
export function formatFinancialAmount(value: number | null, currency: string | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  const cur = currency && currency !== "IDR" ? `${currency} ` : "Rp";
  const sign = value < 0 ? "-" : "";
  return `${sign}${cur}${formatCompact(Math.abs(value))}`;
}
