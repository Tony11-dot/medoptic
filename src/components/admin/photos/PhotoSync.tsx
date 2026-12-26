"use client";

import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import { notifyPhotosChanged, photoApi } from "@/lib/photos/client";
import { POLL_MS } from "@/lib/photos/shared";
import { syncInbox } from "@/lib/photos/sync";
import { useClinicComputer } from "./useClinicComputer";

/** Mounted once in the admin shell. On the clinic computer it saves what phones sent (every 30 s and when the
 * window is focused), and asks for the folder permission when the browser forgot it. Anywhere else: nothing. */
export function PhotoSync() {
  const { t } = useI18n();
  const toast = useToast();
  const pc = useClinicComputer();
  const running = useRef(false);
  const ready = !!pc.here && pc.permission === "granted";
  const { here } = pc;

  useEffect(() => {
    if (!ready || !here) return;
    let stopped = false;
    const run = async () => {
      if (running.current || stopped) return;
      running.current = true;
      try {
        const res = await syncInbox({ api: photoApi, deviceId: here.deviceId, privateKey: here.privateKey, root: here.dir });
        if (res.saved > 0) {
          toast.success(t.admin.photos.savedN(res.saved));
          notifyPhotosChanged();
        }
        if (res.failed.length) console.warn(`[photos] ${res.failed.length} photo(s) could not be saved yet (${[...new Set(res.failed.map((f) => f.reason))].join(", ")})`);
      } catch {
        // offline or signed out: the next round tries again
      } finally {
        running.current = false;
      }
    };
    void run();
    const timer = setInterval(run, POLL_MS);
    window.addEventListener("focus", run);
    return () => {
      stopped = true;
      clearInterval(timer);
      window.removeEventListener("focus", run);
    };
  }, [ready, here, toast, t]);

  if (!pc.here || pc.permission === "granted") return null;
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 bg-amber-100 px-4 py-3 text-sm font-semibold text-amber-900">
      <span>{t.admin.photos.accessBanner}</span>
      <Button size="sm" onClick={() => void pc.allowAccess()}>
        {t.admin.photos.allowAccess}
      </Button>
    </div>
  );
}
