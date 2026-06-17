import type { BusinessExtraction } from "../openai.js";

function inferDocumentsFromPrompt(prompt: string): string[] {
  const lower = prompt.toLowerCase();
  const types = new Set<string>();

  if (lower.includes("devis")) types.add("quote");
  if (lower.includes("livraison") || lower.includes("bon de livraison")) types.add("delivery_note");
  if (lower.includes("facture")) types.add("invoice");

  if (
    lower.includes("tous") ||
    lower.includes("tout") ||
    lower.includes("complet") ||
    (types.has("quote") && types.has("invoice"))
  ) {
    return ["quote", "delivery_note", "invoice"];
  }

  return types.size > 0 ? [...types] : ["quote"];
}

function parseAmountHT(prompt: string): number | null {
  const madMatch = prompt.match(/(\d[\d\s.,]*)\s*(?:mad|dh|dirhams?)/i);
  if (madMatch) {
    const value = Number(madMatch[1].replace(/\s/g, "").replace(",", "."));
    if (!Number.isNaN(value) && value > 0) return Math.round(value / 1.2);
  }

  const htMatch = prompt.match(/(?:ht|hors\s+taxe[s]?)\s*[:\s]*(\d[\d\s.,]*)/i);
  if (htMatch) {
    const value = Number(htMatch[1].replace(/\s/g, "").replace(",", "."));
    if (!Number.isNaN(value) && value > 0) return Math.round(value);
  }

  const numberMatch = prompt.match(/\b(\d{3,})\b/);
  if (numberMatch) {
    const value = Number(numberMatch[1]);
    if (!Number.isNaN(value) && value > 0) return Math.round(value / 1.2);
  }

  return null;
}

function parseClient(prompt: string): string {
  const patterns = [
    /(?:pour|client|soci[eé]t[eé]|entreprise)\s+([A-ZÀ-Ü][A-Za-zÀ-ü0-9\s&.-]{2,40})/i,
    /(?:pour|client)\s+([^\n,;.]{3,40})/i,
  ];

  for (const pattern of patterns) {
    const match = prompt.match(pattern);
    if (match?.[1]) return match[1].trim();
  }

  const companyMatch = prompt.match(/\b([A-ZÀ-Ü][A-ZÀ-Ü0-9\s&.-]{2,})\b/);
  if (companyMatch?.[1] && companyMatch[1].length <= 40) return companyMatch[1].trim();

  return "Client Général";
}

function parseService(prompt: string): string {
  const serviceMatch = prompt.match(
    /(?:service|prestation|installation|maintenance|audit|consultation)\s*[:\s-]*(.{5,80})/i,
  );
  if (serviceMatch?.[1]) return serviceMatch[1].trim().replace(/\.$/, "");

  const cleaned = prompt
    .replace(/^(cr[eé]er?|g[eé]n[eé]rer?|faire|nouveau)\s+/i, "")
    .trim();
  if (cleaned.length >= 10) return cleaned.slice(0, 120);

  return "Prestation INFO JOB SERVICE";
}

function parseAddress(prompt: string): string | null {
  const match = prompt.match(/(?:adresse|livraison|[àa])\s+([^.\n]{5,80})/i);
  return match?.[1]?.trim() ?? null;
}

function scoreConfidence(extraction: Omit<BusinessExtraction, "confidence">): number {
  let score = 55;
  if (extraction.client !== "Client Général") score += 15;
  if (extraction.amountHT != null && extraction.amountHT > 0) score += 15;
  if (extraction.service.length > 15) score += 10;
  if (extraction.documentsToCreate.length > 0) score += 5;
  return Math.min(score, 85);
}

/** Rule-based extraction when OpenAI is unavailable (demo / offline mode). */
export function extractBusinessDataLocally(prompt: string): BusinessExtraction {
  const trimmed = prompt.trim();
  const documentsToCreate = inferDocumentsFromPrompt(trimmed);
  const client = parseClient(trimmed);
  const service = parseService(trimmed);
  const amountHT = parseAmountHT(trimmed);
  const address = parseAddress(trimmed);

  const base = {
    client,
    service,
    amountHT,
    address,
    vatRate: 0.2,
    documentsToCreate,
  };

  return {
    ...base,
    confidence: scoreConfidence(base),
  };
}
