import { backupTokenConfigured, isBackupRequest } from "@/lib/backupExport";
import { BACKUP_ACTOR } from "@/lib/backupExportRoute";
import { logPatientAccess } from "@/lib/patientAccessLog";
import { isPhotoPath } from "@/lib/patientPhotos";
import { photoRoute } from "@/lib/photoRoute";
import { photoStore } from "@/lib/photoStore";
import { clientIp, rateLimit } from "@/lib/rateLimit";

// The photo half of the nightly backup (scripts/backup-photos.sh, docs/backups.md).
// Same door as /api/backup/export: only the BACKUP_TOKEN passes, and with none
// set the route does not exist.
//   GET              a page of paths, one per line, then `next <cursor>` or `end`
//   GET ?cursor=…    the next page
//   GET ?path=…      one photo
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const PER_HOUR = 10_000; // the job fetches only new photos; past this it carries on the next night

export async function GET(request: Request) {
  if (!backupTokenConfigured()) return Response.json({ error: "Not found" }, { status: 404 });
  if (!(await rateLimit(`backup-photos:${clientIp(request)}`, PER_HOUR, 3600))) {
    return Response.json({ error: "Too many requests" }, { status: 429, headers: { "Retry-After": "3600" } });
  }
  if (!isBackupRequest(request)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const query = new URL(request.url).searchParams;
  return photoRoute(async () => {
    const path = query.get("path");
    if (path !== null) {
      const photo = isPhotoPath(path) ? await photoStore().get(path) : null;
      if (!photo) return Response.json({ error: "Not found" }, { status: 404 });
      return new Response(new Uint8Array(photo), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "no-store" } });
    }
    const page = await photoStore().list("patients/", 1000, query.get("cursor") ?? undefined);
    const paths = page.paths.filter(isPhotoPath);
    // Logged once per page: an entry per photo would push people's own entries out of the day's log.
    await logPatientAccess(request, BACKUP_ACTOR, "backup");
    const last = page.cursor ? `next ${page.cursor}` : "end";
    return new Response([...paths, last, ""].join("\n"), {
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    });
  });
}
