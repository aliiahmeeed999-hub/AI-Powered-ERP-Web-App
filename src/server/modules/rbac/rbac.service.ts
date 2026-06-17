import { prisma } from "../../lib/prisma.js";

export async function getUserPermissions(userId: string, organizationId: string): Promise<string[]> {
  const membership = await prisma.organizationMember.findUnique({
    where: { organizationId_userId: { organizationId, userId } },
    include: {
      role: {
        include: {
          permissions: {
            include: { permission: true },
          },
        },
      },
    },
  });

  if (!membership) return [];
  return membership.role.permissions.map((rp: { permission: { key: string } }) => rp.permission.key);
}

export async function getUserMembership(userId: string, organizationId?: string) {
  if (organizationId) {
    return prisma.organizationMember.findUnique({
      where: { organizationId_userId: { organizationId, userId } },
      include: {
        organization: true,
        role: true,
      },
    });
  }

  return prisma.organizationMember.findFirst({
    where: { userId },
    include: {
      organization: true,
      role: true,
    },
    orderBy: { joinedAt: "asc" },
  });
}
