// The pictures the admin may upload (no SVG: it can carry scripts), and the file extension each is stored under.
export const IMAGE_EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

export const IMAGE_TYPES = Object.keys(IMAGE_EXTENSIONS);

/** What a picture really is, from its first bytes (its name and declared type are the sender's
 * word and prove nothing). Returns one of the allowed MIME types above, or null for anything
 * else: HTML, scripts, SVG, documents and plain renamed files. */
export function sniffImageType(head: Uint8Array): string | null {
  const at = (offset: number, text: string) => text.length + offset <= head.length && [...text].every((ch, i) => head[offset + i] === ch.charCodeAt(0));
  if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return "image/jpeg";
  if (head[0] === 0x89 && at(1, "PNG\r\n") && head[6] === 0x1a && head[7] === 0x0a) return "image/png";
  if (at(0, "GIF87a") || at(0, "GIF89a")) return "image/gif";
  if (at(0, "RIFF") && at(8, "WEBP")) return "image/webp";
  return null;
}

/** How many leading bytes sniffImageType needs. */
export const SNIFF_BYTES = 16;

/** The largest patient photo and preview kept (the admin page shrinks them to fit). */
export const PATIENT_PHOTO_MAX_BYTES = 700 * 1024;
export const PATIENT_THUMB_MAX_BYTES = 60 * 1024;
