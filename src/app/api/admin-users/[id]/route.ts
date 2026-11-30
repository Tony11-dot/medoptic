import { removeUser } from "@/lib/adminUsers";
import { ownerRoute } from "@/lib/api";

// DELETE — remove an admin user; their sessions end at once.
export const DELETE = ownerRoute<{ id: string }>(async (_request, { params }) => {
  const { id } = await params;
  if (!(await removeUser(id))) return Response.json({ error: "Not found" }, { status: 404 });
  console.warn(`[auth] admin user removed: ${id}`);
  return Response.json({ ok: true });
});
