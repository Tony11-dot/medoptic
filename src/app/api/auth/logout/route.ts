import { endSession } from "@/lib/authCookie";

// POST — end the admin session (deleted on the server, cookie cleared).
export async function POST() {
  await endSession();
  return Response.json({ ok: true });
}
