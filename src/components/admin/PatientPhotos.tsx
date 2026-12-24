"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { toSmallJpeg } from "@/lib/downscaleImage";
import { IMAGE_TYPES, PATIENT_PHOTO_MAX_BYTES, PATIENT_THUMB_MAX_BYTES } from "@/lib/images";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import type { PhotoPreview } from "@/lib/patientPhotos";
import type { Patient } from "@/lib/types";

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB");

// The photos button of one patient. With no photos yet it opens the file picker
// (or camera); otherwise it opens the gallery. Nothing is fetched before that,
// so the list shows no pictures of anyone.
export function PatientPhotos({ patient, onChange }: { patient: Patient; onChange: (saved: Patient) => void }) {
  const toast = useToast();
  const { t } = useI18n();
  const inputRef = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<string | null>(null); // "2/5" while uploading
  const [open, setOpen] = useState(false);
  const [photos, setPhotos] = useState<PhotoPreview[]>([]);
  const [cursor, setCursor] = useState<string | undefined>();
  const [loading, setLoading] = useState(false);
  const [viewing, setViewing] = useState<string | null>(null); // the photo shown large
  const [brokenId, setBrokenId] = useState<string | null>(null); // the photo that would not load
  const [confirming, setConfirming] = useState(false);
  const [removing, setRemoving] = useState(false);

  const p = t.admin.tests.photo;
  const name = `${patient.firstName} ${patient.lastName}`;
  const url = `/api/patients/${encodeURIComponent(patient.id)}/photos`;
  const count = patient.photoCount ?? 0;
  const at = photos.findIndex((x) => x.id === viewing);
  const current = at >= 0 ? photos[at] : null;

  const show = (id: string | null) => {
    setViewing(id);
    setConfirming(false);
    setBrokenId(null);
  };

  /** The error to show for a refused request. */
  const reason = async (res: Response, fallback: string) => {
    const { error } = await res.json().catch(() => ({ error: "" }));
    return error === "photo_store_missing" ? p.notConnected : fallback;
  };

  async function load(from?: string) {
    setLoading(true);
    try {
      const res = await fetch(from ? `${url}?cursor=${encodeURIComponent(from)}` : url);
      if (!res.ok) throw new Error(await reason(res, p.loadError));
      const page: { photos: PhotoPreview[]; cursor?: string } = await res.json();
      setPhotos((have) => (from ? [...have, ...page.photos.filter((x) => !have.some((h) => h.id === x.id))] : page.photos));
      setCursor(page.cursor);
    } catch (e) {
      toast.error((e instanceof Error && e.message) || p.loadError);
    } finally {
      setLoading(false);
    }
  }

  async function upload(files: File[]) {
    let saved = 0;
    let problem = "";
    for (const [i, file] of files.entries()) {
      setProgress(`${i + 1}/${files.length}`);
      const photo = await toSmallJpeg(file, PATIENT_PHOTO_MAX_BYTES, [[1400, 0.8], [1200, 0.7], [900, 0.6]]);
      const thumb = photo && (await toSmallJpeg(photo, PATIENT_THUMB_MAX_BYTES, [[320, 0.7], [240, 0.5]]));
      if (!photo || !thumb) {
        problem ||= p.unreadable;
        continue;
      }
      try {
        const form = new FormData();
        form.append("photo", photo, "photo.jpg");
        form.append("thumb", thumb, "thumb.jpg");
        const res = await fetch(url, { method: "POST", body: form });
        if (!res.ok) throw new Error(await reason(res, t.admin.imageUpload.failed));
        onChange((await res.json()).patient);
        saved++;
      } catch (e) {
        problem ||= (e instanceof Error && e.message) || t.admin.imageUpload.failed;
      }
    }
    setProgress(null);
    if (saved) toast.success(files.length > 1 ? `${p.saved} (${saved}/${files.length})` : p.saved);
    if (problem) toast.error(problem);
    if (saved && open) await load();
  }

  async function remove(id: string) {
    setRemoving(true);
    try {
      const res = await fetch(`${url}/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error(await reason(res, t.admin.toasts.saveError));
      onChange((await res.json()).patient);
      setPhotos((have) => have.filter((x) => x.id !== id));
      show(null);
      toast.success(p.removed);
    } catch (e) {
      toast.error((e instanceof Error && e.message) || t.admin.toasts.saveError);
    } finally {
      setRemoving(false);
    }
  }

  const pick = () => inputRef.current?.click();
  const openGallery = () => {
    setPhotos([]);
    setCursor(undefined);
    show(null);
    setOpen(true);
    load();
  };

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        multiple
        accept={IMAGE_TYPES.join(",")}
        aria-label={`${p.add} — ${name}`}
        className="hidden"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = ""; // choosing the same file again must still count
          if (files.length) upload(files);
        }}
      />
      <button
        type="button"
        disabled={progress !== null}
        onClick={count ? openGallery : pick}
        aria-label={`${count ? `${p.photos} (${count})` : p.add} — ${name}`}
        className={
          count
            ? "whitespace-nowrap rounded-lg bg-brand-50 px-2.5 py-1.5 text-xs font-semibold text-brand-dark transition hover:bg-brand-100 disabled:opacity-60"
            : "whitespace-nowrap rounded-lg border border-dashed border-line bg-white px-2.5 py-1.5 text-xs font-semibold text-ink/70 transition hover:border-brand hover:text-brand-dark disabled:opacity-60"
        }
      >
        {progress ? `${t.admin.imageUpload.uploading} ${progress}` : count ? `🖼 ${p.photos} (${count})` : `📷 ${p.add}`}
      </button>

      <Modal open={open} onClose={() => setOpen(false)} title={`${name} · ${p.photos}`}>
        {current ? (
          <>
            {brokenId === current.id ? (
              <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-700">{p.loadError}</p>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element -- private and never cached: must not pass through the image optimizer
              <img
                key={current.id}
                src={`${url}/${current.id}`}
                alt={`${name}, ${fmtDate(current.addedAt)}`}
                onError={() => setBrokenId(current.id)}
                className="mx-auto max-h-[60vh] w-auto max-w-full rounded-xl"
              />
            )}
            <p className="mt-2 text-center text-xs text-muted" dir="ltr">{fmtDate(current.addedAt)}</p>
            {confirming && <p className="mt-3 text-sm font-semibold text-rose-700">{p.removeWarn}</p>}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              {confirming ? (
                <>
                  <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>{t.admin.actions.cancel}</Button>
                  <Button variant="danger" size="sm" disabled={removing} onClick={() => remove(current.id)}>{t.admin.actions.delete}</Button>
                </>
              ) : (
                <>
                  <Button variant="secondary" size="sm" onClick={() => show(null)}>{p.all}</Button>
                  <div className="flex gap-2">
                    <Button variant="subtle" size="sm" disabled={at === 0} onClick={() => show(photos[at - 1].id)}>{p.newer}</Button>
                    <Button variant="subtle" size="sm" disabled={at === photos.length - 1} onClick={() => show(photos[at + 1].id)}>{p.older}</Button>
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => setConfirming(true)}>🗑 {t.admin.actions.delete}</Button>
                </>
              )}
            </div>
          </>
        ) : (
          <>
            <Button size="sm" disabled={progress !== null} onClick={pick}>
              {progress ? `${t.admin.imageUpload.uploading} ${progress}` : `📷 ${p.add}`}
            </Button>
            <div className="mt-4 max-h-[60vh] overflow-y-auto">
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                {photos.map((x) => (
                  <button
                    key={x.id}
                    type="button"
                    onClick={() => show(x.id)}
                    aria-label={`${p.view} — ${fmtDate(x.addedAt)}`}
                    className="overflow-hidden rounded-xl border border-line bg-surface text-xs text-muted transition hover:border-brand"
                  >
                    {x.thumb ? (
                      // eslint-disable-next-line @next/next/no-img-element -- a data: address
                      <img src={x.thumb} alt="" className="aspect-square w-full object-cover" />
                    ) : (
                      <span className="grid aspect-square w-full place-items-center text-2xl">🖼</span>
                    )}
                    <span className="block py-1" dir="ltr">{fmtDate(x.addedAt)}</span>
                  </button>
                ))}
              </div>
              {loading && <p className="py-6 text-center text-sm text-muted">{t.admin.loading}</p>}
              {!loading && !photos.length && <p className="py-6 text-center text-sm text-muted">{p.none}</p>}
              {!loading && cursor && (
                <div className="mt-3 text-center">
                  <Button variant="secondary" size="sm" onClick={() => load(cursor)}>{p.more}</Button>
                </div>
              )}
            </div>
          </>
        )}
      </Modal>
    </>
  );
}
