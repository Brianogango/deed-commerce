import { Icon } from "@/components/Icon";

/** Read-only star row; the number is always given in text for screen readers. */
export function Stars({ value, size = 14 }: { value: number; size?: number }) {
  const full = Math.round(value);
  return (
    <span className="stars" style={{ fontSize: size }} role="img" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Icon key={n} name={n <= full ? "star" : "star-empty"} />
      ))}
    </span>
  );
}
