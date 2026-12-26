import { adminRoute } from "@/lib/api";
import { addToInbox, getDevice, listInbox } from "@/lib/photoStore";
import { readLimitedJson } from "@/lib/photoRequest";
import { getPatient } from "@/lib/db";
import { logPatientAccess } from "@/lib/patientAccessLog";
import { rateLimit } from "@/lib/rateLimit";
import {
  INBOX_MAX_ITEMS,
  IV_BYTES,
  MAX_BODY_BYTES,
  MAX_CIPHERTEXT_BYTES,
  PATIENT_ID_RE,
  PHOTO_MIMES,
  RSA_BITS,
  UUID_RE,
  base64Length,
  isoOk,
  type InboxItem,
} from "@/lib/photos/shared";

// The inbox of ENCRYPTED photos waiting for the clinic computer. The server never decrypts anything:
// it keeps ciphertext for 14 days, or until the computer has saved it and deletes it here.

// GET — what is waiting (metadata only). Polled by the computer every 30 s, so not written to the access log.
export const GET = adminRoute(async () => Response.json({ items: await listInbox(), max: INBOX_MAX_ITEMS }));

// POST — a phone sends one encrypted photo for a patient's folder.
export const POST = adminRoute(async (request, _context, admin) => {
  if (!(await rateLimit(`photos-inbox:${admin.id}`, 300, 3600))) return Response.json({ error: "Too many photos, try later" }, { status: 429 });
  const read = await readLimitedJson<Partial<Record<keyof InboxItem, unknown>>>(request, MAX_BODY_BYTES);
  if ("error" in read) return read.error;
  const b = read.body ?? {};
  const bad = (error: string, status = 422) => Response.json({ error }, { status });

  if (typeof b.photoId !== "string" || !UUID_RE.test(b.photoId)) return bad("Invalid photo id");
  if (typeof b.patientId !== "string" || !PATIENT_ID_RE.test(b.patientId)) return bad("Invalid patient id");
  if (typeof b.deviceId !== "string" || !UUID_RE.test(b.deviceId)) return bad("Invalid device id");
  if (typeof b.mime !== "string" || !PHOTO_MIMES.includes(b.mime)) return bad("Invalid type");
  if (!isoOk(b.takenAt)) return bad("Invalid date");
  if (b.note !== undefined && (typeof b.note !== "string" || b.note.length > 500)) return bad("Invalid note");
  if (typeof b.iv !== "string" || base64Length(b.iv) !== IV_BYTES) return bad("Invalid iv");
  if (typeof b.wrappedKey !== "string" || base64Length(b.wrappedKey) !== RSA_BITS / 8) return bad("Invalid key");
  if (typeof b.ciphertext !== "string") return bad("Invalid photo");
  const size = base64Length(b.ciphertext);
  if (size < 17) return bad("Invalid photo");
  if (size > MAX_CIPHERTEXT_BYTES) return bad("Too large", 413);

  const device = await getDevice();
  if (!device) return bad("No computer is paired", 409);
  if (device.deviceId !== b.deviceId) return bad("The clinic computer changed; reload the page", 409);
  if (!(await getPatient(b.patientId))) return bad("Patient not found", 404);

  const item: InboxItem = {
    photoId: b.photoId,
    patientId: b.patientId,
    deviceId: b.deviceId,
    wrappedKey: b.wrappedKey,
    iv: b.iv,
    ciphertext: b.ciphertext,
    mime: b.mime,
    takenAt: b.takenAt,
    ...(typeof b.note === "string" && b.note.trim() ? { note: b.note.trim() } : {}),
    addedBy: admin.name, // never taken from the sender
    createdAt: new Date(Date.now()).toISOString(),
  };
  if (!(await addToInbox(item, size))) return bad("Too many photos are waiting for the clinic computer", 429);
  await logPatientAccess(request, admin, "write", { folderId: b.patientId });
  return Response.json({ ok: true, photoId: item.photoId }, { status: 201 });
});
