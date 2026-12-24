import "server-only";
import { PhotoStoreMissing } from "./photoStore";

/** Runs a photo handler; a missing private store becomes an answer the admin page can explain. */
export async function photoRoute(handler: () => Promise<Response>): Promise<Response> {
  try {
    return await handler();
  } catch (err) {
    if (err instanceof PhotoStoreMissing) return Response.json({ error: "photo_store_missing" }, { status: 503 });
    throw err;
  }
}
