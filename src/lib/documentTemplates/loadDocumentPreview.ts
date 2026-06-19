import type { InfoJobDocumentData } from "@/app/components/documents/InfoJobDocumentSheet";
import {
  fetchDeliveryNote,
  fetchInvoice,
  fetchQuote,
} from "@/services/documentService";
import {
  mapDeliveryNoteToDocument,
  mapInvoiceToDocument,
  mapQuoteToDocument,
} from "./mapDocumentData";

export type DocumentPreviewType = "quote" | "invoice" | "delivery_note";

export async function loadDocumentPreview(
  type: DocumentPreviewType,
  id: string,
): Promise<InfoJobDocumentData> {
  switch (type) {
    case "quote": {
      const quote = await fetchQuote(id);
      return mapQuoteToDocument(quote);
    }
    case "invoice": {
      const invoice = await fetchInvoice(id);
      return mapInvoiceToDocument(invoice);
    }
    case "delivery_note": {
      const note = await fetchDeliveryNote(id);
      return mapDeliveryNoteToDocument(note);
    }
  }
}
