import { disableTwoFactor } from "@/lib/auth";
import { adminRoute, readJson } from "@/lib/api";
import { clientIp, rateLimit } from "@/lib/rateLimit";
import { beginEnrolment, confirmEnrolment, twoFactorStatus } from "@/lib/twoFactor";

// The signed-in admin's own second sign-in step.

// GET — is it available, is it on, how many backup codes are left.
export const GET = adminRoute(async (_request, _context, admin) => Response.json(await twoFactorStatus(admin.id)));

// POST — { action: "begin" }                      start: returns the secret to add to the app
//        { action: "confirm", code }              finish with the first code: returns the backup codes (shown once)
//        { action: "disable", password, code }    turn it off (needs the password and a current code)
export const POST = adminRoute(async (request, _context, admin) => {
  const read = await readJson<{ action?: string; code?: string; password?: string }>(request);
  if ("error" in read) return read.error;
  const { action } = read.body;
  const code = String(read.body.code ?? "");

  if (action === "begin") {
    const label = admin.isOwner ? "owner" : admin.name;
    const result = await beginEnrolment(admin.id, label);
    if (!result.ok) return Response.json({ error: result.reason }, { status: result.reason === "unavailable" ? 503 : 409 });
    console.warn(`[auth] two-factor setup started by ${admin.isOwner ? "owner" : `user ${admin.id}`}`);
    return Response.json({ secret: result.secret, uri: result.uri });
  }

  if (action === "confirm") {
    // Guessing the first code is limited like any other guessing door.
    if (!(await rateLimit(`2fa-confirm:${admin.id}`, 10, 15 * 60))) return Response.json({ error: "locked" }, { status: 429 });
    const result = await confirmEnrolment(admin.id, code);
    if (!result.ok) return Response.json({ error: result.reason }, { status: result.reason === "wrong" ? 403 : 409 });
    console.warn(`[auth] two-factor turned on by ${admin.isOwner ? "owner" : `user ${admin.id}`}`);
    return Response.json({ backupCodes: result.backupCodes });
  }

  if (action === "disable") {
    const result = await disableTwoFactor(clientIp(request), admin, String(read.body.password ?? ""), code);
    if (!result.ok) return Response.json({ error: result.reason }, { status: result.reason === "locked" ? 429 : 403 });
    return Response.json({ ok: true });
  }

  return Response.json({ error: "Unknown action" }, { status: 400 });
});
