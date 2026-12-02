const MONTH = 60 * 60 * 24 * 30;

/** httpOnly refresh cookie. Secure is set because localhost is a secure context in current browsers. */
export function refreshCookie(maxAge = MONTH) {
  return {
    httpOnly: true as const,
    sameSite: "lax" as const,
    secure: true,
    path: "/api/auth",
    maxAge,
  };
}

/** Gate cookie read by the proxy. It is not the refresh token. */
export function sessionCookie(maxAge = MONTH) {
  return {
    httpOnly: true as const,
    sameSite: "lax" as const,
    secure: true,
    path: "/",
    maxAge,
  };
}
