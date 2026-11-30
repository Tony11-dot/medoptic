import "./env";
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import nodemailer from "nodemailer";
import { freshStore } from "./helpers";
import { setMailTransportForTests } from "../src/lib/mail";
import { notifyCustomer } from "../src/lib/notify";
import type { Appointment } from "../src/lib/types";

// The JSON transport builds the whole MIME message exactly as the SMTP one
// would, then hands it back instead of sending: no network.
const appt: Appointment = {
  id: "a1",
  createdAt: "2026-11-01T08:00:00.000Z",
  firstName: "Dana",
  lastName: "<b>Levi</b>",
  phone: "0501234567",
  email: "dana@example.com",
  service: "eye-test",
  status: "approved",
  reminderChannels: ["email"],
  appointmentAt: "2026-12-10T09:00:00.000Z",
};

afterEach(() => {
  setMailTransportForTests(null);
  delete process.env.GMAIL_USER;
  delete process.env.GMAIL_APP_PASSWORD;
});

test("the approval email has the right sender, recipient, subject, text and html, and no attachments", async (t) => {
  await freshStore();
  t.mock.method(console, "log", () => {});
  process.env.GMAIL_USER = "office@example.com";
  process.env.GMAIL_APP_PASSWORD = "not-a-real-password";
  const sent: Record<string, unknown>[] = [];
  const transport = nodemailer.createTransport({ jsonTransport: true });
  const realSend = transport.sendMail.bind(transport);
  transport.sendMail = (async (mail: Parameters<typeof realSend>[0]) => {
    const info = await realSend(mail);
    sent.push(JSON.parse(String(info.message)));
    return info;
  }) as typeof transport.sendMail;
  setMailTransportForTests(transport);

  await notifyCustomer(appt);

  assert.equal(sent.length, 1);
  const m = sent[0] as {
    from: { address: string; name: string };
    to: { address: string }[];
    subject: string;
    text: string;
    html: string;
    attachments?: unknown[];
  };
  assert.deepEqual(m.from, { address: "office@example.com", name: "MEDOPTIC" });
  assert.deepEqual(m.to, [{ address: "dana@example.com", name: "" }]);
  assert.match(m.subject, /MEDOPTIC/);
  assert.match(m.text, /Dana/);
  assert.match(m.html, /<html/i);
  assert.match(m.html, /Dana &lt;b&gt;Levi&lt;\/b&gt;/); // names are escaped
  assert.ok(!m.html.includes("<b>Levi</b>"));
  assert.ok(!m.attachments || m.attachments.length === 0);
});

test("unconfigured sends log a redacted line, never the contents or the contact details", async (t) => {
  await freshStore();
  const log = t.mock.method(console, "log", () => {});
  appt.reminderChannels = ["sms", "email"];
  await notifyCustomer(appt);
  const lines = log.mock.calls.map((c) => String(c.arguments[0]));
  assert.equal(lines.length, 2);
  for (const l of lines) {
    assert.match(l, /unconfigured\)\] not sent \(\d+ characters\)/);
    assert.ok(!/Dana|0501234567|dana@example\.com/.test(l));
  }
});
