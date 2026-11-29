// Shared setup for the tests: a fresh in-memory Redis stand-in whose clock the
// test controls, and a fresh empty scratch database.
import "./env";
import { promises as fs } from "node:fs";
import { createMemoryKv, setKvForTests } from "../src/lib/redis";

export const clock = { now: 1_700_000_000_000 };
// All code under test reads time through Date.now, so tests can move it.
Date.now = () => clock.now;
export const advance = (seconds: number) => void (clock.now += seconds * 1000);

/** A fresh empty Redis stand-in (and a fresh empty scratch database). */
export async function freshStore() {
  const store = createMemoryKv(() => clock.now);
  setKvForTests(store);
  await fs.rm("/tmp/medoptic-data", { recursive: true, force: true });
  return store;
}
