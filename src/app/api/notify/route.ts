import { getAppointments, updateAppointments } from "@/lib/db";
import { adminRoute, readJson } from "@/lib/api";
import { notifyCustomer } from "@/lib/notify";

// GET — config diagnostic (presence only, no secret values) so we can verify the
// notification env vars are actually set in this deployment. Admin only: it
// tells an outsider which providers are wired up.
export const GET = adminRoute(async () => {
  return Response.json({
    sms4freeKey: !!process.env.SMS4FREE_KEY,
    sms4freeUser: !!process.env.SMS4FREE_USER,
    sms4freePass: !!process.env.SMS4FREE_PASS,
    sms4freeSender: !!process.env.SMS4FREE_SENDER,
    gmailUser: !!process.env.GMAIL_USER,
    gmailAppPassword: !!process.env.GMAIL_APP_PASSWORD,
  });
});

// POST — manually (re)send the notification for an appointment (admin only).
// Body: { appointmentId: string }
export const POST = adminRoute(async (request) => {
  const read = await readJson<{ appointmentId?: string }>(request);
  if ("error" in read) return read.error;
  const body = read.body;

  const list = await getAppointments();
  const appt = list.find((a) => a.id === body.appointmentId);
  if (!appt) return Response.json({ error: "Not found" }, { status: 404 });

  const result = await notifyCustomer(appt);
  await updateAppointments((l) =>
    l.map((a) => (a.id === appt.id ? { ...a, notifiedAt: new Date().toISOString() } : a)),
  );

  return Response.json({ ok: true, notification: result });
});
