import { Icon } from "@/components/Icon";
import { getRequestLang } from "@/lib/i18n/request";

/** Read-only star row; the number is always given in text for screen readers. */
export function Stars({ value, size = 14 }: { value: number; size?: number }) {
  const sw = getRequestLang() === "sw";
  const full = Math.round(value);
  return (
    <span className="stars" style={{ fontSize: size }} role="img" aria-label={sw ? `Nyota ${value} kati ya 5` : `${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Icon key={n} name={n <= full ? "star" : "star-empty"} />
      ))}
    </span>
  );
}
