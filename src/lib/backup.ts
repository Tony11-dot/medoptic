// A daily copy of the patient folders, kept inside Redis for 14 days. This is
// a safety net against a bad save or an accidental delete — NOT an off-site
// backup: it lives in the same database as the data it protects. Restore by
// reading `backup:patients:<date>` and writing it back to the `patients` key.
import "server-only";
import { getPatients } from "./db";
import { kv } from "./redis";

export const BACKUP_DAYS = 14;
const keyFor = (date: string) => `backup:patients:${date}`;

/** Snapshot today's patient list (UTC date); a second run the same day replaces it. */
export async function backupPatients(): Promise<{ date: string; folders: number }> {
  const date = new Date(Date.now()).toISOString().slice(0, 10);
  const patients = await getPatients();
  await (await kv()).set(keyFor(date), patients, BACKUP_DAYS * 24 * 60 * 60);
  return { date, folders: patients.length };
}
