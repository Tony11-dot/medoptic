import "./env";
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { freshStore } from "./helpers";
import type { ExportClient } from "../src/lib/backupExport";
import { handleBackupExport } from "../src/lib/backupExportRoute";
import { listPatientAccess } from "../src/lib/patientAccessLog";

const TOKEN = "t".repeat(48);

/** A stand-in Redis: strings, a list and a sorted set, scanned two keys at a time. */
function fakeClient(extra: Record<string, { type: string; value: unknown }> = {}): ExportClient {
  const data: Record<string, { type: string; value: unknown }> = {
    "patient:1": { type: "string", value: { id: "1", name: "A" } },
    "patient:2": { type: "string", value: { id: "2", name: "B" } },
    "patients:index": { type: "zset", value: ["2", 20, "1", 10] },
    "patient-access:2026-12-01": { type: "list", value: [{ action: "read" }] },
    "session:abc": { type: "string", value: "x" },
    "rl:book:1.1.1.1": { type: "string", value: 3 },
    "backup:patients:2026-11-30": { type: "string", value: [{ id: "1" }] },
    ...extra,
  };
  const names = Object.keys(data);
  return {
    async scan(cursor, { count }) {
      const start = Number(cursor);
      const end = Math.min(start + Math.min(count, 2), names.length);
      return [end >= names.length ? "0" : String(end), names.slice(start, end)];
    },
    async type(k) {
      return data[k]?.type ?? "none";
    },
    async get(k) {
      return data[k].value;
    },
    async lrange(k) {
      return data[k].value as unknown[];
    },
    async zrange(k) {
      return data[k].value as unknown[];
    },
    async hgetall(k) {
      return data[k].value;
    },
    async smembers(k) {
      return data[k].value as unknown[];
    },
  };
}

const req = (headers: Record<string, string> = {}, qs = "") =>
  new Request(`http://x/api/backup/export${qs}`, { headers: { "x-forwarded-for": "9.9.9.9", ...headers } });
const withToken = (qs = "") => req({ authorization: `Bearer ${TOKEN}` }, qs);

async function lines(res: Response) {
  return (await res.text()).split("\n").filter(Boolean).map((l) => JSON.parse(l));
}

beforeEach(async () => {
  await freshStore();
  process.env.BACKUP_TOKEN = TOKEN;
});

test("with no token set the route does not exist, even for a caller that sends one", async () => {
  delete process.env.BACKUP_TOKEN;
  assert.equal((await handleBackupExport(withToken(), async () => fakeClient())).status, 404);
  process.env.BACKUP_TOKEN = "short";
  assert.equal((await handleBackupExport(req({ authorization: "Bearer short" }), async () => fakeClient())).status, 404);
});

test("refuses a missing or wrong token", async () => {
  assert.equal((await handleBackupExport(req(), async () => fakeClient())).status, 401);
  const wrong = req({ authorization: `Bearer ${"u".repeat(48)}` });
  assert.equal((await handleBackupExport(wrong, async () => fakeClient())).status, 401);
});

test("refuses a cursor that is not a number", async () => {
  assert.equal((await handleBackupExport(withToken("?cursor=*"), async () => fakeClient())).status, 400);
});

test("pages through everything the app owns and leaves out sessions, counters and in-Redis snapshots", async () => {
  const client = fakeClient();
  const got: string[] = [];
  let cursor = "0";
  let skipped = 0;
  do {
    const res = await handleBackupExport(withToken(`?cursor=${cursor}`), async () => client);
    assert.equal(res.status, 200);
    const rows = await lines(res);
    const last = rows.pop();
    cursor = last.cursor;
    skipped += last.skipped;
    got.push(...rows.map((r) => r.key));
  } while (cursor !== "0");
  assert.deepEqual(got.sort(), ["patient-access:2026-12-01", "patient:1", "patient:2", "patients:index"]);
  assert.equal(skipped, 3);
});

test("rows carry type and full value (lists and sorted sets too)", async () => {
  const client = fakeClient();
  const all = [];
  let cursor = "0";
  do {
    const rows = await lines(await handleBackupExport(withToken(`?cursor=${cursor}`), async () => client));
    cursor = rows.pop().cursor;
    all.push(...rows);
  } while (cursor !== "0");
  const byKey = Object.fromEntries(all.map((r) => [r.key, r]));
  assert.deepEqual(byKey["patients:index"], { key: "patients:index", type: "zset", value: ["2", 20, "1", 10] });
  assert.deepEqual(byKey["patient:1"].value, { id: "1", name: "A" });
  assert.equal(byKey["patient-access:2026-12-01"].type, "list");
});

test("a failure while reading cuts the stream instead of ending it cleanly", async () => {
  const client = fakeClient();
  client.get = async () => {
    throw new Error("redis down");
  };
  const res = await handleBackupExport(withToken(), async () => client);
  await assert.rejects(res.text());
});

test("each page is logged as a backup access, with no contents and no token", async () => {
  await handleBackupExport(withToken(), async () => fakeClient());
  const entries = await listPatientAccess(1);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].action, "backup");
  assert.ok(!JSON.stringify(entries).includes(TOKEN));
  assert.deepEqual(Object.keys(entries[0]).sort(), ["action", "adminId", "adminName", "at", "ip"]);
});

test("a caller is limited per hour, wrong guesses included", async () => {
  let last = 0;
  for (let i = 0; i < 301; i++) last = (await handleBackupExport(req(), async () => fakeClient())).status;
  assert.equal(last, 429);
});

test("without a database answers 503", async () => {
  assert.equal((await handleBackupExport(withToken(), () => null)).status, 503);
});
