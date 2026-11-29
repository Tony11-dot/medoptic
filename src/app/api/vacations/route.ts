import { getVacations, updateVacations } from "@/lib/db";
import { adminRoute, readJson } from "@/lib/api";
import { parseVacations } from "@/lib/schedule";

// GET — admin-declared closure ranges. Public: the booking picker reads it to
// grey out closed days, and it contains nothing sensitive.
export async function GET() {
  const vacations = await getVacations();
  return Response.json({ vacations });
}

// PUT — replace the closure ranges (admin only).
export const PUT = adminRoute(async (request) => {
  const read = await readJson(request);
  if ("error" in read) return read.error;
  const body = read.body;

  const vacations = parseVacations(body);
  if (!vacations) {
    return Response.json({ error: "Invalid vacations" }, { status: 422 });
  }

  const saved = await updateVacations(() => vacations);
  return Response.json({ vacations: saved });
});
