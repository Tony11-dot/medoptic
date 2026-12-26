"use client";

import { useCallback, useEffect, useState } from "react";
import { fetchServerDevice, notifyPhotosChanged, PHOTOS_CHANGED } from "@/lib/photos/client";
import { hasDirectoryPicker, type PermissionStateLike } from "@/lib/photos/fsTypes";
import { idbStore, type KeyValueStore } from "@/lib/photos/idb";
import { askFolderPermission, folderPermission, isPairedHere, loadPairing, type Pairing } from "@/lib/photos/pairing";
import type { PhotoDevice } from "@/lib/photos/shared";

let store: KeyValueStore | null = null;
/** This browser's own IndexedDB (never shared with the server). */
export const localStore = () => (store ??= idbStore());

export interface ClinicComputer {
  loading: boolean;
  /** This browser can pick a folder (Chrome / Edge on a computer). */
  supported: boolean;
  /** What the server knows: the paired computer's public key, or null. */
  device: PhotoDevice | null;
  /** Set when THIS browser is the paired computer. */
  here: Pairing | null;
  permission: PermissionStateLike | null;
  /** Call from a click: asks the browser for access to the folder again. */
  allowAccess: () => Promise<void>;
  reload: () => Promise<void>;
}

/** Is this browser the clinic computer, and may it use its folder right now? */
export function useClinicComputer(): ClinicComputer {
  const [state, setState] = useState<Omit<ClinicComputer, "allowAccess" | "reload">>({ loading: true, supported: false, device: null, here: null, permission: null });

  const reload = useCallback(async () => {
    const supported = hasDirectoryPicker();
    const device = await fetchServerDevice().catch(() => null);
    let pairing: Pairing | undefined;
    try {
      pairing = supported ? await loadPairing(localStore()) : undefined;
    } catch {
      pairing = undefined;
    }
    const here = isPairedHere(pairing, device?.deviceId) ? pairing : null;
    const permission = here ? await folderPermission(here.dir).catch(() => "prompt" as const) : null;
    setState({ loading: false, supported, device, here, permission });
  }, []);

  useEffect(() => {
    const first = setTimeout(() => void reload(), 0);
    const again = () => void reload();
    window.addEventListener("focus", again);
    window.addEventListener(PHOTOS_CHANGED, again);
    return () => {
      clearTimeout(first);
      window.removeEventListener("focus", again);
      window.removeEventListener(PHOTOS_CHANGED, again);
    };
  }, [reload]);

  const allowAccess = useCallback(async () => {
    if (state.here) await askFolderPermission(state.here.dir);
    notifyPhotosChanged();
  }, [state.here]);

  return { ...state, allowAccess, reload };
}
