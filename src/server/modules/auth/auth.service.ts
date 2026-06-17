import { prisma } from "../../lib/prisma.js";
import type { Prisma } from "@prisma/client";
import { hashPassword, verifyPassword, hashToken, verifyTokenHash } from "../../lib/auth/password.js";
import {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  generateSecureToken,
} from "../../lib/auth/tokens.js";
import { env } from "../../config/env.js";
import {
  AuthenticationError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from "../../lib/errors.js";
import { getUserMembership, getUserPermissions } from "../rbac/rbac.service.js";
import type { LoginDto, RegisterDto, UpdateProfileDto } from "./auth.dto.js";

function slugify(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48) || "organization";
}

async function buildAuthResponse(userId: string, organizationId: string, meta?: { userAgent?: string; ip?: string }) {
  const membership = await prisma.organizationMember.findUnique({
    where: { organizationId_userId: { organizationId, userId } },
    include: { organization: true, role: true, user: true },
  });

  if (!membership) throw new NotFoundError("Organisation introuvable");

  const permissions = await getUserPermissions(userId, organizationId);
  const roleSlug = membership.role.slug;

  const accessToken = signAccessToken({
    sub: membership.user.id,
    email: membership.user.email,
    name: membership.user.name,
    role: roleSlug,
    organizationId: membership.organization.id,
    organizationSlug: membership.organization.slug,
    permissions,
  });

  const refreshTokenRaw = generateSecureToken(48);
  const refreshJti = generateSecureToken(16);
  const refreshTokenSigned = signRefreshToken(userId, refreshJti);

  const refreshExpiresMs = parseDuration(env.JWT_REFRESH_EXPIRES_IN);
  await prisma.refreshToken.create({
    data: {
      userId,
      tokenHash: hashToken(refreshTokenRaw),
      expiresAt: new Date(Date.now() + refreshExpiresMs),
      userAgent: meta?.userAgent,
      ipAddress: meta?.ip,
    },
  });

  return {
    token: accessToken,
    accessToken,
    refreshToken: refreshTokenRaw,
    refreshTokenSigned,
    user: {
      id: membership.user.id,
      email: membership.user.email,
      name: membership.user.name,
      role: roleSlug === "owner" ? "admin" : roleSlug,
      organizationId: membership.organization.id,
      organizationSlug: membership.organization.slug,
      organizationName: membership.organization.name,
      permissions,
      created_at: membership.user.createdAt.toISOString(),
    },
  };
}

function parseDuration(duration: string): number {
  const match = duration.match(/^(\d+)([smhd])$/);
  if (!match) return 7 * 24 * 60 * 60 * 1000;
  const value = parseInt(match[1], 10);
  const unit = match[2];
  const multipliers: Record<string, number> = { s: 1000, m: 60000, h: 3600000, d: 86400000 };
  return value * (multipliers[unit] ?? 86400000);
}

export async function loginUser(dto: LoginDto, meta?: { userAgent?: string; ip?: string }) {
  const email = dto.email.trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || user.status !== "ACTIVE") {
    throw new AuthenticationError("Identifiants invalides");
  }

  const valid = await verifyPassword(dto.password, user.passwordHash);
  if (!valid) throw new AuthenticationError("Identifiants invalides");

  let membership = await getUserMembership(user.id);
  if (dto.organizationSlug) {
    const org = await prisma.organization.findUnique({ where: { slug: dto.organizationSlug } });
    if (org) {
      membership = await getUserMembership(user.id, org.id);
    }
  }

  if (!membership) throw new AuthenticationError("Aucune organisation associée");

  await prisma.activityLog.create({
    data: {
      organizationId: membership.organizationId,
      userId: user.id,
      action: "auth.login",
      entityType: "user",
      entityId: user.id,
    },
  });

  return buildAuthResponse(user.id, membership.organizationId, meta);
}

export async function registerUser(dto: RegisterDto, meta?: { userAgent?: string; ip?: string }) {
  const email = dto.email.trim().toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) throw new ConflictError("Cet email est déjà utilisé");

  const orgName = dto.organizationName?.trim() || `${dto.name.trim()} Organization`;
  let slug = slugify(orgName);
  const slugTaken = await prisma.organization.findUnique({ where: { slug } });
  if (slugTaken) slug = `${slug}-${Date.now().toString(36)}`;

  const passwordHash = await hashPassword(dto.password);

  const result = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    const organization = await tx.organization.create({
      data: { name: orgName, slug, legalName: orgName },
    });

    let ownerRole = await tx.role.findUnique({
      where: { organizationId_slug: { organizationId: organization.id, slug: "owner" } },
    });

    if (!ownerRole) {
      const allPermissions = await tx.permission.findMany();
      ownerRole = await tx.role.create({
        data: {
          organizationId: organization.id,
          name: "Owner",
          slug: "owner",
          isSystem: true,
          permissions: {
            create: allPermissions.map((p: { id: string }) => ({ permissionId: p.id })),
          },
        },
      });

      for (const roleSlug of ["admin", "user", "viewer"] as const) {
        const permKeys: Record<string, string[]> = {
          admin: allPermissions.map((p) => p.key),
          user: ["clients:read", "clients:write", "products:read", "documents:read", "documents:write", "ai:use", "dashboard:read", "notifications:read"],
          viewer: ["clients:read", "products:read", "documents:read", "dashboard:read"],
        };
        const role = await tx.role.create({
          data: {
            organizationId: organization.id,
            name: roleSlug.charAt(0).toUpperCase() + roleSlug.slice(1),
            slug: roleSlug,
            isSystem: true,
          },
        });
        for (const key of permKeys[roleSlug]) {
          const perm = allPermissions.find((p: { key: string; id: string }) => p.key === key);
          if (perm) {
            await tx.rolePermission.create({ data: { roleId: role.id, permissionId: perm.id } });
          }
        }
      }
    }

    const user = await tx.user.create({
      data: {
        email,
        passwordHash,
        name: dto.name.trim(),
        emailVerified: false,
      },
    });

    await tx.organizationMember.create({
      data: {
        organizationId: organization.id,
        userId: user.id,
        roleId: ownerRole.id,
        isOwner: true,
      },
    });

    await tx.team.create({
      data: {
        organizationId: organization.id,
        name: "Équipe principale",
        members: { create: { userId: user.id } },
      },
    });

    await tx.subscription.create({
      data: { organizationId: organization.id, plan: "trial", status: "TRIAL" },
    });

    return { user, organization };
  });

  return buildAuthResponse(result.user.id, result.organization.id, meta);
}

export async function refreshAccessToken(refreshTokenRaw: string, meta?: { userAgent?: string; ip?: string }) {
  const tokens = await prisma.refreshToken.findMany({
    where: { revokedAt: null, expiresAt: { gt: new Date() } },
    include: { user: true },
  });

  const matched = tokens.find((t: { tokenHash: string; userId: string }) => verifyTokenHash(refreshTokenRaw, t.tokenHash));
  if (!matched) throw new AuthenticationError("Refresh token invalide");

  await prisma.refreshToken.update({
    where: { id: matched.id },
    data: { revokedAt: new Date() },
  });

  const membership = await getUserMembership(matched.userId);
  if (!membership) throw new AuthenticationError("Organisation introuvable");

  return buildAuthResponse(matched.userId, membership.organizationId, meta);
}

export async function logoutUser(refreshTokenRaw?: string, userId?: string) {
  if (refreshTokenRaw) {
    const tokens = await prisma.refreshToken.findMany({ where: { revokedAt: null } });
    const matched = tokens.find((t: { id: string; tokenHash: string }) => verifyTokenHash(refreshTokenRaw, t.tokenHash));
    if (matched) {
      await prisma.refreshToken.update({ where: { id: matched.id }, data: { revokedAt: new Date() } });
    }
  } else if (userId) {
    await prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
}

export async function getCurrentUser(userId: string, organizationId?: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new NotFoundError("Utilisateur introuvable");

  const membership = await getUserMembership(userId, organizationId);
  if (!membership) throw new NotFoundError("Organisation introuvable");

  const permissions = await getUserPermissions(userId, membership.organizationId);

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: membership.role.slug === "owner" ? "admin" : membership.role.slug,
    organizationId: membership.organization.id,
    organizationSlug: membership.organization.slug,
    organizationName: membership.organization.name,
    permissions,
    created_at: user.createdAt.toISOString(),
  };
}

export async function updateUserProfile(userId: string, dto: UpdateProfileDto) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new NotFoundError("Utilisateur introuvable");

  if (dto.name !== undefined) {
    if (!dto.name.trim()) throw new ValidationError("Le nom est requis");
    await prisma.user.update({ where: { id: userId }, data: { name: dto.name.trim() } });
  }

  if (dto.newPassword) {
    if (!dto.currentPassword) throw new ValidationError("Mot de passe actuel requis");
    const valid = await verifyPassword(dto.currentPassword, user.passwordHash);
    if (!valid) throw new AuthenticationError("Mot de passe actuel incorrect");
    const passwordHash = await hashPassword(dto.newPassword);
    await prisma.user.update({ where: { id: userId }, data: { passwordHash } });
  }

  return getCurrentUser(userId);
}
