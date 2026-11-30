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
