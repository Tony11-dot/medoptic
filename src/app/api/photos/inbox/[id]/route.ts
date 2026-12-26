import { adminRoute } from "@/lib/api";
import { getInboxItem, removeFromInbox } from "@/lib/photoStore";
import { logPatientAccess } from "@/lib/patientAccessLog";
import { UUID_RE } from "@/lib/photos/shared";

// GET — one waiting photo, still encrypted (the clinic computer fetches it to decrypt and save).
export const GET = adminRoute<{ id: string }>(async (request, { params }, admin) => {
  const { id } = await params;
  if (!UUID_RE.test(id)) return Response.json({ error: "Not found" }, { status: 404 });
  const item = await getInboxItem(id);
  if (!item) return Response.json({ error: "Not found" }, { status: 404 });
  await logPatientAccess(request, admin, "read", { folderId: item.patientId });
  return Response.json({ item });
});

// DELETE — the computer saved it (or it is not wanted): remove it. Repeating is fine.
export const DELETE = adminRoute<{ id: string }>(async (_request, { params }) => {
  const { id } = await params;
  if (!UUID_RE.test(id)) return Response.json({ error: "Not found" }, { status: 404 });
  await removeFromInbox(id);
  return Response.json({ ok: true });
});
