/**
 * Approval routing (A4.2, A4.3, A4.8). The route is calculated from the
 * organisation's rules and shown before submitting. Pure functions.
 */

export interface Rule {
  minAmount: number;
  maxAmount: number | null;
  offCatalogue: boolean;
  steps: string[];
  active: boolean;
}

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
}

/** The rules a new organisation starts with (as in the A4.8 design). Admins can change them. */
export const DEFAULT_RULES: Omit<Rule, "active">[] = [
  { minAmount: 0, maxAmount: 100_000, offCatalogue: false, steps: ["Department head"] },
  { minAmount: 100_000, maxAmount: 500_000, offCatalogue: false, steps: ["Department head", "Finance head"] },
  { minAmount: 500_000, maxAmount: null, offCatalogue: false, steps: ["Finance head", "Managing Director"] },
  { minAmount: 0, maxAmount: null, offCatalogue: true, steps: ["Procurement"] },
];

export function pickRule(rules: Rule[], total: number, offCatalogue: boolean): Rule | null {
  const live = rules.filter((r) => r.active);
  if (offCatalogue) {
    const off = live.find((r) => r.offCatalogue);
    if (off) return off;
  }
  return live.find((r) => !r.offCatalogue && total >= r.minAmount && (r.maxAmount === null || total < r.maxAmount)) ?? null;
}

/** Resolves a position to an active approver, following delegates of deactivated users. */
export function resolve(position: string, people: Approver[], requesterId: string): Approver | null {
  const holders = people.filter((p) => p.title === position && (p.roles.includes("approver") || p.roles.includes("admin")));
  for (const h of holders) {
    let p: Approver | undefined = h;
    const seen = new Set<string>();
    while (p && !p.active && p.delegateId && !seen.has(p.id)) {
      seen.add(p.id);
      p = people.find((x) => x.id === p!.delegateId);
    }
    // Nobody approves their own request.
    if (p && p.active && p.id !== requesterId) return p;
  }
  return null;
}

export function buildRoute(rules: Rule[], people: Approver[], opts: { total: number; offCatalogue: boolean; overBudget: boolean; requesterId: string }): RouteStep[] {
  const rule = pickRule(rules, opts.total, opts.offCatalogue);
  const positions = [...(rule?.steps ?? ["Finance head"])];
  // A4.9: requests over the remaining budget need Finance approval.
  if (opts.overBudget && !positions.includes("Finance head")) positions.push("Finance head");
  return positions.map((position) => {
    const a = resolve(position, people, opts.requesterId);
    return { position, approverId: a?.id ?? null, approverName: a?.name ?? null, status: "waiting" };
  });
}

export function currentStep(route: RouteStep[]): number {
  return route.findIndex((s) => s.status !== "approved");
}

export function routeSummary(route: RouteStep[]): string {
  return route.map((s) => (s.approverName ? `${s.approverName} (${s.position})` : `${s.position} (not set up yet)`)).join(", then ");
}
