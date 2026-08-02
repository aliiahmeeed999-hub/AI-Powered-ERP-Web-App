import { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { ConflictError, NotFoundError } from "../../lib/errors.js";
import { mapProduct } from "../../lib/mappers.js";
import { syncCatalogForOrganization } from "../../lib/catalogSync.js";
import { resolveProductFields } from "../../lib/products/inferCategory.js";
import { findBestNameMatch } from "../../lib/products/matchProductName.js";
import type { BusinessJob } from "../../lib/openai.js";
import type { CreateProductDto, ImportApplyDto, ImportPreviewDto, UpdateProductDto } from "./product.dto.js";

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
  const categories = [...new Set(products.map((p) => p.category).filter((c): c is string => !!c))];

  return {
    products,
    stats: {
      total: products.length,
      categories: categories.length,
    },
  };
}

export async function createProduct(organizationId: string, data: CreateProductDto) {
  try {
    const row = await prisma.product.create({
      data: {
        organizationId,
        code: data.code?.trim() || null,
        name: data.name.trim(),
        description: data.description?.trim() || null,
        category: data.category?.trim() || null,
        price: data.price ?? null,
        stock: "Illimité",
        status: "Actif",
      },
    });
    return mapProduct(row);
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      throw new ConflictError(`Le code « ${data.code} » est déjà utilisé par un autre produit`);
    }
    throw err;
  }
}

export async function updateProduct(organizationId: string, id: string, data: UpdateProductDto) {
  const existing = await prisma.product.findFirst({ where: { id, organizationId } });
  if (!existing) throw new NotFoundError("Produit introuvable");

  try {
    const row = await prisma.product.update({
      where: { id },
      data: {
        ...(data.code !== undefined && { code: data.code?.trim() || null }),
        ...(data.name !== undefined && { name: data.name.trim() }),
        ...(data.description !== undefined && { description: data.description.trim() || null }),
        ...(data.category !== undefined && { category: data.category?.trim() || null }),
        ...(data.price !== undefined && { price: data.price }),
      },
    });
    return mapProduct(row);
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      throw new ConflictError(`Le code « ${data.code} » est déjà utilisé par un autre produit`);
    }
    throw err;
  }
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

export interface ImportPreviewRow {
  code: string;
  name: string;
  price: number | null;
  suggestion: { productId: string; productName: string; productCode: string | null; score: number } | null;
  codeOwner: { productId: string; productName: string } | null;
}

/** Suggests, for each CSV row, the best-matching existing product by name, without writing anything. */
export async function previewProductCodeImport(
  organizationId: string,
  rows: ImportPreviewDto["rows"],
): Promise<ImportPreviewRow[]> {
  const products = await prisma.product.findMany({ where: { organizationId } });
  const byCode = new Map(products.filter((p) => p.code).map((p) => [p.code as string, p]));

  return rows.map((row) => {
    const match = findBestNameMatch(row.name, products);
    const codeOwner = byCode.get(row.code) ?? null;
    return {
      code: row.code,
      name: row.name,
      price: row.price ?? null,
      suggestion: match
        ? {
            productId: match.id,
            productName: match.name,
            productCode: products.find((p) => p.id === match.id)?.code ?? null,
            score: Math.round(match.score * 100) / 100,
          }
        : null,
      codeOwner:
        codeOwner && codeOwner.id !== match?.id
          ? { productId: codeOwner.id, productName: codeOwner.name }
          : null,
    };
  });
}

export interface ImportApplyResult {
  assigned: number;
  created: number;
  errors: Array<{ code: string; message: string }>;
}

/** Applies confirmed code assignments and new-product creations from the import review screen. */
export async function applyProductCodeImport(
  organizationId: string,
  data: ImportApplyDto,
): Promise<ImportApplyResult> {
  let assigned = 0;
  let created = 0;
  const errors: Array<{ code: string; message: string }> = [];

  for (const assignment of data.assignments) {
    const product = await prisma.product.findFirst({
      where: { id: assignment.productId, organizationId },
    });
    if (!product) {
      errors.push({ code: assignment.code, message: "Produit introuvable" });
      continue;
    }
    try {
      await prisma.product.update({ where: { id: product.id }, data: { code: assignment.code } });
      assigned++;
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        errors.push({
          code: assignment.code,
          message: `Le code « ${assignment.code} » est déjà utilisé par un autre produit`,
        });
      } else {
        throw err;
      }
    }
  }

  for (const item of data.creates) {
    try {
      await prisma.product.create({
        data: {
          organizationId,
          code: item.code,
          name: item.name,
          category: item.category?.trim() || null,
          price: item.price ?? null,
          stock: "Illimité",
          status: "Actif",
        },
      });
      created++;
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        errors.push({
          code: item.code,
          message: `Le code « ${item.code} » est déjà utilisé par un autre produit`,
        });
      } else {
        throw err;
      }
    }
  }

  return { assigned, created, errors };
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
