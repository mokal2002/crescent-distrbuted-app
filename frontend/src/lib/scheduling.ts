// Temporarily retained solely for unmigrated legacy payouts and admin/refunds routes (Phases 6-7).
export function roundMoney(amount: number): number {
  return Math.round(amount * 100) / 100;
}
