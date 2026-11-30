import { login } from "@/lib/auth";
import { setSessionCookie } from "@/lib/authCookie";
import { readJson } from "@/lib/api";
import { clientIp } from "@/lib/rateLimit";

// POST — exchange a password (and, for an admin user, their email; empty means
// the owner) for an admin session cookie. Wrong password and
// "too many tries" get different statuses but the same vague wording, so the
// answer never says whether the password was close.
export async function POST(request: Request) {
  const read = await readJson<{ email?: string; password?: string }>(request);
  if ("error" in read) return read.error;

  const result = await login(clientIp(request), String(read.body.email ?? ""), String(read.body.password ?? ""));
  if (!result.ok) {
    return result.reason === "locked"
      ? Response.json({ error: "Try again later" }, { status: 429 })
      : Response.json({ error: "Sign-in failed" }, { status: 401 });
  }

  await setSessionCookie(result.token);
  return Response.json({ ok: true });
}
