import type { ReactNode } from "react";

/** "Pay {amount}" with a node (an animated amount) in place of the placeholder; one span, so a flex button keeps its spacing. */
export function fill(template: string, key: string, node: ReactNode): ReactNode {
  const i = template.indexOf(`{${key}}`);
  if (i < 0) return template;
  return (
    <span>
      {template.slice(0, i)}
      {node}
      {template.slice(i + key.length + 2)}
    </span>
  );
}
