// One photo per patient folder. It is health data, so it never goes to the
// public image store (Vercel Blob / /uploads): it sits in Redis under its own
// key, `patient-photo:<id>`, and leaves only through the admin-only route
// /api/patients/[id]/photo. The folder itself holds just `photoAt` (when the
// photo was saved), so lists and daily snapshots stay small.
import "server-only";
import { updatePatient } from "./db";
import { kv } from "./redis";
import type { Patient } from "./types";

const keyFor = (id: string) => `patient-photo:${id}`;

/** Save (or replace) a folder's photo; undefined when the folder does not exist. */
export async function savePatientPhoto(id: string, jpeg: Buffer): Promise<Patient | undefined> {
  const store = await kv();
  // The picture first, then the folder that points at it: a folder deleted
  // meanwhile is noticed by the second step and leaves no picture behind.
  await store.set(keyFor(id), { data: jpeg.toString("base64") });
  const updated = await updatePatient(id, (p) => ({ ...p, photoAt: new Date(Date.now()).toISOString() }));
  if (!updated) await store.del(keyFor(id));
  return updated;
}

export async function readPatientPhoto(id: string): Promise<Buffer | null> {
  const stored = await (await kv()).get<{ data: string }>(keyFor(id));
  return stored ? Buffer.from(stored.data, "base64") : null;
}

/** Take the photo off a folder; undefined when the folder does not exist. */
export async function removePatientPhoto(id: string): Promise<Patient | undefined> {
  const updated = await updatePatient(id, (p) => {
    const rest = { ...p };
    delete rest.photoAt;
    return rest;
  });
  await erasePatientPhoto(id);
  return updated;
}

/** Erase the stored picture only (when the folder itself is being deleted). */
export async function erasePatientPhoto(id: string): Promise<void> {
  await (await kv()).del(keyFor(id));
}
