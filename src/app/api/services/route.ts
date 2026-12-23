import { randomUUID } from "crypto";
import { getServices, updateServices } from "@/lib/db";
import { adminRoute, readJson } from "@/lib/api";
import { isAuthed } from "@/lib/authCookie";
import { parseDurationInput } from "@/lib/schedule";
import { parseLocalized, isBlank } from "@/lib/localized";
import type { Service } from "@/lib/types";


// Parse an array of image URLs, dropping anything non-string or empty.
function imageList(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.filter((x): x is string => typeof x === "string" && x.trim() !== "");
}

// GET — list services. Public callers (the booking form) only need enabled ones;
// the admin panel passes ?all=1 to also see disabled services. For anyone who is not
// signed in as an admin the flag is ignored (a switched-off service is not public).
export async function GET(request: Request) {
  const all = new URL(request.url).searchParams.get("all") === "1" && (await isAuthed());
  const services = (await getServices()).slice().sort((a, b) => a.order - b.order);
  const visible = all ? services : services.filter((s) => s.enabled);
  return Response.json({ services: visible });
}

// POST — create a service (admin only).
export const POST = adminRoute(async (request) => {
  const read = await readJson<Record<string, unknown>>(request);
  if ("error" in read) return read.error;
  const body = read.body;

  const label = parseLocalized(body.label);
  if (isBlank(label)) {
    return Response.json({ error: "label is required" }, { status: 422 });
  }

  const current = await getServices();
  const maxOrder = current.reduce((m, s) => Math.max(m, s.order), -1);

  const service: Service = {
    id: randomUUID(),
    label,
    description: parseLocalized(body.description),
    image: typeof body.image === "string" ? body.image : "",
    images: imageList(body.images),
    imagePosition: typeof body.imagePosition === "string" ? body.imagePosition : undefined,
    aspectRatio: typeof body.aspectRatio === "string" ? body.aspectRatio : undefined,
    detailBg: typeof body.detailBg === "string" ? body.detailBg : undefined,
    durationMinutes: parseDurationInput(body.durationMinutes),
    enabled: body.enabled === undefined ? true : Boolean(body.enabled),
    order: typeof body.order === "number" ? body.order : maxOrder + 1,
    createdAt: new Date().toISOString(),
  };

  await updateServices((list) => [...list, service]);
  return Response.json({ service }, { status: 201 });
});
