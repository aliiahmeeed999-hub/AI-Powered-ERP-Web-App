import type { DeliveryNote, Invoice, Quote } from "@/types/documents";
import { apiFetch } from "./api";

export async function fetchQuotes(search?: string): Promise<Quote[]> {
  const q = search ? `?search=${encodeURIComponent(search)}` : "";
  return apiFetch<Quote[]>(`/documents/quotes${q}`);
}

export async function fetchQuote(id: string): Promise<Quote> {
  return apiFetch<Quote>(`/documents/quotes/${id}`);
}

export async function convertQuote(id: string, target: "invoice" = "invoice"): Promise<Invoice> {
  return apiFetch(`/documents/quotes/${id}/convert`, {
    method: "POST",
    body: JSON.stringify({ target }),
  });
}

export async function deleteQuote(id: string): Promise<void> {
  await apiFetch(`/documents/quotes/${id}`, { method: "DELETE" });
}

export async function deleteInvoice(id: string): Promise<void> {
  await apiFetch(`/documents/invoices/${id}`, { method: "DELETE" });
}

export async function deleteDeliveryNote(id: string): Promise<void> {
  await apiFetch(`/documents/delivery-notes/${id}`, { method: "DELETE" });
}

export async function updateDeliveryNote(
  id: string,
  data: { status?: string; driver?: string; address?: string },
): Promise<DeliveryNote> {
  return apiFetch<DeliveryNote>(`/documents/delivery-notes/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}

export async function fetchDeliveryNotes(search?: string): Promise<DeliveryNote[]> {
  const q = search ? `?search=${encodeURIComponent(search)}` : "";
  return apiFetch<DeliveryNote[]>(`/documents/delivery-notes${q}`);
}

export async function fetchDeliveryNote(id: string): Promise<DeliveryNote> {
  return apiFetch<DeliveryNote>(`/documents/delivery-notes/${id}`);
}

export async function fetchInvoices(search?: string): Promise<Invoice[]> {
  const q = search ? `?search=${encodeURIComponent(search)}` : "";
  return apiFetch<Invoice[]>(`/documents/invoices${q}`);
}

export async function fetchInvoice(id: string): Promise<Invoice> {
  return apiFetch<Invoice>(`/documents/invoices/${id}`);
}

export async function remindInvoice(id: string): Promise<Invoice> {
  return apiFetch<Invoice>(`/documents/invoices/${id}/remind`, { method: "POST" });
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
  return apiFetch(`/documents/quotes/${id}/line-items`, { method: "PATCH", body: JSON.stringify(data) });
}

export async function createDeliveryNote(data: CreateDocumentInput): Promise<DeliveryNote> {
  return apiFetch<DeliveryNote>("/documents/delivery-notes", { method: "POST", body: JSON.stringify(data) });
}

export async function updateDeliveryNoteLineItems(id: string, data: UpdateLineItemsInput) {
  return apiFetch(`/documents/delivery-notes/${id}/line-items`, { method: "PATCH", body: JSON.stringify(data) });
}

export async function createInvoice(data: CreateDocumentInput): Promise<Invoice> {
  return apiFetch<Invoice>("/documents/invoices", { method: "POST", body: JSON.stringify(data) });
}

export async function updateInvoiceLineItems(id: string, data: UpdateLineItemsInput) {
  return apiFetch(`/documents/invoices/${id}/line-items`, { method: "PATCH", body: JSON.stringify(data) });
}

export async function updateInvoiceStatus(id: string, status: string): Promise<Invoice> {
  return apiFetch<Invoice>(`/documents/invoices/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}
