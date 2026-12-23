import { promises as fs } from "fs";
import path from "path";
import { randomUUID } from "crypto";
import { IMAGE_EXTENSIONS, SNIFF_BYTES, sniffImageType } from "@/lib/images";
import { adminRoute } from "@/lib/api";

const UPLOAD_DIR = path.join(process.cwd(), "public", "uploads");

// POST — local-dev image upload to /public/uploads (used when Vercel Blob isn't
// configured). Production uploads go straight to Blob from the browser.
export const POST = adminRoute(async (request) => {
  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return Response.json({ error: "No file provided" }, { status: 400 });
  if (file.size > 10 * 1024 * 1024) return Response.json({ error: "File too large (max 10MB)" }, { status: 413 });
  // The type comes from the bytes, never from the name or the declared type; the stored name and
  // extension are made here from what the bytes are.
  const bytes = Buffer.from(await file.arrayBuffer());
  const type = sniffImageType(bytes.subarray(0, SNIFF_BYTES));
  if (!type) return Response.json({ error: "Unsupported file type" }, { status: 415 });
  if (bytes.length > 10 * 1024 * 1024) return Response.json({ error: "File too large (max 10MB)" }, { status: 413 });

  await fs.mkdir(UPLOAD_DIR, { recursive: true });
  const name = `${randomUUID()}.${IMAGE_EXTENSIONS[type]}`;
  await fs.writeFile(path.join(UPLOAD_DIR, name), bytes);
  return Response.json({ url: `/uploads/${name}` }, { status: 201 });
});
