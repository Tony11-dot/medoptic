// Where patient photos are kept: a PRIVATE Vercel Blob store of their own, apart
// from the public one that holds the website's pictures. Nothing in it has an
// address that opens without the store's credentials, and only this server has
// those. Connect the store in Vercel with the variable prefix PATIENT_PHOTOS
// (docs/patient-photos.md).
//
// Every call asks for "private" access, which a public store refuses: a wrong
// setup makes uploads fail instead of putting a photo in the open.
import "server-only";
import { del, get, list, put } from "@vercel/blob";
import { redisConfigured } from "./redis";

export interface PhotoStore {
  put(path: string, jpeg: Buffer): Promise<void>;
  get(path: string): Promise<Buffer | null>;
  del(paths: string[]): Promise<void>;
  /** Paths under a prefix in alphabetical order, one page at a time. */
  list(prefix: string, limit: number, cursor?: string): Promise<{ paths: string[]; cursor?: string }>;
}

/** No private store is connected to this deployment. */
export class PhotoStoreMissing extends Error {}

function credentials(): { token: string } | { storeId: string } | null {
  const env = (name: string) => process.env[`PATIENT_PHOTOS_${name}`] || process.env[`PATIENT_PHOTOS_BLOB_${name}`];
  const token = env("READ_WRITE_TOKEN");
  if (token) return { token };
  const storeId = env("STORE_ID"); // newer connections: Vercel's own short-lived identity token
  return storeId ? { storeId } : null;
}

function blobStore(auth: { token: string } | { storeId: string }): PhotoStore {
  return {
    async put(path, jpeg) {
      await put(path, jpeg, { ...auth, access: "private", contentType: "image/jpeg", addRandomSuffix: false });
    },
    async get(path) {
      const found = await get(path, { ...auth, access: "private" });
      return found?.stream ? Buffer.from(await new Response(found.stream).arrayBuffer()) : null;
    },
    async del(paths) {
      if (paths.length) await del(paths, auth);
    },
    async list(prefix, limit, cursor) {
      const page = await list({ ...auth, prefix, limit, cursor });
      return { paths: page.blobs.map((b) => b.pathname), cursor: page.hasMore ? page.cursor : undefined };
    },
  };
}

/** A stand-in that forgets everything on restart: tests, and local development without Redis. */
export function createMemoryPhotoStore(files = new Map<string, Buffer>()): PhotoStore {
  return {
    async put(path, jpeg) {
      files.set(path, jpeg);
    },
    async get(path) {
      return files.get(path) ?? null;
    },
    async del(paths) {
      for (const p of paths) files.delete(p);
    },
    async list(prefix, limit, cursor) {
      const rest = [...files.keys()].filter((p) => p.startsWith(prefix) && (!cursor || p > cursor)).sort();
      const paths = rest.slice(0, limit);
      return { paths, cursor: rest.length > limit ? paths[paths.length - 1] : undefined };
    },
  };
}

let override: PhotoStore | null = null;
/** Tests only: use this store instead (null = the normal choice). */
export const setPhotoStoreForTests = (store: PhotoStore | null) => void (override = store);

/** The store to use. Throws PhotoStoreMissing when real data is in play and no private store is connected. */
export function photoStore(): PhotoStore {
  if (override) return override;
  const auth = credentials();
  if (auth) return blobStore(auth);
  if (redisConfigured || process.env.VERCEL) throw new PhotoStoreMissing("no private photo store is connected");
  // On globalThis because each route is bundled apart and would get its own copy.
  const shared = globalThis as unknown as { __patientPhotos?: Map<string, Buffer> };
  return createMemoryPhotoStore((shared.__patientPhotos ??= new Map()));
}
