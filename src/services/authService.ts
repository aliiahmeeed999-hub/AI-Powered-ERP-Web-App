import { apiFetch, setToken, setRefreshToken, clearToken, getRefreshToken } from "./api";

export interface User {
  id: string;
  email: string;
  name: string;
  role: string;
  created_at?: string;
}

export interface AuthResponse {
  token: string;
  accessToken?: string;
  refreshToken?: string;
  user: User;
}

function persistAuth(res: AuthResponse) {
  setToken(res.accessToken ?? res.token);
  if (res.refreshToken) setRefreshToken(res.refreshToken);
}

export async function login(email: string, password: string): Promise<AuthResponse> {
  const res = await apiFetch<AuthResponse>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  persistAuth(res);
  return res;
}

export async function register(email: string, password: string, name: string): Promise<AuthResponse> {
  const res = await apiFetch<AuthResponse>("/auth/register", {
    method: "POST",
    body: JSON.stringify({ email, password, name }),
  });
  persistAuth(res);
  return res;
}

export async function fetchMe(): Promise<User> {
  return apiFetch<User>("/auth/me");
}

export async function updateProfile(data: {
  name?: string;
  currentPassword?: string;
  newPassword?: string;
}): Promise<User> {
  return apiFetch<User>("/auth/me", {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}

export async function logout(): Promise<void> {
  const refreshToken = getRefreshToken();
  try {
    await apiFetch("/auth/logout", {
      method: "POST",
      body: JSON.stringify({ refreshToken }),
    });
  } catch {
    /* best effort */
  }
  clearToken();
  window.location.href = "/login";
}
