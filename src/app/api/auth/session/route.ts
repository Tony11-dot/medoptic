import { currentAdmin } from "@/lib/authCookie";

// GET — report whether the current request has an admin session, and who it is.
export async function GET() {
  const admin = await currentAdmin();
  return Response.json({ authed: !!admin, admin });
}
