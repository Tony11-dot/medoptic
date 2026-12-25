import { adminRoute } from "@/lib/api";
import { removePhotoMeta } from "@/lib/photoStore";
import { logPatientAccess } from "@/lib/patientAccessLog";
import { UUID_RE } from "@/lib/photos/shared";

// DELETE — forget a photo's record (the computer has just deleted the file). Answers the record so the page can
// show what was removed; 404 when there was none.
export const DELETE = adminRoute<{ id: string; photoId: string }>(async (request, { params }, admin) => {
  const { id, photoId } = await params;
  if (!UUID_RE.test(photoId)) return Response.json({ error: "Not found" }, { status: 404 });
  const removed = await removePhotoMeta(id, photoId);
  if (!removed) return Response.json({ error: "Not found" }, { status: 404 });
  await logPatientAccess(request, admin, "delete", { folderId: id });
  return Response.json({ photo: removed });
});
