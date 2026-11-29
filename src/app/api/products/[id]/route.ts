import { updateProducts } from "@/lib/db";
import { adminRoute, readJson } from "@/lib/api";
import { parseLocalized } from "@/lib/localized";
import type { Product } from "@/lib/types";


// PATCH — update a product (admin only).
export const PATCH = adminRoute<{ id: string }>(async (request, { params }) => {
  const { id } = await params;
  const read = await readJson<Record<string, unknown>>(request);
  if ("error" in read) return read.error;
  const body = read.body;

  let updated: Product | undefined;
  await updateProducts((list) =>
    list.map((p) => {
      if (p.id !== id) return p;
      updated = {
        ...p,
        name: parseLocalized(body.name, p.name),
        description: parseLocalized(body.description, p.description),
        price: body.price != null ? Math.max(0, Number(body.price) || 0) : p.price,
        category: body.category != null ? String(body.category) : p.category,
        image: body.image != null ? String(body.image) : p.image,
      };
      return updated;
    }),
  );

  if (!updated) return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json({ product: updated });
});

// DELETE — remove a product (admin only).
export const DELETE = adminRoute<{ id: string }>(async (_request, { params }) => {
  const { id } = await params;
  let found = false;
  await updateProducts((list) => {
    const next = list.filter((p) => p.id !== id);
    found = next.length !== list.length;
    return next;
  });
  if (!found) return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json({ ok: true });
});
