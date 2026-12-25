// An in-memory stand-in for a chosen folder (the File System Access API), for the photo tests.
import type { DirLike, FileHandleLike } from "../src/lib/photos/fsTypes";

const notFound = () => Object.assign(new Error("not found"), { name: "NotFoundError" });

export class FakeDir implements DirLike {
  dirs = new Map<string, FakeDir>();
  files = new Map<string, Uint8Array>();
  private flag = false;
  constructor(readonly name = "root", private parent?: FakeDir) {}
  get failWrites(): boolean {
    return this.parent ? this.parent.failWrites : this.flag;
  }
  set failWrites(v: boolean) {
    this.flag = v;
  }
  async getDirectoryHandle(name: string, o?: { create?: boolean }) {
    let d = this.dirs.get(name);
    if (!d) {
      if (!o?.create) throw notFound();
      d = new FakeDir(name, this);
      this.dirs.set(name, d);
    }
    return d;
  }
  async getFileHandle(name: string, o?: { create?: boolean }): Promise<FileHandleLike> {
    if (!this.files.has(name)) {
      if (!o?.create) throw notFound();
      this.files.set(name, new Uint8Array());
    }
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const dir = this;
    return {
      async createWritable() {
        let buf: Uint8Array | null = null;
        return {
          async write(data: Uint8Array) {
            if (dir.failWrites) throw new Error("disk full");
            buf = data.slice();
          },
          async close() {
            dir.files.set(name, buf ?? new Uint8Array());
          },
        };
      },
      async getFile() {
        const bytes = dir.files.get(name)!;
        return { size: bytes.byteLength, arrayBuffer: async () => bytes.slice().buffer as ArrayBuffer };
      },
    };
  }
  async removeEntry(name: string) {
    if (!this.files.delete(name) && !this.dirs.delete(name)) throw notFound();
  }
  /** Every file below, as "dir/file". */
  all(prefix = ""): string[] {
    return [...this.files.keys()].map((f) => prefix + f).concat([...this.dirs].flatMap(([n, d]) => d.all(`${prefix}${n}/`)));
  }
}

/** A small valid-looking JPEG (starts with the JPEG magic bytes). */
export const jpegBytes = (n = 64, fill = 7): Uint8Array<ArrayBuffer> => {
  const b = new Uint8Array(n).fill(fill);
  b.set([0xff, 0xd8, 0xff, 0xe0]);
  return b;
};
