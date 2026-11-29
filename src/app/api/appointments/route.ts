import { randomUUID } from "crypto";
import { getAppointments, updateAppointments, getServices, getBookingSettings, getVacations } from "@/lib/db";
import { phoneKey, validateAppointment } from "@/lib/validation";
import { adminRoute, readJson } from "@/lib/api";
import { isUpcoming, logAppointmentEvent, stampNotified } from "@/lib/appointments";
import { notifyCustomer, notifyAdminNewBooking, resolveServiceLabel } from "@/lib/notify";
import { durationResolver, isFreeSlot, serviceDuration } from "@/lib/schedule";
import { clientIp, rateLimit } from "@/lib/rateLimit";
import type { Appointment } from "@/lib/types";

// Abuse guards on the public booking endpoint (it reserves slots and triggers
// SMS/email sends, so both slot-hoarding and cost abuse must be bounded).
const MAX_BOOKINGS_PER_IP_WINDOW = 5; // per 10 minutes
const MAX_ACTIVE_PER_PHONE = 3;
const DECLINED_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

// GET — every appointment, newest first (admin only).
export const GET = adminRoute(async () => {
  const list = await getAppointments();
  list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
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
