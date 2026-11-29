import { randomUUID } from "crypto";
import { getProducts, updateProducts } from "@/lib/db";
import { adminRoute, readJson } from "@/lib/api";
import { parseLocalized, isBlank } from "@/lib/localized";
import type { Product } from "@/lib/types";


// GET — public product list.
export async function GET() {
  const products = await getProducts();
  return Response.json({ products });
}

// POST — create a product (admin only).
export const POST = adminRoute(async (request) => {
  const read = await readJson<Record<string, unknown>>(request);
  if ("error" in read) return read.error;
  const body = read.body;

  const name = parseLocalized(body.name);
  if (isBlank(name)) {
    return Response.json({ error: "name is required" }, { status: 422 });
  }

  const product: Product = {
    id: randomUUID(),
    name,
    description: parseLocalized(body.description),
    price: Math.max(0, Number(body.price) || 0),
    category: String(body.category ?? "optical"),
    image: String(body.image ?? ""),
    createdAt: new Date().toISOString(),
  };

  await updateProducts((list) => [...list, product]);
  return Response.json({ product }, { status: 201 });
});
