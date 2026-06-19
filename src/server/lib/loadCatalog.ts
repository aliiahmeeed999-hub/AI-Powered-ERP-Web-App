import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

export interface CatalogItem {
  name: string;
  description?: string;
  category: string;
  price: number;
  stock?: string;
  status?: string;
}

const catalogPath = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "..",
  "prisma",
  "data",
  "catalog.json",
);

export function loadCatalog(): CatalogItem[] {
  const raw = fs.readFileSync(catalogPath, "utf-8");
  return JSON.parse(raw) as CatalogItem[];
}
