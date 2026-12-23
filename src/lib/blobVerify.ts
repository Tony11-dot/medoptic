// Checks what an uploaded Blob file really is, from its first bytes. Used by the verify
// route (the admin's browser calls it) and by the upload route's own completion hook
// (Vercel calls that itself, so the check does not depend on the browser).
import "server-only";
import { del } from "@vercel/blob";
import { isOwnPublicBlobUrl, resolveBlobToken } from "./blob";
import { SNIFF_BYTES, sniffImageType } from "./images";

let remove: (url: string, token: string | undefined) => Promise<void> = (url, token) => del(url, { token });
/** For tests only: replace the deletion so no request leaves the machine. */
export const useBlobDeleterForTests = (fn: typeof remove) => void (remove = fn);

export type BlobCheck = { ok: true; type: string } | { ok: false; reason: "not_ours" | "unreadable" | "unsupported_content" };

/** Read the file's first bytes and decide. A file that is not an allowed picture is deleted. */
export async function checkUploadedBlob(url: string): Promise<BlobCheck> {
  // Only this project's own store is ever fetched or deleted, so nothing else can be aimed at.
  if (!isOwnPublicBlobUrl(url)) return { ok: false, reason: "not_ours" };
  let head: Uint8Array;
  try {
    const res = await fetch(url, { headers: { Range: `bytes=0-${SNIFF_BYTES - 1}` } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    head = new Uint8Array(await res.arrayBuffer()).subarray(0, SNIFF_BYTES);
  } catch {
    return { ok: false, reason: "unreadable" };
  }
  const type = sniffImageType(head);
  if (!type) {
    // Best effort: a leftover file nobody links to is harmless, the refusal is what matters.
    await remove(url, resolveBlobToken()).catch((e) => console.error("[upload] could not delete a refused file:", e));
    return { ok: false, reason: "unsupported_content" };
  }
  return { ok: true, type };
}
