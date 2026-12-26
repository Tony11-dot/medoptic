// The photo routes and stores: who may call, size caps, the inbox cap and TTL, metadata, logging, backups.
import "./env";
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { advance, freshStore } from "./helpers";
import { createSession, OWNER, type AdminIdentity } from "../src/lib/session";
import { SESSION_COOKIE } from "../src/lib/authCookie";
import { putPatient } from "../src/lib/db";
import { kv } from "../src/lib/redis";
import { listPatientAccess } from "../src/lib/patientAccessLog";
import { encryptPhoto, exportPublicJwk, generateDeviceKeys } from "../src/lib/photos/crypto";
import { INBOX_MAX_ITEMS, INBOX_TTL_SEC, type PhotoMeta } from "../src/lib/photos/shared";
import { jpegBytes } from "./photosFake";
import { exportPage, isThrowaway, type ExportClient } from "../src/lib/backupExport";

const jar = (globalThis as unknown as { __cookieJar: Map<string, string> }).__cookieJar;
const STAFF: AdminIdentity = { id: "u1", name: "Dana", isOwner: false };
const PID = "p-1";
const DEVICE = "33333333-aaaa-4bbb-8ccc-000000000001";
let n = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;

const signIn = async (who: AdminIdentity | null) => {
  jar.clear();
  if (who) jar.set(SESSION_COOKIE, await createSession(who));
};
const call = async (mod: string, method: string, body?: unknown, params: Record<string, string> = {}, raw?: string) => {
  const route = await import(`../src/app/api/${mod}/route`);
  return route[method](
    new Request("http://localhost/api", { method, headers: { "content-type": "application/json" }, ...(body !== undefined || raw ? { body: raw ?? JSON.stringify(body) } : {}) }),
    { params: Promise.resolve(params) },
  ) as Promise<Response>;
};

let keys: Awaited<ReturnType<typeof generateDeviceKeys>>;
let sealed: Awaited<ReturnType<typeof encryptPhoto>>;
beforeEach(async () => {
  await freshStore();
  await signIn(OWNER);
  await putPatient({ id: PID, createdAt: "2026-01-01T00:00:00Z", firstName: "Dana", lastName: "Levi", idNumber: "123456782", exams: [] });
  keys ??= await generateDeviceKeys();
  sealed ??= await encryptPhoto(jpegBytes(), PID, "x", keys.publicKey);
});

const pair = async (deviceId = DEVICE) => call("photos/device", "POST", { publicKeyJwk: await exportPublicJwk(keys.publicKey), deviceId, label: "Clinic PC" });
const send = (over: Record<string, unknown> = {}, photoId = uuid()) =>
  call("photos/inbox", "POST", { photoId, patientId: PID, deviceId: DEVICE, ...sealed, mime: "image/jpeg", takenAt: "2026-12-25T10:00:00.000Z", ...over });

test("every photo route answers 401 without an admin session", async () => {
  await signIn(null);
  const id = uuid();
  for (const [mod, method, params] of [
    ["photos/device", "GET", {}],
    ["photos/device", "POST", {}],
    ["photos/inbox", "GET", {}],
    ["photos/inbox", "POST", {}],
    ["photos/inbox/[id]", "GET", { id }],
    ["photos/inbox/[id]", "DELETE", { id }],
    ["patients/[id]/photos", "GET", { id: PID }],
    ["patients/[id]/photos", "POST", { id: PID }],
    ["patients/[id]/photos/[photoId]", "DELETE", { id: PID, photoId: id }],
  ] as const) assert.equal((await call(mod, method, undefined, { ...params })).status, 401, `${method} ${mod}`);
});

test("only the owner pairs the computer; any admin can read the public key", async () => {
  await signIn(STAFF);
  assert.equal((await pair()).status, 403);
  await signIn(OWNER);
  assert.equal((await pair()).status, 201);
  await signIn(STAFF);
  const got = await (await call("photos/device", "GET")).json();
  assert.equal(got.paired, true);
  assert.equal(got.device.deviceId, DEVICE);
  assert.ok(!("d" in got.device.publicKeyJwk));
  assert.equal((await call("photos/device", "POST", { publicKeyJwk: { kty: "RSA", n: "x", e: "AQAB" }, deviceId: DEVICE })).status, 403);
});

test("pairing refuses a private key, a wrong size and a bad device id; re-pairing drops what waited for the old one", async () => {
  const jwk = await exportPublicJwk(keys.publicKey);
  assert.equal((await call("photos/device", "POST", { publicKeyJwk: { ...jwk, d: "secret" }, deviceId: DEVICE })).status, 422);
  assert.equal((await call("photos/device", "POST", { publicKeyJwk: { ...jwk, n: "AQAB" }, deviceId: DEVICE })).status, 422);
  assert.equal((await call("photos/device", "POST", { publicKeyJwk: jwk, deviceId: "nope" })).status, 422);
  await pair();
  assert.equal((await send()).status, 201);
  const res = await pair("77777777-aaaa-4bbb-8ccc-000000000001");
  assert.equal((await res.json()).dropped, 1);
  assert.equal((await (await call("photos/inbox", "GET")).json()).items.length, 0);
  assert.equal((await send()).status, 409); // phones still using the old id are told to reload
});

test("inbox: needs a paired computer and an existing patient, validates ids and sizes", async () => {
  assert.equal((await send()).status, 409); // nobody paired yet
  await pair();
  assert.equal((await send({ patientId: "ghost" })).status, 404);
  assert.equal((await send({ photoId: "../../x" })).status, 422);
  assert.equal((await send({ patientId: "a/b" })).status, 422);
  assert.equal((await send({ mime: "image/svg+xml" })).status, 422);
  assert.equal((await send({ iv: "AAAA" })).status, 422);
  assert.equal((await send({ wrappedKey: "AAAA" })).status, 422);
  assert.equal((await send({ ciphertext: "not base64!" })).status, 422);
  assert.equal((await send({ takenAt: "yesterday-ish" })).status, 422);
  assert.equal((await send({ deviceId: "88888888-aaaa-4bbb-8ccc-000000000001" })).status, 409);
  assert.equal((await send()).status, 201);
});

test("inbox: a photo whose decoded size is over 4 MB, or a body over the cap, is refused (413) and nothing is stored", async () => {
  await pair();
  const huge = Buffer.alloc(4 * 1024 * 1024 + 3, 1).toString("base64");
  assert.equal((await send({ ciphertext: huge })).status, 413);
  const wrapped = await call("photos/inbox", "POST", undefined, {}, JSON.stringify({ photoId: uuid(), pad: "x".repeat(4_400_000) }));
  assert.equal(wrapped.status, 413);
  assert.equal((await (await call("photos/inbox", "GET")).json()).items.length, 0);
  const justOk = Buffer.alloc(3_000_000, 1).toString("base64");
  assert.equal((await send({ ciphertext: justOk })).status, 201);
});

test("inbox: at most 300 wait; the 301st is refused and leaves nothing behind", async () => {
  await pair();
  const store = await kv();
  const now = Date.now();
  const list = Array.from({ length: INBOX_MAX_ITEMS }, (_, i) => ({ photoId: uuid(), patientId: PID, deviceId: DEVICE, mime: "image/jpeg", takenAt: "2026-01-01T00:00:00Z", addedBy: "x", createdAt: new Date(now + i).toISOString(), size: 1, expiresAt: now + 1e9 }));
  await store.set("photo-inbox:index", list);
  const id = uuid();
  const res = await send({}, id);
  assert.equal(res.status, 429);
  assert.equal(await store.get(`photo-inbox:${id}`), null);
  assert.equal((await (await call("photos/inbox", "GET")).json()).items.length, INBOX_MAX_ITEMS);
});

test("inbox: items live 14 days (TTL), list shows metadata only, GET one returns ciphertext, DELETE removes (twice is fine)", async () => {
  await pair();
  const id = uuid();
  assert.equal((await send({ note: "left eye" }, id)).status, 201);
  const list = (await (await call("photos/inbox", "GET")).json()).items;
  assert.equal(list.length, 1);
  assert.ok(!("ciphertext" in list[0]) && !("wrappedKey" in list[0]));
  assert.equal(list[0].addedBy, "Owner");
  const one = await (await call("photos/inbox/[id]", "GET", undefined, { id })).json();
  assert.equal(one.item.ciphertext, sealed.ciphertext);
  assert.equal((await call("photos/inbox/[id]", "DELETE", undefined, { id })).status, 200);
  assert.equal((await call("photos/inbox/[id]", "DELETE", undefined, { id })).status, 200);
  assert.equal((await call("photos/inbox/[id]", "GET", undefined, { id })).status, 404);
  const id2 = uuid();
  await send({}, id2);
  advance(INBOX_TTL_SEC - 60);
  assert.ok(await (await kv()).get(`photo-inbox:${id2}`));
  advance(120);
  assert.equal(await (await kv()).get(`photo-inbox:${id2}`), null);
  await signIn(OWNER); // the 8-hour session ended too
  assert.equal((await (await call("photos/inbox", "GET")).json()).items.length, 0);
});

test("the server never holds anything it could read: the stored item is ciphertext, with no key and no plaintext", async () => {
  await pair();
  const id = uuid();
  await send({}, id);
  const stored = JSON.stringify(await (await kv()).get(`photo-inbox:${id}`));
  assert.ok(!stored.includes(Buffer.from(jpegBytes()).toString("base64").slice(0, 20)));
  assert.ok(!/"d":|private/i.test(stored));
});

const metaBody = (id = uuid(), over: Record<string, unknown> = {}) => ({ id, relativePath: "Dana Levi - p-1/2026-12-25 10-00-00 00000000.jpg", takenAt: "2026-12-25T10:00:00.000Z", size: 10, sha256: "a".repeat(64), ...over });

test("metadata: add is idempotent, list/count with waiting, delete, and bad input is refused", async () => {
  await pair();
  const id = uuid();
  assert.equal((await call("patients/[id]/photos", "POST", metaBody(id), { id: PID })).status, 201);
  assert.equal((await call("patients/[id]/photos", "POST", metaBody(id), { id: PID })).status, 201);
  assert.equal((await call("patients/[id]/photos", "POST", metaBody(), { id: "ghost" })).status, 404);
  for (const bad of [{ relativePath: "../x.jpg" }, { relativePath: "/etc/x.jpg" }, { relativePath: "a\\b.jpg" }, { sha256: "zz" }, { size: -1 }, { takenAt: "no" }, { id: "x" }])
    assert.equal((await call("patients/[id]/photos", "POST", metaBody(uuid(), bad), { id: PID })).status, 422, JSON.stringify(bad));
  await send();
  const got = await (await call("patients/[id]/photos", "GET", undefined, { id: PID })).json();
  assert.equal(got.photos.length, 1);
  assert.equal(got.waiting, 1);
  const del = await call("patients/[id]/photos/[photoId]", "DELETE", undefined, { id: PID, photoId: id });
  assert.equal(del.status, 200);
  assert.equal((await call("patients/[id]/photos/[photoId]", "DELETE", undefined, { id: PID, photoId: id })).status, 404);
  assert.equal((await (await call("patients/[id]/photos", "GET", undefined, { id: PID })).json()).photos.length, 0);
});

test("concurrent metadata adds do not lose each other", async () => {
  const ids = Array.from({ length: 8 }, () => uuid());
  await Promise.all(ids.map((id) => call("patients/[id]/photos", "POST", metaBody(id), { id: PID })));
  const photos: PhotoMeta[] = (await (await call("patients/[id]/photos", "GET", undefined, { id: PID })).json()).photos;
  assert.equal(photos.length, 8);
});

test("adds, views and deletes are written to the patient access log", async () => {
  await pair();
  const id = uuid();
  await send({}, id);
  await call("photos/inbox/[id]", "GET", undefined, { id });
  await call("patients/[id]/photos", "POST", metaBody(id), { id: PID });
  await call("patients/[id]/photos", "GET", undefined, { id: PID });
  await call("patients/[id]/photos/[photoId]", "DELETE", undefined, { id: PID, photoId: id });
  const actions = (await listPatientAccess(1)).map((e) => `${e.action}:${e.folderId}`);
  assert.deepEqual(actions.sort(), ["delete:p-1", "read:p-1", "read:p-1", "write:p-1", "write:p-1"]);
});

test("backups: photo-inbox keys are left out, photo records and the paired key are kept", async () => {
  assert.ok(isThrowaway("photo-inbox:abc"));
  assert.ok(isThrowaway("photo-inbox:index"));
  assert.ok(!isThrowaway("patient-photos:p-1"));
  assert.ok(!isThrowaway("photos:device"));
  const data: Record<string, unknown> = { "photo-inbox:abc": "SECRET-CIPHERTEXT", "photo-inbox:index": [], "patient-photos:p-1": [{ id: "a" }], "photos:device": { deviceId: "d" } };
  const names = Object.keys(data);
  const client: ExportClient = {
    scan: async () => ["0", names],
    type: async () => "string",
    get: async (k) => data[k],
    lrange: async () => [],
    zrange: async () => [],
    hgetall: async () => ({}),
    smembers: async () => [],
  };
  const text = await new Response(exportPage(client, "0")).text();
  assert.ok(!text.includes("SECRET-CIPHERTEXT"));
  assert.ok(text.includes("patient-photos:p-1") && text.includes("photos:device"));
  assert.match(text, /"skipped":2/);
});
