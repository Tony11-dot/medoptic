import { changePassword } from "@/lib/auth";
import { setSessionCookie } from "@/lib/authCookie";
import { adminRoute, readJson } from "@/lib/api";
import { clientIp } from "@/lib/rateLimit";

// POST — change the signed-in admin's own password. Requires an active admin session and the
// current password. Body: { current: string, next: string }
export const POST = adminRoute(async (request, _context, admin) => {
  const read = await readJson<{ current?: string; next?: string }>(request);
  if ("error" in read) return read.error;

  const result = await changePassword(clientIp(request), admin, String(read.body.current ?? ""), String(read.body.next ?? ""));
  if (!result.ok) {
    const status = { too_short: 422, too_common: 422, wrong_current: 403, locked: 429 }[result.reason];
    return Response.json({ error: result.reason }, { status });
  }

  await setSessionCookie(result.token);
  return Response.json({ ok: true });
});
