import { getServices, updateAppointments } from "@/lib/db";
import { adminRoute, readJson } from "@/lib/api";
import { cancelAppointment, logAppointmentEvent, stampNotified } from "@/lib/appointments";
import { notifyCustomer, notifyAdminRescheduled, notifyAdminDeclined, resolveServiceLabel } from "@/lib/notify";
import { appointmentDuration, busyIntervals, durationResolver, overlapsBusy, zonedToUtc } from "@/lib/schedule";
import type { Appointment, AppointmentStatus } from "@/lib/types";

// A datetime-local value has no timezone. The admin thinks in shop (Israel)
// time, but the server may run in UTC — so naive values are interpreted as
// business wall-clock time, not server-local.
const NAIVE_RE = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/;
function parseAdminDate(raw: string): string | undefined {
  const naive = NAIVE_RE.exec(raw);
  if (naive && !/(?:Z|[+-]\d{2}:?\d{2})$/.test(raw)) {
    return zonedToUtc(naive[1], naive[2]).toISOString();
  }
  const d = new Date(raw);
  return isNaN(d.getTime()) ? undefined : d.toISOString();
}

const VALID: AppointmentStatus[] = ["pending", "approved", "declined"];

// Thrown inside the DB mutation when the target slot is occupied, so the
// check-and-write stays atomic.
class SlotTakenError extends Error {}

// PATCH — approve, decline or move an appointment, and tell the customer.
export const PATCH = adminRoute<{ id: string }>(async (request, { params }) => {
  const { id } = await params;
  const read = await readJson<{ status?: string; reason?: string; appointmentAt?: string }>(request);
  if ("error" in read) return read.error;
  const body = read.body;

  const status = body.status as AppointmentStatus;
  if (!VALID.includes(status)) {
    return Response.json({ error: "Invalid status" }, { status: 422 });
  }

  // Confirmed slot the admin set (from a datetime-local value). Normalise to ISO.
  const appointmentAt = body.appointmentAt ? parseAdminDate(body.appointmentAt) : undefined;

  // Rescheduling must respect the same "one booking per slot" invariant as the
  // public picker — check overlaps atomically, ignoring the appointment being
  // moved. (Admins may place a time outside opening hours on purpose, so only
  // conflicts are enforced here, not the grid.)
  const services = await getServices();
  const byService = durationResolver(services);
  let updated: Appointment | undefined;
  let previousAppointmentAt: string | undefined;
  try {
    await updateAppointments((list) =>
      list.map((a) => {
        if (a.id !== id) return a;
        previousAppointmentAt = a.appointmentAt;
        const durationMinutes = appointmentDuration(a, byService);
        if (appointmentAt && status !== "declined") {
          const busy = busyIntervals(list, { excludeId: id, durationByService: byService });
          if (overlapsBusy(busy, Date.parse(appointmentAt), durationMinutes)) {
            throw new SlotTakenError();
          }
        }
        updated = {
          ...a,
          status,
          appointmentAt: appointmentAt ?? a.appointmentAt,
          durationMinutes,
          decisionAt: new Date().toISOString(),
          decisionReason: status === "declined" ? body.reason?.trim() || undefined : undefined,
        };
        return updated;
      }),
    );
  } catch (e) {
    if (e instanceof SlotTakenError) {
      return Response.json({ error: "slot already taken" }, { status: 409 });
    }
    throw e;
  }

  if (!updated) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  let notification = null;
  if (status === "approved" || status === "declined") {
    notification = await notifyCustomer(updated);
    updated = { ...updated, notifiedAt: await stampNotified(id) };
  }

  // A reschedule (the confirmed slot moved) gets its own office alert, distinct
  // from the approve/decline one above. Awaited: a serverless function can be
  // frozen the moment the response is sent.
  const serviceLabel = resolveServiceLabel(services, updated.service);
  const isReschedule =
    status === "approved" &&
    !!updated.appointmentAt &&
    !!previousAppointmentAt &&
    previousAppointmentAt !== updated.appointmentAt;
  if (isReschedule) {
    await notifyAdminRescheduled(updated, serviceLabel, previousAppointmentAt);
  } else if (status === "declined") {
    await notifyAdminDeclined(updated, serviceLabel);
  }

  await logAppointmentEvent(
    isReschedule ? "rescheduled" : status === "declined" ? "declined" : "approved",
    updated,
    "admin",
    {
      serviceLabel,
      previousAppointmentAt: isReschedule ? previousAppointmentAt : undefined,
      reason: updated.decisionReason,
    },
  );

  return Response.json({ appointment: updated, notification });
});

// DELETE — remove an appointment (admin only).
export const DELETE = adminRoute<{ id: string }>(async (_request, { params }) => {
  const { id } = await params;
  const removed = await cancelAppointment(id, "admin", await getServices());
  if (!removed) return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json({ ok: true });
});
