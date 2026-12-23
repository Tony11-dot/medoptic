import { getContent, updateContent } from "@/lib/db";
import { adminRoute, readJson } from "@/lib/api";
import { UNSAFE_LINK_RESPONSE, contentHasUnsafeLink } from "@/lib/safeUrl";
import { CONTENT_MERGE, type SiteContent } from "@/lib/types";

// GET — public site content.
export async function GET() {
  const content = await getContent();
  return Response.json({ content });
}

// PATCH — update site content (admin only). Accepts any part of the content;
// each field lands as `CONTENT_MERGE` says.
export const PATCH = adminRoute(async (request) => {
  const read = await readJson<Partial<SiteContent>>(request);
  if ("error" in read) return read.error;
  const body = read.body;
  if (contentHasUnsafeLink(body as never)) return UNSAFE_LINK_RESPONSE();

  const updated = await updateContent((c) => {
    const next: Record<string, unknown> = { ...c };
    for (const key of Object.keys(CONTENT_MERGE) as (keyof SiteContent)[]) {
      next[key] =
        CONTENT_MERGE[key] === "merge"
          ? { ...(c[key] as object), ...((body[key] ?? {}) as object) }
          : (body[key] ?? c[key]);
    }
    return next as unknown as SiteContent;
  });

  return Response.json({ content: updated });
});
