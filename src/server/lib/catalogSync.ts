import type { PrismaClient } from "@prisma/client";
import { loadCatalog } from "./loadCatalog.js";

export async function syncCatalogForOrganization(
  prisma: PrismaClient,
  organizationId: string,
) {
  const catalog = loadCatalog();
  await prisma.product.deleteMany({ where: { organizationId } });
  for (const item of catalog) {
    await prisma.product.create({
      data: {
        organizationId,
        name: item.name,
        description: item.description ?? null,
        category: item.category,
        price: item.price,
        stock: item.stock ?? "Illimité",
        status: item.status ?? "Actif",
      },
    });
  }
  return catalog.length;
}
