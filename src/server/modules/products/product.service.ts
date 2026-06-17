import { prisma } from "../../lib/prisma.js";
import { NotFoundError } from "../../lib/errors.js";
import { mapProduct } from "../../lib/mappers.js";
import type { CreateProductDto, UpdateProductDto } from "./product.dto.js";

function buildSearchFilter(search: string | undefined) {
  if (!search?.trim()) return {};
  const q = search.trim();
  return {
    OR: [
      { name: { contains: q, mode: "insensitive" as const } },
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
  const stockValue = products.reduce((sum, p) => {
    const stock = p.stock === "Illimité" ? 0 : parseInt(p.stock, 10) || 0;
    return sum + stock * p.priceValue;
  }, 0);

  return {
    products,
    stats: {
      total: products.length,
      categories: categories.length,
      stockValue: `${stockValue.toLocaleString("fr-FR")} MAD`,
    },
  };
}

export async function createProduct(organizationId: string, data: CreateProductDto) {
  const row = await prisma.product.create({
    data: {
      organizationId,
      name: data.name.trim(),
      category: data.category.trim(),
      price: data.price,
      stock: data.stock ?? "Illimité",
      status: data.status ?? "Actif",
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
      ...(data.category !== undefined && { category: data.category.trim() }),
      ...(data.price !== undefined && { price: data.price }),
      ...(data.stock !== undefined && { stock: data.stock }),
      ...(data.status !== undefined && { status: data.status }),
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
