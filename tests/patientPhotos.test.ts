import "./env";
import { test, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { advance, freshStore } from "./helpers";
import { backupPatients, restorePatients } from "../src/lib/backup";
import { resolveBlobToken } from "../src/lib/blob";
import { createOrMergePatient, getPatient } from "../src/lib/db";
import { PATIENT_PHOTO_MAX_BYTES } from "../src/lib/images";
import { listPatientAccess } from "../src/lib/patientAccessLog";
import { PHOTOS_PER_PAGE } from "../src/lib/patientPhotos";
import { createMemoryPhotoStore, setPhotoStoreForTests } from "../src/lib/photoStore";
import { createSession, OWNER } from "../src/lib/session";

const jar = ((globalThis as unknown as { __cookieJar?: Map<string, string> }).__cookieJar ??= new Map());
const jpeg = (fill = 7, size = 64) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(size - 4, fill)]);

let files: Map<string, Buffer>;
let id: string;
const req = (method = "GET", body?: BodyInit, qs = "", headers: Record<string, string> = {}) => new Request(`http://localhost/x${qs}`, { method, body, headers });
const upload = async (full = jpeg(), folder = id, thumb = jpeg(1)) => {
  const { POST } = await import("../src/app/api/patients/[id]/photos/route");
  const form = new FormData();
  form.append("photo", new File([new Uint8Array(full)], "p.jpg"));
  form.append("thumb", new File([new Uint8Array(thumb)], "t.jpg"));
  return POST(req("POST", form), { params: Promise.resolve({ id: folder }) });
};
const page = async (qs = "", folder = id) => {
  const { GET } = await import("../src/app/api/patients/[id]/photos/route");
  return GET(req("GET", undefined, qs), { params: Promise.resolve({ id: folder }) });
};
const one = async (method: "GET" | "DELETE", photoId: string, folder = id) => {
  const route = await import("../src/app/api/patients/[id]/photos/[photoId]/route");
  return route[method](req(method), { params: Promise.resolve({ id: folder, photoId }) });
};
const removeFolder = async () => {
  const { DELETE } = await import("../src/app/api/patients/[id]/route");
  return DELETE(req("DELETE"), { params: Promise.resolve({ id }) });
};
const newFolder = async (idNumber: string) => (await createOrMergePatient({ firstName: "A", lastName: "B", idNumber, exams: [] })).id;

beforeEach(async () => {
  await freshStore();
  files = new Map();
  setPhotoStoreForTests(createMemoryPhotoStore(files));
  jar.set("medoptic_admin", await createSession(OWNER));
  id = await newFolder("123");
});
after(() => setPhotoStoreForTests(null));

test("without an admin session no photo is listed, read, added or erased", async () => {
  await upload();
  const { photos } = await (await page()).json();
  jar.clear();
  for (const res of [await page(), await upload(), await one("GET", photos[0].id), await one("DELETE", photos[0].id)]) {
    assert.equal(res.status, 401);
  }
  assert.equal(files.size, 2);
});

test("photos come back newest first, page after page, with none lost or repeated", async () => {
  const total = PHOTOS_PER_PAGE * 2 + 3;
  for (let i = 0; i < total; i++) {
    advance(1);
    assert.equal((await upload(jpeg(i))).status, 201);
  }
  assert.equal((await getPatient(id))?.photoCount, total);
  const seen: { id: string; addedAt: string }[] = [];
  let cursor: string | undefined;
  do {
    const body = await (await page(cursor ? `?cursor=${encodeURIComponent(cursor)}` : "")).json();
    seen.push(...body.photos);
    cursor = body.cursor;
  } while (cursor);
  assert.equal(new Set(seen.map((p) => p.id)).size, total);
  assert.deepEqual(seen.map((p) => p.addedAt), seen.map((p) => p.addedAt).sort().reverse());
  const newest = await one("GET", seen[0].id);
  assert.match(newest.headers.get("cache-control") ?? "", /no-store/);
  assert.deepEqual(Buffer.from(await newest.arrayBuffer()), jpeg(total - 1));
});

test("adding, opening the gallery, viewing and erasing are each logged", async () => {
  await upload();
  const { photos } = await (await page()).json();
  await one("GET", photos[0].id);
  await one("DELETE", photos[0].id);
  assert.deepEqual((await listPatientAccess(1)).map((e) => [e.action, e.folderId]), [["write", id], ["read", id], ["read", id], ["write", id]]);
});

test("only JPEGs within the size limit are stored", async () => {
  assert.equal((await upload(Buffer.from("<html>not a photo</html>"))).status, 415);
  assert.equal((await upload(jpeg(), id, Buffer.from("<svg/>"))).status, 415);
  assert.equal((await upload(jpeg(1, PATIENT_PHOTO_MAX_BYTES + 1))).status, 413);
  assert.equal(files.size, 0);
  assert.equal((await getPatient(id))?.photoCount ?? 0, 0);
});

test("a photo opens only through its own folder, and odd ids reach nothing", async () => {
  await upload();
  const { photos } = await (await page()).json();
  const other = await newFolder("456");
  assert.equal((await one("GET", photos[0].id, other)).status, 404);
  assert.equal((await one("DELETE", photos[0].id, other)).status, 404);
  assert.equal((await one("GET", `../../${id}/full/${photos[0].id}`, other)).status, 404);
  assert.equal((await upload(jpeg(), "nobody")).status, 404);
  assert.equal(files.size, 2);
});

test("erasing a photo twice counts once", async () => {
  await upload();
  advance(1);
  await upload();
  const { photos } = await (await page()).json();
  assert.equal((await one("DELETE", photos[0].id)).status, 200);
  assert.equal((await one("DELETE", photos[0].id)).status, 404);
  assert.equal((await getPatient(id))?.photoCount, 1);
  assert.equal(files.size, 2);
});

test("a failed upload leaves no file and no count", async () => {
  const store = createMemoryPhotoStore(files);
  setPhotoStoreForTests({ ...store, put: async (path, b) => { if (path.includes("/thumb/")) throw new Error("down"); await store.put(path, b); } });
  await assert.rejects(upload());
  assert.equal(files.size, 0);
  assert.equal((await getPatient(id))?.photoCount, 0);
});

test("deleting a folder erases its photos only; if that fails the folder stays", async () => {
  await upload();
  const other = await newFolder("456");
  await upload(jpeg(), other);
  const store = createMemoryPhotoStore(files);
  setPhotoStoreForTests({ ...store, del: async () => { throw new Error("down"); } });
  await assert.rejects(removeFolder());
  assert.ok(await getPatient(id));
  setPhotoStoreForTests(store);
  assert.equal((await removeFolder()).status, 200);
  assert.ok([...files.keys()].every((p) => p.startsWith(`patients/${other}/`)));
  assert.equal(files.size, 2);
});

test("saving details, or restoring a snapshot, keeps the count", async () => {
  const { date } = await backupPatients();
  await upload();
  const { PUT } = await import("../src/app/api/patients/[id]/route");
  const body = JSON.stringify({ firstName: "C", lastName: "B", idNumber: "123", photoCount: 99, exams: [] });
  await PUT(req("PUT", body), { params: Promise.resolve({ id }) });
  assert.equal((await getPatient(id))?.photoCount, 1);
  await restorePatients(date);
  assert.equal((await getPatient(id))?.photoCount, 1);
});

test("with no private store: photos say so, folders can still be deleted, and nothing falls back to the public store", async () => {
  setPhotoStoreForTests(null);
  process.env.BLOB_READ_WRITE_TOKEN = "vercel_blob_rw_public_x";
  try {
    const res = await upload();
    assert.equal(res.status, 503);
    assert.equal((await res.json()).error, "photo_store_missing");
    assert.equal((await removeFolder()).status, 200);
  } finally {
    delete process.env.BLOB_READ_WRITE_TOKEN;
  }
});

test("website pictures never pick up the private store's token", () => {
  process.env.PATIENT_PHOTOS_READ_WRITE_TOKEN = "vercel_blob_rw_private_x";
  try {
    assert.equal(resolveBlobToken(), undefined);
  } finally {
    delete process.env.PATIENT_PHOTOS_READ_WRITE_TOKEN;
  }
});

test("the backup route: hidden without a token, closed to admins, lists and hands out photos only", async () => {
  const { GET } = await import("../src/app/api/backup/photos/route");
  await upload(jpeg(9));
  assert.equal((await GET(req())).status, 404);
  process.env.BACKUP_TOKEN = "t".repeat(48);
  try {
    const auth = { authorization: `Bearer ${process.env.BACKUP_TOKEN}` };
    assert.equal((await GET(req())).status, 401);
    const lines = (await (await GET(req("GET", undefined, "", auth))).text()).trim().split("\n");
    assert.deepEqual(lines, [...[...files.keys()].sort(), "end"]);
    const got = await GET(req("GET", undefined, `?path=${encodeURIComponent(lines[0])}`, auth));
    assert.deepEqual(Buffer.from(await got.arrayBuffer()), jpeg(9));
    files.set("secret.txt", Buffer.from("x"));
    assert.equal((await GET(req("GET", undefined, "?path=secret.txt", auth))).status, 404);
  } finally {
    delete process.env.BACKUP_TOKEN;
  }
});
