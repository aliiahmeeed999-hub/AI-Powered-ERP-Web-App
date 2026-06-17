import type { InfoJobDocumentData } from "@/app/components/documents/InfoJobDocumentSheet";

type DocumentLineItem = {
  code?: string;
  description?: string;
  label?: string;
  quantity?: number;
  unitPrice?: number;
  total?: number;
  isSection?: boolean;
};

type BaseDocument = {
  id: string;
  client: string;
  date: string;
  service?: string | null;
  clientPhone?: string | null;
  clientIce?: string | null;
  lineItems?: DocumentLineItem[] | null;
};

export function mapQuoteToDocument(
  quote: BaseDocument & { amountHT?: number | null; amountTTC?: number | null },
): InfoJobDocumentData {
  return {
    type: "quote",
    id: quote.id,
    client: quote.client,
    clientIce: quote.clientIce,
    contactPhone: quote.clientPhone,
    date: quote.date,
    service: quote.service,
    amountHT: quote.amountHT ?? undefined,
    amountTTC: quote.amountTTC ?? undefined,
    lineItems: quote.lineItems,
  };
}

export function mapInvoiceToDocument(
  invoice: BaseDocument & { total?: number | null },
): InfoJobDocumentData {
  const amountTTC = invoice.total ?? 0;
  const amountHT = Math.round((amountTTC / 1.2) * 100) / 100;
  return {
    type: "invoice",
    id: invoice.id,
    client: invoice.client,
    clientIce: invoice.clientIce,
    contactPhone: invoice.clientPhone,
    date: invoice.date,
    service: invoice.service,
    amountHT,
    amountTTC,
    lineItems: invoice.lineItems,
  };
}

export function mapDeliveryNoteToDocument(note: BaseDocument): InfoJobDocumentData {
  return {
    type: "delivery_note",
    id: note.id,
    client: note.client,
    clientIce: note.clientIce,
    contactPhone: note.clientPhone,
    date: note.date,
    service: note.service,
    amountHT: 0,
    amountTTC: 0,
    lineItems: note.lineItems,
  };
}
