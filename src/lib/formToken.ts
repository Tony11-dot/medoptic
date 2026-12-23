// "How long was the booking form open?" answered by the server, not the browser.
// The page is rendered with a signed timestamp (issueFormToken); the form sends it back
// with the booking. A script that posts straight to the API has no token, one that fetched
// the page and posts at once is too fast: both are refused, while a person, who needs well
// over a few seconds to fill in a name, a phone number and pick an hour, is not.
// Signed with a key derived from CRON_SECRET (already required for the cron jobs); when
// that is not set there is nothing to sign with and the check is off, like the
// two-factor feature.
import "server-only";
import { createHmac, hkdfSync, timingSafeEqual } from "crypto";

/** Name of the form field that carries the token. */
export { BOOKING_FORM_FIELD } from "./bookingTrap";

/** A person cannot choose a service, type their details and pick an hour in less than this. */
export const MIN_FILL_MS = 4000;
/** A form left open longer than this must be reloaded (the token is not honoured any more). */
export const MAX_AGE_MS = 48 * 3600 * 1000;

const key = (): Buffer | null => {
  const s = process.env.CRON_SECRET;
  return s && s.length >= 16 ? Buffer.from(hkdfSync("sha256", s, "", "medoptic:booking-form", 32)) : null;
};
const sign = (k: Buffer, issuedAt: string) => createHmac("sha256", k).update(issuedAt).digest("hex").slice(0, 32);

/** The token for a page rendered now; null when there is no secret to sign with. */
export function issueFormToken(now = Date.now()): string | null {
  const k = key();
  return k ? `${now}.${sign(k, String(now))}` : null;
}

export type FormTokenCheck = "ok" | "too_fast" | "invalid" | "off";

/** Judge the token that came back with a booking. "off": no secret configured, nothing to check. */
export function checkFormToken(token: unknown, now = Date.now()): FormTokenCheck {
  const k = key();
  if (!k) return "off";
  if (typeof token !== "string") return "invalid";
  const m = /^(\d{10,15})\.([0-9a-f]{32})$/.exec(token);
  if (!m) return "invalid";
  const expected = Buffer.from(sign(k, m[1]));
  const given = Buffer.from(m[2]);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return "invalid";
  const age = now - Number(m[1]);
  if (age < 0 || age > MAX_AGE_MS) return "invalid";
  return age < MIN_FILL_MS ? "too_fast" : "ok";
}
