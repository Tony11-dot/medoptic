"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { toSmallJpeg } from "@/lib/downscaleImage";
import { IMAGE_TYPES, PATIENT_PHOTO_MAX_BYTES } from "@/lib/images";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import type { Patient } from "@/lib/types";

// The photo button of one patient: "add" opens the file picker (or camera),
// "view" opens the photo with replace / remove. The picture is fetched only
// when opened, so the list shows no faces and each viewing is one log entry.
export function PatientPhoto({ patient, onChange }: { patient: Patient; onChange: (saved: Patient) => void }) {
  const toast = useToast();
  const { t } = useI18n();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [failedAt, setFailedAt] = useState<string | null>(null); // the photoAt that would not load

  const p = t.admin.tests.photo;
  const name = `${patient.firstName} ${patient.lastName}`;
  const url = `/api/patients/${encodeURIComponent(patient.id)}/photo`;

  const close = () => {
    setOpen(false);
    setConfirming(false);
    setFailedAt(null);
  };

  async function send(init: RequestInit, done: string, failed: string) {
    try {
      const res = await fetch(url, init);
      if (!res.ok) throw new Error();
      onChange((await res.json()).patient);
      toast.success(done);
      return true;
    } catch {
      toast.error(failed);
      return false;
    }
  }

  async function upload(file: File) {
    setBusy(true);
    const jpeg = await toSmallJpeg(file, PATIENT_PHOTO_MAX_BYTES);
    if (jpeg) await send({ method: "PUT", headers: { "Content-Type": "image/jpeg" }, body: jpeg }, p.saved, t.admin.imageUpload.failed);
    else toast.error(p.unreadable);
    setBusy(false);
  }

  async function remove() {
    setBusy(true);
    if (await send({ method: "DELETE" }, p.removed, t.admin.toasts.saveError)) close();
    setBusy(false);
  }

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept={IMAGE_TYPES.join(",")}
        aria-label={`${p.add} — ${name}`}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = ""; // choosing the same file again must still count
          if (file) upload(file);
        }}
      />
      <button
        type="button"
        disabled={busy}
        onClick={() => (patient.photoAt ? setOpen(true) : inputRef.current?.click())}
        aria-label={`${patient.photoAt ? p.view : p.add} — ${name}`}
        className={
          patient.photoAt
            ? "whitespace-nowrap rounded-lg bg-brand-50 px-2.5 py-1.5 text-xs font-semibold text-brand-dark transition hover:bg-brand-100 disabled:opacity-60"
            : "whitespace-nowrap rounded-lg border border-dashed border-line bg-white px-2.5 py-1.5 text-xs font-semibold text-ink/70 transition hover:border-brand hover:text-brand-dark disabled:opacity-60"
        }
      >
        {busy ? t.admin.imageUpload.uploading : patient.photoAt ? `🖼 ${p.view}` : `📷 ${p.add}`}
      </button>

      <Modal open={open && !!patient.photoAt} onClose={close} title={name}>
        {failedAt === patient.photoAt ? (
          <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-700">{p.loadError}</p>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element -- private and never cached: must not pass through the image optimizer
          <img
            src={`${url}?v=${encodeURIComponent(patient.photoAt ?? "")}`}
            alt={name}
            onError={() => setFailedAt(patient.photoAt ?? null)}
            className="mx-auto max-h-[60vh] w-auto max-w-full rounded-xl"
          />
        )}
        {confirming && <p className="mt-4 text-sm font-semibold text-rose-700">{p.removeWarn}</p>}
        <div className="mt-5 flex justify-end gap-2">
          {confirming ? (
            <>
              <Button variant="ghost" onClick={() => setConfirming(false)}>{t.admin.actions.cancel}</Button>
              <Button variant="danger" disabled={busy} onClick={remove}>{t.admin.actions.delete}</Button>
            </>
          ) : (
            <>
              <Button variant="ghost" disabled={busy} onClick={() => setConfirming(true)}>{t.admin.imageUpload.remove}</Button>
              <Button disabled={busy} onClick={() => inputRef.current?.click()}>
                {busy ? t.admin.imageUpload.uploading : t.admin.imageUpload.replace}
              </Button>
            </>
          )}
        </div>
      </Modal>
    </>
  );
}
