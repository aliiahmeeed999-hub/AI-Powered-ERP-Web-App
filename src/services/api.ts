const TOKEN_KEY = "erp_auth_token";
const REFRESH_KEY = "erp_refresh_token";

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function getRefreshToken(): string | null {
  return localStorage.getItem(REFRESH_KEY);
}

export function setToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
}

export function setRefreshToken(token: string): void {
  localStorage.setItem(REFRESH_KEY, token);
}

export function clearToken(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(REFRESH_KEY);
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

let refreshPromise: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return null;

  const response = await fetch("/api/auth/refresh", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken }),
  });

  if (!response.ok) return null;

  const body = (await response.json()) as { token?: string; accessToken?: string; refreshToken?: string };
  const nextToken = body.accessToken ?? body.token;
  if (!nextToken) return null;

  setToken(nextToken);
  if (body.refreshToken) setRefreshToken(body.refreshToken);
  return nextToken;
}

export async function apiFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const execute = async (token: string | null) =>
    fetch(`/api${path}`, {
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options?.headers,
      },
      ...options,
    });

  let token = getToken();
  let response = await execute(token);

  if (response.status === 401 && !path.startsWith("/auth/")) {
    refreshPromise ??= refreshAccessToken().finally(() => {
      refreshPromise = null;
    });
    const newToken = await refreshPromise;
    if (newToken) {
      response = await execute(newToken);
    } else {
      clearToken();
      window.location.href = "/login";
      throw new ApiError("Session expirée", 401);
    }
  }

  if (!response.ok) {
    let message = "Une erreur est survenue";
    try {
      const body = await response.json();
      message = body.error ?? body.message ?? message;
    } catch {
      message = response.statusText || message;
    }
    throw new ApiError(message, response.status);
  }

  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}
