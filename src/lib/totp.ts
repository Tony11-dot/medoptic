// One-time codes from an authenticator app (RFC 6238 over RFC 4226): HMAC-SHA1,
// 6 digits, 30-second steps. These are the exact parameters every authenticator
// app assumes, so they are fixed here rather than configurable. Pure functions
// only; where secrets are kept and replays refused lives in twoFactor.ts.
import { createHmac, randomBytes, timingSafeEqual } from "crypto";

export const STEP_SECONDS = 30;
export const DIGITS = 6;
/** Codes from one step either side are accepted, for a phone clock a little off. */
export const DRIFT_STEPS = 1;

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"; // RFC 4648 base32, what apps import

/** A fresh 160-bit secret (the size RFC 4226 recommends) as base32 text. */
export const newSecret = (): string => base32Encode(randomBytes(20));

export function base32Encode(bytes: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const b of bytes) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(text: string): Buffer {
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of text.replace(/[\s=-]/g, "").toUpperCase()) {
    const i = ALPHABET.indexOf(ch);
    if (i < 0) throw new Error("not base32");
    value = (value << 5) | i;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** The step number a moment falls in. */
export const stepAt = (nowMs: number): number => Math.floor(nowMs / 1000 / STEP_SECONDS);

/** The code for one step. */
export function codeFor(secret: string, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac("sha1", base32Decode(secret)).update(counter).digest();
  const offset = mac[mac.length - 1] & 15;
  const n = mac.readUInt32BE(offset) & 0x7fffffff;
  return String(n % 10 ** DIGITS).padStart(DIGITS, "0");
}

/** The step whose code matches `given` within the drift window, or null. Every
 * candidate is compared, so the time taken doesn't say which one matched. */
export function matchingStep(secret: string, given: string, nowMs: number): number | null {
  if (!/^\d{6}$/.test(given)) return null;
  const now = stepAt(nowMs);
  let found: number | null = null;
  for (let step = now - DRIFT_STEPS; step <= now + DRIFT_STEPS; step++) {
    const want = Buffer.from(codeFor(secret, step));
    if (timingSafeEqual(want, Buffer.from(given)) && found === null) found = step;
  }
  return found;
}

/** The link authenticator apps open to add the account (also what a QR code holds). */
export const otpauthUri = (secret: string, issuer: string, account: string): string =>
  `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(account)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=${DIGITS}&period=${STEP_SECONDS}`;
