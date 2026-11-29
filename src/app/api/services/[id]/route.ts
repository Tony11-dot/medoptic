import { updateServices } from "@/lib/db";
import { adminRoute, readJson } from "@/lib/api";
import { parseDurationInput } from "@/lib/schedule";
import { parseLocalized } from "@/lib/localized";
import type { Service } from "@/lib/types";


// PATCH — update a service (admin only).
export const PATCH = adminRoute<{ id: string }>(async (request, { params }) => {
  const { id } = await params;
  const read = await readJson<Record<string, unknown>>(request);
  if ("error" in read) return read.error;
  const body = read.body;

  let updated: Service | undefined;
  await updateServices((list) =>
    list.map((s) => {
      if (s.id !== id) return s;
      updated = {
        ...s,
        label: parseLocalized(body.label, s.label),
        description: parseLocalized(body.description, s.description),
        image: typeof body.image === "string" ? body.image : s.image,
        images: Array.isArray(body.images)
          ? body.images.filter((x): x is string => typeof x === "string" && x.trim() !== "")
          : s.images,
        imagePosition: typeof body.imagePosition === "string" ? body.imagePosition : s.imagePosition,
        aspectRatio: typeof body.aspectRatio === "string" ? body.aspectRatio : s.aspectRatio,
        detailBg: typeof body.detailBg === "string" ? body.detailBg : s.detailBg,
        durationMinutes: body.durationMinutes != null ? parseDurationInput(body.durationMinutes) ?? s.durationMinutes : s.durationMinutes,
        enabled: body.enabled != null ? Boolean(body.enabled) : s.enabled,
        order: typeof body.order === "number" ? body.order : s.order,
      };
      return updated;
    }),
  );

  if (!updated) return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json({ service: updated });
});

// DELETE — remove a service (admin only). Existing appointments keep their stored
// service id; the queue falls back to showing that id if the label is gone.
export const DELETE = adminRoute<{ id: string }>(async (_request, { params }) => {
  const { id } = await params;
  let found = false;
  await updateServices((list) => {
    const next = list.filter((s) => s.id !== id);
    found = next.length !== list.length;
    return next;
  });
  if (!found) return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json({ ok: true });
});
