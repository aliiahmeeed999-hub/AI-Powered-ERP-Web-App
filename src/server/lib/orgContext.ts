import { AuthorizationError } from "./errors.js";

export function requireOrganizationId(organizationId: string | undefined): string {
  if (!organizationId) {
    throw new AuthorizationError("Organisation requise pour cette opération");
  }
  return organizationId;
}
