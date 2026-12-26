// Writing, reading and deleting photo files inside the chosen folder. Takes a DirLike, so tests use a fake.
import { IMAGE_EXTENSIONS } from "../images";
import type { DirLike, FileHandleLike } from "./fsTypes";

const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

/** A name that is safe on Windows, macOS and Linux, and still readable (Hebrew, Russian... stay as they are). */
export function sanitizeName(raw: string, max = 40): string {
  let s = raw.replace(/[<>:"/\\|?*\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim();
  s = s.slice(0, max).replace(/[. ]+$/, "").trim();
  if (!s || RESERVED.test(s)) s = s ? `_${s}` : "";
  return s;
}

/** "Dana Levi - 1a2b3c4d": a readable name plus the first 8 characters of the folder id, which never changes. */
export function patientFolderName(p: { id: string; firstName: string; lastName: string }): string {
  const name = sanitizeName(`${p.firstName} ${p.lastName}`) || "Patient";
  return `${name} - ${sanitizeName(p.id, 8) || "x"}`;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** "2026-12-25 14-03-09 1a2b3c4d.jpg" (the clinic computer's own clock). */
export function photoFileName(takenAt: Date, photoId: string, mime = "image/jpeg"): string {
  const d = Number.isNaN(takenAt.getTime()) ? new Date(0) : takenAt;
  const stamp = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}`;
  return `${stamp} ${photoId.replace(/[^A-Za-z0-9]/g, "").slice(0, 8)}.${IMAGE_EXTENSIONS[mime] ?? "jpg"}`;
}

/** Where a photo goes: the folder of earlier photos of this patient when there are some (a renamed patient keeps one folder), else a new one. */
export function folderFor(patient: { id: string; firstName: string; lastName: string }, existingPaths: string[]): string {
  const first = existingPaths.map((p) => p.split("/")[0]).find(Boolean);
  return first ?? patientFolderName(patient);
}

const parts = (relativePath: string) => relativePath.split("/").filter(Boolean);

async function fileAt(root: DirLike, relativePath: string, create: boolean): Promise<{ dir: DirLike; name: string; handle: FileHandleLike }> {
  const segs = parts(relativePath);
  const name = segs.pop();
  if (!name || segs.some((s) => s === ".." || s === ".")) throw new Error("bad path");
  let dir = root;
  for (const s of segs) dir = await dir.getDirectoryHandle(s, { create });
  return { dir, name, handle: await dir.getFileHandle(name, { create }) };
}

/** Write the file and read it back to check its size. Throws (and leaves no half file behind) when anything is wrong. */
export async function writePhotoFile(root: DirLike, relativePath: string, bytes: Uint8Array<ArrayBuffer>): Promise<void> {
  const { dir, name, handle } = await fileAt(root, relativePath, true);
  const w = await handle.createWritable();
  try {
    await w.write(bytes);
    await w.close();
  } catch (err) {
    await w.abort?.().catch(() => {});
    throw err;
  }
  const written = await (await dir.getFileHandle(name)).getFile();
  if (written.size !== bytes.byteLength) throw new Error("the saved file has the wrong size");
}

export async function readPhotoFile(root: DirLike, relativePath: string): Promise<{ bytes: Uint8Array<ArrayBuffer>; size: number }> {
  const { handle } = await fileAt(root, relativePath, false);
  const file = await handle.getFile();
  return { bytes: new Uint8Array(await file.arrayBuffer()), size: file.size };
}

export async function photoFileExists(root: DirLike, relativePath: string): Promise<boolean> {
  try {
    await fileAt(root, relativePath, false);
    return true;
  } catch {
    return false;
  }
}

/** Delete the file. A file that is already gone counts as deleted. */
export async function deletePhotoFile(root: DirLike, relativePath: string): Promise<void> {
  const segs = parts(relativePath);
  const name = segs.pop();
  if (!name || segs.some((s) => s === ".." || s === ".")) throw new Error("bad path");
  let dir = root;
  try {
    for (const s of segs) dir = await dir.getDirectoryHandle(s);
    await dir.removeEntry(name);
  } catch (err) {
    if ((err as { name?: string }).name === "NotFoundError") return;
    throw err;
  }
}
