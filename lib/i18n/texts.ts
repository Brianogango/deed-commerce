import type { Lang } from "./config";
import { withRules } from "../shop-rules";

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
 * version with a missing or extra string. {renewedDays}, {minTopUp} and the like (lib/shop-rules.ts) are
 * filled in each time it is read, so a page shows the rules as the ERP has them now. TODO(content): native-speaker review.
 */
export function texts<E>(t: { en: E; sw: Widen<E> }): Record<Lang, Widen<E>> {
  const all = t as unknown as Record<Lang, Widen<E>>;
  return {
    get en() {
      return withRules(all.en);
    },
    get sw() {
      return withRules(all.sw);
    },
  };
}
