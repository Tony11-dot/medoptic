// 23 Dec 2026 audit, 8a: exactly one plain address reaches the mail library.
import "./env";
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import nodemailer from "nodemailer";
import { freshStore } from "./helpers";
import { isValidEmail, validateAppointment } from "../src/lib/validation";
import { setMailTransportForTests } from "../src/lib/mail";
import { notifyCustomer } from "../src/lib/notify";
import type { Appointment } from "../src/lib/types";

const BAD = [
  '"x"<a@b.co>', "a@b.co,c@d.co", "a@b.co;c@d.co", "a@b.co\nBcc: evil@example.com", "a@b.co\r\nBcc: evil@example.com",
  "Name <a@b.co>", "<a@b.co>", "a b@c.co", "a@b", "@b.co", "a@@b.co", '"a b"@c.co', "a@b.co>", "a@b.co ,c@d.co", "a(b)@c.co", "a@b.co\n\nBcc: x@y.co",
];
const GOOD = ["dana@example.com", "dana.levi+clinic@mail.example.co.il", "o'brien@example.org", "dana@xn--example.com", "דנה@דוגמה.קום"];

test("addresses that are not exactly one plain address are refused", () => {
  for (const v of BAD) assert.equal(isValidEmail(v), false, JSON.stringify(v));
  assert.equal(isValidEmail("a".repeat(250) + "@b.co"), false);
});

test("ordinary addresses are still accepted", () => {
  for (const v of GOOD) assert.equal(isValidEmail(v), true, v);
});

test("a booking with a crafted email answers 'invalid email' and nothing is built from it", () => {
  for (const email of ['"x"<a@b.co>', "a@b.co,c@d.co", "a@b.co;c@d.co"]) {
    const r = validateAppointment({ firstName: "D", lastName: "L", phone: "0501234567", service: "s1", appointmentAt: "2030-01-01T09:00:00Z", email }, ["s1"]);
    assert.deepEqual(r, { ok: false, error: "invalid email" }, email);
  }
});

afterEach(() => {
  setMailTransportForTests(null);
  delete process.env.GMAIL_USER;
  delete process.env.GMAIL_APP_PASSWORD;
});

test("an already stored booking with a crafted address gets no email (the mail library is never called with it)", async (t) => {
  await freshStore();
  t.mock.method(console, "log", () => {});
  t.mock.method(console, "error", () => {});
  process.env.GMAIL_USER = "office@example.com";
  process.env.GMAIL_APP_PASSWORD = "not-a-real-password";
  const sent: Record<string, unknown>[] = [];
  const transport = nodemailer.createTransport({ jsonTransport: true });
  const realSend = transport.sendMail.bind(transport);
  transport.sendMail = (async (mail: Parameters<typeof realSend>[0]) => (sent.push(mail as Record<string, unknown>), realSend(mail))) as typeof transport.sendMail;
  setMailTransportForTests(transport);
  const appt: Appointment = {
    id: "a1", createdAt: "2026-11-01T08:00:00.000Z", firstName: "D", lastName: "L", phone: "0501234567",
    email: '"x"<a@b.co>, evil@example.com', service: "eye-test", status: "approved", reminderChannels: ["email"], appointmentAt: "2026-12-10T09:00:00.000Z",
  };
  await notifyCustomer(appt);
  assert.equal(sent.filter((m) => String(m.to).includes("evil")).length, 0);
  assert.equal(sent.length, 0);
  // a clean address still gets its mail
  await notifyCustomer({ ...appt, email: "dana@example.com" });
  assert.equal(sent.filter((m) => m.to === "dana@example.com").length, 1);
});
