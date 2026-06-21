import type { ChatIntent } from "./chatTypes.js";
import { intentToDocumentTypes } from "./intentClassifier.js";

const ALLOWED = new Set(["quote", "delivery_note", "invoice"]);

export function normalizeDocumentTypes(types: string[] | undefined): string[] {
  if (!types?.length) return [];
  return [...new Set(types.filter((t) => ALLOWED.has(t)))];
}

/** Infer document types explicitly mentioned in user text (French). */
export function inferDocumentsFromMessage(message: string): string[] {
  const lower = message.toLowerCase();
  const types = new Set<string>();

  if (/\bdevis\b/.test(lower)) types.add("quote");
  if (/\blivraison\b/.test(lower) || /\bbon de livraison\b/.test(lower)) types.add("delivery_note");
  if (/\bfacture\b/.test(lower)) types.add("invoice");

  if (
    lower.includes("chaque client") ||
    /\btous les documents\b/.test(lower) ||
    lower.includes("dossier complet") ||
    (/\bcomplet\b/.test(lower) && types.size >= 2)
  ) {
    return ["quote", "delivery_note", "invoice"];
  }

  if (types.size > 0) return [...types];
  return [];
}

/**
 * Merge document types from extraction, intent entities, conversation text, and intent fallback.
 * Never collapse a multi-document request down to a single intent type (e.g. quote only).
 */
export function resolveDocumentsToCreate(input: {
  intent: ChatIntent;
  entityDocTypes?: string[];
  extractionDocTypes?: string[];
  conversationText: string;
}): string[] {
  const fromExtraction = normalizeDocumentTypes(input.extractionDocTypes);
  const fromEntities = normalizeDocumentTypes(input.entityDocTypes);
  const fromMessage = inferDocumentsFromMessage(input.conversationText);
  const fromIntent = normalizeDocumentTypes(intentToDocumentTypes(input.intent));

  const union = new Set<string>([
    ...fromExtraction,
    ...fromEntities,
    ...fromMessage,
  ]);

  if (union.size >= 2) return [...union];
  if (union.size === 1) return [...union];
  if (fromIntent.length) return fromIntent;
  return ["quote"];
}
