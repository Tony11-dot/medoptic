// What happens to an appointment, in one place: what an event records in the
// activity log, who hears of it, and which appointments still lie ahead.
import "server-only";
import { randomUUID } from "crypto";
import { logActivity, updateAppointments } from "./db";
import { notifyAdminCancelled, notifyCustomerCancelled, resolveServiceLabel, type ChangedBy } from "./notify";
import type { ActivityType, Appointment, Service } from "./types";

/** Not declined, with a confirmed time still ahead of `now`. */
export function isUpcoming(a: Appointment, now = Date.now()): boolean {
  return a.status !== "declined" && !!a.appointmentAt && Date.parse(a.appointmentAt) > now;
}

/** Record an appointment event in the admin activity log. Awaited by every
 * caller: on a serverless invocation the runtime can freeze the function the
 * moment the response is sent, and an un-awaited write may never land. */
export function logAppointmentEvent(
  type: ActivityType,
  appt: Appointment,
  by: ChangedBy,
  details: { serviceLabel: string; previousAppointmentAt?: string; reason?: string; at?: string },
): Promise<unknown> {
  return logActivity({
    id: randomUUID(),
    at: details.at ?? new Date().toISOString(),
    type,
    appointmentId: appt.id,
    firstName: appt.firstName,
    lastName: appt.lastName,
    phone: appt.phone,
    email: appt.email,
    service: appt.service,
    serviceLabel: details.serviceLabel,
    appointmentAt: appt.appointmentAt,
    previousAppointmentAt: details.previousAppointmentAt,
    by,
    reason: details.reason,
  });
}

/** Mark the customer as notified about `id` now; returns the stamp. */
export async function stampNotified(id: string): Promise<string> {
  const notifiedAt = new Date().toISOString();
  await updateAppointments((list) => list.map((a) => (a.id === id ? { ...a, notifiedAt } : a)));
  return notifiedAt;
}

/** Remove an appointment, tell the office (and the customer, when they
 * cancelled it themselves) and log it. Undefined when there was no such
 * appointment. */
export async function cancelAppointment(
  id: string,
  by: ChangedBy,
  services: Service[],
): Promise<Appointment | undefined> {
  let removed: Appointment | undefined;
  await updateAppointments((list) => {
    removed = list.find((a) => a.id === id);
    return list.filter((a) => a.id !== id);
  });
  if (!removed) return undefined;
  const serviceLabel = resolveServiceLabel(services, removed.service);
  await Promise.allSettled([
    notifyAdminCancelled(removed, serviceLabel, by),
    ...(by === "customer" ? [notifyCustomerCancelled(removed)] : []),
  ]);
  await logAppointmentEvent("cancelled", removed, by, { serviceLabel });
  return removed;
}
