// The clinic computer collecting what phones sent: for each waiting photo, fetch, decrypt, check, write the
// file, record it, and only THEN delete it from the server's inbox. Safe to run twice (idempotent by photoId)
// and safe to stop half-way: an item leaves the inbox only after its file and its record both exist.
import { decryptPhoto } from "./crypto";
import { photoFileExists } from "./folder";
import type { DirLike } from "./fsTypes";
import { NotAnImageError, savePhoto } from "./save";
import type { InboxItem, InboxSummary, PhotoMeta } from "./shared";

export interface PatientRef {
  id: string;
  firstName: string;
  lastName: string;
}

/** The server calls the sync needs (the page wires these to fetch; tests wire them to fakes). */
export interface SyncApi {
  listInbox(): Promise<InboxSummary[]>;
  getItem(photoId: string): Promise<InboxItem | null>;
  getPatient(patientId: string): Promise<PatientRef | null>;
  listMeta(patientId: string): Promise<PhotoMeta[]>;
  addMeta(patientId: string, photo: PhotoMeta): Promise<void>;
  deleteItem(photoId: string): Promise<void>;
}

export interface SyncResult {
  saved: number;
  /** Already saved earlier (only the inbox clean-up was left). */
  alreadySaved: number;
  /** For another computer, or the patient is gone: left where they are. */
  skipped: number;
  failed: { photoId: string; reason: string }[];
}

export async function syncInbox(opts: { api: SyncApi; deviceId: string; privateKey: CryptoKey; root: DirLike }): Promise<SyncResult> {
  const { api, deviceId, privateKey, root } = opts;
  const result: SyncResult = { saved: 0, alreadySaved: 0, skipped: 0, failed: [] };
  for (const summary of await api.listInbox()) {
    try {
      if (summary.deviceId !== deviceId) {
        result.skipped++;
        continue;
      }
      const patient = await api.getPatient(summary.patientId);
      if (!patient) {
        result.skipped++;
        continue;
      }
      const existing = await api.listMeta(patient.id);
      const known = existing.find((p) => p.id === summary.photoId);
      if (known && (await photoFileExists(root, known.relativePath))) {
        await api.deleteItem(summary.photoId); // saved earlier; the delete is all that was left
        result.alreadySaved++;
        continue;
      }
      const item = await api.getItem(summary.photoId);
      if (!item) continue; // gone meanwhile (expired, or another tab saved it)
      if (item.photoId !== summary.photoId || item.patientId !== summary.patientId) throw new Error("the item does not match its list entry");
      // The additional data is "<patientId>|<photoId>" taken from the item itself: a photo moved to another patient or id fails here.
      const bytes = await decryptPhoto(item, item.patientId, item.photoId, privateKey);
      const meta = await savePhoto({
        root,
        patient,
        existing,
        photoId: item.photoId,
        bytes,
        takenAt: new Date(item.takenAt),
        addedBy: item.addedBy,
        note: item.note,
      });
      await api.addMeta(patient.id, meta);
      await api.deleteItem(item.photoId);
      result.saved++;
    } catch (err) {
      const reason = err instanceof NotAnImageError ? "not_an_image" : err instanceof Error ? err.message : "failed";
      result.failed.push({ photoId: summary.photoId, reason });
    }
  }
  return result;
}
