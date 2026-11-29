import { getBookingSettings, updateBookingSettings } from "@/lib/db";
import { adminRoute, readJson } from "@/lib/api";
import { parseBookingSettings } from "@/lib/schedule";

// GET — the opening-hours / scheduling settings. Public: the booking picker and
// the footer both render from it, and it contains nothing sensitive.
export async function GET() {
  const settings = await getBookingSettings();
  return Response.json({ settings });
}

// PUT — replace the scheduling settings (admin only).
export const PUT = adminRoute(async (request) => {
  const read = await readJson(request);
  if ("error" in read) return read.error;
  const body = read.body;

  const settings = parseBookingSettings(body);
  if (!settings) {
    return Response.json({ error: "Invalid settings" }, { status: 422 });
  }

  const saved = await updateBookingSettings(() => settings);
  return Response.json({ settings: saved });
});
