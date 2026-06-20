export type CommercialDocumentKind = "quote" | "invoice" | "delivery_note";

export function parseDocumentIdParam(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return trimmed;
  try {
    return decodeURIComponent(trimmed).trim();
  } catch {
    return trimmed;
  }
}

function normalizeLegacyId(kind: CommercialDocumentKind, id: string): string {
  const devMatch = id.match(/^DEV-(\d{4})-(\d+)$/i);
  if (devMatch) {
    return `DEVIS ${devMatch[2].padStart(4, "0")}-${devMatch[1].slice(-2)}`;
  }

  const facMatch = id.match(/^FAC-(\d{4})-(\d+)$/i);
  if (facMatch) {
    return `FA ${facMatch[2].padStart(4, "0")}-${facMatch[1].slice(-2)}`;
  }

  const blMatch = id.match(/^BL-(\d{4})-(\d+)$/i);
  if (blMatch) {
    return `BL ${blMatch[2].padStart(4, "0")}-${blMatch[1].slice(-2)}`;
  }

  if (kind === "quote" && id.startsWith("DEV-")) return id.replace(/^DEV-/i, "DEVIS ");
  if (kind === "invoice" && id.startsWith("FAC-")) return id.replace(/^FAC-/i, "FA ");
  if (kind === "delivery_note" && id.startsWith("BL-")) return id.replace(/^BL-/i, "BL ");

  return id;
}

export function documentIdCandidates(kind: CommercialDocumentKind, rawId: string): string[] {
  const decoded = parseDocumentIdParam(rawId);
  const candidates = new Set<string>([decoded, normalizeLegacyId(kind, decoded)]);

  if (decoded.includes("+")) {
    candidates.add(decoded.replace(/\+/g, " "));
  }

  return [...candidates].filter(Boolean);
}

export function routeForDocumentId(id: string): string | null {
  const decoded = parseDocumentIdParam(id);
  if (/^DEVIS\s+\d{4}-\d{2}$/i.test(decoded) || /^DEV-/i.test(decoded)) return "/quotes";
  if (/^FA\s+\d{4}-\d{2}$/i.test(decoded) || /^FAC-/i.test(decoded)) return "/invoices";
  if (/^BL\s+\d{4}-\d{2}$/i.test(decoded) || /^BL-/i.test(decoded)) return "/delivery-notes";
  return null;
}
