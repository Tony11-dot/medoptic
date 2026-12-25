// Patient photos kept on the clinic computer: the shapes and rules both sides share (browser and server).
// The server only ever holds ENCRYPTED photos for a short while (the inbox) and small metadata; it never
// has a key that can read one. See docs/photos.md.

export const INBOX_TTL_SEC = 14 * 24 * 60 * 60;
export const INBOX_MAX_ITEMS = 300;
/** Vercel refuses request bodies over 4.5 MB, so the whole JSON body stays under this. */
export const MAX_BODY_BYTES = 4_300_000;
/** A photo's encrypted bytes. Base64 inflates by 4/3, so under MAX_BODY_BYTES this is the tighter limit in practice (about 3.1 MB). */
export const MAX_CIPHERTEXT_BYTES = 4 * 1024 * 1024;
/** What the phone aims for after downscaling; always fits MAX_BODY_BYTES once encrypted and base64'd. */
export const TARGET_PHOTO_BYTES = 2_800_000;
export const RSA_BITS = 3072;
export const IV_BYTES = 12;
export const POLL_MS = 30_000;

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const PATIENT_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
export const PHOTO_MIMES = ["image/jpeg", "image/png", "image/webp"];

/** The computer that keeps the photos. Only the PUBLIC key is here; the private one never leaves that browser. */
export interface PhotoDevice {
  publicKeyJwk: JsonWebKey;
  deviceId: string;
  label: string;
  pairedAt: string;
  pairedBy: string;
}

/** One encrypted photo waiting for the clinic computer (`photo-inbox:<photoId>`). */
export interface InboxItem {
  photoId: string;
  patientId: string;
  /** The computer whose public key wrapped this photo's key (a re-pair makes older items unreadable). */
  deviceId: string;
  /** The AES key, wrapped with the computer's RSA public key (base64). */
  wrappedKey: string;
  /** base64, 12 bytes. */
  iv: string;
  /** base64 AES-GCM output (photo + tag). */
  ciphertext: string;
  mime: string;
  takenAt: string;
  note?: string;
  addedBy: string;
  createdAt: string;
}

/** What the index and the list answer: everything but the encrypted payload. */
export interface InboxSummary {
  photoId: string;
  patientId: string;
  deviceId: string;
  mime: string;
  takenAt: string;
  note?: string;
  addedBy: string;
  createdAt: string;
  /** Encrypted size in bytes. */
  size: number;
  /** Epoch ms after which the item is gone. */
  expiresAt: number;
}

/** A saved photo's record (`patient-photos:<patientId>` holds an array of these). */
export interface PhotoMeta {
  id: string;
  /** From the chosen folder: "<patient folder>/<file>". Looked up by this, so renaming a patient breaks nothing. */
  relativePath: string;
  takenAt: string;
  addedAt: string;
  addedBy: string;
  note?: string;
  size: number;
  sha256: string;
}

export const isoOk = (s: unknown): s is string => typeof s === "string" && s.length <= 40 && !Number.isNaN(Date.parse(s));

/** Decoded length of a base64 string (strict: standard alphabet with padding), or -1 when it is not base64. */
export function base64Length(s: string): number {
  if (s.length === 0 || s.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(s)) return -1;
  const pad = s.endsWith("==") ? 2 : s.endsWith("=") ? 1 : 0;
  return (s.length / 4) * 3 - pad;
}

/** A relative path that stays inside the chosen folder: no "..", no absolute or backslash tricks. */
export function safeRelativePath(p: unknown): p is string {
  if (typeof p !== "string" || p.length === 0 || p.length > 300) return false;
  if (p.startsWith("/") || p.includes("\\") || p.includes("\0")) return false;
  const parts = p.split("/");
  return parts.length >= 1 && parts.length <= 3 && parts.every((x) => x !== "" && x !== "." && x !== ".." && x.length <= 120);
}

/** Why a public key is not acceptable, or null when it is a plain RSA-OAEP public key of the expected size. */
export function publicKeyProblem(jwk: unknown): string | null {
  if (typeof jwk !== "object" || jwk === null) return "Invalid key";
  const k = jwk as Record<string, unknown>;
  if (k.kty !== "RSA" || typeof k.n !== "string" || typeof k.e !== "string") return "Invalid key";
  if (k.alg !== undefined && k.alg !== "RSA-OAEP-256") return "Invalid key";
  if ("d" in k || "p" in k || "q" in k || "dp" in k || "dq" in k || "qi" in k) return "That is a private key";
  // 3072 bits = 384 bytes = 512 base64url characters.
  if (!/^[A-Za-z0-9_-]{512}$/.test(k.n)) return "Wrong key size";
  if (k.e !== "AQAB") return "Invalid key";
  return null;
}
