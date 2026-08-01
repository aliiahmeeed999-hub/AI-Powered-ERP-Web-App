import type { PrismaClient } from "@prisma/client";
import { loadCatalog } from "./loadCatalog.js";

export interface CatalogSyncResult {
  total: number;
  created: number;
  updated: number;
}

/**
 * Upserts products from catalog.json into the org's catalogue.
 * Matches by `code` when present, otherwise falls back to a case-insensitive
 * name match. Products already in the DB but absent from the JSON are left
 * untouched (never deleted) so this is safe to run against a live catalogue.
 */
export async function syncCatalogForOrganization(
  prisma: PrismaClient,
  organizationId: string,
): Promise<CatalogSyncResult> {
  const catalog = loadCatalog();
  let created = 0;
  let updated = 0;

  for (const item of catalog) {
    const code = item.code?.trim() || null;
    const data = {
      name: item.name,
      description: item.description ?? null,
      category: item.category,
      price: item.price ?? null,
      stock: item.stock ?? "Illimité",
      status: item.status ?? "Actif",
      ...(code ? { code } : {}),
    };

    if (code) {
      const existing = await prisma.product.findFirst({ where: { organizationId, code } });
      if (existing) {
        await prisma.product.update({ where: { id: existing.id }, data });
        updated++;
      } else {
        await prisma.product.create({ data: { ...data, organizationId } });
        created++;
      }
      continue;
    }

    const existing = await prisma.product.findFirst({
      where: { organizationId, name: { equals: item.name, mode: "insensitive" } },
    });
    if (existing) {
      await prisma.product.update({ where: { id: existing.id }, data });
      updated++;
    } else {
      await prisma.product.create({ data: { ...data, organizationId } });
      created++;
    }
  }

  return { total: catalog.length, created, updated };
}
