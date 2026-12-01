import { createOrMergePatient, getPatients } from "@/lib/db";
import { adminRoute, readJson } from "@/lib/api";
import { sanitizePatientInput } from "@/lib/patient";
import { logPatientAccess } from "@/lib/patientAccessLog";

// Patient folders hold medical data — every method is admin-only.

// GET — all folders, newest first.
export const GET = adminRoute(async (request, _context, admin) => {
  const list = await getPatients();
  await logPatientAccess(request, admin, "read", { count: list.length });
  list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return Response.json({ patients: list });
});

// POST — create a folder, or merge into an existing one with the same ID
// number (so importing / re-adding the same person appends tests instead of
// creating a duplicate folder).
export const POST = adminRoute(async (request, _context, admin) => {
  const read = await readJson(request);
  if ("error" in read) return read.error;

  const parsed = sanitizePatientInput(read.body);
  if (!parsed.ok) {
    return Response.json({ error: parsed.error }, { status: 422 });
  }

  const result = await createOrMergePatient(parsed.value);

  await logPatientAccess(request, admin, "write", { folderId: result.id });
  return Response.json({ patient: result }, { status: 201 });
});
