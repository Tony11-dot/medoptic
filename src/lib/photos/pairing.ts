// Pairing this browser as THE clinic computer, and finding out later whether it still is.
// Kept in this browser's IndexedDB: the chosen folder, a random device id, and the RSA private key
// (non-extractable). Only the public key and the id go to the server.
import { exportPublicJwk, generateDeviceKeys } from "./crypto";
import type { DirLike, PermissionStateLike } from "./fsTypes";
import type { KeyValueStore } from "./idb";

export interface Pairing {
  deviceId: string;
  label: string;
  privateKey: CryptoKey;
  dir: DirLike;
}

const KEY = "pairing";

export const loadPairing = (store: KeyValueStore) => store.get<Pairing>(KEY);

/** This browser is the paired computer exactly when its device id is the one the server has. */
export const isPairedHere = (pairing: Pairing | undefined | null, serverDeviceId: string | undefined | null): pairing is Pairing =>
  !!pairing && !!serverDeviceId && pairing.deviceId === serverDeviceId;

export async function folderPermission(dir: DirLike): Promise<PermissionStateLike> {
  return (await dir.queryPermission?.({ mode: "readwrite" })) ?? "prompt";
}

/** Must run from a click. */
export async function askFolderPermission(dir: DirLike): Promise<PermissionStateLike> {
  return (await dir.requestPermission?.({ mode: "readwrite" })) ?? "prompt";
}

/**
 * Make this browser the clinic computer: the folder is already chosen (the picker needs the click), keys are
 * made here, and the server learns the public key. If the server refuses, whatever was paired before stays.
 */
export async function pairThisComputer(opts: {
  store: KeyValueStore;
  dir: DirLike;
  label: string;
  register: (body: { publicKeyJwk: JsonWebKey; deviceId: string; label: string }) => Promise<void>;
}): Promise<Pairing> {
  const { store, dir, label, register } = opts;
  const keys = await generateDeviceKeys();
  const next: Pairing = { deviceId: crypto.randomUUID(), label, privateKey: keys.privateKey, dir };
  const before = await loadPairing(store);
  await store.set(KEY, next); // first here, so the server never knows a key whose private half was not kept
  try {
    await register({ publicKeyJwk: await exportPublicJwk(keys.publicKey), deviceId: next.deviceId, label });
  } catch (err) {
    if (before) await store.set(KEY, before);
    else await store.delete(KEY);
    throw err;
  }
  return next;
}
