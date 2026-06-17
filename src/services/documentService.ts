import type { DeliveryNote, Invoice, Order, Quote } from "@/types/documents";
import { apiFetch } from "./api";

export async function fetchQuotes(search?: string): Promise<Quote[]> {
  const q = search ? `?search=${encodeURIComponent(search)}` : "";
  return apiFetch<Quote[]>(`/documents/quotes${q}`);
}

export async function fetchQuote(id: string): Promise<Quote> {
  return apiFetch<Quote>(`/documents/quotes/${id}`);
}

export async function sendQuote(id: string): Promise<Quote> {
  return apiFetch<Quote>(`/documents/quotes/${id}/send`, { method: "POST" });
}

export async function convertQuote(id: string): Promise<Order> {
  return apiFetch<Order>(`/documents/quotes/${id}/convert`, { method: "POST" });
}

export async function fetchOrders(search?: string): Promise<Order[]> {
  const q = search ? `?search=${encodeURIComponent(search)}` : "";
  return apiFetch<Order[]>(`/documents/orders${q}`);
}

export async function fetchOrder(id: string): Promise<Order> {
  return apiFetch<Order>(`/documents/orders/${id}`);
}

export async function shipOrder(id: string): Promise<Order> {
  return apiFetch<Order>(`/documents/orders/${id}/ship`, { method: "POST" });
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
  service: string;
  amountHT: number;
}

export async function createQuote(data: CreateDocumentInput): Promise<Quote> {
  return apiFetch<Quote>("/documents/quotes", { method: "POST", body: JSON.stringify(data) });
}

export async function createOrder(data: CreateDocumentInput): Promise<Order> {
  return apiFetch<Order>("/documents/orders", { method: "POST", body: JSON.stringify(data) });
}

export async function createDeliveryNote(data: CreateDocumentInput): Promise<DeliveryNote> {
  return apiFetch<DeliveryNote>("/documents/delivery-notes", { method: "POST", body: JSON.stringify(data) });
}

export async function createInvoice(data: CreateDocumentInput): Promise<Invoice> {
  return apiFetch<Invoice>("/documents/invoices", { method: "POST", body: JSON.stringify(data) });
}
