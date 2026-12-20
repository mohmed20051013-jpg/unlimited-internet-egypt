export type RoleKey = "SUPER_ADMIN" | "SECURITY_ADMIN" | "MODERATOR" | "ANALYTICS_VIEWER";

export type Permission =
  | "participations:read"
  | "participations:review"
  | "security:read"
  | "security:manage"
  | "emergency:toggle"
  | "admins:manage"
  | "audit:read"
  | "analytics:read"
  | "export:read"
  | "settings:manage";

const ALL: Permission[] = [
  "participations:read",
  "participations:review",
  "security:read",
  "security:manage",
  "emergency:toggle",
  "admins:manage",
  "audit:read",
  "analytics:read",
  "export:read",
  "settings:manage"
];

export const ROLE_PERMISSIONS: Record<RoleKey, readonly Permission[]> = {
  SUPER_ADMIN: ALL,
  SECURITY_ADMIN: ["participations:read", "security:read", "security:manage", "emergency:toggle", "audit:read", "analytics:read"],
  MODERATOR: ["participations:read", "participations:review", "analytics:read"],
  ANALYTICS_VIEWER: ["analytics:read", "export:read"]
};

export function can(role: string, permission: Permission): boolean {
  const perms = ROLE_PERMISSIONS[role as RoleKey];
  return !!perms && perms.includes(permission);
}

/** Actions that must be re-confirmed with a fresh TOTP code even inside a valid session. */
export const SENSITIVE_ACTIONS = ["emergency:toggle", "admins:manage", "export:read", "settings:manage", "participations:reject"] as const;
