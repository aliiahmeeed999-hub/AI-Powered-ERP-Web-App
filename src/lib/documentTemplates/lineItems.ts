export interface DocumentLineItem {
  code?: string;
  label: string;
  quantity?: number | null;
  unitPrice?: number | null;
  total?: number | null;
  isSection?: boolean;
}

type StoredLineItem = {
  code?: string;
  description?: string;
  label?: string;
  quantity?: number;
  unitPrice?: number;
  total?: number;
  isSection?: boolean;
};

function normalizeStoredItem(item: StoredLineItem): DocumentLineItem {
  return {
    code: item.code,
    label: item.label ?? item.description ?? "",
    quantity: item.quantity,
    unitPrice: item.unitPrice,
    total: item.total,
    isSection: item.isSection,
  };
}

export function buildTemplateLineItems(
  service: string,
  amountHT: number,
  type: "quote" | "invoice" | "delivery_note",
  stored?: StoredLineItem[] | null,
): DocumentLineItem[] {
  if (stored?.length) {
    return stored.map(normalizeStoredItem);
  }

  const upperService = service.toUpperCase();

  if (type === "delivery_note") {
    return [
      { label: `FOURNITURE ET POSE\t${upperService}`, quantity: 1, unitPrice: 0, total: 0 },
      { label: "CAISSE 1\tMAIN D'ŒUVRE", quantity: null, unitPrice: 0, total: 0 },
      { label: "DEPLACEMENT ET MANUTENTION", quantity: 1, unitPrice: 0, total: 0 },
      { label: "FICHE CONNECTEUR", quantity: 1, unitPrice: 0, total: 0 },
    ];
  }

  if (type === "quote") {
    return [
      {
        label: `FOURNITURE ET POSE\t${upperService}\nMAIN D'ŒUVRE\nDEPLACEMENT ET MANUTENTION`,
        quantity: 1,
        unitPrice: amountHT,
        total: amountHT,
      },
    ];
  }

  const labor = Math.round(amountHT * (300 / 1800));
  const material = Math.max(amountHT - labor, 0);

  return [
    { label: `FOURNITURE ET POSE\n${upperService}`, isSection: true },
    { code: "", label: upperService, quantity: 1, unitPrice: material, total: material },
    { label: "MAIN D'ŒUVRE ET DEPLAC", quantity: 1, unitPrice: labor, total: labor },
  ];
}

export function computeLineTotals(items: DocumentLineItem[]) {
  const totalHT = items.reduce((sum, item) => sum + (item.total ?? 0), 0);
  const vat = Math.round(totalHT * 0.2 * 100) / 100;
  const totalTTC = Math.round((totalHT + vat) * 100) / 100;
  return { totalHT, vat, totalTTC };
}
