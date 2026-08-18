export interface DocumentLineItem {
  code?: string;
  label: string;
  quantity?: number | null;
  unitPrice?: number | null;
  total?: number | null;
  isSection?: boolean;
}

export type StoredLineItem = {
  code?: string;
  description?: string;
  label?: string;
  quantity?: number;
  unitPrice?: number;
  total?: number;
  isSection?: boolean;
};

export function normalizeStoredItem(item: StoredLineItem): DocumentLineItem {
  return {
    code: item.code,
    label: item.label ?? item.description ?? "",
    quantity: item.quantity,
    unitPrice: item.unitPrice,
    total: item.total,
    isSection: item.isSection,
  };
}

function isGenericServiceLine(stored: StoredLineItem[], service: string): boolean {
  if (stored.length !== 1) return false;
  const item = stored[0];
  if (item.isSection || item.code) return false;

  // Only treat a single line as an auto-generated summary (safe to discard and rebuild
  // from `service` + `amountHT`) when its own numbers already collapse to exactly that
  // shape: quantity 1, unit price === total. A real structured line — e.g. quantity 3 at
  // 199 MAD, or quantity 1 with a discount making unitPrice != total — must never be
  // discarded just because its label happens to equal the auto-derived service summary,
  // which it always will for a genuinely single-line document (the summary is literally
  // built from that line's own description).
  const quantity = item.quantity ?? 1;
  const unitPrice = item.unitPrice ?? item.total ?? 0;
  const total = item.total ?? 0;
  if (quantity !== 1 || Math.abs(unitPrice - total) >= 0.01) return false;

  const label = (item.label ?? item.description ?? "").trim().toLowerCase();
  const svc = service.trim().toLowerCase();
  if (!label || !svc) return false;

  return label === svc;
}

function mentionsLaborOrDeplacement(text: string): boolean {
  const normalized = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  return (
    /main\s*d['']?\s*oeuvre|main\s*d['']?\s*o\.?\s*e\.?/.test(normalized) ||
    /deplacement|manutention/.test(normalized)
  );
}

function buildSimpleLineItems(service: string, amountHT: number): DocumentLineItem[] {
  const label = service.trim().toUpperCase() || "PRESTATION";
  return [{ label, quantity: 1, unitPrice: amountHT, total: amountHT }];
}

export function shouldUseStoredLineItems(
  stored: StoredLineItem[] | null | undefined,
  service: string,
  type: "quote" | "invoice" | "delivery_note",
): stored is StoredLineItem[] {
  if (!stored?.length) return false;
  if (type === "delivery_note") {
    if (isGenericServiceLine(stored, service)) return false;
    return true;
  }
  if (isGenericServiceLine(stored, service)) return false;
  if (stored.length > 1) return true;
  const item = stored[0];
  return Boolean(
    item.isSection ||
      item.code ||
      item.label?.trim() ||
      item.description?.trim(),
  );
}

function zeroDeliveryPrices(items: DocumentLineItem[]): DocumentLineItem[] {
  return items.map((item) => ({
    ...item,
    unitPrice: item.isSection ? null : 0,
    total: item.isSection ? null : 0,
  }));
}

function buildDeliveryNoteTemplate(service: string): DocumentLineItem[] {
  const productLine = service.trim().toUpperCase() || "CARTE COMMANDE CAISSE";

  if (!mentionsLaborOrDeplacement(service)) {
    return [{ label: productLine, quantity: 1, unitPrice: 0, total: 0 }];
  }

  return [
    { label: "FOURNITURE ET POSE", isSection: true },
    { label: productLine, quantity: 1, unitPrice: 0, total: 0 },
    { label: "MAIN D'OEUVRE DEPLACEMENT ET MANUTENTION", quantity: 1, unitPrice: 0, total: 0 },
    { label: "FICHE CONNECTEUR", quantity: 1, unitPrice: 0, total: 0 },
  ];
}

export function buildTemplateLineItems(
  service: string,
  amountHT: number,
  type: "quote" | "invoice" | "delivery_note",
  stored?: StoredLineItem[] | null,
): DocumentLineItem[] {
  if (type === "delivery_note") {
    if (shouldUseStoredLineItems(stored, service, type)) {
      return zeroDeliveryPrices(stored.map(normalizeStoredItem));
    }
    return buildDeliveryNoteTemplate(service);
  }

  if (shouldUseStoredLineItems(stored, service, type)) {
    return stored.map(normalizeStoredItem);
  }

  const upperService = service.toUpperCase();
  const includeLabor = mentionsLaborOrDeplacement(service);

  if (type === "quote") {
    if (!includeLabor) {
      return buildSimpleLineItems(service, amountHT);
    }

    return [
      {
        label: `FOURNITURE ET POSE\t${upperService}\nMAIN D'ŒUVRE\nDEPLACEMENT ET MANUTENTION`,
        quantity: 1,
        unitPrice: amountHT,
        total: amountHT,
      },
    ];
  }

  if (!includeLabor) {
    return buildSimpleLineItems(service, amountHT);
  }

  const labor = Math.round(amountHT * (300 / 1800) * 100) / 100;
  const material = Math.max(Math.round((amountHT - labor) * 100) / 100, 0);

  return [
    { label: `FOURNITURE ET POSE\n${upperService}`, isSection: true },
    { code: "", label: upperService, quantity: 1, unitPrice: material, total: material },
    { label: "MAIN D'ŒUVRE ET DEPLAC", quantity: 1, unitPrice: labor, total: labor },
  ];
}

export function computeLineTotals(items: DocumentLineItem[], vatRate = 0.2) {
  const totalHT = Math.round(
    items.reduce((sum, item) => sum + (item.isSection ? 0 : item.total ?? 0), 0) * 100,
  ) / 100;
  const vat = Math.round(totalHT * vatRate * 100) / 100;
  const totalTTC = Math.round((totalHT + vat) * 100) / 100;
  return { totalHT, vat, totalTTC, vatRate };
}
