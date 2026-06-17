import { apiFetch } from "./api";

export async function fetchDashboard() {
  return apiFetch("/dashboard");
}

export async function fetchAnalytics() {
  return apiFetch("/analytics");
}

export async function fetchSettings() {
  return apiFetch<Record<string, string>>("/settings");
}

export async function updateSettings(data: Record<string, string | boolean | number>) {
  return apiFetch<Record<string, string>>("/settings", {
    method: "PATCH",
    body: JSON.stringify(
      Object.fromEntries(Object.entries(data).map(([k, v]) => [k, String(v)])),
    ),
  });
}

export async function globalSearch(q: string) {
  return apiFetch<{ results: Array<{ id?: string; title: string; subtitle?: string; type: string; href: string }> }>(
    `/search?q=${encodeURIComponent(q)}`,
  );
}

export type NotificationItem = {
  id: string;
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
  link?: string | null;
};

export async function fetchNotifications() {
  return apiFetch<NotificationItem[]>("/notifications");
}

export async function markNotificationRead(id: string) {
  return apiFetch(`/notifications/${id}/read`, { method: "PATCH" });
}

export async function markAllNotificationsRead() {
  return apiFetch("/notifications/read-all", { method: "PATCH" });
}

export async function fetchUsers() {
  return apiFetch<{ users: Array<{ id: string; name: string; email: string; role: string; status: string }>; roles: Array<{ role: string; permissions: string[] }> }>("/users");
}

export async function inviteUser(data: { email: string; password: string; name: string; role?: string }) {
  return apiFetch("/users", { method: "POST", body: JSON.stringify(data) });
}

export async function exportAIHistory() {
  const token = localStorage.getItem("erp_auth_token");
  const response = await fetch("/api/ai/history/export", {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) throw new Error("Export échoué");
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "ai-history.json";
  a.click();
  URL.revokeObjectURL(url);
}
