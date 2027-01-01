"use client";

import Link from "@/components/StoreLink";
import { type ReactNode, useState, useTransition } from "react";

import { addSetupAction } from "@/app/[lang]/cart/actions";

export interface SetupTile {
  id: string;
  name: string;
  href: string;
  price: number;
  why: string;
  image: ReactNode;
}

const kes = (n: number) => `KES ${n.toLocaleString("en-KE")}`;

/**
 * "Complete your setup" on a product page: things that go with it, all ticked,
 * added to the cart in one tap. The server checks each one against the same list.
 */
export function SetupBundle({
  productId,
  mainPrice,
  tiles,
  icons,
  t,
}: {
  productId: string;
  /** This product's price: big-ticket suggestions (Office with a cheap laptop) start unticked. */
  mainPrice: number;
  tiles: SetupTile[];
  icons: { cart: ReactNode; check: ReactNode };
  t: { add: [string, string]; added: string; total: [string, string]; none: string; pick: string };
}) {
  const [chosen, setChosen] = useState<string[]>(tiles.filter((x) => x.price <= mainPrice * 0.15).map((x) => x.id));
  const [pending, start] = useTransition();
  const [state, setState] = useState<{ kind: "idle" | "done" | "error"; message?: string }>({ kind: "idle" });
  const picked = tiles.filter((x) => chosen.includes(x.id));
  const total = picked.reduce((n, x) => n + x.price, 0);
  // [one, many]: "{n}" is the count (strings come from the server, so no functions cross over).
  const plural = ([one, many]: [string, string], n: number) => (n === 1 ? one : many).replace("{n}", String(n));

  const toggle = (id: string) => {
    setState({ kind: "idle" });
    setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));
  };

  return (
    <div className="setup">
      <ul className="setup-tiles">
        {tiles.map((x) => {
          const on = chosen.includes(x.id);
          return (
            <li key={x.id} className={`setup-tile${on ? " is-on" : ""}`}>
              <label className="setup-pick">
                <input type="checkbox" checked={on} onChange={() => toggle(x.id)} aria-label={`${t.pick}: ${x.name}`} />
                <span className="box" aria-hidden="true">
                  {on ? icons.check : null}
                </span>
              </label>
              <span className="setup-thumb">{x.image}</span>
              <span className="setup-text">
                <span className="setup-why">{x.why}</span>
                <Link href={x.href} className="setup-name">
                  {x.name}
                </Link>
                <span className="setup-price">{kes(x.price)}</span>
              </span>
            </li>
          );
        })}
      </ul>
      <div className="setup-foot">
        <span className="setup-total">{picked.length ? plural(t.total, picked.length) : t.none}</span>
        <strong className="setup-sum">{picked.length ? kes(total) : ""}</strong>
        <button
          type="button"
          className={`btn btn-secondary${state.kind === "done" ? " is-done" : ""}`}
          disabled={pending || !picked.length} aria-busy={pending}
          onClick={() =>
            start(async () => {
              const r = await addSetupAction(
                productId,
                picked.map((x) => x.id),
              );
              if (r.status === "added") {
                setState({ kind: "done" });
                if (r.count !== undefined) window.dispatchEvent(new CustomEvent("deed:cart", { detail: { count: r.count, added: picked.map((x) => x.id) } }));
              } else setState({ kind: "error", message: r.message });
            })
          }
        >
          {state.kind === "done" ? icons.check : icons.cart} {state.kind === "done" ? t.added : plural(t.add, picked.length)}
        </button>
      </div>
      {state.kind === "error" ? (
        <p className="form-error" role="alert">
          {state.message}
        </p>
      ) : null}
    </div>
  );
}
