"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import { notifyPhotosChanged, registerDevice } from "@/lib/photos/client";
import { pickDirectory } from "@/lib/photos/fsTypes";
import { pairThisComputer } from "@/lib/photos/pairing";
import { localStore, useClinicComputer } from "./useClinicComputer";

// Settings: make this browser THE computer that keeps the patient photos (owner only).
export function PhotoComputerPanel() {
  const { t } = useI18n();
  const p = t.admin.photos;
  const toast = useToast();
  const pc = useClinicComputer();
  const [isOwner, setIsOwner] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let current = true;
    fetch("/api/auth/session")
      .then((r) => r.json())
      .then((d) => current && setIsOwner(!!d.admin?.isOwner))
      .catch(() => current && setIsOwner(false));
    return () => {
      current = false;
    };
  }, []);

  async function useThisComputer() {
    setBusy(true);
    try {
      // The picker must open straight from the click, so the question about replacing comes after it.
      const dir = await pickDirectory();
      if (pc.device && !window.confirm(p.repairWarn)) return;
      await pairThisComputer({
        store: localStore(),
        dir,
        label: `${dir.name}`,
        register: registerDevice,
      });
      toast.success(p.pairedToast);
      notifyPhotosChanged();
    } catch (err) {
      if ((err as { name?: string }).name !== "AbortError") toast.error(p.pairFail);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-8 max-w-md space-y-3 rounded-2xl border border-line bg-white p-6 shadow-sm">
      <h2 className="text-lg font-bold text-ink">{p.title}</h2>
      <p className="text-sm text-muted">{p.intro}</p>

      {pc.loading ? null : pc.here ? (
        <div className="space-y-2">
          <p className="text-sm font-semibold text-emerald-700">✓ {p.hereOn}</p>
          <p className="text-sm text-ink" dir="auto">
            {p.folder}: {pc.here.dir.name}
          </p>
          {pc.permission !== "granted" && <Button size="sm" onClick={() => void pc.allowAccess()}>{p.allowAccess}</Button>}
        </div>
      ) : (
        <p className="text-sm text-ink" dir="auto">{pc.device ? p.elsewhere(pc.device.label) : p.notSetUp}</p>
      )}

      {isOwner === false && <p className="text-sm text-muted">{p.ownerOnly}</p>}
      {isOwner && !pc.loading && (
        pc.supported ? (
          <>
            <Button onClick={useThisComputer} disabled={busy}>{p.useThis}</Button>
            <p className="text-xs text-muted">{p.oneDriveHelp}</p>
          </>
        ) : (
          <p className="text-sm font-semibold text-amber-800">{p.unsupported}</p>
        )
      )}
    </section>
  );
}
