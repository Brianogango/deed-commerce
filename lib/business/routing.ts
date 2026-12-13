/**
 * Approval routing (A4.2, A4.3, A4.8). The route is calculated from the
 * organisation's rules and shown before submitting. Pure functions.
 */

export interface Rule {
  minAmount: number;
  maxAmount: number | null;
  offCatalogue: boolean;
  steps: string[];
  /** Who approves a step nobody else can, and amounts no active rule covers. */
  fallback?: string | null;
  active: boolean;
}

/** New rules, and rules from before fallbacks existed, fall back to the Managing Director. */
export const DEFAULT_FALLBACK = "Managing Director";

export interface Approver {
  id: string;
  name: string;
  title: string | null;
  roles: string[];
  active: boolean;
  delegateId: string | null;
}

export interface RouteStep {
  position: string;
  approverId: string | null;
  approverName: string | null;
  status: "waiting" | "approved" | "declined" | "asked";
  by?: string;
  at?: string;
  note?: string;
  /** The fallback approver is standing in: for this position, or (null) because no active rule covers the amount. */
  standingInFor?: string | null;
  /** Nobody can approve: only the requester holds the position, or nobody does. */
  gap?: "own_request" | "nobody";
}

/** The rules a new organisation starts with (as in the A4.8 design). Admins can change them. */
export const DEFAULT_RULES: Omit<Rule, "active">[] = [
  { minAmount: 0, maxAmount: 100_000, offCatalogue: false, steps: ["Department head"], fallback: DEFAULT_FALLBACK },
  { minAmount: 100_000, maxAmount: 500_000, offCatalogue: false, steps: ["Department head", "Finance head"], fallback: DEFAULT_FALLBACK },
  { minAmount: 500_000, maxAmount: null, offCatalogue: false, steps: ["Finance head", "Managing Director"], fallback: DEFAULT_FALLBACK },
  { minAmount: 0, maxAmount: null, offCatalogue: true, steps: ["Procurement"], fallback: DEFAULT_FALLBACK },
];

export function pickRule(rules: Rule[], total: number, offCatalogue: boolean): Rule | null {
  const live = rules.filter((r) => r.active);
  if (offCatalogue) {
    const off = live.find((r) => r.offCatalogue);
    if (off) return off;
  }
  return live.find((r) => !r.offCatalogue && total >= r.minAmount && (r.maxAmount === null || total < r.maxAmount)) ?? null;
}

/**
 * Who approves an amount no active rule covers (e.g. KES 400 with the "up to 100k"
 * rule off): the fallback of the nearest active amount rule. The request is never
 * pushed into the next rule up.
 */
export function uncoveredFallback(rules: Rule[], total: number): string {
  const live = rules.filter((r) => r.active && !r.offCatalogue).sort((a, b) => a.minAmount - b.minAmount);
  const nearest = live.find((r) => r.minAmount > total) ?? live[live.length - 1];
  return nearest?.fallback?.trim() || DEFAULT_FALLBACK;
}

/**
 * Resolves a position to an active approver, following delegates of deactivated
 * users. Without one, says why: only the requester holds it, or nobody does.
 */
export function resolveWithReason(position: string, people: Approver[], requesterId: string): { approver: Approver | null; gap?: "own_request" | "nobody" } {
  const holders = people.filter((p) => p.title === position && (p.roles.includes("approver") || p.roles.includes("admin")));
  let requesterHolds = false;
  for (const h of holders) {
    let p: Approver | undefined = h;
    const seen = new Set<string>();
    while (p && !p.active && p.delegateId && !seen.has(p.id)) {
      seen.add(p.id);
      p = people.find((x) => x.id === p!.delegateId);
    }
    if (!p || !p.active) continue;
    // Nobody approves their own request.
    if (p.id === requesterId) requesterHolds = true;
    else return { approver: p };
  }
  return { approver: null, gap: requesterHolds ? "own_request" : "nobody" };
}

export function resolve(position: string, people: Approver[], requesterId: string): Approver | null {
  return resolveWithReason(position, people, requesterId).approver;
}

export function buildRoute(rules: Rule[], people: Approver[], opts: { total: number; offCatalogue: boolean; requesterId: string }): RouteStep[] {
  const rule = pickRule(rules, opts.total, opts.offCatalogue);
  const fallback = rule ? rule.fallback?.trim() || null : uncoveredFallback(rules, opts.total);
  const route: RouteStep[] = [];
  const step = (position: string, a: Approver, standingInFor?: string | null): RouteStep => ({ position, approverId: a.id, approverName: a.name, status: "waiting", ...(standingInFor !== undefined ? { standingInFor } : {}) });
  if (!rule) {
    // No active rule covers the amount: the fallback approver signs it off.
    const r = resolveWithReason(fallback!, people, opts.requesterId);
    route.push(r.approver ? step(fallback!, r.approver, null) : { position: fallback!, approverId: null, approverName: null, status: "waiting", standingInFor: null, gap: r.gap });
  } else {
    for (const position of rule.steps) {
      const r = resolveWithReason(position, people, opts.requesterId);
      if (r.approver) {
        route.push(step(position, r.approver));
        continue;
      }
      const fb = fallback && fallback !== position ? resolve(fallback, people, opts.requesterId) : null;
      route.push(fb ? step(fallback!, fb, position) : { position, approverId: null, approverName: null, status: "waiting", gap: r.gap });
    }
  }
  // One person signs once, e.g. the Managing Director standing in for the Finance head and then signing as MD.
  return route.filter((s, i) => !s.approverId || route.findIndex((x) => x.approverId === s.approverId) === i);
}

/** Why a request can't be sent, in words for the person raising it. */
export function gapMessage(s: RouteStep): string {
  return s.gap === "own_request"
    ? `You can't approve your own request. Ask your administrator to add another ${s.position}, or set a delegate under Users and rules.`
    : `No ${s.position} is set up yet. Your administrator can invite one or change the rule.`;
}

export function currentStep(route: RouteStep[]): number {
  return route.findIndex((s) => s.status !== "approved");
}

export function routeSummary(route: RouteStep[]): string {
  return route.map(stepLabel).join(", then ");
}

export function stepLabel(s: RouteStep): string {
  if (!s.approverName) return `${s.position} (nobody can approve)`;
  if (s.standingInFor === null) return `${s.approverName} (${s.position}, as no active rule covers this amount)`;
  if (s.standingInFor) return `${s.approverName} (${s.position}, standing in for ${s.standingInFor})`;
  return `${s.approverName} (${s.position})`;
}

/**
 * What an administrator should know about an active rule on Users and rules:
 * steps nobody can approve, or that one person holds alone (so their own
 * requests need the fallback). `blocking` means requests would be stuck.
 */
export function ruleWarnings(rule: Rule, people: Approver[]): { text: string; blocking: boolean }[] {
  if (!rule.active) return [];
  const fallback = rule.fallback?.trim() || null;
  const fb = fallback ? resolve(fallback, people, "") : null;
  const out: { text: string; blocking: boolean }[] = [];
  for (const position of rule.steps) {
    const first = resolve(position, people, "");
    if (!first) {
      out.push(
        fb && fallback !== position
          ? { text: `No one can approve as ${position}, so ${fb.name} (${fallback}) approves instead.`, blocking: false }
          : { text: `No one can approve as ${position}${fallback && fallback !== position ? ` and no ${fallback} is set up` : ""}. Requests under this rule can't be sent.`, blocking: true },
      );
    } else if (!resolve(position, people, first.id) && !(fb && fb.id !== first.id)) {
      out.push({ text: `${first.name} is the only ${position}, so their own requests can't be approved. Add another ${position}, a delegate or a fallback approver.`, blocking: true });
    }
  }
  return out;
}
