import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { apiBaseUrl } from "@/lib/api/base-url";
import { refreshCookie } from "@/lib/auth-cookie";

/** Real mode: the httpOnly refresh cookie is exchanged with the API. Mock sessions refresh in the client. */
export async function POST() {
  if (process.env.NEXT_PUBLIC_API_MODE !== "real") {
    return NextResponse.json({ code: "USE_CLIENT_REFRESH" }, { status: 401 });
  }
  const jar = await cookies();
  const refresh = jar.get("aadai_refresh")?.value;
  if (!refresh) return NextResponse.json({ code: "UNAUTHORIZED" }, { status: 401 });
  const response = await fetch(`${apiBaseUrl()}/auth/refresh`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ refreshToken: refresh }),
  });
  const payload = (await response.json().catch(() => null)) as { refreshToken?: string } | null;
  if (!response.ok || !payload?.refreshToken) {
    jar.delete("aadai_refresh");
    return NextResponse.json(payload ?? { code: "UNAUTHORIZED" }, { status: response.status || 401 });
  }
  jar.set("aadai_refresh", payload.refreshToken, refreshCookie());
  return NextResponse.json(payload);
}
