import type { Product } from "@/types/products";
import { apiFetch } from "./api";

export interface ProductsResponse {
  products: Product[];
  stats: { total: number; categories: number };
}

export async function fetchProducts(search?: string): Promise<ProductsResponse> {
  const q = search ? `?search=${encodeURIComponent(search)}` : "";
  return apiFetch<ProductsResponse>(`/products${q}`);
}

export async function createProduct(
  data: Partial<Product> & { priceValue?: number | null },
): Promise<Product> {
  return apiFetch<Product>("/products", {
    method: "POST",
    body: JSON.stringify({
      code: data.code || undefined,
      name: data.name,
      description: data.description,
      category: data.category,
      price: data.priceValue ?? null,
    }),
  });
}

export async function updateProduct(
  id: string,
  data: Partial<Product> & { priceValue?: number | null },
): Promise<Product> {
  return apiFetch<Product>(`/products/${id}`, {
    method: "PATCH",
    body: JSON.stringify({
      ...(data.code !== undefined && { code: data.code || null }),
      ...(data.name !== undefined && { name: data.name }),
      ...(data.description !== undefined && { description: data.description }),
      ...(data.category !== undefined && { category: data.category }),
      ...(data.priceValue !== undefined && { price: data.priceValue }),
    }),
  });
}

export async function deleteProduct(id: string): Promise<void> {
  return apiFetch(`/products/${id}`, { method: "DELETE" });
}

export async function syncCatalogFromFile(): Promise<ProductsResponse> {
  return apiFetch<ProductsResponse>("/products/sync-catalog", { method: "POST" });
}

export interface ImportPreviewRow {
  code: string;
  name: string;
  price: number | null;
  suggestion: { productId: string; productName: string; productCode: string | null; score: number } | null;
  codeOwner: { productId: string; productName: string } | null;
}

export interface ImportApplyPayload {
  assignments: Array<{ code: string; productId: string }>;
  creates: Array<{ code: string; name: string; category?: string | null; price?: number | null }>;
}

export interface ImportApplyResult {
  assigned: number;
  created: number;
  errors: Array<{ code: string; message: string }>;
}

export async function previewProductCodeImport(
  rows: Array<{ code: string; name: string; price: number | null }>,
): Promise<ImportPreviewRow[]> {
  return apiFetch<ImportPreviewRow[]>("/products/import/preview", {
    method: "POST",
    body: JSON.stringify({ rows }),
  });
}

export async function applyProductCodeImport(payload: ImportApplyPayload): Promise<ImportApplyResult> {
  return apiFetch<ImportApplyResult>("/products/import/apply", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
