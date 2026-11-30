import "./env";
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { advance, freshStore } from "./helpers";
import { ACCESS_LOG_DAYS, listPatientAccess, logPatientAccess, SYSTEM_ACTOR } from "../src/lib/patientAccessLog";
import { BACKUP_DAYS, backupPatients } from "../src/lib/backup";
import { updatePatients } from "../src/lib/db";
import { isCronRequest } from "../src/lib/cron";
import { OWNER } from "../src/lib/session";
import type { Patient } from "../src/lib/types";

const req = (headers: Record<string, string> = {}) => new Request("http://x/api", { headers });

beforeEach(async () => {
  await freshStore();
  delete process.env.CRON_SECRET;
});

test("each access writes one entry with time, action, folder id and IP", async () => {
  await logPatientAccess(req({ "x-forwarded-for": "5.5.5.5, 10.0.0.1" }), OWNER, "read", { folderId: "abc" });
  await logPatientAccess(req(), OWNER, "read", { count: 12 });
  const entries = await listPatientAccess(1);
  assert.equal(entries.length, 2);
  assert.deepEqual(
    entries.map((e) => [e.action, e.folderId, e.count, e.ip]).sort(),
    [["read", "abc", undefined, "5.5.5.5"], ["read", undefined, 12, "unknown"]].sort(),
  );
  assert.ok(!Number.isNaN(Date.parse(entries[0].at)));
});

test("entries hold nothing but the fixed fields (no contents can leak in)", async () => {
  await logPatientAccess(req(), OWNER, "write", { folderId: "f1" });
  const [entry] = await listPatientAccess(1);
  assert.deepEqual(Object.keys(entry).sort(), ["action", "adminId", "adminName", "at", "folderId", "ip"]);
});

test("entries are kept for over a year and gone after the retention period", async () => {
  await logPatientAccess(req(), OWNER, "delete", { folderId: "old" });
  advance(365 * 24 * 3600);
  assert.equal((await listPatientAccess(ACCESS_LOG_DAYS)).length, 1);
  advance(40 * 24 * 3600);
  assert.equal((await listPatientAccess(ACCESS_LOG_DAYS)).length, 0);
});

test("the list asks only for as many days as requested", async () => {
  await logPatientAccess(req(), OWNER, "read", { folderId: "a" });
  advance(3 * 24 * 3600);
  await logPatientAccess(req(), OWNER, "read", { folderId: "b" });
  assert.equal((await listPatientAccess(1)).length, 1);
  assert.equal((await listPatientAccess(7)).length, 2);
});

test("the cron secret check: right secret passes, everything else fails", () => {
  assert.equal(isCronRequest(req({ authorization: "Bearer anything" })), false); // no secret configured
  process.env.CRON_SECRET = "s3cret-value";
  assert.equal(isCronRequest(req({ authorization: "Bearer s3cret-value" })), true);
  assert.equal(isCronRequest(req({ authorization: "Bearer s3cret-valuf" })), false);
  assert.equal(isCronRequest(req({ authorization: "s3cret-value" })), false);
  assert.equal(isCronRequest(req()), false);
});

test("backup copies the patient list under a dated key that expires after 14 days", async () => {
  const store = await freshStore();
  const patient = { id: "p1", createdAt: "2026-01-01", firstName: "A", lastName: "B", idNumber: "1", exams: [] } as Patient;
  await updatePatients(() => [patient]);
  const { date, folders } = await backupPatients();
  assert.equal(folders, 1);
  assert.deepEqual(await store.get(`backup:patients:${date}`), [patient]);
  advance((BACKUP_DAYS * 24 * 3600) - 60);
  assert.notEqual(await store.get(`backup:patients:${date}`), null);
  advance(120);
  assert.equal(await store.get(`backup:patients:${date}`), null);
});

test("each entry says which admin did it; the nightly backup is its own actor", async () => {
  await logPatientAccess(req(), OWNER, "read", { folderId: "f1" });
  await logPatientAccess(req(), { id: "u1", name: "Ana Cohen", isOwner: false }, "delete", { folderId: "f2" });
  await logPatientAccess(req(), SYSTEM_ACTOR, "backup", { count: 3 });
  const who = (await listPatientAccess(1)).map((e) => [e.action, e.adminId, e.adminName]).sort();
  assert.deepEqual(who, [
    ["backup", "system", "Scheduled backup"],
    ["delete", "u1", "Ana Cohen"],
    ["read", "owner", "Owner"],
  ]);
});
