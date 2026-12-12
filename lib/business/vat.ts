/** VAT for companies that ask for VAT invoices: 16% on each line's ex-VAT price, rounded per line so the ERP's invoice adds up the same. */
export const VAT_RATE = 16;
export const lineVat = (lineTotal: number) => Math.round((lineTotal * VAT_RATE) / 100);
export const linesVat = (lines: { unitPrice: number; quantity: number }[]) => lines.reduce((n, l) => n + lineVat(l.unitPrice * l.quantity), 0);
