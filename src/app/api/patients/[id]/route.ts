import { getPatient, removePatient, updatePatient } from "@/lib/db";
import { adminRoute, readJson } from "@/lib/api";
import { logPatientAccess } from "@/lib/patientAccessLog";
import { eraseAllPhotos } from "@/lib/patientPhotos";
import { photoRoute } from "@/lib/photoRoute";
import { sanitizePatientInput } from "@/lib/patient";

// GET — one folder (used by the printable prescription page).
export const GET = adminRoute<{ id: string }>(async (request, { params }, admin) => {
  const { id } = await params;
  const patient = await getPatient(id);
  if (!patient) return Response.json({ error: "Not found" }, { status: 404 });
  await logPatientAccess(request, admin, "read", { folderId: id });
  return Response.json({ patient });
});

// PUT — replace a folder's fields (identity + full exams list).
export const PUT = adminRoute<{ id: string }>(async (request, { params }, admin) => {
  const { id } = await params;
  const read = await readJson(request);
  if ("error" in read) return read.error;
  const body = read.body;
  const parsed = sanitizePatientInput(body);
  if (!parsed.ok) {
    return Response.json({ error: parsed.error }, { status: 422 });
  }

  const updated = await updatePatient(id, (p) => ({ ...p, ...parsed.value }));
  if (!updated) return Response.json({ error: "Not found" }, { status: 404 });
  await logPatientAccess(request, admin, "write", { folderId: id });
  return Response.json({ patient: updated });
});

// DELETE — remove a folder, all its tests and its photos.
export const DELETE = adminRoute<{ id: string }>((request, { params }, admin) =>
  photoRoute(async () => {
    const { id } = await params;
    const folder = await getPatient(id);
    if (!folder) return Response.json({ error: "Not found" }, { status: 404 });
    // Photos first: if that fails the folder is still there, so deleting it can be repeated.
    await eraseAllPhotos(folder);
    const found = await removePatient(id);
    if (!found) return Response.json({ error: "Not found" }, { status: 404 });
    await logPatientAccess(request, admin, "delete", { folderId: id });
    return Response.json({ ok: true });
  }),
);
