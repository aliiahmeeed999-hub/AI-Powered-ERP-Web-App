import type { Request, Response, NextFunction } from "express";
import { createRequire } from "module";
import { fileURLToPath } from "url";
import { isPostgresEnabled } from "../config/env.js";
import { AuthenticationError } from "../lib/errors.js";
import { verifyAccessToken, toLegacyUser } from "../lib/auth/tokens.js";

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        email: string;
        name: string;
        role: string;
        organizationId?: string;
        organizationSlug?: string;
        permissions?: string[];
      };
      accessToken?: string;
    }
  }
}

export function authenticate(req: Request, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    next(new AuthenticationError());
    return;
  }

  const token = header.slice(7);

  if (isPostgresEnabled) {
    try {
      const payload = verifyAccessToken(token);
      req.user = toLegacyUser(payload);
      req.accessToken = token;
      next();
      return;
    } catch {
      next(new AuthenticationError("Session invalide ou expirée"));
      return;
    }
  }

  next(new AuthenticationError());
}

/** Falls back to legacy JS auth when PostgreSQL is disabled */
export async function authenticateHybrid(req: Request, res: Response, next: NextFunction): Promise<void> {
  if (isPostgresEnabled) {
    return authenticate(req, res, next);
  }

  const require = createRequire(fileURLToPath(import.meta.url));
  try {
    const { requireAuth } = require("../../../server/middleware/auth.js") as {
      requireAuth: (req: Request, res: Response, next: NextFunction) => void;
    };
    return requireAuth(req, res, next);
  } catch {
    next(new AuthenticationError());
  }
}
