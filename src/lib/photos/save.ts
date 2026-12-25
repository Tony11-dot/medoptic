// Putting a photo on the clinic computer: check it is really a picture, write it into the patient's folder,
// and describe it. The caller records that description on the server afterwards.
import { SNIFF_BYTES, sniffImageType } from "../images";
import { sha256Hex } from "./base64";
import { folderFor, photoFileName, writePhotoFile } from "./folder";
import type { DirLike } from "./fsTypes";
import { PHOTO_MIMES, type PhotoMeta } from "./shared";

export class NotAnImageError extends Error {
  constructor() {
    super("not an image");
  }
}

export interface SaveInput {
  root: DirLike;
  patient: { id: string; firstName: string; lastName: string };
  /** Records of this patient's photos already saved (used to keep one folder per patient). */
  existing: PhotoMeta[];
  photoId: string;
  bytes: Uint8Array<ArrayBuffer>;
  takenAt: Date;
  addedBy: string;
  note?: string;
  now?: () => Date;
}

export async function savePhoto(input: SaveInput): Promise<PhotoMeta> {
  const { root, patient, existing, photoId, bytes, takenAt, addedBy, note } = input;
  // What the bytes really are, not what anyone says: HTML, SVG, scripts and the like are refused.
  const mime = sniffImageType(bytes.subarray(0, SNIFF_BYTES));
  if (!mime || !PHOTO_MIMES.includes(mime)) throw new NotAnImageError();
  const known = existing.find((p) => p.id === photoId);
  const relativePath = known?.relativePath ?? `${folderFor(patient, existing.map((p) => p.relativePath))}/${photoFileName(takenAt, photoId, mime)}`;
  await writePhotoFile(root, relativePath, bytes);
  return {
    id: photoId,
    relativePath,
    takenAt: takenAt.toISOString(),
    addedAt: (input.now?.() ?? new Date()).toISOString(),
    addedBy,
    ...(note ? { note } : {}),
    size: bytes.byteLength,
    sha256: await sha256Hex(bytes),
  };
}
