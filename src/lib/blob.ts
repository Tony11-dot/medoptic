// Vercel Blob access in one place.
import "server-only";

/** Find the Vercel Blob read-write token. The SDK reads BLOB_READ_WRITE_TOKEN,
 * but when a Blob store is connected under a custom name Vercel may expose the
 * token under a different variable. Blob tokens always start with
 * "vercel_blob_rw_", so fall back to scanning the environment for it and pin it
 * to BLOB_READ_WRITE_TOKEN so the SDK picks it up. */
export function resolveBlobToken(): string | undefined {
  if (process.env.BLOB_READ_WRITE_TOKEN) return process.env.BLOB_READ_WRITE_TOKEN;
  for (const [name, value] of Object.entries(process.env)) {
    if (name.startsWith("PATIENT_PHOTOS_")) continue; // the private patient store, never for website pictures
    if (typeof value === "string" && value.startsWith("vercel_blob_rw_")) {
      process.env.BLOB_READ_WRITE_TOKEN = value;
      return value;
    }
  }
  return undefined;
}

/** True only for a public blob URL of THIS project's own store: https, and the host is
 * `<this store's id>.public.blob.vercel-storage.com`. The store id is the part of the
 * read-write token after "vercel_blob_rw_" (how the Blob SDK itself reads it). Without a
 * token there is no store, so nothing matches. */
export function isOwnPublicBlobUrl(value: string): boolean {
  const token = resolveBlobToken();
  const storeId = token ? (token.split("_")[3] ?? "").toLowerCase() : "";
  if (!storeId) return false;
  try {
    const u = new URL(value);
    return u.protocol === "https:" && u.hostname.toLowerCase() === `${storeId}.public.blob.vercel-storage.com`;
  } catch {
    return false;
  }
}
