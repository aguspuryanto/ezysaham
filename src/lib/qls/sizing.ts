/** 1 lot BEI = 100 lembar. */
export const LOT = 100;

/**
 * Position sizing: lot maksimal agar kerugian di stop loss ≤ modal × risiko%, dan nilai beli ≤ modal.
 * Lot dibulatkan ke bawah. Belum termasuk fee broker & slippage. null bila input tidak valid.
 */
export function positionSize(capital: number, riskPct: number, entry: number, stop: number) {
  const riskBudget = capital * (riskPct / 100);
  const perLot = (entry - stop) * LOT;
  if (!(capital > 0) || !(entry > 0) || !(perLot > 0)) return null;
  const byRisk = Math.floor(riskBudget / perLot);
  const byCapital = Math.floor(capital / (entry * LOT));
  const lots = Math.max(0, Math.min(byRisk, byCapital));
  return { riskBudget, lots, cappedByCapital: byCapital < byRisk, value: lots * LOT * entry, loss: lots * perLot };
}

/** Bagi `lots` ke `parts` tahap pembelian (sisa pembulatan masuk ke tahap awal). Mis. 10 lot / 3 → [4, 3, 3]. */
export function splitStages(lots: number, parts = 3): number[] {
  if (!(lots > 0) || !(parts > 0)) return Array.from({ length: Math.max(0, parts) }, () => 0);
  const base = Math.floor(lots / parts);
  const rest = lots - base * parts;
  return Array.from({ length: parts }, (_, i) => base + (i < rest ? 1 : 0));
}

export interface AverageDownInput {
  /** Lot yang sudah dimiliki */
  heldLots: number;
  /** Harga rata-rata dari aplikasi broker (sudah termasuk fee beli) */
  heldAvg: number;
  /** Lot tambahan yang disimulasikan */
  addLots: number;
  /** Harga beli lot tambahan */
  addPrice: number;
  /** Simulasi harga jual bila skenario naik (mis. target) */
  upPrice: number;
  /** Simulasi harga jual bila skenario turun (mis. stop loss / support berikutnya) */
  downPrice: number;
  /** Fee beli & jual (desimal); default 0 = belum termasuk fee */
  buyFee?: number;
  sellFee?: number;
}

/**
 * Simulasi average down / average up: harga rata-rata baru dan hasil di dua skenario harga,
 * dibandingkan dengan TANPA tambahan — agar terlihat bahwa tambahan memperbesar untung bila analisis benar
 * dan juga memperbesar rugi bila analisis salah. null bila input tidak valid.
 */
export function averageDown(i: AverageDownInput) {
  const buyFee = i.buyFee ?? 0;
  const sellFee = i.sellFee ?? 0;
  if (!(i.heldLots > 0) || !(i.heldAvg > 0) || !(i.addLots >= 0) || !(i.addPrice > 0)) return null;
  const heldShares = i.heldLots * LOT;
  const addShares = i.addLots * LOT;
  const heldCost = heldShares * i.heldAvg;
  const addCost = addShares * i.addPrice * (1 + buyFee);
  const totalShares = heldShares + addShares;
  const totalCost = heldCost + addCost;
  const newAvg = totalCost / totalShares;
  const result = (shares: number, cost: number, price: number) => shares * price * (1 - sellFee) - cost;
  const up = { with: result(totalShares, totalCost, i.upPrice), without: result(heldShares, heldCost, i.upPrice) };
  const down = { with: result(totalShares, totalCost, i.downPrice), without: result(heldShares, heldCost, i.downPrice) };
  return {
    totalLots: i.heldLots + i.addLots,
    addCost,
    totalCost,
    oldAvg: i.heldAvg,
    newAvg,
    /** Harga impas setelah fee jual */
    breakEven: newAvg / (1 - sellFee),
    /** Untung/rugi mengambang di harga beli tambahan, sebelum tambahan */
    floating: result(heldShares, heldCost, i.addPrice),
    up,
    down,
    /** Tambahan untung di skenario naik (≥ 0 bila upPrice > addPrice) */
    extraGain: up.with - up.without,
    /** Tambahan rugi di skenario turun (≤ 0 bila downPrice < addPrice) */
    extraLoss: down.with - down.without,
  };
}
