// The little part of the File System Access API this feature uses, as plain interfaces: the real
// FileSystemDirectoryHandle fits them, and tests use an in-memory fake. (TypeScript's lib.dom does not
// have showDirectoryPicker / queryPermission yet.)
export interface WritableLike {
  write(data: Uint8Array<ArrayBuffer>): Promise<void>;
  close(): Promise<void>;
  abort?(): Promise<void>;
}
export interface FileLike {
  readonly size: number;
  arrayBuffer(): Promise<ArrayBuffer>;
  readonly type?: string;
}
export interface FileHandleLike {
  createWritable(): Promise<WritableLike>;
  getFile(): Promise<FileLike>;
}
export type PermissionStateLike = "granted" | "denied" | "prompt";
export interface DirLike {
  readonly name: string;
  getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<DirLike>;
  getFileHandle(name: string, options?: { create?: boolean }): Promise<FileHandleLike>;
  removeEntry(name: string, options?: { recursive?: boolean }): Promise<void>;
  queryPermission?(descriptor: { mode: "readwrite" }): Promise<PermissionStateLike>;
  requestPermission?(descriptor: { mode: "readwrite" }): Promise<PermissionStateLike>;
}

/** Chrome and Edge on a computer have the folder picker; phones and other browsers do not. */
export const hasDirectoryPicker = () => typeof window !== "undefined" && typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === "function";

export async function pickDirectory(): Promise<DirLike> {
  const w = window as unknown as { showDirectoryPicker(o: { mode: "readwrite" }): Promise<DirLike> };
  return w.showDirectoryPicker({ mode: "readwrite" });
}
