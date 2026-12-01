import "./env";
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { advance, freshStore } from "./helpers";
import {
  createOrMergePatient,
  getPatient,
  getPatients,
  putPatient,
  removePatient,
  updatePatient,
} from "../src/lib/db";
import {
  HOLD_KEY,
  INDEX_KEY,
  LEGACY_KEY,
  MARKER_KEY,
  PRE_MIGRATION_BACKUP,
  checksumOf,
  migratePatients,
  type MigrationMarker,
} from "../src/lib/patientStore";
import { backupPatients, restorePatients } from "../src/lib/backup";
import type { Kv } from "../src/lib/redis";
import type { EyeExam, Patient } from "../src/lib/types";

let store: Kv;
beforeEach(async () => {
  store = await freshStore();
});

const exam = (n: number): EyeExam => ({
  id: `e${n}`,
  date: "2026-01-01",
  createdAt: "2026-01-01T00:00:00.000Z",
  results: [{ id: `r${n}`, table: { od: { sph: "-1.00" }, os: { sph: "-1.25" } } }],
});
const mk = (n: number, exams = 1): Patient => ({
  id: `id-${n}`,
  createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, n)).toISOString(),
  firstName: `First${n}`,
  lastName: `Last${n}`,
  idNumber: String(100000000 + n),
  exams: Array.from({ length: exams }, (_, i) => exam(i)),
});
// The old list is newest first.
const legacyList = (n: number) => Array.from({ length: n }, (_, i) => mk(n - i));
const seedLegacy = (list: Patient[]) => store.set(LEGACY_KEY, list);
const byId = (l: Patient[]) => [...l].sort((a, b) => a.id.localeCompare(b.id));

test("migration: no old value at all", async () => {
  assert.deepEqual(await getPatients(), []);
  const marker = await store.get<MigrationMarker>(MARKER_KEY);
  assert.equal(marker?.count, 0);
});

test("migration: an empty old list", async () => {
  await seedLegacy([]);
  assert.deepEqual(await getPatients(), []);
  assert.ok(await store.get(MARKER_KEY));
});

test("migration: one patient, then many; every record identical, old value untouched", async () => {
  for (const n of [1, 75]) {
    store = await freshStore();
    const list = legacyList(n);
    await seedLegacy(list);
    const got = await getPatients();
    assert.deepEqual(got, list, "same records, newest first");
    assert.deepEqual(await store.get(LEGACY_KEY), list, "old value untouched");
    assert.deepEqual(await store.get(PRE_MIGRATION_BACKUP), list, "snapshot taken");
    const marker = (await store.get<MigrationMarker>(MARKER_KEY))!;
    assert.equal(marker.count, n);
    assert.equal(marker.checksum, checksumOf(list));
    assert.ok(Date.parse(marker.keepLegacyUntil) - Date.parse(marker.at) >= 30 * 86400_000);
    assert.equal((await store.zrangeRev(INDEX_KEY)).length, n);
  }
});

test("migration: one huge patient survives byte for byte", async () => {
  const big = mk(1, 200);
  big.exams[0].notes = "ש".repeat(2000);
  big.exams.forEach((e) => (e.results = Array.from({ length: 20 }, (_, i) => ({ id: `${e.id}-${i}`, table: { od: { sph: "1.00", cyl: "-0.50" }, os: {} } }))));
  const list = [big, mk(2)];
  assert.ok(JSON.stringify(big).length > 100_000);
  await seedLegacy(list);
  assert.deepEqual(await getPatient("id-1"), big);
  assert.deepEqual((await getPatients()).length, 2);
});

test("migration is idempotent: running it again changes nothing", async () => {
  await seedLegacy(legacyList(10));
  await getPatients();
  const verBefore = await store.get("patient:id-3:ver");
  await store.del(MARKER_KEY); // as if a second request found no marker
  assert.equal(await migratePatients(store), "done");
  assert.equal(await store.get("patient:id-3:ver"), verBefore, "identical records are not rewritten");
  assert.equal((await getPatients()).length, 10);
});

test("migration resumes after a run that died half way", async () => {
  const list = legacyList(50);
  await seedLegacy(list);
  assert.equal(await migratePatients(store, { maxWrites: 5 }), "partial");
  assert.equal(await store.get(MARKER_KEY), null, "no marker yet, so readers still use the old value");
  assert.deepEqual(await getPatients().then(byId), byId(list));
});

test("concurrent first requests migrate once and all see every patient", async () => {
  const list = legacyList(40);
  await seedLegacy(list);
  const results = await Promise.all(Array.from({ length: 12 }, () => getPatients()));
  for (const r of results) assert.deepEqual(byId(r), byId(list));
  assert.equal(await store.get("patient:id-7:ver"), 1, "written once, not once per request");
});

test("a broken old value is not migrated; the old value keeps serving", async () => {
  const list = [mk(1), { ...mk(2), id: "id-1" }];
  await seedLegacy(list);
  const origError = console.error;
  console.error = () => {};
  try {
    assert.deepEqual(await getPatients(), list);
  } finally {
    console.error = origError;
  }
  assert.equal(await store.get(MARKER_KEY), null);
  assert.deepEqual(await store.get(LEGACY_KEY), list);
});

test("writes before the marker go to the old value and are migrated later", async () => {
  await seedLegacy(legacyList(3));
  await store.set(HOLD_KEY, "1");
  const added = await createOrMergePatient({ firstName: "N", lastName: "M", idNumber: "999", exams: [] });
  assert.equal((await store.get<Patient[]>(LEGACY_KEY))!.length, 4);
  assert.equal(await store.get(MARKER_KEY), null);
  await store.del(HOLD_KEY);
  const all = await getPatients();
  assert.equal(all.length, 4);
  assert.ok(all.some((p) => p.id === added.id));
});

test("concurrent writes to two different patients both survive", async () => {
  await seedLegacy(legacyList(5));
  await getPatients();
  await Promise.all([
    updatePatient("id-1", (p) => ({ ...p, firstName: "One" })),
    updatePatient("id-2", (p) => ({ ...p, firstName: "Two" })),
    createOrMergePatient({ firstName: "New", lastName: "P", idNumber: "55555", exams: [] }),
  ]);
  const all = await getPatients();
  assert.equal(all.length, 6);
  assert.equal((await getPatient("id-1"))!.firstName, "One");
  assert.equal((await getPatient("id-2"))!.firstName, "Two");
});

test("concurrent writes to the same patient: one wins each round, none is lost or corrupted", async () => {
  await seedLegacy(legacyList(2));
  await getPatients();
  await Promise.all(
    Array.from({ length: 10 }, (_, i) => updatePatient("id-1", (p) => ({ ...p, exams: [...p.exams, exam(100 + i)] }))),
  );
  const p = (await getPatient("id-1"))!;
  assert.equal(p.exams.length, 11, "every appended exam is there exactly once");
  assert.equal(new Set(p.exams.map((e) => e.id)).size, 11);
  // Plain overwrites: the result is exactly one of the written values.
  await Promise.all(["A", "B", "C"].map((n) => updatePatient("id-2", (q) => ({ ...q, firstName: n }))));
  assert.ok(["A", "B", "C"].includes((await getPatient("id-2"))!.firstName));
  assert.equal((await getPatients()).length, 2);
});

test("the same ID number added at the same moment makes one folder with both exams", async () => {
  await getPatients();
  const input = (n: number) => ({ firstName: "S", lastName: "T", idNumber: "12-345", exams: [exam(n)] });
  await Promise.all([createOrMergePatient(input(1)), createOrMergePatient(input(2)), createOrMergePatient(input(3))]);
  const all = await getPatients();
  assert.equal(all.length, 1);
  assert.equal(all[0].exams.length, 3);
});

test("update, delete, a stale write after delete, and an ID number change", async () => {
  await seedLegacy(legacyList(3));
  await getPatients();
  assert.equal(await updatePatient("nope", (p) => p), undefined);
  assert.equal(await removePatient("id-2"), true);
  assert.equal(await removePatient("id-2"), false);
  assert.equal(await updatePatient("id-2", (p) => p), undefined);
  assert.deepEqual((await getPatients()).map((p) => p.id), ["id-3", "id-1"]);
  await updatePatient("id-1", (p) => ({ ...p, idNumber: "777" }));
  const again = await createOrMergePatient({ firstName: "x", lastName: "y", idNumber: "777", exams: [exam(9)] });
  assert.equal(again.id, "id-1", "merged by the new ID number");
  const old = await createOrMergePatient({ firstName: "x", lastName: "y", idNumber: String(100000001), exams: [] });
  assert.notEqual(old.id, "id-1", "the old number is free again");
});

test("backup contains every patient from the per-patient layout, and restore puts them back", async () => {
  await seedLegacy(legacyList(30));
  await getPatients();
  await createOrMergePatient({ firstName: "Late", lastName: "Add", idNumber: "424242", exams: [] });
  const { date, folders } = await backupPatients();
  assert.equal(folders, 31);
  const snap = (await store.get<Patient[]>(`backup:patients:${date}`))!;
  assert.deepEqual(byId(snap), byId(await getPatients()));
  await removePatient("id-5");
  await updatePatient("id-6", (p) => ({ ...p, firstName: "Changed" }));
  assert.equal(await restorePatients(date), 31);
  assert.deepEqual(byId(await getPatients()), byId(snap));
});

test("the 14-day snapshots still expire after 14 days", async () => {
  await getPatients();
  const { date } = await backupPatients();
  advance(14 * 86400 + 60);
  assert.equal(await store.get(`backup:patients:${date}`), null);
});

test("rollback: clearing the marker (and setting the hold) goes back to the old value", async () => {
  const list = legacyList(4);
  await seedLegacy(list);
  await getPatients();
  await updatePatient("id-1", (p) => ({ ...p, firstName: "AfterMigration" }));
  await store.set(HOLD_KEY, "1");
  await store.del(MARKER_KEY);
  assert.deepEqual(await getPatients(), list, "the old value, as it was");
  // Roll forward again: the keyed copy is rebuilt from the old value, and what it held is kept aside.
  await store.del(HOLD_KEY);
  assert.deepEqual(await getPatients(), list);
  const kept = await store.keys("backup:patients:keyed-before-remigration:*");
  assert.equal(kept.length, 1);
  const saved = (await store.get<Patient[]>(kept[0]))!;
  assert.equal(saved.find((p) => p.id === "id-1")!.firstName, "AfterMigration");
});

test("a legacy write racing the marker either lands before it (and is migrated) or retries into the new layout", async () => {
  await seedLegacy(legacyList(20));
  await store.set(HOLD_KEY, "1");
  const first = createOrMergePatient({ firstName: "R", lastName: "R", idNumber: "31337", exams: [] });
  await first;
  await store.del(HOLD_KEY);
  const [, , created] = await Promise.all([
    getPatients(),
    getPatients(),
    createOrMergePatient({ firstName: "Q", lastName: "Q", idNumber: "27182", exams: [] }),
  ]);
  const all = await getPatients();
  assert.equal(all.length, 22);
  assert.ok(all.some((p) => p.id === created.id));
});
