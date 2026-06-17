import { prisma } from "../../lib/prisma.js";
import { NotFoundError } from "../../lib/errors.js";
import { formatAmountMad } from "../../lib/formatters.js";
import { mapClient } from "../../lib/mappers.js";
import type { CreateClientDto, UpdateClientDto } from "./client.dto.js";

function buildSearchFilter(search: string | undefined) {
  if (!search?.trim()) return {};
  const q = search.trim();
  return {
    OR: [
      { name: { contains: q, mode: "insensitive" as const } },
      { company: { contains: q, mode: "insensitive" as const } },
      { email: { contains: q, mode: "insensitive" as const } },
      { city: { contains: q, mode: "insensitive" as const } },
    ],
  };
}

export async function listClients(organizationId: string, search?: string) {
  const rows = await prisma.client.findMany({
    where: { organizationId, ...buildSearchFilter(search) },
    orderBy: { company: "asc" },
  });

  const clients = rows.map(mapClient);
  const stats = {
    total: clients.length,
    active: clients.filter((c) => c.status === "Actif").length,
    averageRevenue: clients.length
      ? formatAmountMad(clients.reduce((s, c) => s + c.revenueValue, 0) / clients.length)
      : "0 MAD",
  };

  return { clients, stats };
}

export async function getClient(organizationId: string, id: string) {
  const row = await prisma.client.findFirst({ where: { id, organizationId } });
  if (!row) throw new NotFoundError("Client introuvable");
  return mapClient(row);
}

export async function createClient(organizationId: string, data: CreateClientDto) {
  const row = await prisma.client.create({
    data: {
      organizationId,
      name: data.name.trim(),
      company: data.company.trim(),
      phone: data.phone?.trim() || null,
      email: data.email?.trim() || null,
      city: data.city?.trim() || null,
      address: data.address?.trim() || null,
      status: data.status ?? "Actif",
    },
  });
  return mapClient(row);
}

export async function updateClient(organizationId: string, id: string, data: UpdateClientDto) {
  const existing = await prisma.client.findFirst({ where: { id, organizationId } });
  if (!existing) throw new NotFoundError("Client introuvable");

  const row = await prisma.client.update({
    where: { id },
    data: {
      ...(data.name !== undefined && { name: data.name.trim() }),
      ...(data.company !== undefined && { company: data.company.trim() }),
      ...(data.phone !== undefined && { phone: data.phone?.trim() || null }),
      ...(data.email !== undefined && { email: data.email?.trim() || null }),
      ...(data.city !== undefined && { city: data.city?.trim() || null }),
      ...(data.address !== undefined && { address: data.address?.trim() || null }),
      ...(data.status !== undefined && { status: data.status }),
    },
  });
  return mapClient(row);
}

export async function deleteClient(organizationId: string, id: string) {
  const existing = await prisma.client.findFirst({ where: { id, organizationId } });
  if (!existing) throw new NotFoundError("Client introuvable");
  await prisma.client.delete({ where: { id } });
  return { ok: true };
}

export async function findClientByCompany(organizationId: string, company: string) {
  return prisma.client.findFirst({
    where: { organizationId, company: { equals: company, mode: "insensitive" } },
  });
}
