import { createHash, randomUUID } from "crypto";
import { bumpDailyCounter, getAppointments, updateAppointments, getServices, getBookingSettings, getVacations } from "@/lib/db";
import { phoneKey, validateAppointment } from "@/lib/validation";
import { adminRoute, readJson } from "@/lib/api";
import { isUpcoming, logAppointmentEvent, stampNotified } from "@/lib/appointments";
import { notifyCustomer, notifyAdminNewBooking, resolveServiceLabel } from "@/lib/notify";
import { dateStrInTz, durationResolver, isFreeSlot, serviceDuration } from "@/lib/schedule";
import { clientIp, rateLimit } from "@/lib/rateLimit";
import { BOOKING_FORM_FIELD, BOOKING_TRAP_FIELD } from "@/lib/bookingTrap";
import { checkFormToken } from "@/lib/formToken";
import type { Appointment } from "@/lib/types";

// Abuse guards on the public booking endpoint (it reserves slots and triggers
// SMS/email sends, so both slot-hoarding and cost abuse must be bounded).
const MAX_BOOKINGS_PER_IP_WINDOW = 5; // per 10 minutes
const MAX_ACTIVE_PER_PHONE = 3;
// Per-address and whole-site daily ceilings: a script rotating IPs still can't
// email one stranger over and over or fill the calendar. Real customers book far
// less than this; over a limit the form shows its "please call us" message.
const MAX_BOOKINGS_PER_EMAIL_DAY = 3;
const MAX_BOOKINGS_PER_PHONE_DAY = 5;
const DEFAULT_BOOKINGS_DAILY_LIMIT = 100;
const DECLINED_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

// GET — every appointment, newest first (admin only). With ?summary=1 only what the admin
// overview shows: the number of appointments, how many were made this month (business time),
// and the 5 newest with just their name, phone and status.
export const GET = adminRoute(async (request) => {
  const list = await getAppointments();
  list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (new URL(request.url).searchParams.get("summary") === "1") {
    const month = dateStrInTz(new Date()).slice(0, 7);
    const thisMonth = list.filter((a) => dateStrInTz(new Date(a.createdAt)).slice(0, 7) === month).length;
    const recent = list.slice(0, 5).map(({ id, firstName, lastName, phone, status }) => ({ id, firstName, lastName, phone, status }));
    return Response.json({ total: list.length, thisMonth, recent });
  }
  return Response.json({ appointments: list });
});

// Thrown inside the DB mutation when the requested slot is already taken, so
// the read-check-insert stays atomic under the per-key lock.
class SlotTakenError extends Error {}
// Thrown when one phone number already holds too many upcoming appointments.
class TooManyBookingsError extends Error {}

// POST — create an appointment (public). The customer picks a concrete slot on
// the site's hour grid; the server re-checks it against the opening hours and
// existing bookings, so a stale or forged slot can never double-book.
export async function POST(request: Request) {
  if (!(await rateLimit(`book:${clientIp(request)}`, MAX_BOOKINGS_PER_IP_WINDOW, 10 * 60))) {
    return Response.json({ error: "Too many requests" }, { status: 429 });
  }

  const read = await readJson(request);
  if ("error" in read) return read.error;

  // A filled trap field means a bot: answer like a success, store and send nothing.
  const trap = (read.body as Record<string, unknown> | null)?.[BOOKING_TRAP_FIELD];
  if (typeof trap === "string" && trap.trim()) {
    return Response.json({ appointment: { id: randomUUID() } }, { status: 201 });
  }

  // Minimum fill time, judged from a signed timestamp the page was rendered with: a request
  // that comes back faster than a person could fill the form looks accepted and stores nothing;
  // one without a valid token (a script posting straight to the API, or a page left open for
  // days) is told to reload the page, which brings a fresh token.
  const formCheck = checkFormToken((read.body as Record<string, unknown> | null)?.[BOOKING_FORM_FIELD]);
  if (formCheck === "too_fast") {
    console.warn("[appointments] booking refused: the form was submitted faster than a person can fill it");
    return Response.json({ appointment: { id: randomUUID() } }, { status: 201 });
  }
  if (formCheck === "invalid") return Response.json({ error: "form_expired" }, { status: 400 });

  // Only allow booking a service that currently exists and is enabled.
  const [services, settings, vacations] = await Promise.all([
    getServices(),
    getBookingSettings(),
    getVacations(),
  ]);
  const validIds = services.filter((s) => s.enabled).map((s) => s.id);
  const result = validateAppointment(read.body, validIds);
  if (!result.ok) {
    return Response.json({ error: result.error }, { status: 422 });
  }

  // Daily limits per phone and per email (hashed, so no address sits in Redis), then the site-wide ceiling.
  const tooMany = Response.json({ error: "Too many requests" }, { status: 429 });
  if (!(await rateLimit(`book-phone:${phoneKey(result.value.phone)}`, MAX_BOOKINGS_PER_PHONE_DAY, 24 * 3600))) return tooMany;
  if (result.value.email) {
    const emailKey = createHash("sha256").update(result.value.email.trim().toLowerCase()).digest("hex").slice(0, 32);
    if (!(await rateLimit(`book-email:${emailKey}`, MAX_BOOKINGS_PER_EMAIL_DAY, 24 * 3600))) return tooMany;
  }
  const dailyLimit = Number(process.env.BOOKINGS_DAILY_LIMIT) || DEFAULT_BOOKINGS_DAILY_LIMIT;
  if ((await bumpDailyCounter("bookings")) > dailyLimit) {
    console.error("[appointments] daily booking ceiling reached; booking refused");
    return tooMany;
  }

  const service = services.find((s) => s.id === result.value.service)!;
  const durationMinutes = serviceDuration(service);

  // Bookings are auto-approved — the slot picker is the approval.
  const now = new Date().toISOString();
  const appointment: Appointment = {
    id: randomUUID(),
    createdAt: now,
    status: "approved",
    decisionAt: now,
    durationMinutes,
    ...result.value,
  };

  // Slot check + insert run atomically (CAS on Redis, lock on files). Because
  // slot positions chain off existing bookings, the requested time must be one
  // of the slots the walk currently offers — this covers overlaps, the opening
  // hours, the lead time, and the booking window in a single source of truth.
  // If a booking that shifts the chain landed first, abort with 409.
  const durationByService = durationResolver(services);
  try {
    await updateAppointments((list) => {
      const nowMs = Date.now();
      const context = { settings, vacations, durationByService };
      if (!isFreeSlot(appointment.appointmentAt!, list, durationMinutes, context, { now: nowMs })) {
        throw new SlotTakenError();
      }

      // One phone can't hoard the calendar (or spin a book→cancel notification loop).
      const key = phoneKey(appointment.phone);
      const active = list.filter((a) => isUpcoming(a, nowMs) && phoneKey(a.phone) === key).length;
      if (active >= MAX_ACTIVE_PER_PHONE) throw new TooManyBookingsError();

      // Housekeeping: long-declined records only grow the list — drop them so
      // storage and the per-request scans stay bounded.
      const kept = list.filter(
        (a) =>
          a.status !== "declined" ||
          Date.parse(a.decisionAt ?? a.createdAt) > nowMs - DECLINED_RETENTION_MS,
      );
      return [appointment, ...kept];
    });
  } catch (e) {
    if (e instanceof SlotTakenError) {
      return Response.json({ error: "slot already taken" }, { status: 409 });
    }
    if (e instanceof TooManyBookingsError) {
      return Response.json({ error: "too many active bookings for this phone" }, { status: 429 });
    }
    throw e;
  }

  // Notify the office and the customer concurrently — both are independent
  // network sends, and neither failure should block the booking.
  const serviceLabel = resolveServiceLabel(services, appointment.service);
  const [, customerSend] = await Promise.allSettled([
    notifyAdminNewBooking(appointment, serviceLabel),
    notifyCustomer(appointment),
  ]);

  await logAppointmentEvent("booked", appointment, "customer", { serviceLabel, at: now });
  let notifiedAt: string | undefined;
  if (customerSend.status === "fulfilled") {
    // The booking stands even if the stamp can't be written.
    notifiedAt = await stampNotified(appointment.id).catch(() => undefined);
  }

  return Response.json({ appointment: { ...appointment, notifiedAt } }, { status: 201 });
}
