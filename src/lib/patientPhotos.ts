// The photos of a patient folder, any number of them. Each is two files in the
// private store (photoStore.ts): the photo and a small preview.
//
//   patients/<folder id>/full/<photo id>.jpg
//   patients/<folder id>/thumb/<photo id>.jpg
//
// The store itself is the list: photo ids count down with time, so its
// alphabetical order is newest first. The folder holds only `photoCount`, for
// the button's label. The count is raised before a photo is stored and lowered
// after one is erased, so a crash can leave it too high (harmless) but never
// make photos look absent.
import "server-only";
import { randomBytes } from "crypto";
import { getPatient, updatePatient } from "./db";
import { photoStore, PhotoStoreMissing } from "./photoStore";
import type { Patient } from "./types";

export const PHOTOS_PER_PAGE = 24;
const FOLDER_ID = /^[\w-]{1,64}$/;
const PHOTO_ID = /^\d{15}-[0-9a-f]{12}$/;
const COUNT_DOWN_FROM = 100_000_000_000_000;

const pathOf = (folderId: string, kind: "full" | "thumb", photoId: string) => `patients/${folderId}/${kind}/${photoId}.jpg`;
const newPhotoId = () => `${String(COUNT_DOWN_FROM - Date.now()).padStart(15, "0")}-${randomBytes(6).toString("hex")}`;
const addedAt = (photoId: string) => new Date(COUNT_DOWN_FROM - Number(photoId.slice(0, 15))).toISOString();
const valid = (folderId: string, photoId?: string) => FOLDER_ID.test(folderId) && (photoId === undefined || PHOTO_ID.test(photoId));

/** True for a path this module makes (the backup route hands out nothing else). */
export const isPhotoPath = (path: string) => /^patients\/[\w-]{1,64}\/(full|thumb)\/\d{15}-[0-9a-f]{12}\.jpg$/.test(path);

const changeCount = (folderId: string, by: number) =>
  updatePatient(folderId, (p) => ({ ...p, photoCount: Math.max(0, (p.photoCount ?? 0) + by) }));

export interface PhotoPreview {
  id: string;
  addedAt: string;
  /** The preview as a data: address, so one logged request brings a whole page. Null if it could not be read. */
  thumb: string | null;
}

/** Store a photo; undefined when the folder does not exist. */
export async function addPhoto(folderId: string, full: Buffer, thumb: Buffer): Promise<Patient | undefined> {
  if (!valid(folderId)) return undefined;
  const store = photoStore();
  const updated = await changeCount(folderId, 1);
  if (!updated) return undefined;
  const photoId = newPhotoId();
  const paths = [pathOf(folderId, "full", photoId), pathOf(folderId, "thumb", photoId)];
  try {
    await store.put(paths[0], full);
    await store.put(paths[1], thumb);
  } catch (err) {
    await Promise.allSettled([store.del(paths), changeCount(folderId, -1)]);
    throw err;
  }
  // The folder may have been deleted while the photo was on its way.
  if (!(await getPatient(folderId))) {
    await store.del(paths);
    return undefined;
  }
  return updated;
}

/** One page of a folder's photos, newest first. */
export async function listPhotos(folderId: string, cursor?: string): Promise<{ photos: PhotoPreview[]; cursor?: string }> {
  if (!valid(folderId)) return { photos: [] };
  const store = photoStore();
  const page = await store.list(`patients/${folderId}/thumb/`, PHOTOS_PER_PAGE, cursor);
  const photos = await Promise.all(
    page.paths.filter(isPhotoPath).map(async (path) => {
      const id = path.slice(path.lastIndexOf("/") + 1, -".jpg".length);
      const jpeg = await store.get(path).catch(() => null);
      return { id, addedAt: addedAt(id), thumb: jpeg && `data:image/jpeg;base64,${jpeg.toString("base64")}` };
    }),
  );
  return { photos, cursor: page.cursor };
}

export async function readPhoto(folderId: string, photoId: string): Promise<Buffer | null> {
  return valid(folderId, photoId) ? photoStore().get(pathOf(folderId, "full", photoId)) : null;
}

/** Erase one photo; undefined when there is no such photo or folder. */
export async function removePhoto(folderId: string, photoId: string): Promise<Patient | undefined> {
  if (!valid(folderId, photoId)) return undefined;
  const store = photoStore();
  const thumb = pathOf(folderId, "thumb", photoId);
  if (!(await store.list(thumb, 1)).paths.length) return undefined; // already erased: don't count it twice
  // The preview goes last: while it exists the photo is still listed, so a failed removal can be repeated.
  await store.del([pathOf(folderId, "full", photoId)]);
  await store.del([thumb]);
  return changeCount(folderId, -1);
}

/** Erase every photo of a folder (the folder is being deleted). */
export async function eraseAllPhotos(folder: Patient): Promise<void> {
  if (!valid(folder.id)) return;
  let store;
  try {
    store = photoStore();
  } catch (err) {
    // With no store connected a folder without photos can still be deleted; one with photos can't be finished.
    if (err instanceof PhotoStoreMissing && !folder.photoCount) return;
    throw err;
  }
  let cursor: string | undefined;
  do {
    const page = await store.list(`patients/${folder.id}/`, 1000, cursor);
    await store.del(page.paths);
    cursor = page.cursor;
  } while (cursor);
}
