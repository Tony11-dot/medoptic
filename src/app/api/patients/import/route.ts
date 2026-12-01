import { adminRoute } from "@/lib/api";
import { logPatientAccess } from "@/lib/patientAccessLog";
import { ImportRefused, importPatientsFile, MAX_UPLOAD_BYTES } from "@/lib/importTests";

// Room for the form's own framing around the file.
const MAX_BODY_BYTES = MAX_UPLOAD_BYTES + 64 * 1024;

// POST — parse an uploaded .pptx / .xlsx / .csv / .accdb into candidate patient
// folders (rows grouped by ID). Nothing is stored: the client previews the
// folders and saves the chosen ones through POST /api/patients (which merges
// by ID).
export const POST = adminRoute(async (request, _context, admin) => {
  // Refuse by the declared size before the body is read into memory at all.
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) {
    return Response.json({ error: "file too large" }, { status: 413 });
  }
  let file: File | null = null;
  try {
    const form = await request.formData();
    const entry = form.get("file");
    if (entry instanceof File) file = entry;
  } catch {
    return Response.json({ error: "Invalid upload" }, { status: 400 });
  }
  if (!file) return Response.json({ error: "file is required" }, { status: 422 });
  if (file.size > MAX_UPLOAD_BYTES) {
    return Response.json({ error: "file too large" }, { status: 413 });
  }

  let result;
  try {
    result = await importPatientsFile(file.name, Buffer.from(await file.arrayBuffer()));
  } catch (e) {
    // A refusal carries its own plain message; anything else stays vague.
    if (e instanceof ImportRefused) return Response.json({ error: e.message }, { status: e.status });
    return Response.json({ error: "could not parse file" }, { status: 422 });
  }
  await logPatientAccess(request, admin, "import", { count: result.patients.length });
  return Response.json(result);
});
