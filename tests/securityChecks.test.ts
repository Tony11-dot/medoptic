// 17-check audit (6 Dec 2026): weak passwords, the customer email ceiling and the booking form's bot trap.
import "./env";
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { freshStore } from "./helpers";
import { passwordProblem } from "../src/lib/passwordRules";
import { BOOKING_TRAP_FIELD } from "../src/lib/bookingTrap";

beforeEach(async () => {
  await freshStore();
});

test("weak and common passwords are refused, a long random one is fine", () => {
  assert.equal(passwordProblem("short"), "too_short");
  for (const weak of ["1234567890", "aaaaaaaaaa", "qwertyuiop", "Medoptic2024!", "medoptic123", "Password123", "0501234567", "abcdefghijk", "9876543210"]) {
    assert.equal(passwordProblem(weak), "too_common", weak);
  }
  for (const fine of ["correct-horse-battery", "T7#kq92!vLm4Zp", "my glasses are blue 42"]) {
    assert.equal(passwordProblem(fine), null, fine);
  }
});

test("the daily customer email ceiling lets exactly the limit through", async () => {
  process.env.EMAIL_DAILY_LIMIT = "2";
  const { maySendCustomerEmail } = await import("../src/lib/emailCeiling");
  const results = [];
  for (let i = 0; i < 4; i++) results.push(await maySendCustomerEmail());
  assert.deepEqual(results, [true, true, false, false]);
  delete process.env.EMAIL_DAILY_LIMIT;
});

test("a booking with the trap field filled looks accepted but stores nothing", async () => {
  const { POST } = await import("../src/app/api/appointments/route");
  const { getAppointments } = await import("../src/lib/db");
  const res = await POST(
    new Request("http://localhost/api/appointments", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "198.51.100.9" },
      body: JSON.stringify({ firstName: "Bot", lastName: "Bot", phone: "0501234567", [BOOKING_TRAP_FIELD]: "http://spam.example" }),
    }),
  );
  assert.equal(res.status, 201);
  const body = (await res.json()) as { appointment?: { id?: string } };
  assert.ok(body.appointment?.id);
  assert.equal((await getAppointments()).length, 0);
});
