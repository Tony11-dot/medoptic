// Who touched patient records, and when. Patient folders are health data, so
// every read, write, delete, import and backup leaves one entry: time, action,
// which admin did it, folder id and the caller's IP — never any contents (no
// names, no ID numbers). One Redis list per UTC day, kept 400 days (over the
// year the privacy rules expect). Entries from before per-user admin accounts
// have no admin.
import "server-only";
import { kv } from "./redis";
import { clientIp } from "./rateLimit";
import type { AdminIdentity } from "./session";

export type PatientAccessAction = "read" | "write" | "delete" | "import" | "backup";

export interface PatientAccessEntry {
  at: string; // ISO timestamp
  action: PatientAccessAction;
  /** The folder touched; absent when many were (a list read, an import, a backup). */
  folderId?: string;
  /** How many folders were involved when `folderId` is absent. */
  count?: number;
  ip: string;
  /** Who did it: "owner", an admin user's id, or "system" for the scheduled backup. */
  adminId?: string;
  /** Their name when it happened (the id is the stable part). */
  adminName?: string;
}

/** The actor for jobs no person triggered (the nightly backup). */
export const SYSTEM_ACTOR: AdminIdentity = { id: "system", name: "Scheduled backup", isOwner: false };

export const ACCESS_LOG_DAYS = 400;
const MAX_PER_DAY = 20_000; // a runaway loop can't fill Redis
const DAY_MS = 24 * 60 * 60 * 1000;
const dayKey = (d: Date) => `patient-access:${d.toISOString().slice(0, 10)}`;

/** Record one access. Awaited by callers: no log entry, no answer. */
export async function logPatientAccess(
  request: Request,
  admin: AdminIdentity,
  action: PatientAccessAction,
  detail: { folderId?: string; count?: number } = {},
): Promise<void> {
  const now = new Date(Date.now());
  const entry: PatientAccessEntry = {
    at: now.toISOString(),
    action,
    ...detail,
    ip: clientIp(request),
    adminId: admin.id,
    adminName: admin.name,
  };
  const store = await kv();
  const key = dayKey(now);
  await store.lpush(key, entry);
  await store.ltrim(key, MAX_PER_DAY);
  await store.expireIfNone(key, ACCESS_LOG_DAYS * 24 * 60 * 60);
}

/** Entries from the last `days` days (default 30), newest first. */
export async function listPatientAccess(days = 30): Promise<PatientAccessEntry[]> {
  const span = Math.min(Math.max(Math.floor(days) || 1, 1), ACCESS_LOG_DAYS);
  const store = await kv();
  const today = Date.now();
  const perDay = await Promise.all(
    Array.from({ length: span }, (_, i) => store.lrange<PatientAccessEntry>(dayKey(new Date(today - i * DAY_MS)), 0, -1)),
  );
  return perDay.flat();
}
