import type { Request, Response, NextFunction } from "express";
import { AuthorizationError } from "../lib/errors.js";
import { hasPermission, hasAnyPermission } from "../modules/rbac/permissions.js";

export function authorize(...requiredPermissions: string[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const permissions = req.user?.permissions ?? [];
    const role = req.user?.role ?? "";

    if (role === "admin" || role === "owner") {
      next();
      return;
    }

    if (requiredPermissions.length === 0) {
      next();
      return;
    }

    const allowed =
      requiredPermissions.length === 1
        ? hasPermission(permissions, requiredPermissions[0])
        : hasAnyPermission(permissions, requiredPermissions);

    if (!allowed) {
      next(new AuthorizationError());
      return;
    }

    next();
  };
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  const role = req.user?.role ?? "";
  if (role !== "admin" && role !== "owner") {
    next(new AuthorizationError("Accès administrateur requis"));
    return;
  }
  next();
}
