import { findUserById } from "@/lib/adminUsers";
import { ownerRoute } from "@/lib/api";
import { destroySessionsOf } from "@/lib/session";
import { removeTwoFactor } from "@/lib/twoFactor";

// DELETE — the owner turns off one admin user's second step (lost phone and backup
// codes). Their sessions end too, so whoever holds the account signs in fresh.
export const DELETE = ownerRoute<{ id: string }>(async (_request, { params }) => {
  const { id } = await params;
  if (!(await findUserById(id))) return Response.json({ error: "Not found" }, { status: 404 });
  await removeTwoFactor(id);
  await destroySessionsOf(id);
  console.warn(`[auth] two-factor reset by the owner for user ${id}`);
  return Response.json({ ok: true });
});
