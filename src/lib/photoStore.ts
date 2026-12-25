// Server side of the photo feature: the paired computer, the inbox of encrypted photos, and the metadata of
// saved photos. Nothing here can read a photo: the inbox holds ciphertext only.
//
//   photos:device              the paired computer's public key (one at a time)
//   photo-inbox:<photoId>      one encrypted photo, kept 14 days (EXCLUDED from backups)
//   photo-inbox:index          small list describing what waits (also excluded)
//   patient-photos:<patientId> array of PhotoMeta for photos saved on the computer (in the backups)
//
// Read-modify-write on a list is a compare-and-set on the key's version counter (Kv.txn), the same pattern
// as patientStore.ts, so two phones adding at once cannot lose each other's entry.
import "server-only";
import { kv, type Kv, type TxnRequire } from "./redis";
import {
  INBOX_MAX_ITEMS,
  INBOX_TTL_SEC,
  type InboxItem,
  type InboxSummary,
  type PhotoDevice,
  type PhotoMeta,
} from "./photos/shared";

export const DEVICE_KEY = "photos:device";
export const INBOX_PREFIX = "photo-inbox:";
export const INDEX_KEY = "photo-inbox:index";
const itemKey = (photoId: string) => `${INBOX_PREFIX}${photoId}`;
export const metaKey = (patientId: string) => `patient-photos:${patientId}`;

const ATTEMPTS = 12;
const verKey = (key: string) => `${key}:ver`;
const eqOrAbsent = (key: string, v: string | null): TxnRequire => (v === null ? { key, absent: true } : { key, eq: v });
const backoff = (attempt: number) => new Promise((r) => setTimeout(r, 20 * (attempt + 1) + Math.random() * 40));

/** Change the array stored at `key` atomically. `fn` returns the new array, or `null` to leave it alone (the result is then `{ changed: false }`). */
async function casUpdate<T>(store: Kv, key: string, fn: (current: T[]) => T[] | null): Promise<{ changed: boolean; value: T[] }> {
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const [current, ver] = await Promise.all([store.get<T[]>(key), store.get<number>(verKey(key))]);
    const list = current ?? [];
    const next = fn(list);
    if (next === null) return { changed: false, value: list };
    const ok = await store.txn({
      require: [eqOrAbsent(verKey(key), ver == null ? null : String(ver))],
      ops: [
        { op: "set", key, value: JSON.stringify(next) },
        { op: "incr", key: verKey(key) },
      ],
    });
    if (ok) return { changed: true, value: next };
    await backoff(attempt);
  }
  throw new Error(`${key}: persistent write contention`);
}

// ---- The paired computer -----------------------------------------------------------------------

export async function getDevice(): Promise<PhotoDevice | null> {
  return (await kv()).get<PhotoDevice>(DEVICE_KEY);
}

export async function setDevice(device: PhotoDevice): Promise<void> {
  await (await kv()).set(DEVICE_KEY, device);
}

// ---- The inbox ---------------------------------------------------------------------------------

const summaryOf = (item: InboxItem, size: number, expiresAt: number): InboxSummary => ({
  photoId: item.photoId,
  patientId: item.patientId,
  deviceId: item.deviceId,
  mime: item.mime,
  takenAt: item.takenAt,
  ...(item.note ? { note: item.note } : {}),
  addedBy: item.addedBy,
  createdAt: item.createdAt,
  size,
  expiresAt,
});

const live = (list: InboxSummary[]) => list.filter((s) => s.expiresAt > Date.now());

/** What is waiting (metadata only), oldest first. */
export async function listInbox(): Promise<InboxSummary[]> {
  const list = (await (await kv()).get<InboxSummary[]>(INDEX_KEY)) ?? [];
  return live(list).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/** Store one encrypted photo. False when 300 are already waiting. */
export async function addToInbox(item: InboxItem, size: number): Promise<boolean> {
  const store = await kv();
  const expiresAt = Date.now() + INBOX_TTL_SEC * 1000;
  await store.set(itemKey(item.photoId), item, INBOX_TTL_SEC);
  let accepted = true;
  try {
    await casUpdate<InboxSummary>(store, INDEX_KEY, (list) => {
      const alive = live(list).filter((s) => s.photoId !== item.photoId);
      if (alive.length >= INBOX_MAX_ITEMS) {
        accepted = false;
        return null;
      }
      return [...alive, summaryOf(item, size, expiresAt)];
    });
  } catch (err) {
    await store.del(itemKey(item.photoId));
    throw err;
  }
  if (!accepted) await store.del(itemKey(item.photoId));
  return accepted;
}

export async function getInboxItem(photoId: string): Promise<InboxItem | null> {
  return (await kv()).get<InboxItem>(itemKey(photoId));
}

/** Remove one (and its index line). Safe to repeat. */
export async function removeFromInbox(photoId: string): Promise<void> {
  const store = await kv();
  await store.del(itemKey(photoId));
  await casUpdate<InboxSummary>(store, INDEX_KEY, (list) => {
    const next = live(list).filter((s) => s.photoId !== photoId);
    return next.length === list.length ? null : next;
  });
}

/** Throw away everything waiting (the computer was replaced: nothing can open those any more). Returns how many. */
export async function clearInbox(): Promise<number> {
  const store = await kv();
  const list = await listInbox();
  if (list.length) await store.del(...list.map((s) => itemKey(s.photoId)));
  await casUpdate<InboxSummary>(store, INDEX_KEY, (l) => (l.length ? [] : null));
  return list.length;
}

// ---- Saved-photo metadata ----------------------------------------------------------------------

export async function listPhotoMeta(patientId: string): Promise<PhotoMeta[]> {
  return ((await (await kv()).get<PhotoMeta[]>(metaKey(patientId))) ?? []).slice().sort((a, b) => a.takenAt.localeCompare(b.takenAt));
}

/** Add a record; a repeat of the same id changes nothing (the sync can safely run twice). Returns the stored record. */
export async function addPhotoMeta(patientId: string, photo: PhotoMeta): Promise<PhotoMeta> {
  const res = await casUpdate<PhotoMeta>(await kv(), metaKey(patientId), (list) =>
    list.some((p) => p.id === photo.id) ? null : [...list, photo],
  );
  return res.value.find((p) => p.id === photo.id) ?? photo;
}

/** Remove a record; returns it, or null when there was none. */
export async function removePhotoMeta(patientId: string, photoId: string): Promise<PhotoMeta | null> {
  let removed: PhotoMeta | null = null;
  await casUpdate<PhotoMeta>(await kv(), metaKey(patientId), (list) => {
    removed = list.find((p) => p.id === photoId) ?? null;
    return removed ? list.filter((p) => p.id !== photoId) : null;
  });
  return removed;
}
