// Phone photos are 3-12 MB and 4000+ px wide. The site shows them in cards a few hundred px
// wide, and the club does not pay for server-side image resizing, so a new photo is shrunk in
// the admin's own browser before it is uploaded: at most 2400 px on the long side, re-encoded
// as JPEG (a JPEG stays JPEG) or WebP (keeps transparency for PNG/WebP logos). No dependency:
// just <canvas>. Anything that cannot be shrunk safely (GIF, a decode error, no gain in size)
// is uploaded exactly as chosen.

export const MAX_SIDE = 2400;
/** Below this many bytes (and within MAX_SIDE) a photo is left alone: nothing to gain. */
const SKIP_UNDER_BYTES = 400 * 1024;

/** The size an image of w x h gets when its long side may be at most `max` (never enlarged). */
export function fitWithin(w: number, h: number, max = MAX_SIDE): { width: number; height: number } {
  const long = Math.max(w, h);
  if (long <= max) return { width: w, height: h };
  const k = max / long;
  return { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) };
}

const canvasBlob = (canvas: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

/** The photo to upload: a smaller copy when that helps, otherwise the file itself. Never throws. */
export async function downscaleImage(file: File): Promise<File> {
  try {
    if (typeof document === "undefined" || typeof createImageBitmap !== "function") return file;
    if (file.type !== "image/jpeg" && file.type !== "image/png" && file.type !== "image/webp") return file;
    // createImageBitmap applies the photo's EXIF rotation, so a portrait phone photo stays upright.
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const { width, height } = fitWithin(bitmap.width, bitmap.height);
    if (width === bitmap.width && file.size < SKIP_UNDER_BYTES) {
      bitmap.close();
      return file;
    }
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      bitmap.close();
      return file;
    }
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const type = file.type === "image/jpeg" ? "image/jpeg" : "image/webp";
    const blob = await canvasBlob(canvas, type, 0.85);
    // Some browsers cannot encode WebP and answer with a PNG instead: keep the original then.
    if (!blob || blob.type !== type || blob.size >= file.size) return file;
    const ext = type === "image/jpeg" ? "jpg" : "webp";
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + "." + ext, { type, lastModified: Date.now() });
  } catch {
    return file;
  }
}

/** A patient photo, always redrawn as a JPEG of at most `maxBytes`: the first of the
 * [longest side, quality] steps that fits. Unlike downscaleImage it never
 * falls back to the original file: redrawing is also what drops the phone's hidden data (GPS place,
 * device). Null when the browser cannot read the file as a picture. */
export async function toSmallJpeg(file: Blob, maxBytes: number, steps: [number, number][]): Promise<Blob | null> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    try {
      for (const [side, quality] of steps) {
        const canvas = document.createElement("canvas");
        Object.assign(canvas, fitWithin(bitmap.width, bitmap.height, side));
        const ctx = canvas.getContext("2d");
        if (!ctx) return null;
        ctx.fillStyle = "#fff"; // JPEG has no transparency
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const blob = await canvasBlob(canvas, "image/jpeg", quality);
        if (blob && blob.size <= maxBytes) return blob;
      }
      return null;
    } finally {
      bitmap.close();
    }
  } catch {
    return null;
  }
}
