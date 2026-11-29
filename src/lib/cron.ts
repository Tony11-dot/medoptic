// Vercel's cron calls our routes with `Authorization: Bearer <CRON_SECRET>`.
import "server-only";
import { timingSafeEqual } from "crypto";

/** True when the request carries the cron secret. With no CRON_SECRET set, nothing passes. */
export function isCronRequest(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const wanted = Buffer.from(`Bearer ${secret}`);
  return given.length === wanted.length && timingSafeEqual(given, wanted);
}
