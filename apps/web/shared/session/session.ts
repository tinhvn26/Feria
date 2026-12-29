import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { TokenPair, TwoFactorStatus, User } from "@feria/contracts";
import { api, type ApiResult } from "@/shared/api/client";
import { ACCESS_COOKIE, REFRESH_COOKIE, sessionCookies } from "./cookies";

/** Server Actions only. */
export async function setSession(tokens: TokenPair): Promise<void> {
  const store = await cookies();
  for (const cookie of sessionCookies(tokens)) store.set(cookie.name, cookie.value, cookie.options);
}

/** Server Actions and Route Handlers only. */
export async function clearSession(): Promise<void> {
  const store = await cookies();
  store.delete(ACCESS_COOKIE);
  store.delete(REFRESH_COOKIE);
}

/** null when there is no access cookie. Deduplicated per request. */
const loadMe = cache(async (): Promise<ApiResult<User> | null> => {
  if (!(await cookies()).has(ACCESS_COOKIE)) return null;
  return api<User>("/user/me");
});

/** Two-factor sign-in of the signed-in user. Deduplicated per request. */
export const getTwoFactor = cache((): Promise<ApiResult<TwoFactorStatus>> => api<TwoFactorStatus>("/auth/two-factor"));

/** The signed-in user, or null (also when the API is unavailable). */
export async function getMe(): Promise<User | null> {
  const result = await loadMe();
  return result?.ok ? result.data : null;
}

/** Whether there is a session, even while the API cannot say whose: an outage must not pass for signing out. */
export async function hasSession(): Promise<boolean> {
  const result = await loadMe();
  return result ? result.status !== 401 : (await cookies()).has(REFRESH_COOKIE);
}

/**
 * For pages under /account. A cookie whose session was revoked elsewhere still looks valid to the proxy,
 * so send the browser to a route that can clear it instead of bouncing between /login and /account.
 * Only a 401 ends the session: an outage or rate limit must not delete the cookies.
 * Until an administrator sets up two-factor sign-in, the API refuses everything but their own account pages.
 */
export async function requireMe(next: string): Promise<User> {
  const result = await loadMe();
  if (!result || result.status === 401) redirect(`/session-expired?next=${encodeURIComponent(next)}`);
  if (!result.ok) throw new Error(`GET /user/me failed with status ${result.status}`);
  if (result.data.role === "ADMIN" && !next.startsWith("/account")) {
    const twoFactor = await getTwoFactor();
    if (twoFactor.ok && twoFactor.data.setupRequired) redirect("/account/security");
  }
  return result.data;
}
