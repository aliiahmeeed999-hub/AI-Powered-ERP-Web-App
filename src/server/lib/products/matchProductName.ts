/** Normalize a product label for fuzzy matching: strip accents, punctuation, casing, extra whitespace. */
export function normalizeProductName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function tokenize(normalized: string): string[] {
  return normalized.split(" ").filter(Boolean);
}

/** Jaccard similarity between the token sets of two already-normalized names. 1 = identical set of words. */
function tokenOverlapScore(a: string, b: string): number {
  const tokensA = new Set(tokenize(a));
  const tokensB = new Set(tokenize(b));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;
  let intersection = 0;
  for (const token of tokensA) {
    if (tokensB.has(token)) intersection++;
  }
  const union = tokensA.size + tokensB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export interface MatchCandidate {
  id: string;
  name: string;
}

export interface MatchResult {
  id: string;
  name: string;
  score: number;
}

/** Finds the best matching existing product for a CSV row name, or null if nothing scores high enough to suggest. */
export function findBestNameMatch(
  candidateName: string,
  products: MatchCandidate[],
  minScore = 0.4,
): MatchResult | null {
  const normalizedTarget = normalizeProductName(candidateName);
  if (!normalizedTarget) return null;

  let best: MatchResult | null = null;
  for (const product of products) {
    const normalizedProduct = normalizeProductName(product.name);
    const score =
      normalizedProduct === normalizedTarget ? 1 : tokenOverlapScore(normalizedTarget, normalizedProduct);
    if (score > 0 && (!best || score > best.score)) {
      best = { id: product.id, name: product.name, score };
    }
  }

  return best && best.score >= minScore ? best : null;
}
