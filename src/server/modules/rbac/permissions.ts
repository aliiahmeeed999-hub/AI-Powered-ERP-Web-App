export const PERMISSIONS = {
  CLIENTS_READ: "clients:read",
  CLIENTS_WRITE: "clients:write",
  CLIENTS_DELETE: "clients:delete",
  PRODUCTS_READ: "products:read",
  PRODUCTS_WRITE: "products:write",
  PRODUCTS_DELETE: "products:delete",
  DOCUMENTS_READ: "documents:read",
  DOCUMENTS_WRITE: "documents:write",
  DOCUMENTS_SEND: "documents:send",
  AI_USE: "ai:use",
  AI_HISTORY: "ai:history",
  DASHBOARD_READ: "dashboard:read",
  ANALYTICS_READ: "analytics:read",
  SETTINGS_READ: "settings:read",
  SETTINGS_WRITE: "settings:write",
  USERS_READ: "users:read",
  USERS_WRITE: "users:write",
  ORGANIZATIONS_READ: "organizations:read",
  ORGANIZATIONS_WRITE: "organizations:write",
  TEAMS_READ: "teams:read",
  TEAMS_WRITE: "teams:write",
  NOTIFICATIONS_READ: "notifications:read",
  BILLING_READ: "billing:read",
  AUDIT_READ: "audit:read",
} as const;

export type PermissionKey = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export function hasPermission(userPermissions: string[], required: string | string[]): boolean {
  const requiredList = Array.isArray(required) ? required : [required];
  if (userPermissions.includes(PERMISSIONS.ORGANIZATIONS_WRITE)) return true;
  return requiredList.every((p) => userPermissions.includes(p));
}

export function hasAnyPermission(userPermissions: string[], required: string[]): boolean {
  if (userPermissions.includes(PERMISSIONS.ORGANIZATIONS_WRITE)) return true;
  return required.some((p) => userPermissions.includes(p));
}
