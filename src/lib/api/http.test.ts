import { afterEach, describe, expect, it, vi } from "vitest";
import { apiFetch, refreshSession } from "@/lib/api/http";
import { getAccessToken, setAccessToken } from "@/lib/api/token";

const session = {
  accessToken: "next-access",
  refreshToken: "next-refresh",
  expiresIn: 900,
  tenantId: "tenant-1",
  user: { id: "user-1", phone: "+8801711111111", fullName: "Karim", preferredLanguage: "bn" },
  memberships: [{ membershipId: "mem-1", tenantId: "tenant-1", tenantName: "Karim Traders", role: "Owner", isActive: true }],
};

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

afterEach(() => {
  vi.unstubAllGlobals();
  setAccessToken(null);
});

describe("refresh flow", () => {
  it("refreshes once and retries the original request with the new access token", async () => {
    setAccessToken("stale");
    const seen: { url: string; auth: string | null }[] = [];
    let refreshed = false;
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo, init?: RequestInit) => {
      const url = String(input);
      const headers = new Headers(init?.headers);
      seen.push({ url, auth: headers.get("Authorization") });
      if (url.endsWith("/api/auth/refresh")) {
        refreshed = true;
        return json(200, session);
      }
      if (!refreshed) return json(401, { status: 401, code: "UNAUTHORIZED", title: "Unauthorized" });
      return json(200, { ok: true });
    }));

    const [first, second] = await Promise.all([apiFetch<{ ok: boolean }>("/customers"), apiFetch<{ ok: boolean }>("/customers/c1")]);
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    expect(getAccessToken()).toBe("next-access");
    expect(seen.filter((call) => call.url.endsWith("/api/auth/refresh"))).toHaveLength(1);
    const retries = seen.filter((call) => call.url.includes("/customers") && call.auth === "Bearer next-access");
    expect(retries.length).toBeGreaterThanOrEqual(2);
  });

  it("redirects to login when the refresh cookie is rejected", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", {
      pathname: "/customers",
      assign,
      set href(value: string) {
        assign(value);
      },
    });
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo) => {
      const url = String(input);
      if (url.endsWith("/api/auth/refresh")) return json(401, { code: "UNAUTHORIZED" });
      return json(401, { status: 401, code: "UNAUTHORIZED" });
    }));

    await expect(apiFetch("/tenant")).rejects.toMatchObject({ status: 401, code: "UNAUTHORIZED" });
    expect(assign).toHaveBeenCalledWith("/login");
    expect(await refreshSession()).toBeNull();
  });

  it("does not refresh a failed login", async () => {
    const fetchMock = vi.fn(async () => json(401, { status: 401, code: "UNAUTHORIZED", title: "Unauthorized" }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(apiFetch("/auth/login", { method: "POST", body: "{}" })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
