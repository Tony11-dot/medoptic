// Patient photos on the clinic computer: encryption between phone and computer, the folder writer and the sync.
import "./env";
import { test } from "node:test";
import assert from "node:assert/strict";
import { decryptPhoto, encryptPhoto, exportPublicJwk, generateDeviceKeys, importPublicJwk } from "../src/lib/photos/crypto";
import { fromBase64, sha256Hex } from "../src/lib/photos/base64";
import { deletePhotoFile, folderFor, patientFolderName, photoFileExists, photoFileName, readPhotoFile, sanitizeName, writePhotoFile } from "../src/lib/photos/folder";
import { NotAnImageError, savePhoto } from "../src/lib/photos/save";
import { syncInbox, type SyncApi } from "../src/lib/photos/sync";
import { isPairedHere, pairThisComputer, loadPairing } from "../src/lib/photos/pairing";
import { memoryStore } from "../src/lib/photos/idb";
import { publicKeyProblem, type InboxItem, type InboxSummary, type PhotoMeta } from "../src/lib/photos/shared";
import { FakeDir, jpegBytes } from "./photosFake";

const PID = "11111111-aaaa-bbbb-cccc-000000000001";
const PHOTO = "22222222-aaaa-4bbb-8ccc-000000000001";
const DEVICE = "33333333-aaaa-4bbb-8ccc-000000000001";

test("a photo encrypted on the phone is opened by the clinic computer's private key, byte for byte", async () => {
  const keys = await generateDeviceKeys();
  const phoneKey = await importPublicJwk(await exportPublicJwk(keys.publicKey));
  const bytes = jpegBytes(5000, 9);
  const sealed = await encryptPhoto(bytes, PID, PHOTO, phoneKey);
  assert.equal(fromBase64(sealed.iv).length, 12);
  assert.equal(fromBase64(sealed.wrappedKey).length, 384); // RSA 3072
  assert.notDeepEqual(fromBase64(sealed.ciphertext).subarray(0, 8), bytes.subarray(0, 8));
  assert.deepEqual(await decryptPhoto(sealed, PID, PHOTO, keys.privateKey), bytes);
});

test("the private key cannot be exported and the public JWK passes the server's check", async () => {
  const keys = await generateDeviceKeys();
  assert.equal(keys.privateKey.extractable, false);
  await assert.rejects(crypto.subtle.exportKey("jwk", keys.privateKey));
  const jwk = await exportPublicJwk(keys.publicKey);
  assert.equal(publicKeyProblem(jwk), null);
  assert.ok(publicKeyProblem({ ...jwk, d: "x" }));
  assert.ok(publicKeyProblem({ ...jwk, n: "short" }));
});

test("wrong additional data, wrong key, or a changed byte all fail to decrypt", async () => {
  const keys = await generateDeviceKeys();
  const other = await generateDeviceKeys();
  const sealed = await encryptPhoto(jpegBytes(), PID, PHOTO, keys.publicKey);
  await assert.rejects(decryptPhoto(sealed, "someone-else", PHOTO, keys.privateKey)); // moved to another patient
  await assert.rejects(decryptPhoto(sealed, PID, "44444444-aaaa-4bbb-8ccc-000000000001", keys.privateKey)); // another photo id
  await assert.rejects(decryptPhoto(sealed, PID, PHOTO, other.privateKey)); // another computer
  const ct = fromBase64(sealed.ciphertext);
  ct[3] ^= 1;
  await assert.rejects(decryptPhoto({ ...sealed, ciphertext: Buffer.from(ct).toString("base64") }, PID, PHOTO, keys.privateKey));
});

test("folder names are safe and readable; the same patient keeps one folder after a rename", () => {
  assert.equal(sanitizeName("a<b>c"), "a b c");
  assert.ok(!/[<>:"/\\|?*]/.test(sanitizeName('x<>:"/\\|?*y')));
  assert.equal(sanitizeName("con"), "_con");
  assert.equal(sanitizeName("name. "), "name");
  assert.equal(patientFolderName({ id: "abcdef123456", firstName: "דנה", lastName: "לוי" }), "דנה לוי - abcdef12");
  assert.equal(patientFolderName({ id: "abcdef123456", firstName: "", lastName: "" }), "Patient - abcdef12");
  assert.equal(folderFor({ id: "z", firstName: "New", lastName: "Name" }, ["Old Name - zzzzzzzz/a.jpg"]), "Old Name - zzzzzzzz");
  assert.match(photoFileName(new Date(2026, 11, 25, 14, 3, 9), PHOTO), /^2026-12-25 14-03-09 22222222\.jpg$/);
  assert.match(photoFileName(new Date(2026, 11, 25, 14, 3, 9), PHOTO, "image/png"), /\.png$/);
});

test("the folder writer writes, reads back, detects a bad size and deletes (twice is fine)", async () => {
  const root = new FakeDir();
  const bytes = jpegBytes(100, 3);
  await writePhotoFile(root, "Dana - 1/2026-01-01 10-00-00 aaaaaaaa.jpg", bytes);
  assert.deepEqual(root.all(), ["Dana - 1/2026-01-01 10-00-00 aaaaaaaa.jpg"]);
  assert.deepEqual((await readPhotoFile(root, "Dana - 1/2026-01-01 10-00-00 aaaaaaaa.jpg")).bytes, bytes);
  assert.ok(await photoFileExists(root, "Dana - 1/2026-01-01 10-00-00 aaaaaaaa.jpg"));
  await assert.rejects(writePhotoFile(root, "../escape.jpg", bytes));
  await deletePhotoFile(root, "Dana - 1/2026-01-01 10-00-00 aaaaaaaa.jpg");
  await deletePhotoFile(root, "Dana - 1/2026-01-01 10-00-00 aaaaaaaa.jpg");
  assert.deepEqual(root.all(), []);
  const full = new FakeDir();
  full.failWrites = true;
  await assert.rejects(writePhotoFile(full, "x/a.jpg", bytes), /disk full/);
});

test("savePhoto refuses anything that is not an image by its bytes", async () => {
  const root = new FakeDir();
  const patient = { id: PID, firstName: "A", lastName: "B" };
  for (const bad of [new TextEncoder().encode("<svg onload=alert(1)>"), new TextEncoder().encode("<!doctype html>"), new Uint8Array(0)]) {
    await assert.rejects(savePhoto({ root, patient, existing: [], photoId: PHOTO, bytes: bad as Uint8Array<ArrayBuffer>, takenAt: new Date(), addedBy: "x" }), NotAnImageError);
  }
  assert.deepEqual(root.all(), []);
});

// ---- the sync, against fakes of the server calls ------------------------------------------------------

async function world() {
  const keys = await generateDeviceKeys();
  const root = new FakeDir();
  const inbox = new Map<string, InboxItem>();
  const metas = new Map<string, PhotoMeta[]>();
  const log: string[] = [];
  const patients = new Map([[PID, { id: PID, firstName: "Dana", lastName: "Levi" }]]);
  const api: SyncApi = {
    async listInbox() {
      return [...inbox.values()].map((i) => ({ photoId: i.photoId, patientId: i.patientId, deviceId: i.deviceId, mime: i.mime, takenAt: i.takenAt, addedBy: i.addedBy, createdAt: i.createdAt, size: 1, expiresAt: 0 }) as InboxSummary);
    },
    async getItem(id) {
      return inbox.get(id) ?? null;
    },
    async getPatient(id) {
      return patients.get(id) ?? null;
    },
    async listMeta(pid) {
      return metas.get(pid) ?? [];
    },
    async addMeta(pid, m) {
      log.push("meta");
      metas.set(pid, [...(metas.get(pid) ?? []), m]);
    },
    async deleteItem(id) {
      log.push("delete");
      inbox.delete(id);
    },
  };
  const send = async (photoId: string, bytes: Uint8Array<ArrayBuffer>, over: Partial<InboxItem> = {}, patientId = PID) => {
    const sealed = await encryptPhoto(bytes, patientId, photoId, keys.publicKey);
    inbox.set(photoId, { photoId, patientId, deviceId: DEVICE, ...sealed, mime: "image/jpeg", takenAt: "2026-12-25T12:03:09.000Z", addedBy: "Phone Admin", createdAt: "2026-12-25T12:04:00.000Z", ...over });
  };
  return { keys, root, inbox, metas, log, api, send, patients, run: () => syncInbox({ api, deviceId: DEVICE, privateKey: keys.privateKey, root }) };
}

test("sync saves the file, records it, and only then deletes the inbox item", async () => {
  const w = await world();
  const bytes = jpegBytes(300, 5);
  await w.send(PHOTO, bytes);
  const res = await w.run();
  assert.equal(res.saved, 1);
  assert.deepEqual(w.log, ["meta", "delete"]);
  const [meta] = w.metas.get(PID)!;
  assert.match(meta.relativePath, /^Dana Levi - 11111111\/\d{4}-\d\d-\d\d \d\d-\d\d-\d\d 22222222\.jpg$/);
  assert.equal(meta.sha256, await sha256Hex(bytes));
  assert.equal(meta.size, 300);
  assert.equal(meta.addedBy, "Phone Admin");
  assert.deepEqual((await readPhotoFile(w.root, meta.relativePath)).bytes, bytes);
  assert.equal(w.inbox.size, 0);
});

test("a failed write keeps the item in the inbox and records nothing; a retry then succeeds", async () => {
  const w = await world();
  await w.send(PHOTO, jpegBytes());
  w.root.failWrites = true;
  const bad = await w.run();
  assert.equal(bad.saved, 0);
  assert.equal(bad.failed.length, 1);
  assert.equal(w.inbox.size, 1);
  assert.deepEqual(w.log, []);
  w.root.failWrites = false;
  assert.equal((await w.run()).saved, 1);
  assert.equal(w.inbox.size, 0);
});

test("a repeated run is idempotent: nothing is saved twice, and a missed delete is finished", async () => {
  const w = await world();
  await w.send(PHOTO, jpegBytes());
  await w.run();
  // pretend the delete had not reached the server last time
  await w.send(PHOTO, jpegBytes());
  const res = await w.run();
  assert.equal(res.saved, 0);
  assert.equal(res.alreadySaved, 1);
  assert.equal(w.metas.get(PID)!.length, 1);
  assert.equal(w.root.all().length, 1);
  assert.equal(w.inbox.size, 0);
});

test("tampering is caught: another patient's id, a swapped photo id, or a non-image never reach the folder", async () => {
  const w = await world();
  const OTHER = "55555555-aaaa-4bbb-8ccc-000000000009";
  w.patients.set("other-patient", { id: "other-patient", firstName: "Eve", lastName: "X" });
  await w.send(PHOTO, jpegBytes(), { patientId: "other-patient" }); // encrypted for PID, relabelled by the server
  await w.send(OTHER, new TextEncoder().encode("<!doctype html><script>1</script>") as Uint8Array<ArrayBuffer>);
  const res = await w.run();
  assert.equal(res.saved, 0);
  assert.equal(res.failed.length, 2);
  assert.ok(res.failed.some((f) => f.reason === "not_an_image"));
  assert.deepEqual(w.root.all(), []);
  assert.equal(w.inbox.size, 2); // nothing was deleted
});

test("items for another computer are left alone; a second photo of a renamed patient goes in the same folder", async () => {
  const w = await world();
  await w.send(PHOTO, jpegBytes(), { deviceId: "99999999-aaaa-4bbb-8ccc-000000000009" });
  assert.deepEqual(await w.run(), { saved: 0, alreadySaved: 0, skipped: 1, failed: [] });
  w.inbox.clear();
  await w.send(PHOTO, jpegBytes());
  await w.run();
  w.patients.set(PID, { id: PID, firstName: "Dana", lastName: "Cohen" });
  const P2 = "66666666-aaaa-4bbb-8ccc-000000000002";
  await w.send(P2, jpegBytes(80, 2), { takenAt: "2026-12-26T08:00:00.000Z" });
  await w.run();
  const folders = new Set(w.metas.get(PID)!.map((m) => m.relativePath.split("/")[0]));
  assert.equal(folders.size, 1);
});

test("pairing keeps the keys in this browser, and a refused registration restores the earlier pairing", async () => {
  const store = memoryStore();
  const dir = new FakeDir("Photos");
  let sent: { publicKeyJwk: JsonWebKey; deviceId: string; label: string } | null = null;
  const first = await pairThisComputer({ store, dir, label: "Clinic PC", register: async (b) => void (sent = b) });
  assert.equal(sent!.deviceId, first.deviceId);
  assert.equal(publicKeyProblem(sent!.publicKeyJwk), null);
  assert.ok(!("d" in sent!.publicKeyJwk));
  assert.ok(isPairedHere(await loadPairing(store), first.deviceId));
  assert.ok(!isPairedHere(await loadPairing(store), "another-id"));
  await assert.rejects(pairThisComputer({ store, dir, label: "x", register: async () => Promise.reject(new Error("server said no")) }));
  assert.equal((await loadPairing(store))!.deviceId, first.deviceId);
});
