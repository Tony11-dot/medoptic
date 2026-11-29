import { getAppointments, getServices, getBookingSettings, getVacations, updateAppointments } from "@/lib/db";
import { readJson } from "@/lib/api";
import { cancelAppointment, isUpcoming, logAppointmentEvent } from "@/lib/appointments";
import { clientIp, rateLimit } from "@/lib/rateLimit";
import { notifyAdminRescheduled, notifyCustomerRescheduled, resolveServiceLabel } from "@/lib/notify";
import { appointmentDuration, durationResolver, isFreeSlot } from "@/lib/schedule";
import type { Appointment } from "@/lib/types";

// Every self-service move sends the customer an SMS, so one booking can only be
// moved online a few times; after that the page asks them to call.
const MAX_SELF_CHANGES = 3;

/** Whether the customer may still move this booking themselves. */
function canSelfChange(a: Appointment, now = Date.now()): boolean {
  return isUpcoming(a, now) && (a.selfChanges ?? 0) < MAX_SELF_CHANGES;
}

// Thrown inside the DB mutation so the slot check-and-move stays atomic.
class SlotTakenError extends Error {}
class ChangeNotAllowedError extends Error {}

// GET — minimal appointment state for the public cancel/change pages. The UUID
// is the capability; only the slot time and status are exposed, no personal details.
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await rateLimit(`self:${clientIp(request)}`, 10, 10 * 60))) {
    return Response.json({ error: "Too many requests" }, { status: 429 });
  }
  const { id } = await params;
  const appt = (await getAppointments()).find((a) => a.id === id);
  if (!appt) return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json({
    appointment: {
      status: appt.status,
      appointmentAt: appt.appointmentAt ?? null,
      canChange: canSelfChange(appt),
    },
  });
}

// POST — customer self-service on their own appointment. No login: the UUID in
// the URL is the capability (returned to them right after booking).
//   { action: "cancel" } → remove the booking entirely (frees the slot on the
//     hour grid and clears it from the admin queue — a customer cancellation
//     leaves no record to manage).
//   { action: "reschedule", appointmentAt } → move it to another free slot on
//     the same hour grid the booking form uses.
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await rateLimit(`self:${clientIp(request)}`, 10, 10 * 60))) {
    return Response.json({ error: "Too many requests" }, { status: 429 });
  }
  const { id } = await params;
  const read = await readJson<{ action?: string; appointmentAt?: string }>(request);
  if ("error" in read) return read.error;
  const body = read.body;

  if (body.action === "cancel") {
    const removed = await cancelAppointment(id, "customer", await getServices());
    if (!removed) return Response.json({ error: "Not found" }, { status: 404 });
    return Response.json({ ok: true });
  }

  if (body.action === "reschedule") {
    const iso = typeof body.appointmentAt === "string" ? body.appointmentAt : "";
    if (Number.isNaN(Date.parse(iso))) {
      return Response.json({ error: "Invalid time" }, { status: 422 });
    }
    const [services, settings, vacations] = await Promise.all([
      getServices(),
      getBookingSettings(),
      getVacations(),
    ]);
    const byService = durationResolver(services);

    // Same rule as a new booking: the new time must be one of the slots the
    // grid currently offers — computed with this appointment left out, so its
    // own time doesn't block the slots around it.
    let moved: Appointment | undefined;
    let previousAppointmentAt: string | undefined;
    try {
      await updateAppointments((list) => {
        const current = list.find((a) => a.id === id);
        if (!current) return list;
        if (!canSelfChange(current)) throw new ChangeNotAllowedError();
        const durationMinutes = appointmentDuration(current, byService);
        const context = { settings, vacations, durationByService: byService };
        if (!isFreeSlot(iso, list, durationMinutes, context, { excludeId: id })) {
          throw new SlotTakenError();
        }
        previousAppointmentAt = current.appointmentAt;
        moved = {
          ...current,
          appointmentAt: new Date(iso).toISOString(),
          durationMinutes,
          selfChanges: (current.selfChanges ?? 0) + 1,
          // New date → the day-before reminder should go out again.
          remindedAt: undefined,
        };
        return list.map((a) => (a.id === id ? moved! : a));
      });
    } catch (e) {
      if (e instanceof SlotTakenError) {
        return Response.json({ error: "slot already taken" }, { status: 409 });
      }
      if (e instanceof ChangeNotAllowedError) {
        return Response.json({ error: "change not allowed" }, { status: 403 });
      }
      throw e;
    }
    if (!moved) return Response.json({ error: "Not found" }, { status: 404 });

    // Awaited: a serverless function can be frozen the moment the response is sent.
    const serviceLabel = resolveServiceLabel(services, moved.service);
    await Promise.allSettled([
      notifyAdminRescheduled(moved, serviceLabel, previousAppointmentAt, "customer"),
      notifyCustomerRescheduled(moved),
    ]);
    await logAppointmentEvent("rescheduled", moved, "customer", { serviceLabel, previousAppointmentAt });

    return Response.json({ ok: true, appointmentAt: moved.appointmentAt });
  }

  return Response.json({ error: "Unknown action" }, { status: 422 });
}
