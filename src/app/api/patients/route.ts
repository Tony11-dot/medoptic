import { randomUUID } from "crypto";
import { getPatients, updatePatients } from "@/lib/db";
import { adminRoute, readJson } from "@/lib/api";
import { mergeExams, sanitizePatientInput } from "@/lib/patient";
import { logPatientAccess } from "@/lib/patientAccessLog";
import { idKey } from "@/lib/validation";
import type { Patient } from "@/lib/types";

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

  let result: Patient | undefined;
  const key = idKey(parsed.value.idNumber);
  await updatePatients((list) => {
    const existing = key ? list.find((p) => idKey(p.idNumber) === key) : undefined;
    if (existing) {
      result = mergeExams(existing, parsed.value);
      return list.map((p) => (p.id === existing.id ? result! : p));
    }
    result = { id: randomUUID(), createdAt: new Date().toISOString(), ...parsed.value };
    return [result, ...list];
  });

  await logPatientAccess(request, admin, "write", { folderId: result!.id });
  return Response.json({ patient: result }, { status: 201 });
});
