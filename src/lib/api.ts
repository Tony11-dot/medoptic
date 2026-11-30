// What every route handler does at its door: an admin session check and a JSON
// body, answered the same way everywhere.
import "server-only";
import { currentAdmin } from "./authCookie";
import type { AdminIdentity } from "./session";

export type RouteContext<P = Record<string, string>> = { params: Promise<P> };

export const unauthorized = () => Response.json({ error: "Unauthorized" }, { status: 401 });
export const forbidden = () => Response.json({ error: "Owner only" }, { status: 403 });

/** The request's JSON body, or the 400 to answer with. */
export async function readJson<T = unknown>(request: Request): Promise<{ body: T } | { error: Response }> {
  try {
    return { body: (await request.json()) as T };
  } catch {
    return { error: Response.json({ error: "Invalid JSON" }, { status: 400 }) };
  }
}

/** A handler only a signed-in admin may call; it is told which admin. */
export function adminRoute<P = Record<string, string>>(
  handler: (request: Request, context: RouteContext<P>, admin: AdminIdentity) => Promise<Response>,
) {
  return async (request: Request, context: RouteContext<P>): Promise<Response> => {
    const admin = await currentAdmin();
    if (!admin) return unauthorized();
    return handler(request, context, admin);
  };
}

/** A handler only the owner may call (managing admin users). */
export function ownerRoute<P = Record<string, string>>(
  handler: (request: Request, context: RouteContext<P>, admin: AdminIdentity) => Promise<Response>,
) {
  return adminRoute<P>(async (request, context, admin) => (admin.isOwner ? handler(request, context, admin) : forbidden()));
}
