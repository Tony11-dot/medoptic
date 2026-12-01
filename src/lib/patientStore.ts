// Patient folders in Redis: one value per patient (`patient:<id>`) plus an index,
// instead of one value holding every patient.
//
//   patient:<id>        the folder (JSON)
//   patient:<id>:ver    its version counter; every write is checked against it
//   patients:index      sorted set of ids, scored by creation time (newest first)
//   patient-idkey:<n>   digits of an ID number -> folder id (for "same person again")
//   patients:migrated   the marker: present = use the keys above, absent = use `patients`
//   patients:migration-hold  rollback switch: while present, never migrate
//
// The old single value (`patients`, with `patients:ver`) is never changed by the
// migration and stays as the fallback. See docs/patient-storage.md.
//
// A write is one transaction (Kv.txn): it applies only if the patient's version
// is still what we read and the marker is still in the state we read it in.
// Two writers on different patients never touch the same key; on the same
// patient one wins and the other re-reads and re-applies.
import "server-only";
import { createHash, randomUUID } from "crypto";
import { kv, type Kv, type Txn, type TxnOp, type TxnRequire } from "./redis";
import { mergeExams, type PatientInput } from "./patient";
import { idKey } from "./validation";
import type { Patient } from "./types";

export const LEGACY_KEY = "patients";
export const LEGACY_VER = "patients:ver";
export const MARKER_KEY = "patients:migrated";
export const HOLD_KEY = "patients:migration-hold";
export const INDEX_KEY = "patients:index";
const LOCK_KEY = "patients:migrating";
const FAILED_KEY = "patients:migration-failed";
export const PRE_MIGRATION_BACKUP = "backup:patients:pre-migration";
export const LEGACY_KEEP_DAYS = 30;
const DAY_S = 24 * 60 * 60;

const pKey = (id: string) => `patient:${id}`;
const vKey = (id: string) => `patient:${id}:ver`;
const mapKey = (digits: string) => `patient-idkey:${digits}`;
const member = (id: string) => `i:${id}`; // keeps numeric-looking ids from being read back as numbers
const unmember = (m: string) => m.slice(2);
const score = (p: Patient) => Date.parse(p.createdAt) || 0;
const eqOrAbsent = (key: string, v: unknown): TxnRequire => (v == null ? { key, absent: true } : { key, eq: String(v) });

export interface MigrationMarker {
  at: string;
  count: number;
  /** sha256 over every record, in id order. */
  checksum: string;
  /** The old value is kept at least until this date; delete `patients` then. */
  keepLegacyUntil: string;
}

/** Thrown inside an operation when the marker flipped under it; the caller re-decides the mode. */
class ModeChanged extends Error {}

// ---- Migration ----------------------------------------------------------------

const canonical = (p: unknown) => JSON.stringify(p);
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
export function checksumOf(patients: Patient[]): string {
  const rows = patients.map((p) => `${p.id}:${sha(canonical(p))}`).sort();
  return sha(rows.join("\n"));
}

function validateLegacy(value: unknown): Patient[] {
  if (value == null) return [];
  if (!Array.isArray(value)) throw new Error("the old patients value is not a list");
  const seen = new Set<string>();
  for (const p of value as Patient[]) {
    if (!p || typeof p !== "object" || typeof p.id !== "string" || !p.id || typeof p.createdAt !== "string")
      throw new Error("an old patient record has no id or createdAt");
    if (seen.has(p.id)) throw new Error("two old patient records share an id");
    seen.add(p.id);
  }
  return value as Patient[];
}

async function indexIds(store: Kv): Promise<string[]> {
  return (await store.zrangeRev(INDEX_KEY)).map(unmember);
}

async function readMany(store: Kv, ids: string[]): Promise<Patient[]> {
  const out: Patient[] = [];
  for (let i = 0; i < ids.length; i += 100) {
    const chunk = ids.slice(i, i + 100);
    const rows = await store.mget<Patient>(chunk.map(pKey));
    rows.forEach((p, j) => {
      if (!p) throw new Error(`patient ${chunk[j]} is in the index but its value is missing`);
      out.push(p);
    });
  }
  return out;
}

export interface MigrateOptions {
  /** Stop (and resume on the next request) after this long. */
  budgetMs?: number;
  /** Tests only: stop after this many record writes, to simulate a run that dies half way. */
  maxWrites?: number;
}

/** Copy the old value into per-patient keys, verify, then set the marker.
 * Idempotent and resumable; returns "done", or "partial" if it ran out of time. */
export async function migratePatients(store: Kv, opts: MigrateOptions = {}): Promise<"done" | "partial"> {
  const started = Date.now();
  let writes = 0;
  const outOfTime = () =>
    (opts.budgetMs !== undefined && Date.now() - started > opts.budgetMs) ||
    (opts.maxWrites !== undefined && writes >= opts.maxWrites);

  for (let attempt = 0; attempt < 4; attempt++) {
    const ver = await store.get<number>(LEGACY_VER);
    const legacy = validateLegacy(await store.get<unknown>(LEGACY_KEY));

    // 1. A snapshot with the existing backup mechanism's lifetime, read back to be sure it is whole.
    await store.set(PRE_MIGRATION_BACKUP, legacy, (LEGACY_KEEP_DAYS + 15) * DAY_S);
    const saved = await store.get<Patient[]>(PRE_MIGRATION_BACKUP);
    if (!saved || saved.length !== legacy.length) throw new Error("could not save the pre-migration snapshot");

    // 2. Keys left over from an earlier attempt or a rollback belong to the migration until the
    //    marker exists: keep a copy if they hold anything, then make them match the old value exactly.
    const existing = await indexIds(store);
    const legacyIds = new Set(legacy.map((p) => p.id));
    if (attempt === 0 && existing.length) {
      const residue = await readMany(store, existing);
      const day = new Date(Date.now()).toISOString().slice(0, 10);
      await store.set(`backup:patients:keyed-before-remigration:${day}`, residue, (LEGACY_KEEP_DAYS + 15) * DAY_S);
    }

    for (let i = 0; i < legacy.length; i += 20) {
      await Promise.all(
        legacy.slice(i, i + 20).map(async (p) => {
          const have = await store.get<Patient>(pKey(p.id));
          if (have && canonical(have) === canonical(p) && existing.includes(p.id)) return;
          writes++;
          await store.txn({
            require: [],
            ops: [
              { op: "set", key: pKey(p.id), value: canonical(p) },
              { op: "incr", key: vKey(p.id) },
              { op: "zadd", key: INDEX_KEY, score: score(p), member: member(p.id) },
            ],
          });
        }),
      );
      if (outOfTime() && i + 20 < legacy.length) return "partial";
    }
    for (const id of existing.filter((e) => !legacyIds.has(e))) {
      await store.txn({
        require: [],
        ops: [
          { op: "del", key: pKey(id) },
          { op: "del", key: vKey(id) },
          { op: "zrem", key: INDEX_KEY, member: member(id) },
        ],
      });
    }

    // 3. The ID-number lookup: the first folder with a given number wins, as in the old list.
    const wanted = new Map<string, string>();
    for (const p of legacy) {
      const k = idKey(p.idNumber ?? "");
      if (k && !wanted.has(k)) wanted.set(k, p.id);
    }
    for (const key of await store.keys("patient-idkey:*")) {
      if (wanted.get(key.slice("patient-idkey:".length)) === undefined) await store.del(key);
    }
    for (const [k, id] of wanted) await store.set(mapKey(k), id);

    // 4. Verify every record, the index and the lookup against the old value.
    const newIds = await indexIds(store);
    if (newIds.length !== legacy.length || newIds.some((id) => !legacyIds.has(id)))
      throw new Error(`verification: index has ${newIds.length} folders, the old value ${legacy.length}`);
    const copied = await readMany(store, newIds);
    const want = checksumOf(legacy);
    if (checksumOf(copied) !== want) throw new Error("verification: checksum of the copied folders differs");
    for (const [k, id] of wanted) {
      if ((await store.get<string>(mapKey(k))) !== id) throw new Error("verification: ID-number lookup differs");
    }

    // 5. The marker, only if nobody changed the old value meanwhile (otherwise go round again).
    const at = new Date(Date.now());
    const marker: MigrationMarker = {
      at: at.toISOString(),
      count: legacy.length,
      checksum: want,
      keepLegacyUntil: new Date(at.getTime() + LEGACY_KEEP_DAYS * DAY_S * 1000).toISOString(),
    };
    const ok = await store.txn({
      require: [{ key: MARKER_KEY, absent: true }, eqOrAbsent(LEGACY_VER, ver)],
      ops: [
        { op: "set", key: MARKER_KEY, value: JSON.stringify(marker) },
        { op: "incr", key: LEGACY_VER }, // any old-path write still in flight now fails its check
      ],
    });
    if (ok) return "done";
  }
  throw new Error("the old patients value kept changing during the migration");
}

/** Run the migration if nobody else is. Never throws: on any problem the old value keeps serving. */
async function tryMigrate(store: Kv): Promise<void> {
  try {
    if (await store.get(FAILED_KEY)) return;
    const token = randomUUID();
    if (!(await store.setIfAbsent(LOCK_KEY, token, 120))) return; // another request is migrating
    try {
      await migratePatients(store, { budgetMs: 8000 });
    } catch (err) {
      console.error("patient migration failed; staying on the old value:", err instanceof Error ? err.message : err);
      await store.set(FAILED_KEY, { at: new Date(Date.now()).toISOString() }, 600);
    } finally {
      if ((await store.get<string>(LOCK_KEY)) === token) await store.del(LOCK_KEY);
    }
  } catch (err) {
    console.error("patient migration could not start:", err instanceof Error ? err.message : err);
  }
}

type Mode = "keyed" | "legacy";
async function modeOf(store: Kv): Promise<Mode> {
  if (await store.get(MARKER_KEY)) return "keyed";
  if (await store.get(HOLD_KEY)) return "legacy";
  await tryMigrate(store);
  return (await store.get(MARKER_KEY)) ? "keyed" : "legacy";
}

async function inMode<R>(run: (store: Kv, mode: Mode) => Promise<R>): Promise<R> {
  const store = await kv();
  for (let i = 0; i < 4; i++) {
    try {
      return await run(store, await modeOf(store));
    } catch (err) {
      if (!(err instanceof ModeChanged)) throw err;
    }
  }
  throw new Error("patient storage kept switching mode");
}

const backoff = (attempt: number) => new Promise((r) => setTimeout(r, 20 * (attempt + 1) + Math.random() * 40));
const ATTEMPTS = 12;

// ---- Per-patient layout ---------------------------------------------------------

interface Seen {
  p: Patient;
  ver: string | null;
}

async function readOne(store: Kv, id: string): Promise<Seen | null> {
  const [p, ver] = await Promise.all([store.get<Patient>(pKey(id)), store.get<number>(vKey(id))]);
  return p ? { p, ver: ver == null ? null : String(ver) } : null;
}

/** The transaction that turns `before` into `after` (null = create / delete). */
async function plan(store: Kv, id: string, before: Seen | null, after: Patient | null): Promise<Txn> {
  const require: TxnRequire[] = [{ key: MARKER_KEY, present: true }];
  const ops: TxnOp[] = [];
  if (before) require.push(eqOrAbsent(vKey(id), before.ver));
  else require.push({ key: pKey(id), absent: true });

  const oldK = before ? idKey(before.p.idNumber ?? "") : "";
  const newK = after ? idKey(after.idNumber ?? "") : "";
  if (oldK !== newK) {
    if (oldK && (await store.get<string>(mapKey(oldK))) === id) {
      require.push({ key: mapKey(oldK), eq: JSON.stringify(id) });
      ops.push({ op: "del", key: mapKey(oldK) });
    }
    if (newK && (await store.get<string>(mapKey(newK))) == null) {
      require.push({ key: mapKey(newK), absent: true });
      ops.push({ op: "set", key: mapKey(newK), value: JSON.stringify(id) });
    }
  }
  if (after) {
    ops.push({ op: "set", key: pKey(id), value: canonical(after) });
    ops.push({ op: "incr", key: vKey(id) });
    ops.push({ op: "zadd", key: INDEX_KEY, score: score(after), member: member(id) });
  } else {
    ops.push({ op: "del", key: pKey(id) }, { op: "del", key: vKey(id) }, { op: "zrem", key: INDEX_KEY, member: member(id) });
  }
  return { require, ops, token: randomUUID() };
}

async function lostRace(store: Kv, attempt: number): Promise<void> {
  if (!(await store.get(MARKER_KEY))) throw new ModeChanged();
  await backoff(attempt);
}

async function keyedList(store: Kv): Promise<Patient[]> {
  return readMany(store, await indexIds(store));
}

async function keyedMutate(store: Kv, id: string, fn: (p: Patient) => Patient | null): Promise<Patient | null | undefined> {
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const seen = await readOne(store, id);
    if (!seen) return undefined;
    const next = fn(structuredClone(seen.p));
    if (await store.txn(await plan(store, id, seen, next))) return next;
    await lostRace(store, attempt);
  }
  throw new Error(`patient ${id}: persistent write contention`);
}

async function keyedCreateOrMerge(store: Kv, input: PatientInput): Promise<Patient> {
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const key = idKey(input.idNumber);
    const mapped = key ? await store.get<string>(mapKey(key)) : null;
    const seen = mapped ? await readOne(store, mapped) : null;
    if (mapped && !seen) await store.del(mapKey(key)); // a lookup pointing at nothing
    const result = seen
      ? mergeExams(seen.p, input)
      : ({ id: randomUUID(), createdAt: new Date(Date.now()).toISOString(), ...input } as Patient);
    if (await store.txn(await plan(store, result.id, seen, result))) return result;
    await lostRace(store, attempt);
  }
  throw new Error("patient create: persistent write contention");
}

// ---- The old single value (until the marker exists) --------------------------------

async function legacyMutate<R>(store: Kv, fn: (list: Patient[]) => { list: Patient[]; result: R }): Promise<R> {
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const [ver, list] = await Promise.all([store.get<number>(LEGACY_VER), store.get<Patient[]>(LEGACY_KEY)]);
    const { list: next, result } = fn(structuredClone(list ?? []));
    const ok = await store.txn({
      require: [{ key: MARKER_KEY, absent: true }, eqOrAbsent(LEGACY_VER, ver)],
      ops: [
        { op: "set", key: LEGACY_KEY, value: JSON.stringify(next) },
        { op: "incr", key: LEGACY_VER },
      ],
      token: randomUUID(),
    });
    if (ok) return result;
    if (await store.get(MARKER_KEY)) throw new ModeChanged();
    await backoff(attempt);
  }
  throw new Error("patients: persistent write contention");
}

// The same changes as plain list functions: used on the old value, and for local
// development without Redis (one JSON file).
export const listOps = {
  createOrMerge(list: Patient[], input: PatientInput) {
    const key = idKey(input.idNumber);
    const existing = key ? list.find((p) => idKey(p.idNumber) === key) : undefined;
    if (existing) {
      const merged = mergeExams(existing, input);
      return { list: list.map((p) => (p.id === existing.id ? merged : p)), result: merged };
    }
    const created = { id: randomUUID(), createdAt: new Date(Date.now()).toISOString(), ...input } as Patient;
    return { list: [created, ...list], result: created };
  },
  update(list: Patient[], id: string, fn: (p: Patient) => Patient) {
    let result: Patient | undefined;
    const next = list.map((p) => (p.id === id ? (result = fn(p)) : p));
    return { list: next, result };
  },
  remove(list: Patient[], id: string) {
    const next = list.filter((p) => p.id !== id);
    return { list: next, result: next.length !== list.length };
  },
  upsert(list: Patient[], patient: Patient) {
    const has = list.some((p) => p.id === patient.id);
    return { list: has ? list.map((p) => (p.id === patient.id ? patient : p)) : [patient, ...list], result: patient };
  },
};

// ---- Public API (what db.ts exposes) ---------------------------------------------------

/** Every folder, newest first. */
export const listPatients = () =>
  inMode(async (store, mode) => (mode === "keyed" ? keyedList(store) : (await store.get<Patient[]>(LEGACY_KEY)) ?? []));

export const findPatient = (id: string) =>
  inMode(async (store, mode) =>
    mode === "keyed" ? ((await readOne(store, id))?.p ?? undefined) : ((await store.get<Patient[]>(LEGACY_KEY)) ?? []).find((p) => p.id === id),
  );

/** Create a folder, or append the exams to the one with the same ID number. */
export const createOrMergePatient = (input: PatientInput) =>
  inMode((store, mode) =>
    mode === "keyed" ? keyedCreateOrMerge(store, input) : legacyMutate(store, (l) => listOps.createOrMerge(l, input)),
  );

/** Change one folder; undefined when it does not exist. */
export const updatePatient = (id: string, fn: (p: Patient) => Patient) =>
  inMode(async (store, mode) =>
    mode === "keyed"
      ? ((await keyedMutate(store, id, fn)) ?? undefined)
      : legacyMutate(store, (l) => listOps.update(l, id, fn)),
  );

/** Delete one folder; false when it did not exist. */
export const deletePatient = (id: string) =>
  inMode(async (store, mode) => {
    if (mode !== "keyed") return legacyMutate(store, (l) => listOps.remove(l, id));
    return (await keyedMutate(store, id, () => null)) !== undefined;
  });

/** Put a folder exactly as given (restore from a backup): replaces the one with that id, or adds it. */
export const upsertPatient = (patient: Patient) =>
  inMode(async (store, mode) => {
    if (mode !== "keyed") return legacyMutate(store, (l) => listOps.upsert(l, patient));
    for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
      const seen = await readOne(store, patient.id);
      if (await store.txn(await plan(store, patient.id, seen, patient))) return patient;
      await lostRace(store, attempt);
    }
    throw new Error(`patient ${patient.id}: persistent write contention`);
  });
