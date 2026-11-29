import { checkPassword, setPassword } from "@/lib/auth";
import { adminRoute, readJson } from "@/lib/api";

// POST — change the admin password. Requires an active admin session and the
// current password. Body: { current: string, next: string }
export const POST = adminRoute(async (request) => {
  const read = await readJson<{ current?: string; next?: string }>(request);
  if ("error" in read) return read.error;
  const body = read.body;

  const current = String(body.current ?? "");
  const next = String(body.next ?? "");

  if (next.length < 4) {
    return Response.json({ error: "too_short" }, { status: 422 });
  }
  if (!(await checkPassword(current))) {
    return Response.json({ error: "wrong_current" }, { status: 403 });
  }

  await setPassword(next);
  return Response.json({ ok: true });
});
