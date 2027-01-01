import Link from "@/components/StoreLink";

import type { AiCard } from "@/lib/ai/assistant";

export const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w)\}/g, (_, k: string) => v[k] ?? "");

/** Every product the assistant names links to its page (A1.7). */
export function Linked({ text, cards }: { text: string; cards: AiCard[] }) {
  const names = [...new Map(cards.map((c) => [c.name, c])).values()].sort((a, b) => b.name.length - a.name.length);
  if (!names.length) return <>{text}</>;
  const re = new RegExp(`(${names.map((c) => c.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "g");
  return (
    <>
      {text.split(re).map((part, i) => {
        const c = names.find((x) => x.name === part);
        return c ? (
          <Link key={i} href={c.href} prefetch={false}>
            {part}
          </Link>
        ) : (
          part
        );
      })}
    </>
  );
}

