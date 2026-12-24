// A daily copy of the patient folders, kept inside Redis for 14 days. This is
// a safety net against a bad save or an accidental delete — NOT an off-site
// backup: it lives in the same database as the data it protects. The snapshot
// is a list of every folder, read from the per-patient keys (patientStore.ts);
// restore with restorePatients(date), which puts each folder back by id.
import "server-only";
import { getPatient, getPatients, putPatient } from "./db";
import type { Patient } from "./types";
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

/** Put every folder of a snapshot back (replacing the folder with the same id, adding missing ones).
 * Folders created after the snapshot are left alone. Returns how many were restored. */
export async function restorePatients(date: string): Promise<number> {
  const snapshot = await (await kv()).get<Patient[]>(keyFor(date));
  if (!snapshot) throw new Error(`no backup for ${date}`);
  for (const p of snapshot) {
    // Photos are not in the snapshot, so a folder that still exists keeps its present count of them.
    const now = await getPatient(p.id);
    await putPatient(now?.photoCount ? { ...p, photoCount: now.photoCount } : p);
  }
  return snapshot.length;
}
