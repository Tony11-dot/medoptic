// The optional second sign-in step for admin accounts (owner and users alike).
// Opt-in: an account is asked for a code only after its holder turned this on.
//
//  - The secret is kept encrypted (AES-256-GCM). The key is derived with HKDF
//    from CRON_SECRET, a Vercel-only secret the app already needs, under its own
//    label, so reading Redis (or a backup copy of it) does not reveal the codes.
//    Changing CRON_SECRET makes stored secrets unreadable: they must be re-enrolled
//    (the owner resets a user; the owner's own way back is ADMIN_RESET_CODE).
//  - A code works once: the step it came from is claimed in Redis, so a code
//    seen over someone's shoulder or in a proxy log cannot be replayed.
//  - Backup codes (for a lost phone) are stored only as keyed hashes and each
//    works once.
import "server-only";
import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes, timingSafeEqual } from "crypto";
import { kv } from "./redis";
import { matchingStep, newSecret, otpauthUri } from "./totp";

const PREFIX = "admin-2fa:";
const USED_STEP_SECONDS = 120; // longer than a code's whole accepted window (90 s)
const BACKUP_CODE_COUNT = 10;
const ISSUER = "Medoptic";

interface Record2fa {
  secret: string; // encrypted, see seal()
  enabled: boolean; // false while enrolment waits for the first code
  backup: string[]; // keyed hashes of the unused backup codes
  createdAt: string;
}

/** The master secret, or null when it is unset or too short to derive from. */
const master = (): string | null => {
  const s = process.env.CRON_SECRET;
  return s && s.length >= 16 ? s : null;
};

/** True when two-factor can be offered (there is a secret to derive keys from). */
export const twoFactorAvailable = (): boolean => master() !== null;

const keyFor = (label: string): Buffer => {
  const m = master();
  if (!m) throw new Error("CRON_SECRET is not set");
  return Buffer.from(hkdfSync("sha256", m, "", `medoptic:admin-2fa:${label}`, 32));
};

/** Encrypt `text`, bound to the account so one account's record can't be pasted into another's. */
function seal(text: string, accountId: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", keyFor("secret"), iv);
  c.setAAD(Buffer.from(accountId));
  const ct = Buffer.concat([c.update(text, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), ct].map((b) => b.toString("base64url")).join(".");
}

function open(sealed: string, accountId: string): string | null {
  try {
    const [iv, tag, ct] = sealed.split(".").map((p) => Buffer.from(p, "base64url"));
    const d = createDecipheriv("aes-256-gcm", keyFor("secret"), iv);
    d.setAAD(Buffer.from(accountId));
    d.setAuthTag(tag);
    return Buffer.concat([d.update(ct), d.final()]).toString("utf8");
  } catch {
    return null; // wrong key (CRON_SECRET changed) or a damaged record
  }
}

const normalizeBackup = (code: string): string => code.replace(/[\s-]/g, "").toLowerCase();
const hashBackup = (code: string): string => createHmac("sha256", keyFor("backup")).update(normalizeBackup(code)).digest("hex");

/** Ten codes like "a3f9-0c2e-7d", shown once. */
function newBackupCodes(): string[] {
  return Array.from({ length: BACKUP_CODE_COUNT }, () => {
    const raw = randomBytes(8).toString("hex").slice(0, 10);
    return `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8)}`;
  });
}

const load = async (accountId: string) => (await kv()).get<Record2fa>(PREFIX + accountId);

export interface TwoFactorStatus {
  available: boolean;
  enabled: boolean;
  backupCodesLeft: number;
}

export async function twoFactorStatus(accountId: string): Promise<TwoFactorStatus> {
  const rec = await load(accountId);
  return { available: twoFactorAvailable(), enabled: !!rec?.enabled, backupCodesLeft: rec?.enabled ? rec.backup.length : 0 };
}

/** True when this account must give a code to sign in. */
export async function isTwoFactorOn(accountId: string): Promise<boolean> {
  return !!(await load(accountId))?.enabled;
}

export type BeginResult = { ok: true; secret: string; uri: string } | { ok: false; reason: "unavailable" | "already_on" };

/** Start enrolment: a fresh secret, kept pending until a first code proves the phone has it. */
export async function beginEnrolment(accountId: string, label: string): Promise<BeginResult> {
  if (!twoFactorAvailable()) return { ok: false, reason: "unavailable" };
  if ((await load(accountId))?.enabled) return { ok: false, reason: "already_on" };
  const secret = newSecret();
  const rec: Record2fa = { secret: seal(secret, accountId), enabled: false, backup: [], createdAt: new Date(Date.now()).toISOString() };
  await (await kv()).set(PREFIX + accountId, rec);
  return { ok: true, secret, uri: otpauthUri(secret, ISSUER, label) };
}

/** Accept `code` once: true only if it is right for this secret and its step was not used before. */
async function claimCode(accountId: string, secret: string, code: string): Promise<boolean> {
  const step = matchingStep(secret, code.replace(/\s/g, ""), Date.now());
  if (step === null) return false;
  return (await kv()).setIfAbsent(`2fa-used:${accountId}:${step}`, 1, USED_STEP_SECONDS);
}

export type ConfirmResult = { ok: true; backupCodes: string[] } | { ok: false; reason: "wrong" | "not_started" };

/** Finish enrolment with the first code from the app; returns the backup codes (shown once). */
export async function confirmEnrolment(accountId: string, code: string): Promise<ConfirmResult> {
  const rec = await load(accountId);
  if (!rec || rec.enabled) return { ok: false, reason: "not_started" };
  const secret = open(rec.secret, accountId);
  if (!secret || !(await claimCode(accountId, secret, code))) return { ok: false, reason: "wrong" };
  const backupCodes = newBackupCodes();
  await (await kv()).set(PREFIX + accountId, { ...rec, enabled: true, backup: backupCodes.map(hashBackup) });
  return { ok: true, backupCodes };
}

/** Check the second step at sign-in: an app code, or one unused backup code. */
export async function checkSecondStep(accountId: string, code: string): Promise<boolean> {
  const rec = await load(accountId);
  if (!rec?.enabled) return false;
  const secret = open(rec.secret, accountId);
  if (!secret) {
    console.error(`[auth] two-factor secret for ${accountId} cannot be read (CRON_SECRET changed?); the owner must reset it`);
    return false;
  }
  if (await claimCode(accountId, secret, code)) return true;
  // Not an app code: try the backup codes. The claim marker makes each work once even if two
  // sign-ins race with the same code.
  const hash = hashBackup(code);
  const listed = rec.backup.some((h) => h.length === hash.length && timingSafeEqual(Buffer.from(h), Buffer.from(hash)));
  if (!listed) return false;
  if (!(await (await kv()).setIfAbsent(`2fa-backup-used:${accountId}:${hash}`, 1))) return false;
  await (await kv()).set(PREFIX + accountId, { ...rec, backup: rec.backup.filter((h) => h !== hash) });
  return true;
}

/** Turn two-factor off for an account (its holder after proving it, or the owner as a reset). */
export async function removeTwoFactor(accountId: string): Promise<void> {
  await (await kv()).del(PREFIX + accountId);
}

/** The owner's way back when the phone and the backup codes are both gone: sign in with the
 * password and ADMIN_RESET_CODE as the code. Each value of the code works once. */
export async function consumeOwnerResetCode(given: string): Promise<boolean> {
  const code = process.env.ADMIN_RESET_CODE;
  if (!code || !given) return false;
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(code).digest();
  if (!timingSafeEqual(a, b)) return false;
  return (await kv()).setIfAbsent(`2fa-reset-used:${b.toString("hex")}`, 1);
}
