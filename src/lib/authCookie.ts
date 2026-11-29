// The session cookie: where the admin's session id travels between browser and
// server. The rules for the id itself are in session.ts.
import "server-only";
import { cookies } from "next/headers";
import { SESSION_SECONDS, destroySession, isValidSession } from "./session";

export const SESSION_COOKIE = "medoptic_admin";

/** Set the cookie. Secure in production (HTTPS); localhost dev is plain http. */
export async function setSessionCookie(token: string): Promise<void> {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: SESSION_SECONDS,
  });
}

/** End the caller's session on the server and clear the cookie. */
export async function endSession(): Promise<void> {
  const store = await cookies();
  await destroySession(store.get(SESSION_COOKIE)?.value);
  store.delete(SESSION_COOKIE);
}

/** True when the request carries a live admin session. */
export async function isAuthed(): Promise<boolean> {
  return isValidSession((await cookies()).get(SESSION_COOKIE)?.value);
}
