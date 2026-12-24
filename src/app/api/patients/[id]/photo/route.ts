import { adminRoute } from "@/lib/api";
import { PATIENT_PHOTO_MAX_BYTES, SNIFF_BYTES, sniffImageType } from "@/lib/images";
import { logPatientAccess } from "@/lib/patientAccessLog";
import { readPatientPhoto, removePatientPhoto, savePatientPhoto } from "@/lib/patientPhoto";

// A patient's photo: admin-only and logged like the folder itself. There is no
// public address for it anywhere.

// GET — the picture itself. Never cached: clinic computers are shared.
export const GET = adminRoute<{ id: string }>(async (request, { params }, admin) => {
  const { id } = await params;
  const photo = await readPatientPhoto(id);
  if (!photo) return Response.json({ error: "Not found" }, { status: 404 });
  await logPatientAccess(request, admin, "read", { folderId: id });
  return new Response(new Uint8Array(photo), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, no-store" },
  });
});

// PUT — save or replace it. The body is the JPEG the admin page made from the chosen file.
export const PUT = adminRoute<{ id: string }>(async (request, { params }, admin) => {
  const { id } = await params;
  const tooLarge = () => Response.json({ error: "Photo too large" }, { status: 413 });
  // Refuse by the declared size before the body is read into memory at all.
  if (Number(request.headers.get("content-length") ?? 0) > PATIENT_PHOTO_MAX_BYTES) return tooLarge();
  const bytes = Buffer.from(await request.arrayBuffer());
  if (bytes.length > PATIENT_PHOTO_MAX_BYTES) return tooLarge();
  if (sniffImageType(bytes.subarray(0, SNIFF_BYTES)) !== "image/jpeg") {
    return Response.json({ error: "Unsupported file type" }, { status: 415 });
  }
  const patient = await savePatientPhoto(id, bytes);
  if (!patient) return Response.json({ error: "Not found" }, { status: 404 });
  await logPatientAccess(request, admin, "write", { folderId: id });
  return Response.json({ patient });
});

// DELETE — take the photo off the folder (the folder stays).
export const DELETE = adminRoute<{ id: string }>(async (request, { params }, admin) => {
  const { id } = await params;
  const patient = await removePatientPhoto(id);
  if (!patient) return Response.json({ error: "Not found" }, { status: 404 });
  await logPatientAccess(request, admin, "write", { folderId: id });
  return Response.json({ patient });
});
