/**
 * VAT on request: store prices exclude VAT. A company that asks for VAT invoices, or a shopper who
 * ticks "Add VAT" at checkout, pays 16% on each line's ex-VAT price, rounded per line so the ERP's
 * invoice adds up the same. Never on delivery.
 */
export const VAT_RATE = 16;
export const lineVat = (lineTotal: number) => Math.round((lineTotal * VAT_RATE) / 100);
export const linesVat = (lines: { unitPrice: number; quantity: number }[]) => lines.reduce((n, l) => n + lineVat(l.unitPrice * l.quantity), 0);

/** Checkout: the VAT the ERP puts on a cart line's hold lines, where a Deed Care+ plan is a line of its own. */
export const cartLineVat = (l: { lineTotal: number; quantity: number; care?: { priceDelta: number } }) => {
  const care = (l.care?.priceDelta ?? 0) * l.quantity;
  return lineVat(l.lineTotal - care) + (care ? lineVat(care) : 0);
};
export const cartVat = (lines: { lineTotal: number; quantity: number; care?: { priceDelta: number } }[]) => lines.reduce((n, l) => n + cartLineVat(l), 0);
