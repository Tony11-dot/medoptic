import { adminRoute } from "@/lib/api";
import { getPatient } from "@/lib/db";
import { PATIENT_PHOTO_MAX_BYTES, PATIENT_THUMB_MAX_BYTES, SNIFF_BYTES, sniffImageType } from "@/lib/images";
import { logPatientAccess } from "@/lib/patientAccessLog";
import { addPhoto, listPhotos } from "@/lib/patientPhotos";
import { photoRoute } from "@/lib/photoRoute";

// A patient's photos: admin-only and logged like the folder itself.

// GET — one page of previews, newest first (`?cursor=` for the next).
export const GET = adminRoute<{ id: string }>((request, { params }, admin) =>
  photoRoute(async () => {
    const { id } = await params;
    if (!(await getPatient(id))) return Response.json({ error: "Not found" }, { status: 404 });
    const page = await listPhotos(id, new URL(request.url).searchParams.get("cursor") ?? undefined);
    await logPatientAccess(request, admin, "read", { folderId: id });
    return Response.json(page, { headers: { "Cache-Control": "private, no-store" } });
  }),
);

// POST — add one photo: a form with `photo` and its preview `thumb`, both JPEGs the admin page made.
export const POST = adminRoute<{ id: string }>((request, { params }, admin) =>
  photoRoute(async () => {
    const { id } = await params;
    const tooLarge = () => Response.json({ error: "Photo too large" }, { status: 413 });
    // Refuse by the declared size before the body is read into memory at all (with room for the form's framing).
    const maxBody = PATIENT_PHOTO_MAX_BYTES + PATIENT_THUMB_MAX_BYTES + 16 * 1024;
    if (Number(request.headers.get("content-length") ?? 0) > maxBody) return tooLarge();
    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      return Response.json({ error: "Invalid upload" }, { status: 400 });
    }
    const photo = form.get("photo");
    const thumb = form.get("thumb");
    if (!(photo instanceof File) || !(thumb instanceof File)) {
      return Response.json({ error: "photo and thumb are required" }, { status: 422 });
    }
    if (photo.size > PATIENT_PHOTO_MAX_BYTES || thumb.size > PATIENT_THUMB_MAX_BYTES) return tooLarge();
    const [full, small] = await Promise.all([photo, thumb].map(async (f) => Buffer.from(await f.arrayBuffer())));
    if ([full, small].some((b) => sniffImageType(b.subarray(0, SNIFF_BYTES)) !== "image/jpeg")) {
      return Response.json({ error: "Unsupported file type" }, { status: 415 });
    }
    const patient = await addPhoto(id, full, small);
    if (!patient) return Response.json({ error: "Not found" }, { status: 404 });
    await logPatientAccess(request, admin, "write", { folderId: id });
    return Response.json({ patient }, { status: 201 });
  }),
);
