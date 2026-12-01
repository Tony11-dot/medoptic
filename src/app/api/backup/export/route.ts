import { handleBackupExport } from "@/lib/backupExportRoute";
import type { ExportClient } from "@/lib/backupExport";
import { redisClient, redisConfigured } from "@/lib/redis";

// The nightly backup job on the owner's Mac reads the whole database through
// this route, page by page (docs/backups.md). It is not an admin route: only
// the BACKUP_TOKEN passes, and with none set the route does not exist (404).
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export const GET = (request: Request) =>
  handleBackupExport(request, () => (redisConfigured ? (redisClient() as unknown as Promise<ExportClient>) : null));
