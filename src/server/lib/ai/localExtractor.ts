import type { BusinessExtraction, BusinessJob } from "../openai.js";
import { inferCategoryFromService } from "../products/inferCategory.js";

function inferDocumentsFromPrompt(prompt: string): string[] {
  const lower = prompt.toLowerCase();
  const types = new Set<string>();

  if (lower.includes("devis")) types.add("quote");
  if (lower.includes("livraison") || lower.includes("bon de livraison")) types.add("delivery_note");
  if (lower.includes("facture")) types.add("invoice");

  if (
    lower.includes("chaque client") ||
    lower.includes("tous") ||
    lower.includes("tout") ||
    lower.includes("complet") ||
    (types.has("quote") && types.has("invoice"))
  ) {
    return ["quote", "delivery_note", "invoice"];
  }

  return types.size > 0 ? [...types] : ["quote", "delivery_note", "invoice"];
}

function parseAmountValue(raw: string): number | null {
  const value = Number(raw.replace(/\s/g, "").replace(",", "."));
  if (Number.isNaN(value) || value <= 0) return null;
  return Math.round(value);
}

function parseAmountHT(prompt: string): number | null {
  const madMatch = prompt.match(/(\d[\d\s.,]*)\s*(?:mad|dh|dirhams?)/i);
  if (madMatch) {
    const value = parseAmountValue(madMatch[1]);
    if (value != null) {
      if (/ht|hors\s+taxe/i.test(prompt)) return value;
      return Math.round(value / 1.2);
    }
  }

  const htMatch = prompt.match(/(?:ht|hors\s+taxe[s]?)\s*[:\s]*(\d[\d\s.,]*)/i);
  if (htMatch) return parseAmountValue(htMatch[1]);

  const numberMatch = prompt.match(/\b(\d{3,})\b/);
  if (numberMatch) return parseAmountValue(numberMatch[1]);

  return null;
}

function buildJob(
  client: string,
  service: string,
  amountHT: number | null,
  address: string | null = null,
  prompt?: string,
): BusinessJob {
  const category = inferCategoryFromService(service);
  const description = buildProductDescription(service, prompt);
  return { client, service, amountHT, address, category, description };
}

function buildProductDescription(service: string, prompt?: string): string {
  if (!prompt?.trim()) return service;

  const sentences = prompt
    .split(/[.!?\n]/)
    .map((part) => part.trim())
    .filter((part) => part.length >= 12);

  const related = sentences.find((sentence) => {
    const lower = sentence.toLowerCase();
    const serviceLower = service.toLowerCase();
    return (
      lower.includes(serviceLower) ||
      /(service|prestation|produit|installation|maintenance|vente|voiture|véhicule)/i.test(lower)
    );
  });

  return related ?? service;
}

function parseBulkJobs(prompt: string): BusinessJob[] {
  const jobs: BusinessJob[] = [];
  const lines = prompt.split(/\n/).map((line) => line.trim()).filter(Boolean);

  const bulkPattern =
    /^[-•*]?\s*(.+?)\s*[—–-]\s*(.+?)\s*[—–-]\s*(\d[\d\s.,]*)\s*(?:mad\s*)?(?:ht)?/i;

  for (const line of lines) {
    const match = line.match(bulkPattern);
    if (!match) continue;
    jobs.push(
      buildJob(match[1].trim(), match[2].trim(), parseAmountValue(match[3]), null, prompt),
    );
  }

  return jobs;
}

function parseVatRate(prompt: string): number {
  const patterns = [
    /tva\s*(?:est|is|:)?\s*(\d+(?:[.,]\d+)?)\s*%/i,
    /(\d+(?:[.,]\d+)?)\s*%\s*(?:de\s+)?tva/i,
    /tva\s*(?:est|is|:)?\s*(\d+(?:[.,]\d+)?)\b/i,
  ];

  for (const pattern of patterns) {
    const match = prompt.match(pattern);
    if (match?.[1]) {
      const pct = Number(match[1].replace(",", "."));
      if (!Number.isNaN(pct) && pct > 0 && pct <= 100) {
        return pct / 100;
      }
    }
  }

  return 0.2;
}

function parseClient(prompt: string): string {
  const patterns = [
    /(?:pour|client)\s+([A-Za-zÀ-ü][A-Za-zÀ-ü0-9\s'-]{1,30})(?:\s+(?:avec|—|-|\d|mad|ht|facture|devis))/i,
    /(?:client\s+)?name\s+is\s+([^.\n,;]+)/i,
    /nom\s+(?:du\s+)?client\s*(?:est|:)?\s*([^.\n,;]+)/i,
    /(?:pour|client|soci[eé]t[eé]|entreprise)\s+([A-ZÀ-Üa-zà-ü][A-Za-zÀ-ü0-9\s&.-]{2,40})/i,
  ];

  for (const pattern of patterns) {
    const match = prompt.match(pattern);
    if (match?.[1]) {
      const name = match[1].trim();
      if (name.length >= 2 && !/^(?:facture|devis|bon|livraison|fais|crée)/i.test(name)) {
        return name;
      }
    }
  }

  const inlineMatch = prompt.match(
    /\b([A-Za-zÀ-ü][A-Za-zÀ-ü0-9'-]{1,25})\s+\d+\s+(?:clim|climatiseur|produit|article)/i,
  );
  if (inlineMatch?.[1]) return inlineMatch[1].trim();

  return "";
}

function parseService(prompt: string): string {
  const carMatch = prompt.match(/(?:selling|vente(?:\s+de)?)\s+(?:a\s+|une\s+|un\s+)?(.{3,60}?)(?:\s+at\s+|\s+à\s+|\s+pour\s+|\s+HT|\s+\d|$)/i);
  if (carMatch?.[1]) return carMatch[1].trim();

  const serviceMatch = prompt.match(
    /(?:service|prestation|installation|maintenance|audit|consultation|réparation|entretien)\s*[:\s-]*(.{5,80})/i,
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

function scoreConfidence(jobs: BusinessJob[], documentsToCreate: string[]): number {
  let score = 50;
  if (jobs.length > 1) score += 10;
  const withClient = jobs.filter((job) => job.client && job.client.length >= 2).length;
  const withAmount = jobs.filter((job) => job.amountHT != null && job.amountHT > 0).length;
  score += Math.round((withClient / jobs.length) * 20);
  score += Math.round((withAmount / jobs.length) * 15);
  if (documentsToCreate.length > 0) score += 5;
  return Math.min(score, 88);
}

/** Rule-based extraction when OpenAI is unavailable (demo / offline mode). */
export function extractBusinessDataLocally(prompt: string): BusinessExtraction {
  const trimmed = prompt.trim();
  const documentsToCreate = inferDocumentsFromPrompt(trimmed);
  const bulkJobs = parseBulkJobs(trimmed);

  const jobs =
    bulkJobs.length > 0
      ? bulkJobs
      : [
          buildJob(
            parseClient(trimmed),
            parseService(trimmed),
            parseAmountHT(trimmed),
            parseAddress(trimmed),
            trimmed,
          ),
        ];

  return {
    jobs,
    vatRate: parseVatRate(trimmed),
    documentsToCreate,
    confidence: scoreConfidence(jobs, documentsToCreate),
  };
}
