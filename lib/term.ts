/** A length of cover in words: whole years as years, the rest as months ("3 years", "6 months", "1 month"). */
export function termText(months: number, lang: string = "en"): string {
  const years = months > 0 && months % 12 === 0;
  const n = years ? months / 12 : months;
  if (lang === "sw") return years ? `${n === 1 ? "Mwaka" : "Miaka"} ${n}` : `${n === 1 ? "Mwezi" : "Miezi"} ${n}`;
  return `${n} ${years ? "year" : "month"}${n === 1 ? "" : "s"}`;
}
