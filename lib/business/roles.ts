/** Business roles (A4.8). */
export type Role = "requester" | "approver" | "finance" | "admin";

export const ROLES: Role[] = ["requester", "approver", "finance", "admin"];
export const ROLE_LABEL: Record<Role, string> = { requester: "Requester", approver: "Approver", finance: "Finance", admin: "Administrator" };

/** §9: anyone who approves purchases or spends company credit needs a second factor. */
export function needsSecondFactor(roles: string[]): boolean {
  return roles.some((r) => r === "approver" || r === "finance" || r === "admin");
}

export function can(roles: string[], what: "request" | "approve" | "pay" | "admin"): boolean {
  if (what === "request") return roles.length > 0;
  if (what === "approve") return roles.includes("approver") || roles.includes("admin");
  if (what === "pay") return roles.includes("finance") || roles.includes("admin");
  return roles.includes("admin");
}

export function mayPurchase(user: { roles: Parameters<typeof can>[0]; organisation: { status: string; erpCompanyId: string | null } }) {
  return user.organisation.status === "active" && !!user.organisation.erpCompanyId && can(user.roles, "request");
}
