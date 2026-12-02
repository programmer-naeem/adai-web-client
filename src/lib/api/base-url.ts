/** Local ASP.NET host. Override with NEXT_PUBLIC_API_BASE_URL. */
export const DEFAULT_API_BASE_URL = "https://localhost:57679/api/v1";

export function apiBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_API_BASE_URL || DEFAULT_API_BASE_URL).replace(/\/$/, "");
}
