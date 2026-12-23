import { checkUploadedBlob } from "@/lib/blobVerify";
import { adminRoute, readJson } from "@/lib/api";

// POST — { url }. The browser uploads straight to Blob, so the server never sees the bytes and
// the type it declared is only its word. Before the page uses the file, this reads its first
// bytes and checks they really are an allowed picture. A file that is not is deleted and refused
// (422). Only this project's own Blob store is ever fetched. The upload route runs the same check
// by itself when the upload completes. Admin only.
export const POST = adminRoute(async (request) => {
  const read = await readJson<{ url?: unknown }>(request);
  if ("error" in read) return read.error;
  const url = typeof read.body?.url === "string" ? read.body.url : "";
  const check = await checkUploadedBlob(url);
  if (check.ok) return Response.json({ ok: true, type: check.type });
  if (check.reason === "not_ours") return Response.json({ error: "Not an uploaded file" }, { status: 400 });
  if (check.reason === "unreadable") return Response.json({ error: "Could not read the file" }, { status: 502 });
  return Response.json({ error: "unsupported_content" }, { status: 422 });
});
