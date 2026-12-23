import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { isAuthed } from "@/lib/authCookie";
import { IMAGE_TYPES } from "@/lib/images";
import { resolveBlobToken } from "@/lib/blob";
import { checkUploadedBlob } from "@/lib/blobVerify";

// POST — issues a short-lived token so the browser can upload an image straight
// to Vercel Blob (bypasses the serverless request-size limit, so large phone
// photos work). Returns 501 locally where Blob isn't configured.
export async function POST(request: Request) {
  if (!resolveBlobToken()) {
    return Response.json({ error: "blob_not_configured" }, { status: 501 });
  }

  let body: HandleUploadBody;
  try {
    body = (await request.json()) as HandleUploadBody;
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  try {
    const result = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async () => {
        if (!(await isAuthed())) throw new Error("Unauthorized");
        return {
          allowedContentTypes: IMAGE_TYPES,
          maximumSizeInBytes: 15 * 1024 * 1024,
          addRandomSuffix: true,
        };
      },
      // Vercel calls this itself once the file is stored (a signed callback, not the browser): the
      // real type is checked from the bytes even if the page never calls /api/upload/verify.
      // A file that is not an allowed picture is deleted.
      onUploadCompleted: async ({ blob }) => {
        const check = await checkUploadedBlob(blob.url);
        if (!check.ok) console.warn(`[upload] a stored file was refused (${check.reason})`);
      },
    });
    return Response.json(result);
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Upload failed" }, { status: 400 });
  }
}
