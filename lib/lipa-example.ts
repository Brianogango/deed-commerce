/**
 * An example Lipa Pole Pole split for a price: four top-ups, each rounded up to KES 500 (the smallest
 * top-up). A plan has no fixed term, so this is only an illustration of the size of each payment.
 */
export const LPP_EXAMPLE_PARTS = 4;

export function lipaExample(price: number): { amount: number; parts: number } | null {
  if (!Number.isFinite(price) || price < 2_000) return null;
  const amount = Math.ceil(price / LPP_EXAMPLE_PARTS / 500) * 500;
  return { amount, parts: LPP_EXAMPLE_PARTS };
}
