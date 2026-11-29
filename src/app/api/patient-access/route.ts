import { adminRoute } from "@/lib/api";
import { listPatientAccess } from "@/lib/patientAccessLog";

// GET — who accessed patient folders, newest first. Read-only; `?days=` (1-400,
// default 30) sets how far back. Reading this list is not itself logged.
export const GET = adminRoute(async (request) => {
  const days = Number(new URL(request.url).searchParams.get("days") ?? 30);
  return Response.json({ entries: await listPatientAccess(days) });
});
