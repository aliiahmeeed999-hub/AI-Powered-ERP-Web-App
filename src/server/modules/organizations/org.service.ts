import { prisma } from "../../lib/prisma.js";
import { hashPassword } from "../../lib/auth/password.js";
import { ConflictError, NotFoundError, AuthorizationError } from "../../lib/errors.js";
import type { CreateTeamDto, InviteMemberDto, UpdateOrganizationDto } from "./org.dto.js";

export async function getOrganization(organizationId: string) {
  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
    include: {
      subscriptions: true,
      _count: { select: { members: true, teams: true, clients: true } },
    },
  });
  if (!org) throw new NotFoundError("Organisation introuvable");
  return org;
}

export async function updateOrganization(organizationId: string, dto: UpdateOrganizationDto) {
  return prisma.organization.update({
    where: { id: organizationId },
    data: {
      ...(dto.name !== undefined ? { name: dto.name } : {}),
      ...(dto.legalName !== undefined ? { legalName: dto.legalName } : {}),
    },
  });
}

export async function listMembers(organizationId: string) {
  const members = await prisma.organizationMember.findMany({
    where: { organizationId },
    include: {
      user: { select: { id: true, email: true, name: true, status: true, createdAt: true } },
      role: { select: { id: true, name: true, slug: true } },
    },
    orderBy: { joinedAt: "asc" },
  });

  return {
    users: members.map((m: (typeof members)[number]) => ({
      id: m.user.id,
      name: m.user.name,
      email: m.user.email,
      role: m.role.slug === "owner" ? "admin" : m.role.slug,
      status: m.user.status === "ACTIVE" ? "Actif" : "Inactif",
      isOwner: m.isOwner,
    })),
    roles: await listRoles(organizationId),
  };
}

export async function listRoles(organizationId: string) {
  const roles = await prisma.role.findMany({
    where: { organizationId },
    include: { permissions: { include: { permission: true } } },
  });

  return roles.map((r: (typeof roles)[number]) => ({
    role: r.slug,
    name: r.name,
    permissions: r.permissions.map((p: (typeof r.permissions)[number]) => p.permission.key),
  }));
}

export async function inviteMember(organizationId: string, dto: InviteMemberDto, invitedBy: string) {
  const email = dto.email.trim().toLowerCase();
  const role = await prisma.role.findUnique({
    where: { organizationId_slug: { organizationId, slug: dto.roleSlug } },
  });
  if (!role) throw new NotFoundError("Rôle introuvable");

  let user = await prisma.user.findUnique({ where: { email } });
  if (user) {
    const existing = await prisma.organizationMember.findUnique({
      where: { organizationId_userId: { organizationId, userId: user.id } },
    });
    if (existing) throw new ConflictError("Cet utilisateur appartient déjà à l'organisation");
  } else {
    user = await prisma.user.create({
      data: {
        email,
        name: dto.name.trim(),
        passwordHash: await hashPassword(dto.password),
        status: "ACTIVE",
      },
    });
  }

  await prisma.organizationMember.create({
    data: { organizationId, userId: user.id, roleId: role.id },
  });

  await prisma.auditLog.create({
    data: {
      organizationId,
      userId: invitedBy,
      action: "user.invited",
      resource: "user",
      resourceId: user.id,
      metadata: { email, role: dto.roleSlug },
    },
  });

  return { id: user.id, email: user.email, name: user.name, role: dto.roleSlug };
}

export async function listTeams(organizationId: string) {
  return prisma.team.findMany({
    where: { organizationId },
    include: {
      members: {
        include: { user: { select: { id: true, name: true, email: true } } },
      },
    },
    orderBy: { createdAt: "asc" },
  });
}

export async function createTeam(organizationId: string, dto: CreateTeamDto, createdBy: string) {
  const team = await prisma.team.create({
    data: {
      organizationId,
      name: dto.name.trim(),
      description: dto.description,
      members: dto.memberIds?.length
        ? { create: dto.memberIds.map((userId) => ({ userId })) }
        : undefined,
    },
    include: { members: { include: { user: { select: { id: true, name: true, email: true } } } } },
  });

  await prisma.auditLog.create({
    data: {
      organizationId,
      userId: createdBy,
      action: "team.created",
      resource: "team",
      resourceId: team.id,
    },
  });

  return team;
}

export async function addTeamMember(organizationId: string, teamId: string, userId: string) {
  const team = await prisma.team.findFirst({ where: { id: teamId, organizationId } });
  if (!team) throw new NotFoundError("Équipe introuvable");

  const member = await prisma.organizationMember.findUnique({
    where: { organizationId_userId: { organizationId, userId } },
  });
  if (!member) throw new AuthorizationError("L'utilisateur n'appartient pas à cette organisation");

  return prisma.teamMember.upsert({
    where: { teamId_userId: { teamId, userId } },
    update: {},
    create: { teamId, userId },
  });
}

export async function listPermissions() {
  return prisma.permission.findMany({ orderBy: [{ module: "asc" }, { key: "asc" }] });
}
