// 23 Dec 2026 audit, 11a: admin-typed links may only use http, https, mailto, tel.
import "./env";
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { freshStore } from "./helpers";
import { isSafeLink, safeHref } from "../src/lib/safeUrl";
import { createSession, OWNER } from "../src/lib/session";
import { SESSION_COOKIE } from "../src/lib/authCookie";

const jar = (globalThis as unknown as { __cookieJar: Map<string, string> }).__cookieJar;
const BAD = ["javascript:alert(1)", " JaVaScRiPt:alert(1)", "java\tscript:alert(1)", "java\nscript:alert(1)", "data:text/html,<script>1</script>", "vbscript:x", "file:///etc/passwd", "\u0001javascript:alert(1)"];
const GOOD = ["https://www.example.com/", "http://example.com/x", "mailto:clinic@example.com", "tel:+972501234567", "/privacy", "#book", "", "https://instagram.com/medoptic24"];

beforeEach(async () => {
  await freshStore();
  jar.clear();
  jar.set(SESSION_COOKIE, await createSession(OWNER));
});

test("every script-carrying scheme is refused, however it is spelled; normal links are kept", () => {
  for (const v of BAD) {
    assert.equal(isSafeLink(v), false, JSON.stringify(v));
    assert.equal(safeHref(v), undefined, JSON.stringify(v));
  }
  for (const v of GOOD) assert.equal(isSafeLink(v), true, v);
  assert.equal(safeHref("https://www.example.com/"), "https://www.example.com/");
});

const patch = async (body: unknown) => {
  const { PATCH } = await import("../src/app/api/content/route");
  return PATCH(new Request("http://localhost/api/content", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }), { params: Promise.resolve({}) });
};

test("saving a button/image link or a footer social link with a forbidden scheme answers 422 and saves nothing", async () => {
  const { getContent } = await import("../src/lib/db");
  const before = JSON.stringify(await getContent());
  assert.equal((await patch({ blocks: [{ id: "b", type: "button", href: "javascript:alert(1)", align: "start", width: "full" }] })).status, 422);
  assert.equal((await patch({ blocks: [{ id: "b", type: "image", image: "data:text/html,x", align: "start", width: "full" }] })).status, 422);
  assert.equal((await patch({ footer: { social: [{ label: "Instagram", url: "javascript:alert(1)" }] } })).status, 422);
  assert.equal(JSON.stringify(await getContent()), before);
});

test("normal links still save", async () => {
  assert.equal((await patch({ blocks: [{ id: "b", type: "button", href: "#book", align: "start", width: "full" }] })).status, 200);
  assert.equal((await patch({ footer: { social: [{ label: "Instagram", url: "https://instagram.com/medoptic24" }] } })).status, 200);
});
