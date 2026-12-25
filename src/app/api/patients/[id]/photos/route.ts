import { adminRoute } from "@/lib/api";
import { getPatient } from "@/lib/db";
import { addPhotoMeta, listInbox, listPhotoMeta } from "@/lib/photoStore";
import { readLimitedJson } from "@/lib/photoRequest";
import { logPatientAccess } from "@/lib/patientAccessLog";
import { UUID_RE, isoOk, safeRelativePath, type PhotoMeta } from "@/lib/photos/shared";

// The records of a patient's photos saved on the clinic computer (the pictures themselves are never here).

// GET — how many photos are on the computer, how many still wait in the inbox, and their records.
export const GET = adminRoute<{ id: string }>(async (request, { params }, admin) => {
  const { id } = await params;
  if (!(await getPatient(id))) return Response.json({ error: "Not found" }, { status: 404 });
  const [photos, inbox] = await Promise.all([listPhotoMeta(id), listInbox()]);
  await logPatientAccess(request, admin, "read", { folderId: id });
  return Response.json({ photos, waiting: inbox.filter((s) => s.patientId === id).length });
});

// POST — the computer saved a file: record it. Body: { id, relativePath, takenAt, size, sha256, note? }. Repeating is a no-op.
export const POST = adminRoute<{ id: string }>(async (request, { params }, admin) => {
  const { id } = await params;
  if (!(await getPatient(id))) return Response.json({ error: "Not found" }, { status: 404 });
  const read = await readLimitedJson<Record<string, unknown>>(request, 20_000);
  if ("error" in read) return read.error;
  const b = read.body ?? {};
  const bad = (error: string) => Response.json({ error }, { status: 422 });
  if (typeof b.id !== "string" || !UUID_RE.test(b.id)) return bad("Invalid photo id");
  if (!safeRelativePath(b.relativePath)) return bad("Invalid path");
  if (!isoOk(b.takenAt)) return bad("Invalid date");
  if (typeof b.size !== "number" || !Number.isInteger(b.size) || b.size < 0 || b.size > 50_000_000) return bad("Invalid size");
  if (typeof b.sha256 !== "string" || !/^[0-9a-f]{64}$/.test(b.sha256)) return bad("Invalid hash");
  if (b.note !== undefined && (typeof b.note !== "string" || b.note.length > 500)) return bad("Invalid note");
  const photo: PhotoMeta = {
    id: b.id,
    relativePath: b.relativePath,
    takenAt: b.takenAt,
    addedAt: new Date(Date.now()).toISOString(),
    // Who sent it from their phone is carried over by the computer; otherwise it is whoever saved it here.
    addedBy: typeof b.addedBy === "string" && b.addedBy.trim() ? b.addedBy.trim().slice(0, 80) : admin.name,
    ...(typeof b.note === "string" && b.note.trim() ? { note: b.note.trim() } : {}),
    size: b.size,
    sha256: b.sha256,
  };
  const stored = await addPhotoMeta(id, photo);
  await logPatientAccess(request, admin, "write", { folderId: id });
  return Response.json({ photo: stored }, { status: 201 });
});
