import { prisma } from "../../lib/prisma.js";
import { hashPassword } from "../../lib/auth/password.js";
import { ConflictError, NotFoundError } from "../../lib/errors.js";
import type { CreateUserDto, UpdateUserDto } from "./users.dto.js";

const ROLE_LABELS: Record<string, { role: string; roleKey: string }> = {
  owner: { role: "Administrateur", roleKey: "admin" },
  admin: { role: "Administrateur", roleKey: "admin" },
  user: { role: "Utilisateur", roleKey: "user" },
  viewer: { role: "Lecteur", roleKey: "viewer" },
};

const LEGACY_ROLES = [
  {
    role: "Administrateur",
    permissions: ["Accès total", "Gestion utilisateurs", "Configuration système", "Facturation"],
  },
  {
    role: "Utilisateur",
    permissions: ["Créer devis", "Gérer clients", "Voir documents", "Utiliser IA"],
  },
];

function mapMember(user: { id: string; name: string; email: string }, roleSlug: string) {
  const labels = ROLE_LABELS[roleSlug] ?? { role: roleSlug, roleKey: roleSlug };
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: labels.role,
    roleKey: labels.roleKey,
    status: "Actif",
  };
}

export async function listUsers(organizationId: string) {
  const members = await prisma.organizationMember.findMany({
    where: { organizationId },
    include: {
      user: { select: { id: true, email: true, name: true } },
      role: { select: { slug: true } },
    },
    orderBy: { joinedAt: "asc" },
  });

  return {
    users: members.map((m) => mapMember(m.user, m.role.slug)),
    roles: LEGACY_ROLES,
  };
}

export async function createUser(organizationId: string, dto: CreateUserDto) {
  const email = dto.email.trim().toLowerCase();
  const roleSlug = dto.role === "admin" ? "admin" : "user";

  const role = await prisma.role.findUnique({
    where: { organizationId_slug: { organizationId, slug: roleSlug } },
  });
  if (!role) throw new NotFoundError("Rôle introuvable");

  let user = await prisma.user.findUnique({ where: { email } });
  if (user) {
    const existing = await prisma.organizationMember.findUnique({
      where: { organizationId_userId: { organizationId, userId: user.id } },
    });
    if (existing) throw new ConflictError("Cet email est déjà utilisé");
  } else {
    user = await prisma.user.create({
      data: {
        email,
        passwordHash: await hashPassword(dto.password),
        name: dto.name.trim(),
        emailVerified: true,
        emailVerifiedAt: new Date(),
      },
    });
  }

  await prisma.organizationMember.create({
    data: {
      organizationId,
      userId: user.id,
      roleId: role.id,
    },
  });

  return mapMember(user, roleSlug);
}

export async function updateUser(organizationId: string, userId: string, dto: UpdateUserDto) {
  const member = await prisma.organizationMember.findUnique({
    where: { organizationId_userId: { organizationId, userId } },
    include: { user: true, role: true },
  });
  if (!member) throw new NotFoundError("Utilisateur introuvable");

  if (dto.name) {
    await prisma.user.update({ where: { id: userId }, data: { name: dto.name.trim() } });
  }

  if (dto.role) {
    const role = await prisma.role.findUnique({
      where: { organizationId_slug: { organizationId, slug: dto.role } },
    });
    if (!role) throw new NotFoundError("Rôle introuvable");
    await prisma.organizationMember.update({
      where: { organizationId_userId: { organizationId, userId } },
      data: { roleId: role.id },
    });
  }

  const updated = await prisma.organizationMember.findUnique({
    where: { organizationId_userId: { organizationId, userId } },
    include: { user: true, role: true },
  });
  if (!updated) throw new NotFoundError("Utilisateur introuvable");
  return mapMember(updated.user, updated.role.slug);
}
