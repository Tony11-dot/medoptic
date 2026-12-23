// Booking form bots (23 Dec 2026 audit, 12a): the hidden trap field (existing) and a server-signed minimum fill time.
import "./env";
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { freshStore } from "./helpers";
import { BOOKING_FORM_FIELD } from "../src/lib/bookingTrap";

beforeEach(async () => {
  await freshStore();
  process.env.CRON_SECRET = "a-cron-secret-of-sufficient-length";
});

let n = 0;
const post = async (body: Record<string, unknown>) => {
  const { POST } = await import("../src/app/api/appointments/route");
  return POST(
    new Request("http://localhost/api/appointments", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": `203.0.113.${++n}` },
      body: JSON.stringify({ firstName: "Dana", lastName: "Cohen", phone: "0501234567", ...body }),
    }),
  );
};

test("a booking posted straight to the API (no form token) is refused and stores nothing", async () => {
  const { getAppointments } = await import("../src/lib/db");
  const res = await post({});
  assert.equal(res.status, 400);
  assert.deepEqual(await res.json(), { error: "form_expired" });
  assert.equal((await getAppointments()).length, 0);
});

test("a forged or tampered token is refused", async () => {
  const { issueFormToken } = await import("../src/lib/formToken");
  const real = issueFormToken(Date.now() - 60_000)!;
  for (const bad of ["1700000000000.00000000000000000000000000000000", real.replace(/.$/, real.endsWith("a") ? "b" : "a"), "garbage", 12345, null]) {
    assert.equal((await post({ [BOOKING_FORM_FIELD]: bad })).status, 400, String(bad));
  }
});

test("a form submitted faster than a person can fill it looks accepted and stores nothing", async () => {
  const { issueFormToken } = await import("../src/lib/formToken");
  const { getAppointments } = await import("../src/lib/db");
  const res = await post({ [BOOKING_FORM_FIELD]: issueFormToken(Date.now() - 500) });
  assert.equal(res.status, 201);
  assert.ok(((await res.json()) as { appointment?: { id?: string } }).appointment?.id);
  assert.equal((await getAppointments()).length, 0);
});

test("a form open for a normal time passes the check and goes on to the usual validation", async () => {
  const { issueFormToken } = await import("../src/lib/formToken");
  // Valid token, but no service/slot: refused by the normal validation (422), proving the timing gate let it through.
  const res = await post({ [BOOKING_FORM_FIELD]: issueFormToken(Date.now() - 45_000) });
  assert.equal(res.status, 422);
});

test("a token older than 48 hours must be renewed", async () => {
  const { issueFormToken } = await import("../src/lib/formToken");
  assert.equal((await post({ [BOOKING_FORM_FIELD]: issueFormToken(Date.now() - 49 * 3600 * 1000) })).status, 400);
});

test("without a CRON_SECRET there is nothing to sign with: the check is off and bookings are validated as before", async () => {
  delete process.env.CRON_SECRET;
  assert.equal((await post({})).status, 422);
});
