import { apiBaseUrl } from "@/lib/api/base-url";
import { mapSession, normalizeFieldErrors } from "@/lib/api/dto";
import { getAccessToken, setAccessToken } from "@/lib/api/token";
import type { AuthResult } from "@/lib/api/types";
import { clearSession } from "@/lib/session";
import { ApiError, type ProblemDetails } from "@/lib/problem";

let refreshInFlight: Promise<AuthResult | null> | null = null;

export function redirectToLogin(): void {
  if (typeof window === "undefined") return;
  const path = window.location.pathname;
  if (path === "/login" || path === "/en/login") return;
  const prefix = path === "/en" || path.startsWith("/en/") ? "/en" : "";
  // Shared fetch layer, not a Client Component: a dead session has to leave the page.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.href = `${prefix}/login`;
}

/** Exchanges the httpOnly refresh cookie. One refresh runs at a time. */
export function refreshSession(): Promise<AuthResult | null> {
  if (!refreshInFlight) {
    refreshInFlight = fetch("/api/auth/refresh", { method: "POST" })
      .then(async (response) => {
        if (!response.ok) return null;
        const body = await response.json().catch(() => null);
        try {
          const session = mapSession(body);
          setAccessToken(session.accessToken);
          return session;
        } catch {
          return null;
        }
      })
      .finally(() => {
        refreshInFlight = null;
      });
  }
  return refreshInFlight;
}

export async function apiFetch<T>(path: string, init: RequestInit = {}, attempt = 0): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  const token = getAccessToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const response = await fetch(`${apiBaseUrl()}${path}`, { ...init, headers });
  if (response.status === 401 && !path.startsWith("/auth/")) {
    if (attempt === 0) {
      const next = await refreshSession();
      if (next) return apiFetch<T>(path, init, attempt + 1);
    }
    clearSession();
    redirectToLogin();
  }
  if (response.status === 204) return undefined as T;
  const text = await response.text();
  // Report exports are CSV text, not JSON.
  if (response.ok && (response.headers.get("Content-Type") ?? "").startsWith("text/csv")) return text as T;
  let data: unknown;
  if (text) {
    try {
      data = JSON.parse(text) as unknown;
    } catch {
      data = { title: text };
    }
  }
  if (!response.ok) {
    const problem = (data ?? {}) as Partial<ProblemDetails> & { detail?: string };
    throw new ApiError(problem.status ?? response.status, problem.code ?? "INTERNAL_ERROR", {
      title: problem.title ?? problem.detail,
      rule: problem.rule,
      errors: normalizeFieldErrors(problem.errors),
    });
  }
  const etag = response.headers.get("ETag");
  if (etag && data && typeof data === "object") {
    Object.defineProperty(data, "etag", { value: etag, enumerable: false });
  }
  return data as T;
}

export function postJson<T>(path: string, body: unknown, idempotencyKey?: string): Promise<T> {
  return apiFetch<T>(path, {
    method: "POST",
    body: JSON.stringify(body),
    headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined,
  });
}
