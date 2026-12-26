// End-to-end encryption of a patient photo between the phone and the clinic computer, with WebCrypto only.
//
//   phone:    random AES-256-GCM key + 12-byte IV; additional data = "<patientId>|<photoId>" (so the server can
//             not move a photo into another patient's folder); the AES key is wrapped with the clinic
//             computer's RSA-OAEP (SHA-256, 3072-bit) PUBLIC key.
//   computer: its private key (non-extractable, kept in IndexedDB) unwraps the AES key and decrypts.
// The server only ever sees { wrappedKey, iv, ciphertext }.
import { fromBase64, toBase64 } from "./base64";
import { IV_BYTES, RSA_BITS } from "./shared";

const RSA = { name: "RSA-OAEP", hash: "SHA-256" } as const;
const enc = new TextEncoder();

export interface DeviceKeys {
  publicKey: CryptoKey;
  /** Not extractable: the browser can use it but never reveal it. */
  privateKey: CryptoKey;
}

export interface EncryptedPhoto {
  wrappedKey: string;
  iv: string;
  ciphertext: string;
}

export const additionalData = (patientId: string, photoId: string) => enc.encode(`${patientId}|${photoId}`);

export async function generateDeviceKeys(): Promise<DeviceKeys> {
  const pair = await crypto.subtle.generateKey(
    { name: "RSA-OAEP", modulusLength: RSA_BITS, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    false, // private key non-extractable (a public key stays exportable whatever this says)
    ["encrypt", "decrypt"],
  );
  return { publicKey: pair.publicKey, privateKey: pair.privateKey };
}

export async function exportPublicJwk(publicKey: CryptoKey): Promise<JsonWebKey> {
  return crypto.subtle.exportKey("jwk", publicKey);
}

export async function importPublicJwk(jwk: JsonWebKey): Promise<CryptoKey> {
  return crypto.subtle.importKey("jwk", { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: "RSA-OAEP-256", ext: true, key_ops: ["encrypt"] }, RSA, false, ["encrypt"]);
}

export async function encryptPhoto(bytes: Uint8Array<ArrayBuffer>, patientId: string, photoId: string, devicePublicKey: CryptoKey): Promise<EncryptedPhoto> {
  const aes = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const sealed = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: additionalData(patientId, photoId) }, aes, bytes);
  const raw = new Uint8Array(await crypto.subtle.exportKey("raw", aes));
  const wrapped = await crypto.subtle.encrypt({ name: "RSA-OAEP" }, devicePublicKey, raw);
  raw.fill(0);
  return { wrappedKey: toBase64(new Uint8Array(wrapped)), iv: toBase64(iv), ciphertext: toBase64(new Uint8Array(sealed)) };
}

/** The photo's bytes. Throws when the key is wrong, anything was changed, or the additional data (patient + photo id) differs. */
export async function decryptPhoto(
  enc_: EncryptedPhoto,
  patientId: string,
  photoId: string,
  privateKey: CryptoKey,
): Promise<Uint8Array<ArrayBuffer>> {
  const raw = await crypto.subtle.decrypt({ name: "RSA-OAEP" }, privateKey, fromBase64(enc_.wrappedKey));
  const aes = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["decrypt"]);
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: fromBase64(enc_.iv), additionalData: additionalData(patientId, photoId) },
    aes,
    fromBase64(enc_.ciphertext),
  );
  return new Uint8Array(plain);
}
