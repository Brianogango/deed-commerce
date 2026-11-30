import type { Lang } from "./config";

/** Same shape, any wording: what a translation of T must look like. */
export type Widen<T> = T extends string
  ? string
  : T extends (...a: infer A) => string
    ? (...a: A) => string
    : T extends readonly (infer U)[]
      ? readonly Widen<U>[]
      : { [K in keyof T]: Widen<T[K]> };

/**
 * Page-local text in both languages. The type checker refuses a Kiswahili
 * version with a missing or extra string. TODO(content): native-speaker review.
 */
export function texts<E>(t: { en: E; sw: Widen<E> }): Record<Lang, Widen<E>> {
  return t as unknown as Record<Lang, Widen<E>>;
}
