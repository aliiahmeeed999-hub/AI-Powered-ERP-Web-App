import type { Client } from "@/types/clients";
import { apiFetch } from "./api";

export interface ClientsResponse {
  clients: Client[];
  stats: { total: number; active: number; averageRevenue: string };
}

export async function fetchClients(search?: string): Promise<ClientsResponse> {
  const q = search ? `?search=${encodeURIComponent(search)}` : "";
  return apiFetch<ClientsResponse>(`/clients${q}`);
}

export async function fetchClient(id: string): Promise<Client> {
  return apiFetch<Client>(`/clients/${id}`);
}

export async function createClient(data: Partial<Client>): Promise<Client> {
  return apiFetch<Client>("/clients", { method: "POST", body: JSON.stringify(data) });
}

export async function updateClient(id: string, data: Partial<Client>): Promise<Client> {
  return apiFetch<Client>(`/clients/${id}`, { method: "PATCH", body: JSON.stringify(data) });
}

export async function deleteClient(id: string): Promise<void> {
  return apiFetch(`/clients/${id}`, { method: "DELETE" });
}
