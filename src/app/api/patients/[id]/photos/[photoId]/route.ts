import { adminRoute } from "@/lib/api";
import { logPatientAccess } from "@/lib/patientAccessLog";
import { readPhoto, removePhoto } from "@/lib/patientPhotos";
import { photoRoute } from "@/lib/photoRoute";

type Params = { id: string; photoId: string };

// GET — the photo itself. Never kept by the browser: clinic computers are shared.
export const GET = adminRoute<Params>((request, { params }, admin) =>
  photoRoute(async () => {
    const { id, photoId } = await params;
    const photo = await readPhoto(id, photoId);
    if (!photo) return Response.json({ error: "Not found" }, { status: 404 });
    await logPatientAccess(request, admin, "read", { folderId: id });
    return new Response(new Uint8Array(photo), {
      headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, no-store" },
    });
  }),
);

// DELETE — erase one photo.
export const DELETE = adminRoute<Params>((request, { params }, admin) =>
  photoRoute(async () => {
    const { id, photoId } = await params;
    const patient = await removePhoto(id, photoId);
    if (!patient) return Response.json({ error: "Not found" }, { status: 404 });
    await logPatientAccess(request, admin, "write", { folderId: id });
    return Response.json({ patient });
  }),
);
