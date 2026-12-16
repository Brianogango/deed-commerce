const KES = new Intl.NumberFormat("en-KE", { maximumFractionDigits: 0 });

/** The amount on the payment button must always match the current order. */
export function Kes({ value, className }: { value: number; className?: string }) {
  return <span className={className ? "kes " + className : "kes"}>KES {KES.format(value)}</span>;
}
