// What every route handler does at its door: an admin session check and a JSON
// body, answered the same way everywhere.
import "server-only";
import { isAuthed } from "./authCookie";

export type RouteContext<P = Record<string, string>> = { params: Promise<P> };

export const unauthorized = () => Response.json({ error: "Unauthorized" }, { status: 401 });

/** The request's JSON body, or the 400 to answer with. */
export async function readJson<T = unknown>(request: Request): Promise<{ body: T } | { error: Response }> {
  try {
    return { body: (await request.json()) as T };
  } catch {
    return { error: Response.json({ error: "Invalid JSON" }, { status: 400 }) };
  }
}

/** A handler only a signed-in admin may call. */
export function adminRoute<P = Record<string, string>>(
  handler: (request: Request, context: RouteContext<P>) => Promise<Response>,
) {
  return async (request: Request, context: RouteContext<P>): Promise<Response> => {
    if (!(await isAuthed())) return unauthorized();
    return handler(request, context);
  };
}
