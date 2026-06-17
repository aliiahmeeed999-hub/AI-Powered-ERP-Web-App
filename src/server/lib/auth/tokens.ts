import crypto from "crypto";
import jwt, { type SignOptions } from "jsonwebtoken";
import { env, requireJwtSecrets } from "../../config/env.js";

export interface AccessTokenPayload {
  sub: string;
  email: string;
  name: string;
  role: string;
  organizationId: string;
  organizationSlug: string;
  permissions: string[];
  type: "access";
}

export interface RefreshTokenPayload {
  sub: string;
  jti: string;
  type: "refresh";
}

export function generateSecureToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("hex");
}

export function signAccessToken(payload: Omit<AccessTokenPayload, "type">): string {
  const { accessSecret } = requireJwtSecrets();
  const options: SignOptions = { expiresIn: env.JWT_ACCESS_EXPIRES_IN as SignOptions["expiresIn"] };
  return jwt.sign({ ...payload, type: "access" }, accessSecret, options);
}

export function signRefreshToken(userId: string, jti: string): string {
  const { refreshSecret } = requireJwtSecrets();
  const options: SignOptions = { expiresIn: env.JWT_REFRESH_EXPIRES_IN as SignOptions["expiresIn"] };
  return jwt.sign({ sub: userId, jti, type: "refresh" } satisfies RefreshTokenPayload, refreshSecret, options);
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  const { accessSecret } = requireJwtSecrets();
  const payload = jwt.verify(token, accessSecret) as AccessTokenPayload;
  if (payload.type !== "access") throw new Error("Invalid token type");
  return payload;
}

export function verifyRefreshToken(token: string): RefreshTokenPayload {
  const { refreshSecret } = requireJwtSecrets();
  const payload = jwt.verify(token, refreshSecret) as RefreshTokenPayload;
  if (payload.type !== "refresh") throw new Error("Invalid token type");
  return payload;
}

/** Legacy-compatible payload for SQLite routes during migration */
export function toLegacyUser(payload: AccessTokenPayload) {
  return {
    id: payload.sub,
    email: payload.email,
    name: payload.name,
    role: payload.role === "owner" ? "admin" : payload.role,
    organizationId: payload.organizationId,
    permissions: payload.permissions,
  };
}
