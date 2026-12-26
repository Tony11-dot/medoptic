// A phone photo made ready to send: upright, long edge about 2560 px, JPEG, small enough that its encrypted,
// base64'd form fits in one request (see TARGET_PHOTO_BYTES). Uses fitWithin from downscaleImage.ts.
// (downscaleImage itself is not used here: it leaves small files alone, caps at 2400 px and may hand back
// a PNG or the original, but this feature needs a JPEG that is guaranteed to fit.)
import { fitWithin } from "../downscaleImage";
import { TARGET_PHOTO_BYTES } from "./shared";

export const LONG_EDGE = 2560;

export class PhotoPrepareError extends Error {
  constructor(readonly reason: "not_image" | "too_big") {
    super(reason);
  }
}

const toBlob = (canvas: HTMLCanvasElement, quality: number) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));

export async function preparePhoto(file: File): Promise<{ bytes: Uint8Array<ArrayBuffer>; takenAt: Date }> {
  let bitmap: ImageBitmap;
  try {
    // from-image applies the EXIF rotation, so a portrait photo stays upright.
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new PhotoPrepareError("not_image");
  }
  try {
    for (const shrink of [1, 0.8, 0.64, 0.5]) {
      const { width, height } = fitWithin(bitmap.width, bitmap.height, Math.round(LONG_EDGE * shrink));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new PhotoPrepareError("not_image");
      ctx.drawImage(bitmap, 0, 0, width, height);
      for (const quality of [0.85, 0.75, 0.62]) {
        const blob = await toBlob(canvas, quality);
        if (blob && blob.size <= TARGET_PHOTO_BYTES) {
          return { bytes: new Uint8Array(await blob.arrayBuffer()), takenAt: new Date(file.lastModified || Date.now()) };
        }
      }
    }
    throw new PhotoPrepareError("too_big");
  } finally {
    bitmap.close();
  }
}
