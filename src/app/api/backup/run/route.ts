import { backupPatients } from "@/lib/backup";
import { logPatientAccess, SYSTEM_ACTOR } from "@/lib/patientAccessLog";
import { isCronRequest } from "@/lib/cron";
import { unauthorized } from "@/lib/api";

// GET — daily cron (see vercel.json): snapshot the patient folders inside
// Redis. Only the cron secret may call it; there is no admin-cookie path.
export async function GET(request: Request) {
  if (!isCronRequest(request)) return unauthorized();
  const result = await backupPatients();
  await logPatientAccess(request, SYSTEM_ACTOR, "backup", { count: result.folders });
  return Response.json({ ok: true, ...result });
}
