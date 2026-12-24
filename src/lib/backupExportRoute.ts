// The request handling of GET /api/backup/export, kept out of the route file so
// tests can hand it a stand-in Redis.
import "server-only";
import { backupTokenConfigured, exportPage, isBackupRequest, validCursor, type ExportClient } from "./backupExport";
import { logPatientAccess } from "./patientAccessLog";
import { clientIp, rateLimit } from "./rateLimit";
import type { AdminIdentity } from "./session";

export const BACKUP_ACTOR: AdminIdentity = { id: "backup", name: "Nightly backup (owner's Mac)", isOwner: false };
const PER_HOUR = 300; // a full copy is about 30 pages; wrong guesses count too

export async function handleBackupExport(request: Request, getClient: () => Promise<ExportClient> | null) {
  if (!backupTokenConfigured()) return Response.json({ error: "Not found" }, { status: 404 });
  if (!(await rateLimit(`backup-export:${clientIp(request)}`, PER_HOUR, 3600))) {
    return Response.json({ error: "Too many requests" }, { status: 429, headers: { "Retry-After": "3600" } });
  }
  if (!isBackupRequest(request)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const cursor = new URL(request.url).searchParams.get("cursor");
  if (!validCursor(cursor)) return Response.json({ error: "Bad cursor" }, { status: 400 });
  const pending = getClient();
  if (!pending) return Response.json({ error: "No database" }, { status: 503 });
  const body = exportPage(await pending, cursor ?? "0");
  // The log says that a page was read, never what was in it.
  await logPatientAccess(request, BACKUP_ACTOR, "backup");
  return new Response(body, { headers: { "Content-Type": "application/x-ndjson", "Cache-Control": "no-store" } });
}
