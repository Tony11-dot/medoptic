import "./env";
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { advance, freshStore } from "./helpers";
import { clientIp, rateLimit } from "../src/lib/rateLimit";

beforeEach(async () => {
  await freshStore();
});

test("lets `limit` hits through per window, then refuses until the window ends", async () => {
  const seen = [];
  for (let i = 0; i < 7; i++) seen.push(await rateLimit("book:1.2.3.4", 5, 600));
  assert.deepEqual(seen, [true, true, true, true, true, false, false]);
  advance(601);
  assert.equal(await rateLimit("book:1.2.3.4", 5, 600), true);
});

test("each caller has their own count", async () => {
  for (let i = 0; i < 5; i++) await rateLimit("book:a", 5, 600);
  assert.equal(await rateLimit("book:a", 5, 600), false);
  assert.equal(await rateLimit("book:b", 5, 600), true);
});

test("the caller is the first address in x-forwarded-for", () => {
  const r = (h: string) => new Request("http://x", { headers: { "x-forwarded-for": h } });
  assert.equal(clientIp(r("1.1.1.1, 2.2.2.2")), "1.1.1.1");
  assert.equal(clientIp(new Request("http://x")), "unknown");
});

test("the daily SMS ceiling lets exactly the limit through", async () => {
  process.env.SMS_DAILY_LIMIT = "3";
  const { maySendSms } = await import("../src/lib/smsCeiling");
  const results = [];
  for (let i = 0; i < 5; i++) results.push(await maySendSms());
  assert.deepEqual(results, [true, true, true, false, false]);
  delete process.env.SMS_DAILY_LIMIT;
});
