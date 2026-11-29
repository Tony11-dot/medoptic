import { getAppointments, updateAppointments } from "@/lib/db";
import { isAuthed } from "@/lib/authCookie";
import { unauthorized } from "@/lib/api";
import { isCronRequest } from "@/lib/cron";
import { isUpcoming } from "@/lib/appointments";
import { notifyReminder } from "@/lib/notify";

// How far ahead an appointment must be to get the "day before" reminder. With a
// once-daily cron this covers everything happening in roughly the next day.
const WINDOW_HOURS = 36;

// Send day-before reminders for upcoming, approved appointments that have a
// confirmed time and haven't been reminded yet.
async function run() {
  const now = Date.now();
  const windowMs = WINDOW_HOURS * 60 * 60 * 1000;
  const list = await getAppointments();

  const due = list.filter(
    (a) =>
      a.status === "approved" &&
      !a.remindedAt &&
      isUpcoming(a, now) &&
      Date.parse(a.appointmentAt!) - now <= windowMs,
  );

  const sent: { id: string; to: string; channels: string[] }[] = [];
  for (const appt of due) {
    const result = await notifyReminder(appt);
    const stamp = new Date().toISOString();
    await updateAppointments((l) =>
      l.map((a) => (a.id === appt.id ? { ...a, remindedAt: stamp } : a)),
    );
    sent.push({ id: appt.id, to: result.to, channels: result.channels });
  }

  return Response.json({ ok: true, reminded: sent.length, sent });
}

// GET is the daily cron (see vercel.json), which authenticates with
// CRON_SECRET. An admin's cookie does NOT work on GET, so a link or image on
// another page can never trigger a send. POST is for the admin (or the cron).
export async function GET(request: Request) {
  if (!isCronRequest(request)) return unauthorized();
  return run();
}

export async function POST(request: Request) {
  if (!isCronRequest(request) && !(await isAuthed())) return unauthorized();
  return run();
}
