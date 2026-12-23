// Perf audit item 2: the home page's public data is cached, and every save empties it.
import "./env";
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { freshStore } from "./helpers";
import { useCacheDriverForTests } from "../src/lib/publicCache";
import type { Service } from "../src/lib/types";

// A tiny stand-in for Next's data cache: results are kept until their tag is revalidated.
const entries = new Map<string, { value: unknown; tags: string[] }>();
const revalidated: string[] = [];
let computed = 0;

beforeEach(async () => {
  await freshStore();
  entries.clear();
  revalidated.length = 0;
  computed = 0;
  useCacheDriverForTests({
    active: () => true,
    cache: ((fn: () => Promise<unknown>, keyParts: string[], opts: { tags: string[] }) => async () => {
      const k = keyParts.join("/");
      if (!entries.has(k)) {
        computed++;
        entries.set(k, { value: await fn(), tags: opts.tags });
      }
      return entries.get(k)!.value;
    }) as never,
    revalidate: (tag) => {
      revalidated.push(tag);
      for (const [k, e] of entries) if (e.tags.includes(tag)) entries.delete(k);
    },
  });
});
afterEach(() => useCacheDriverForTests(null));

const L = { ar: "", he: "", en: "x", ru: "" };
const svc = (id: string, enabled: boolean, order: number): Service => ({ id, label: L, description: L, image: "", images: [], enabled, order, createdAt: "2026-01-01T00:00:00.000Z" }) as Service;

test("the second visit is served from the cache", async () => {
  const { getPublicHome } = await import("../src/lib/publicData");
  await getPublicHome();
  await getPublicHome();
  assert.equal(computed, 1);
});

test("saving content shows on the next visit", async () => {
  const { getPublicHome } = await import("../src/lib/publicData");
  const { updateContent } = await import("../src/lib/db");
  await getPublicHome();
  await updateContent((c) => ({ ...c, hero: { ...c.hero, title: { ...c.hero.title, en: "A brand new title" } } }));
  assert.ok(revalidated.includes("content"));
  assert.equal((await getPublicHome()).content.hero.title.en, "A brand new title");
});

test("every public collection's write revalidates its tag", async () => {
  const db = await import("../src/lib/db");
  await db.updateContent((c) => c);
  await db.updateServices((l) => l);
  await db.updateBookingSettings((s) => s);
  await db.updateVacations((l) => l);
  for (const tag of ["content", "services", "bookingSettings", "vacations"]) assert.ok(revalidated.includes(tag), tag);
});

test("only enabled services, in order, ever leave the cache; switching one off shows at once", async () => {
  const { getPublicHome } = await import("../src/lib/publicData");
  const { updateServices } = await import("../src/lib/db");
  await updateServices(() => [svc("b", true, 2), svc("off", false, 0), svc("a", true, 1)]);
  assert.deepEqual((await getPublicHome()).enabledServices.map((s) => s.id), ["a", "b"]);
  await updateServices((l) => l.map((s) => (s.id === "a" ? { ...s, enabled: false } : s)));
  assert.deepEqual((await getPublicHome()).enabledServices.map((s) => s.id), ["b"]);
});

test("appointments and patients are never part of the cached data, and saving them leaves it alone", async () => {
  const { getPublicHome } = await import("../src/lib/publicData");
  const { updateAppointments } = await import("../src/lib/db");
  const home = await getPublicHome();
  assert.deepEqual(Object.keys(home).sort(), ["bookingSettings", "content", "enabledServices", "vacations"]);
  await updateAppointments((l) => l);
  assert.ok(!revalidated.length);
  await getPublicHome();
  assert.equal(computed, 1);
});

test("without a Next server (tests, scripts) there is no cache: every call reads", async () => {
  useCacheDriverForTests(null);
  const { getPublicHome } = await import("../src/lib/publicData");
  const { updateContent } = await import("../src/lib/db");
  await updateContent((c) => ({ ...c, hero: { ...c.hero, title: { ...c.hero.title, en: "first" } } }));
  assert.equal((await getPublicHome()).content.hero.title.en, "first");
  await updateContent((c) => ({ ...c, hero: { ...c.hero, title: { ...c.hero.title, en: "second" } } }));
  assert.equal((await getPublicHome()).content.hero.title.en, "second");
});
