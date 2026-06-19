import { prisma } from "../../lib/prisma.js";
import { NotFoundError } from "../../lib/errors.js";
import { mapProduct } from "../../lib/mappers.js";
import { syncCatalogForOrganization } from "../../lib/catalogSync.js";
import { resolveProductFields } from "../../lib/products/inferCategory.js";
import type { BusinessJob } from "../../lib/openai.js";
import type { CreateProductDto, UpdateProductDto } from "./product.dto.js";

export interface ProductsSyncResult {
  created: number;
  updated: number;
  productIds: string[];
}

function buildSearchFilter(search: string | undefined) {
  if (!search?.trim()) return {};
  const q = search.trim();
  return {
    OR: [
      { name: { contains: q, mode: "insensitive" as const } },
      { description: { contains: q, mode: "insensitive" as const } },
      { category: { contains: q, mode: "insensitive" as const } },
    ],
  };
}

export async function listProducts(organizationId: string, search?: string) {
  const rows = await prisma.product.findMany({
    where: { organizationId, ...buildSearchFilter(search) },
    orderBy: { name: "asc" },
  });

  const products = rows.map(mapProduct);
  const categories = [...new Set(products.map((p) => p.category))];

  return {
    products,
    stats: {
      total: products.length,
      categories: categories.length,
    },
  };
}

export async function createProduct(organizationId: string, data: CreateProductDto) {
  const row = await prisma.product.create({
    data: {
      organizationId,
      name: data.name.trim(),
      description: data.description?.trim() || null,
      category: data.category.trim(),
      price: data.price,
      stock: "Illimité",
      status: "Actif",
    },
  });
  return mapProduct(row);
}

export async function updateProduct(organizationId: string, id: string, data: UpdateProductDto) {
  const existing = await prisma.product.findFirst({ where: { id, organizationId } });
  if (!existing) throw new NotFoundError("Produit introuvable");

  const row = await prisma.product.update({
    where: { id },
    data: {
      ...(data.name !== undefined && { name: data.name.trim() }),
      ...(data.description !== undefined && { description: data.description.trim() || null }),
      ...(data.category !== undefined && { category: data.category.trim() }),
      ...(data.price !== undefined && { price: data.price }),
    },
  });
  return mapProduct(row);
}

export async function deleteProduct(organizationId: string, id: string) {
  const existing = await prisma.product.findFirst({ where: { id, organizationId } });
  if (!existing) throw new NotFoundError("Produit introuvable");
  await prisma.product.delete({ where: { id } });
  return { ok: true };
}

export async function syncCatalogFromFile(organizationId: string) {
  await syncCatalogForOrganization(prisma, organizationId);
  return listProducts(organizationId);
}

/** Upsert products/services extracted from AI jobs into the catalogue. */
export async function upsertProductsFromJobs(
  organizationId: string,
  jobs: BusinessJob[],
): Promise<ProductsSyncResult> {
  const seen = new Set<string>();
  const productIds: string[] = [];
  let created = 0;
  let updated = 0;

  for (const job of jobs) {
    const { name, category, description, price } = resolveProductFields(job);
    if (!name) continue;

    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    const existing = await prisma.product.findFirst({
      where: {
        organizationId,
        name: { equals: name, mode: "insensitive" },
      },
    });

    if (existing) {
      const row = await prisma.product.update({
        where: { id: existing.id },
        data: {
          category,
          description,
          ...(price > 0 ? { price } : {}),
        },
      });
      productIds.push(row.id);
      updated++;
      continue;
    }

    const row = await prisma.product.create({
      data: {
        organizationId,
        name,
        description,
        category,
        price,
        stock: "Illimité",
        status: "Actif",
      },
    });
    productIds.push(row.id);
    created++;
  }

  return { created, updated, productIds };
}
