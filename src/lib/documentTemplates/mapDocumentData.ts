import type { InfoJobDocumentData } from "@/app/components/documents/InfoJobDocumentSheet";
import { normalizeStoredItem, type StoredLineItem } from "./lineItems";

type BaseDocument = {
  id: string;
  client: string;
  date: string;
  service?: string | null;
  clientPhone?: string | null;
  clientIce?: string | null;
  contactName?: string | null;
  lineItems?: StoredLineItem[] | null;
};

function normalizeLineItems(items?: StoredLineItem[] | null) {
  if (!items?.length) return undefined;
  return items.map(normalizeStoredItem);
}

export function mapQuoteToDocument(
  quote: BaseDocument & { amountHT?: number | null; amountTTC?: number | null; vatRate?: number | null },
): InfoJobDocumentData {
  const vatRate =
    quote.vatRate ??
    (quote.amountHT && quote.amountTTC && quote.amountHT > 0
      ? Math.round(((quote.amountTTC - quote.amountHT) / quote.amountHT) * 10000) / 10000
      : undefined);

  return {
    type: "quote",
    id: quote.id,
    client: quote.client,
    clientIce: quote.clientIce,
    contactName: quote.contactName,
    contactPhone: quote.clientPhone,
    date: quote.date,
    service: quote.service,
    amountHT: quote.amountHT ?? undefined,
    amountTTC: quote.amountTTC ?? undefined,
    vatRate,
    lineItems: normalizeLineItems(quote.lineItems),
  };
}

export function mapInvoiceToDocument(
  invoice: BaseDocument & {
    total?: number | null;
    amountHT?: number | null;
    amountTTC?: number | null;
    vatRate?: number | null;
    dueDate?: string | null;
  },
): InfoJobDocumentData {
  const amountTTC = invoice.amountTTC ?? invoice.total ?? 0;
  const amountHT = invoice.amountHT ?? undefined;
  const vatRate = invoice.vatRate ?? undefined;

  return {
    type: "invoice",
    id: invoice.id,
    client: invoice.client,
    clientIce: invoice.clientIce,
    contactName: invoice.contactName,
    contactPhone: invoice.clientPhone,
    date: invoice.date,
    dueDate: invoice.dueDate,
    service: invoice.service,
    amountHT,
    amountTTC,
    vatRate,
    lineItems: normalizeLineItems(invoice.lineItems),
  };
}

export function mapOrderToDocument(
  order: BaseDocument & { amountHT?: number | null; amountTTC?: number | null },
): InfoJobDocumentData {
  return {
    type: "quote",
    id: order.id,
    client: order.client,
    clientIce: order.clientIce,
    contactName: order.contactName,
    contactPhone: order.clientPhone,
    date: order.date,
    service: order.service,
    amountHT: order.amountHT ?? undefined,
    amountTTC: order.amountTTC ?? undefined,
    lineItems: normalizeLineItems(order.lineItems),
  };
}

export function mapDeliveryNoteToDocument(
  note: BaseDocument & { driver?: string | null; address?: string | null },
): InfoJobDocumentData {
  const lineItems =
    note.lineItems && note.lineItems.length > 0
      ? normalizeLineItems(note.lineItems)
      : note.service
        ? [normalizeStoredItem({ description: note.service, quantity: 1, unitPrice: 0, total: 0 })]
        : undefined;

  return {
    type: "delivery_note",
    id: note.id,
    client: note.client,
    clientIce: note.clientIce,
    contactName: note.contactName,
    contactPhone: note.clientPhone,
    date: note.date,
    service: note.service,
    driver: note.driver,
    address: note.address,
    amountHT: 0,
    amountTTC: 0,
    lineItems,
  };
}
