import { getActivityLog } from "@/lib/db";
import { adminRoute } from "@/lib/api";

// GET — the admin activity log (booked/cancelled/rescheduled/declined events),
// newest first. Admin only.
export const GET = adminRoute(async () => {
  const activity = await getActivityLog();
  return Response.json({ activity });
});
