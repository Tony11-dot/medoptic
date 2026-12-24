import "./env";
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { freshStore } from "./helpers";
import { createOrMergePatient, getPatient } from "../src/lib/db";
import { PATIENT_PHOTO_MAX_BYTES } from "../src/lib/images";
import { listPatientAccess } from "../src/lib/patientAccessLog";
import { createSession, OWNER } from "../src/lib/session";
import type { Kv } from "../src/lib/redis";

const jar = ((globalThis as unknown as { __cookieJar?: Map<string, string> }).__cookieJar ??= new Map());
const jpeg = (size = 64) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(size - 4, 7)]);

let store: Kv;
let id: string;
const ctx = (folder: string) => ({ params: Promise.resolve({ id: folder }) });
const call = async (method: "GET" | "PUT" | "DELETE", folder = id, body?: Buffer) => {
  const route = await import("../src/app/api/patients/[id]/photo/route");
  return route[method](
    new Request("http://localhost/x", { method, body: body && new Uint8Array(body) }),
    ctx(folder),
  );
};

beforeEach(async () => {
  store = await freshStore();
  jar.set("medoptic_admin", await createSession(OWNER));
  id = (await createOrMergePatient({ firstName: "A", lastName: "B", idNumber: "123", exams: [] })).id;
});

test("without an admin session no photo is read, saved or removed", async () => {
  await call("PUT", id, jpeg());
  jar.clear();
  assert.equal((await call("GET")).status, 401);
  assert.equal((await call("PUT", id, jpeg())).status, 401);
  assert.equal((await call("DELETE")).status, 401);
  assert.ok(await store.get(`patient-photo:${id}`));
});

test("a saved photo comes back byte for byte, uncached, and every access is logged", async () => {
  const photo = jpeg(5000);
  const put = await call("PUT", id, photo);
  assert.equal(put.status, 200);
  assert.ok((await put.json()).patient.photoAt);
  const got = await call("GET");
  assert.equal(got.headers.get("content-type"), "image/jpeg");
  assert.match(got.headers.get("cache-control") ?? "", /no-store/);
  assert.deepEqual(Buffer.from(await got.arrayBuffer()), photo);
  assert.deepEqual((await listPatientAccess(1)).map((e) => [e.action, e.folderId]), [["read", id], ["write", id]]);
});

test("only a JPEG within the size limit is stored", async () => {
  assert.equal((await call("PUT", id, Buffer.from("<html>not a photo</html>"))).status, 415);
  assert.equal((await call("PUT", id, jpeg(PATIENT_PHOTO_MAX_BYTES + 1))).status, 413);
  assert.equal(await store.get(`patient-photo:${id}`), null);
  assert.equal((await getPatient(id))?.photoAt, undefined);
});

test("a photo for a folder that does not exist leaves nothing behind", async () => {
  assert.equal((await call("PUT", "nobody", jpeg())).status, 404);
  assert.equal(await store.get("patient-photo:nobody"), null);
});

test("saving the folder's details keeps its photo", async () => {
  await call("PUT", id, jpeg());
  const { PUT } = await import("../src/app/api/patients/[id]/route");
  const body = JSON.stringify({ firstName: "C", lastName: "B", idNumber: "123", exams: [] });
  const res = await PUT(new Request("http://localhost/x", { method: "PUT", body }), ctx(id));
  assert.ok((await res.json()).patient.photoAt);
});

test("removing the photo, or deleting the folder, erases the picture", async () => {
  await call("PUT", id, jpeg());
  assert.equal((await call("DELETE")).status, 200);
  assert.equal((await getPatient(id))?.photoAt, undefined);
  assert.equal((await call("GET")).status, 404);

  await call("PUT", id, jpeg());
  const { DELETE } = await import("../src/app/api/patients/[id]/route");
  assert.equal((await DELETE(new Request("http://localhost/x", { method: "DELETE" }), ctx(id))).status, 200);
  assert.equal(await store.get(`patient-photo:${id}`), null);
});
