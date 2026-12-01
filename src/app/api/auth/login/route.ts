import { login } from "@/lib/auth";
import { setSessionCookie } from "@/lib/authCookie";
import { readJson } from "@/lib/api";
import { clientIp } from "@/lib/rateLimit";

// POST — exchange a password (and, for an admin user, their email; empty means
// the owner, plus `code` once the account has turned on the second step) for an admin session cookie. Wrong password and
// "too many tries" get different statuses but the same vague wording, so the
// answer never says whether the password was close.
export async function POST(request: Request) {
  const read = await readJson<{ email?: string; password?: string; code?: string }>(request);
  if ("error" in read) return read.error;

  const result = await login(clientIp(request), String(read.body.email ?? ""), String(read.body.password ?? ""), String(read.body.code ?? ""));
  if (!result.ok) {
    if (result.reason === "locked") return Response.json({ error: "Try again later" }, { status: 429 });
    // 202, not an error: the password was right and the page should ask for the code.
    if (result.reason === "code_required") return Response.json({ codeRequired: true }, { status: 202 });
    return Response.json({ error: "Sign-in failed" }, { status: 401 });
  }

  await setSessionCookie(result.token);
  return Response.json({ ok: true });
}
