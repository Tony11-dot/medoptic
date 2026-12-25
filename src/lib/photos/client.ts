// The browser's calls to the photo routes, in the shapes the sync and the pages use.
import type { PatientRef, SyncApi } from "./sync";
import type { InboxItem, InboxSummary, PhotoDevice, PhotoMeta } from "./shared";

const json = (body: unknown): RequestInit => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

async function ok<T>(res: Response): Promise<T> {
  if (!res.ok) throw new Error(String(res.status));
  return res.json() as Promise<T>;
}

export const photoApi: SyncApi = {
  async listInbox() {
    return (await ok<{ items: InboxSummary[] }>(await fetch("/api/photos/inbox", { cache: "no-store" }))).items;
  },
  async getItem(photoId) {
    const res = await fetch(`/api/photos/inbox/${photoId}`, { cache: "no-store" });
    if (res.status === 404) return null;
    return (await ok<{ item: InboxItem }>(res)).item;
  },
  async getPatient(patientId): Promise<PatientRef | null> {
    const res = await fetch(`/api/patients/${encodeURIComponent(patientId)}`, { cache: "no-store" });
    if (res.status === 404) return null;
    const { patient } = await ok<{ patient: PatientRef }>(res);
    return { id: patient.id, firstName: patient.firstName, lastName: patient.lastName };
  },
  async listMeta(patientId) {
    return (await listPhotos(patientId)).photos;
  },
  async addMeta(patientId, photo) {
    await ok(await fetch(`/api/patients/${encodeURIComponent(patientId)}/photos`, json({ ...photo, addedBy: photo.addedBy || undefined })));
  },
  async deleteItem(photoId) {
    await ok(await fetch(`/api/photos/inbox/${photoId}`, { method: "DELETE" }));
  },
};

export async function listPhotos(patientId: string): Promise<{ photos: PhotoMeta[]; waiting: number }> {
  return ok(await fetch(`/api/patients/${encodeURIComponent(patientId)}/photos`, { cache: "no-store" }));
}

export async function deletePhotoMeta(patientId: string, photoId: string): Promise<void> {
  const res = await fetch(`/api/patients/${encodeURIComponent(patientId)}/photos/${photoId}`, { method: "DELETE" });
  if (!res.ok && res.status !== 404) throw new Error(String(res.status));
}

export async function fetchServerDevice(): Promise<PhotoDevice | null> {
  const res = await fetch("/api/photos/device", { cache: "no-store" });
  if (!res.ok) return null;
  return (await res.json()).device ?? null;
}

export async function registerDevice(body: { publicKeyJwk: JsonWebKey; deviceId: string; label: string }): Promise<void> {
  await ok(await fetch("/api/photos/device", json(body)));
}

/** Send one encrypted photo; resolves with the HTTP status so the page can explain each refusal. */
export async function sendToInbox(body: unknown): Promise<number> {
  return (await fetch("/api/photos/inbox", json(body))).status;
}

/** Tell other parts of the page (thumbnails, counts) that photos or the pairing changed. */
export const PHOTOS_CHANGED = "medoptic-photos-changed";
export const notifyPhotosChanged = () => window.dispatchEvent(new Event(PHOTOS_CHANGED));
