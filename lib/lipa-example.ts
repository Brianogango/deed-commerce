/**
 * An example Lipa Pole Pole split for a price: four equal top-ups, to the nearest shilling, so four of them
 * come to the price (shown as "About KES 5,375 × 4"). A plan has no fixed term and any amount from KES 500
 * can be paid, so this only illustrates the size of each payment.
 */
export const LPP_EXAMPLE_PARTS = 4;

export function lipaExample(price: number): { amount: number; parts: number } | null {
  if (!Number.isFinite(price) || price < 2_000) return null;
  const amount = Math.round(price / LPP_EXAMPLE_PARTS);
  return { amount, parts: LPP_EXAMPLE_PARTS };
}
