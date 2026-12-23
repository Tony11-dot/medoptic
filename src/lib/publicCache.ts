// Cache for the PUBLIC data of the home page (site text, enabled services, opening hours,
// closures), shared by every visit and every server instance, and thrown away the moment the
// admin saves.
//  - Only public site data goes through here: never appointments, patients or anything with a
//    name or a phone number.
//  - Every write in db.ts (`mutate`) calls `invalidate(key)` after it saved, which marks the tags
//    stale so the next visit re-reads (`expire: 0`: no stale answer). A 1-hour limit backs that up.
//  - Outside a Next server (unit tests, scripts) there is no cache and no tag to revalidate: the
//    function just runs, so behaviour there is exactly as before.
import "server-only";
import { revalidateTag, unstable_cache } from "next/cache";

interface Driver {
  active: () => boolean;
  cache: typeof unstable_cache;
  revalidate: (tag: string) => void;
}
let driver: Driver = {
  active: () => Boolean(process.env.NEXT_RUNTIME),
  cache: unstable_cache,
  revalidate: (tag) => revalidateTag(tag, { expire: 0 }),
};
/** For tests only: a stand-in for Next's data cache. */
export const useCacheDriverForTests = (d: Driver | null) =>
  void (driver = d ?? { active: () => Boolean(process.env.NEXT_RUNTIME), cache: unstable_cache, revalidate: (tag) => revalidateTag(tag, { expire: 0 }) });

/** What each stored collection feeds into the cached public data. */
const TAGS_FOR_KEY: Record<string, string[]> = {
  content: ["content"],
  services: ["services"],
  bookingSettings: ["bookingSettings"],
  vacations: ["vacations"],
};

/** Wrap an async reader of public data. Tags tell `invalidate` which writes affect it. */
export function cachedPublic<T>(fn: () => Promise<T>, keyParts: string[], tags: string[]): () => Promise<T> {
  return () => (driver.active() ? driver.cache(fn, keyParts, { tags, revalidate: 3600 })() : fn());
}

/** Call after a collection was saved. Never throws: a failure only means the 1-hour limit applies. */
export function invalidate(key: string): void {
  if (!driver.active()) return;
  for (const tag of TAGS_FOR_KEY[key] ?? []) {
    try {
      driver.revalidate(tag);
    } catch (e) {
      console.error(`[cache] could not revalidate "${tag}":`, e);
    }
  }
}
