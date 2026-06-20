import { prisma } from "../prisma.js";
import { mapClient } from "../mappers.js";
import { mapProduct } from "../mappers.js";

export interface ClientMatchOption {
  id: string;
  label: string;
  company: string;
  name: string;
  score: number;
}

export interface ProductMatchOption {
  id: string;
  label: string;
  name: string;
  price: number;
  score: number;
}

export function normalizeForMatch(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function similarityScore(query: string, target: string): number {
  const q = normalizeForMatch(query);
  const t = normalizeForMatch(target);
  if (!q || !t) return 0;
  if (q === t) return 100;
  if (t.includes(q) || q.includes(t)) return 85;
  const qTokens = q.split(" ");
  const tTokens = t.split(" ");
  const overlap = qTokens.filter((token) => tTokens.some((tTok) => tTok.includes(token) || token.includes(tTok)));
  if (overlap.length === 0) return 0;
  return Math.round((overlap.length / Math.max(qTokens.length, 1)) * 70);
}

export async function searchClientMatches(
  organizationId: string,
  query: string,
  limit = 5,
): Promise<ClientMatchOption[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const rows = await prisma.client.findMany({
    where: {
      organizationId,
      OR: [
        { company: { contains: trimmed, mode: "insensitive" } },
        { name: { contains: trimmed, mode: "insensitive" } },
      ],
    },
    take: 20,
    orderBy: { company: "asc" },
  });

  const scored = rows
    .map((row) => {
      const mapped = mapClient(row);
      const score = Math.max(
        similarityScore(trimmed, mapped.company),
        similarityScore(trimmed, mapped.name),
      );
      return {
        id: mapped.id,
        label: mapped.company,
        company: mapped.company,
        name: mapped.name,
        score,
      };
    })
    .filter((item) => item.score >= 40)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  return scored;
}

export async function searchProductMatches(
  organizationId: string,
  query: string,
  priceHint?: number | null,
  limit = 5,
): Promise<ProductMatchOption[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const rows = await prisma.product.findMany({
    where: {
      organizationId,
      OR: [
        { name: { contains: trimmed, mode: "insensitive" } },
        { description: { contains: trimmed, mode: "insensitive" } },
      ],
    },
    take: 20,
    orderBy: { name: "asc" },
  });

  const scored = rows
    .map((row) => {
      const mapped = mapProduct(row);
      const priceValue = mapped.priceValue ?? 0;
      let score = Math.max(
        similarityScore(trimmed, mapped.name),
        similarityScore(trimmed, mapped.description ?? ""),
      );
      if (priceHint != null && priceValue != null) {
        const diff = Math.abs(priceValue - priceHint);
        if (diff <= 1) score += 15;
        else if (diff <= priceValue * 0.05) score += 10;
      }
      return {
        id: mapped.id,
        label: mapped.name,
        name: mapped.name,
        price: priceValue,
        score,
      };
    })
    .filter((item) => item.score >= 35)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  return scored;
}

export function needsClientDisambiguation(
  matches: ClientMatchOption[],
  selectedClientId?: string | null,
): boolean {
  if (selectedClientId) return false;
  return matches.length > 1;
}

export function needsProductDisambiguation(
  matches: ProductMatchOption[],
  selectedProductId?: string | null,
): boolean {
  if (selectedProductId) return false;
  return matches.length >= 1;
}
