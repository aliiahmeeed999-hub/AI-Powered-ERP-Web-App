import type { DeliveryNote, Invoice, Quote } from "@/types/documents";
import { apiFetch } from "./api";

function documentIdPath(base: string, id: string, suffix = ""): string {
  return `${base}/${encodeURIComponent(id)}${suffix}`;
}

export async function fetchQuotes(search?: string): Promise<Quote[]> {
  const q = search ? `?search=${encodeURIComponent(search)}` : "";
  return apiFetch<Quote[]>(`/documents/quotes${q}`);
}

export async function fetchQuote(id: string): Promise<Quote> {
  return apiFetch<Quote>(documentIdPath("/documents/quotes", id));
}

export async function convertQuote(id: string, target: "invoice"): Promise<Invoice>;
export async function convertQuote(id: string, target: "delivery_note"): Promise<DeliveryNote>;
export async function convertQuote(id: string, target: "invoice" | "delivery_note" = "invoice"): Promise<Invoice | DeliveryNote> {
  return apiFetch(documentIdPath("/documents/quotes", id, "/convert"), {
    method: "POST",
    body: JSON.stringify({ target }),
  });
}

export async function deleteQuote(id: string): Promise<void> {
  await apiFetch(documentIdPath("/documents/quotes", id), { method: "DELETE" });
}

export async function deleteInvoice(id: string): Promise<void> {
  await apiFetch(documentIdPath("/documents/invoices", id), { method: "DELETE" });
}

export async function deleteDeliveryNote(id: string): Promise<void> {
  await apiFetch(documentIdPath("/documents/delivery-notes", id), { method: "DELETE" });
}

export interface UpdateDocumentDetailsInput {
  newId?: string;
  date?: string;
  clientId?: string;
  client?: string;
  clientIce?: string;
  service?: string;
  status?: string;
  dueDate?: string;
  vatRate?: number;
  amountHT?: number;
  amountTTC?: number;
  driver?: string;
  address?: string;
}

export async function updateQuote(id: string, data: UpdateDocumentDetailsInput): Promise<Quote> {
  return apiFetch<Quote>(documentIdPath("/documents/quotes", id), {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}

export async function updateInvoice(id: string, data: UpdateDocumentDetailsInput): Promise<Invoice> {
  return apiFetch<Invoice>(documentIdPath("/documents/invoices", id), {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}

export async function updateDeliveryNote(
  id: string,
  data: UpdateDocumentDetailsInput,
): Promise<DeliveryNote> {
  return apiFetch<DeliveryNote>(documentIdPath("/documents/delivery-notes", id), {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}

export async function fetchDeliveryNotes(search?: string): Promise<DeliveryNote[]> {
  const q = search ? `?search=${encodeURIComponent(search)}` : "";
  return apiFetch<DeliveryNote[]>(`/documents/delivery-notes${q}`);
}

export async function fetchDeliveryNote(id: string): Promise<DeliveryNote> {
  return apiFetch<DeliveryNote>(documentIdPath("/documents/delivery-notes", id));
}

export async function fetchInvoices(search?: string): Promise<Invoice[]> {
  const q = search ? `?search=${encodeURIComponent(search)}` : "";
  return apiFetch<Invoice[]>(`/documents/invoices${q}`);
}

export async function fetchInvoice(id: string): Promise<Invoice> {
  return apiFetch<Invoice>(documentIdPath("/documents/invoices", id));
}

export async function remindInvoice(id: string): Promise<Invoice> {
  return apiFetch<Invoice>(documentIdPath("/documents/invoices", id, "/remind"), { method: "POST" });
}

export async function fetchDocumentStats() {
  return apiFetch("/documents/stats");
}

export interface CreateDocumentInput {
  clientId: string;
  lineItems: Array<{
    description: string;
    quantity: number;
    unitPrice: number;
    discount?: number;
    productId?: string;
  }>;
}

export interface UpdateLineItemsInput {
  lineItems: CreateDocumentInput["lineItems"];
}

export async function createQuote(data: CreateDocumentInput): Promise<Quote> {
  return apiFetch<Quote>("/documents/quotes", { method: "POST", body: JSON.stringify(data) });
}

export async function updateQuoteLineItems(id: string, data: UpdateLineItemsInput) {
  return apiFetch(documentIdPath("/documents/quotes", id, "/line-items"), { method: "PATCH", body: JSON.stringify(data) });
}

export async function createDeliveryNote(data: CreateDocumentInput): Promise<DeliveryNote> {
  return apiFetch<DeliveryNote>("/documents/delivery-notes", { method: "POST", body: JSON.stringify(data) });
}

export async function updateDeliveryNoteLineItems(id: string, data: UpdateLineItemsInput) {
  return apiFetch(documentIdPath("/documents/delivery-notes", id, "/line-items"), { method: "PATCH", body: JSON.stringify(data) });
}

export async function createInvoice(data: CreateDocumentInput): Promise<Invoice> {
  return apiFetch<Invoice>("/documents/invoices", { method: "POST", body: JSON.stringify(data) });
}

export async function updateInvoiceLineItems(id: string, data: UpdateLineItemsInput) {
  return apiFetch(documentIdPath("/documents/invoices", id, "/line-items"), { method: "PATCH", body: JSON.stringify(data) });
}

export async function updateInvoiceStatus(id: string, status: string): Promise<Invoice> {
  return apiFetch<Invoice>(documentIdPath("/documents/invoices", id), {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}
