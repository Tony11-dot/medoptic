// The nightly off-site copy: every key the app owns in Redis, as a stream of
// JSON lines, read by a job on the owner's Mac that encrypts it on arrival
// (see /api/backup/export and docs/backups.md). This module only reads.
//
// One call returns one page: lines `{"key","type","value"}` for up to
// PAGE_KEYS keys, then a last line `{"cursor","keys","skipped"}`. The caller
// repeats with that cursor until it comes back as "0". Streaming means a big
// folder never has to fit in one response. Throwaway keys (sessions, rate
// counters, the in-Redis daily snapshots, which would copy every patient 15
// times) are left out and counted in `skipped`.
import "server-only";
import { timingSafeEqual } from "crypto";

export const PAGE_KEYS = 200;
export const MIN_TOKEN_LENGTH = 32;
const FETCH_AT_ONCE = 25;
// photo-inbox:* holds encrypted photos waiting 14 days for the clinic computer: big, throwaway, and the
// server cannot read them anyway. The photo records (patient-photos:*) and the paired key ARE backed up.
const SKIP_PREFIXES = ["backup:", "rl:", "session:", "txn:done:", "photo-inbox:"];

/** The few Redis calls the export needs (the Upstash client has all of them). */
export interface ExportClient {
  scan(cursor: string, opts: { match: string; count: number }): Promise<[string | number, string[]]>;
  type(key: string): Promise<string>;
  get(key: string): Promise<unknown>;
  lrange(key: string, start: number, stop: number): Promise<unknown[]>;
  zrange(key: string, start: number, stop: number, opts: { withScores: true }): Promise<unknown[]>;
  hgetall(key: string): Promise<unknown>;
  smembers(key: string): Promise<unknown[]>;
}

export const isThrowaway = (key: string) => SKIP_PREFIXES.some((p) => key.startsWith(p));

async function readKey(r: ExportClient, key: string): Promise<{ key: string; type: string; value: unknown } | null> {
  const type = await r.type(key);
  switch (type) {
    case "string":
      return { key, type, value: await r.get(key) };
    case "list":
      return { key, type, value: await r.lrange(key, 0, -1) };
    case "zset":
      return { key, type, value: await r.zrange(key, 0, -1, { withScores: true }) };
    case "hash":
      return { key, type, value: await r.hgetall(key) };
    case "set":
      return { key, type, value: await r.smembers(key) };
    default:
      return null; // gone since the scan, or a type this app never uses
  }
}

/** Stream one page. Errors cut the stream, so the reader sees a failed download, never a short page. */
export function exportPage(r: ExportClient, cursorIn: string): ReadableStream<Uint8Array> {
  const enc = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        let cursor = cursorIn;
        let keys: string[] = [];
        let skipped = 0;
        do {
          const [next, batch] = await r.scan(cursor, { match: "*", count: PAGE_KEYS });
          cursor = String(next);
          for (const k of batch) {
            if (isThrowaway(k)) skipped++;
            else keys.push(k);
          }
        } while (cursor !== "0" && keys.length < PAGE_KEYS);
        keys = [...new Set(keys)]; // SCAN may repeat a key
        let sent = 0;
        for (let i = 0; i < keys.length; i += FETCH_AT_ONCE) {
          const rows = await Promise.all(keys.slice(i, i + FETCH_AT_ONCE).map((k) => readKey(r, k)));
          for (const row of rows) {
            if (!row) continue;
            controller.enqueue(enc.encode(JSON.stringify(row) + "\n"));
            sent++;
          }
        }
        controller.enqueue(enc.encode(JSON.stringify({ cursor, keys: sent, skipped }) + "\n"));
        controller.close();
      } catch (err) {
        controller.error(err);
      }
    },
  });
}

/** True when the request carries `Bearer <BACKUP_TOKEN>`. Unset or short token: nothing passes. */
export function isBackupRequest(request: Request): boolean {
  const secret = process.env.BACKUP_TOKEN;
  if (!secret || secret.length < MIN_TOKEN_LENGTH) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const wanted = Buffer.from(`Bearer ${secret}`);
  return given.length === wanted.length && timingSafeEqual(given, wanted);
}

export const backupTokenConfigured = () => (process.env.BACKUP_TOKEN?.length ?? 0) >= MIN_TOKEN_LENGTH;

/** Cursors are Redis numbers; anything else is refused before it reaches Redis. */
export const validCursor = (c: string | null) => c === null || /^[0-9]{1,20}$/.test(c);
