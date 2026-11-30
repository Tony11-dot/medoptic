import { getPatients, updatePatients } from "@/lib/db";
import { adminRoute, readJson } from "@/lib/api";
import { logPatientAccess } from "@/lib/patientAccessLog";
import { sanitizePatientInput } from "@/lib/patient";
import type { Patient } from "@/lib/types";

// GET — one folder (used by the printable prescription page).
export const GET = adminRoute<{ id: string }>(async (request, { params }, admin) => {
  const { id } = await params;
  const patient = (await getPatients()).find((p) => p.id === id);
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

  let updated: Patient | undefined;
  await updatePatients((list) =>
    list.map((p) => {
      if (p.id !== id) return p;
      updated = { ...p, ...parsed.value };
      return updated;
    }),
  );
  if (!updated) return Response.json({ error: "Not found" }, { status: 404 });
  await logPatientAccess(request, admin, "write", { folderId: id });
  return Response.json({ patient: updated });
});

// DELETE — remove a folder and all its tests.
export const DELETE = adminRoute<{ id: string }>(async (request, { params }, admin) => {
  const { id } = await params;
  let found = false;
  await updatePatients((list) => {
    const next = list.filter((p) => p.id !== id);
    found = next.length !== list.length;
    return next;
  });
  if (!found) return Response.json({ error: "Not found" }, { status: 404 });
  await logPatientAccess(request, admin, "delete", { folderId: id });
  return Response.json({ ok: true });
});
