export const ROLES = ["admin", "manager", "supervisor", "worker"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_HOME: Record<Role, string> = {
  admin: "/admin",
  manager: "/manager",
  supervisor: "/supervisor",
  worker: "/worker",
};

/** The page a user lands on after login, based on their role from /api/me/. */
export function homeFor(role: string | undefined): string {
  return ROLES.includes(role as Role) ? ROLE_HOME[role as Role] : "/login";
}
