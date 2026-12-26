"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import { deletePhotoMeta, listPhotos, notifyPhotosChanged, PHOTOS_CHANGED, photoApi, sendToInbox } from "@/lib/photos/client";
import { encryptPhoto, importPublicJwk } from "@/lib/photos/crypto";
import { deletePhotoFile, readPhotoFile } from "@/lib/photos/folder";
import { NotAnImageError, savePhoto } from "@/lib/photos/save";
import type { PhotoMeta } from "@/lib/photos/shared";
import { PhotoPrepareError, preparePhoto } from "@/lib/photos/prepare";
import { useClinicComputer } from "./useClinicComputer";

interface Props {
  patient: { id: string; firstName: string; lastName: string };
}

/** A patient's Photos section. On the clinic computer: thumbnails from the local files, add and delete.
 * On any other device: take a photo, send it encrypted, and see only counts. */
export function PatientPhotos({ patient }: Props) {
  const { t } = useI18n();
  const p = t.admin.photos;
  const toast = useToast();
  const pc = useClinicComputer();
  const [photos, setPhotos] = useState<PhotoMeta[]>([]);
  const [waiting, setWaiting] = useState(0);
  const [busy, setBusy] = useState(false);
  const [sentNote, setSentNote] = useState(false);
  const [urls, setUrls] = useState<Record<string, string | null>>({});
  const [open, setOpen] = useState<PhotoMeta | null>(null);
  const [over, setOver] = useState(false);
  const pick = useRef<HTMLInputElement>(null);

  const refresh = useCallback(async () => {
    try {
      const res = await listPhotos(patient.id);
      setPhotos(res.photos);
      setWaiting(res.waiting);
    } catch {
      /* the counts stay as they were */
    }
  }, [patient.id]);

  useEffect(() => {
    const first = setTimeout(() => void refresh(), 0);
    window.addEventListener(PHOTOS_CHANGED, refresh);
    return () => {
      clearTimeout(first);
      window.removeEventListener(PHOTOS_CHANGED, refresh);
    };
  }, [refresh]);

  const root = pc.here && pc.permission === "granted" ? pc.here.dir : null;

  // Thumbnails: read each file from the chosen folder into an object URL (newest first, a page's worth).
  useEffect(() => {
    if (!root) return;
    let cancelled = false;
    const made: string[] = [];
    (async () => {
      const next: Record<string, string | null> = {};
      for (const photo of [...photos].reverse().slice(0, 80)) {
        if (cancelled) return;
        try {
          const { bytes } = await readPhotoFile(root, photo.relativePath);
          const url = URL.createObjectURL(new Blob([bytes], { type: "image/jpeg" }));
          made.push(url);
          next[photo.id] = url;
        } catch {
          next[photo.id] = null; // the file is not in the folder (moved or deleted by hand)
        }
        if (!cancelled) setUrls({ ...next });
      }
    })();
    return () => {
      cancelled = true;
      made.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [root, photos]);

  async function addOnComputer(files: File[]) {
    if (!root || !files.length) return;
    setBusy(true);
    let saved = 0;
    let list = photos;
    try {
      for (const file of files) {
        try {
          const bytes = new Uint8Array(await file.arrayBuffer());
          const meta = await savePhoto({ root, patient, existing: list, photoId: crypto.randomUUID(), bytes, takenAt: new Date(file.lastModified || Date.now()), addedBy: "" });
          await photoApi.addMeta(patient.id, meta);
          list = [...list, meta];
          saved++;
        } catch (err) {
          toast.error(err instanceof NotAnImageError ? p.notImage : p.sendFail);
        }
      }
      if (saved) toast.success(p.savedN(saved));
    } finally {
      setBusy(false);
      notifyPhotosChanged();
    }
  }

  async function sendFromPhone(file: File) {
    if (!pc.device) return toast.error(p.needPair);
    setBusy(true);
    setSentNote(false);
    try {
      const { bytes, takenAt } = await preparePhoto(file);
      const photoId = crypto.randomUUID();
      const sealed = await encryptPhoto(bytes, patient.id, photoId, await importPublicJwk(pc.device.publicKeyJwk));
      const status = await sendToInbox({ photoId, patientId: patient.id, deviceId: pc.device.deviceId, ...sealed, mime: "image/jpeg", takenAt: takenAt.toISOString() });
      if (status === 201) {
        setSentNote(true);
        await refresh();
      } else if (status === 409) {
        toast.error(p.needPair);
        await pc.reload();
      } else {
        toast.error(status === 413 ? p.tooBig : p.sendFail);
      }
    } catch (err) {
      toast.error(err instanceof PhotoPrepareError ? (err.reason === "too_big" ? p.tooBig : p.notImage) : p.sendFail);
    } finally {
      setBusy(false);
    }
  }

  async function remove(photo: PhotoMeta) {
    if (!root || !window.confirm(p.removeConfirm)) return;
    try {
      await deletePhotoFile(root, photo.relativePath); // the file first: a record without a file is the safer leftover
      await deletePhotoMeta(patient.id, photo.id);
      setOpen(null);
    } catch {
      toast.error(p.sendFail);
    }
    notifyPhotosChanged();
  }

  const onPc = !!pc.here;
  const accept = "image/*";

  return (
    <section className="mt-6 rounded-2xl border border-line bg-white p-6 shadow-sm" aria-label={p.section}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-ink">{p.section}</h2>
        {!pc.loading && onPc && !root && <Button size="sm" onClick={() => void pc.allowAccess()}>{p.allowAccess}</Button>}
        {!pc.loading && onPc && root && (
          <>
            <input ref={pick} type="file" multiple accept={accept} aria-label={p.addMany} className="hidden" onChange={(e) => { void addOnComputer([...(e.target.files ?? [])]); e.target.value = ""; }} />
            <Button size="sm" variant="subtle" disabled={busy} onClick={() => pick.current?.click()}>+ {p.addMany}</Button>
          </>
        )}
        {!pc.loading && !onPc && pc.device && (
          <>
            <input ref={pick} type="file" accept={accept} capture="environment" aria-label={p.add} className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void sendFromPhone(f); e.target.value = ""; }} />
            <Button size="sm" variant="subtle" disabled={busy} onClick={() => pick.current?.click()}>{busy ? p.sending : `+ ${p.add}`}</Button>
          </>
        )}
      </div>

      {!pc.loading && !onPc && !pc.device && <p className="mt-3 text-sm text-muted">{p.needPair}</p>}
      {sentNote && <p role="status" className="mt-3 text-sm font-semibold text-emerald-700">{p.sent}</p>}

      <p className="mt-3 text-sm text-ink">
        {p.onClinic(photos.length)}
        {waiting > 0 && <span className="text-muted"> · {p.waiting(waiting)}</span>}
      </p>

      {root && (
        <div
          onDragOver={(e) => { e.preventDefault(); setOver(true); }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); void addOnComputer([...e.dataTransfer.files]); }}
          className={`mt-3 rounded-xl border-2 border-dashed p-3 ${over ? "border-brand bg-brand-50/60" : "border-line"}`}
        >
          {photos.length === 0 && <p className="py-4 text-center text-sm text-muted">{p.none} {p.drop}</p>}
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
            {[...photos].reverse().map((photo) => (
              <button key={photo.id} type="button" onClick={() => setOpen(photo)} className="aspect-square overflow-hidden rounded-lg border border-line bg-surface">
                {urls[photo.id] ? (
                  // eslint-disable-next-line @next/next/no-img-element -- a blob: URL of a local file, nothing for next/image to optimise
                  <img src={urls[photo.id]!} alt="" loading="lazy" className="size-full object-cover" />
                ) : (
                  <span className="grid size-full place-items-center p-1 text-xs text-muted">{urls[photo.id] === null ? p.missingFile : "…"}</span>
                )}
              </button>
            ))}
          </div>
          {photos.length > 0 && <p className="mt-2 text-center text-xs text-muted">{p.drop}</p>}
        </div>
      )}

      <Modal open={!!open} onClose={() => setOpen(null)} title={open ? new Date(open.takenAt).toLocaleString() : undefined} className="max-w-4xl">
        {open && (
          <div className="space-y-3">
            {urls[open.id] ? (
              // eslint-disable-next-line @next/next/no-img-element -- see above
              <img src={urls[open.id]!} alt="" className="mx-auto max-h-[70vh] w-auto rounded-lg" />
            ) : (
              <p className="py-8 text-center text-sm text-muted">{p.missingFile}</p>
            )}
            <div className="flex justify-between gap-2">
              <Button variant="danger" size="sm" onClick={() => void remove(open)}>{p.remove}</Button>
              <Button variant="secondary" size="sm" onClick={() => setOpen(null)}>{p.close}</Button>
            </div>
          </div>
        )}
      </Modal>
    </section>
  );
}
