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

export async function createProduct(data: Partial<Product> & { priceValue?: number }): Promise<Product> {
  return apiFetch<Product>("/products", {
    method: "POST",
    body: JSON.stringify({
      name: data.name,
      description: data.description,
      category: data.category,
      price: data.priceValue,
    }),
  });
}

export async function updateProduct(id: string, data: Partial<Product> & { priceValue?: number }): Promise<Product> {
  return apiFetch<Product>(`/products/${id}`, {
    method: "PATCH",
    body: JSON.stringify({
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
