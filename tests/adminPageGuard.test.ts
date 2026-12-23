// 23 Dec 2026 audit, 1a: the server itself refuses to render an admin page without a session.
import "./env";
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { freshStore } from "./helpers";
import { createSession, OWNER } from "../src/lib/session";
import { SESSION_COOKIE } from "../src/lib/authCookie";

const jar = (globalThis as unknown as { __cookieJar: Map<string, string> }).__cookieJar;

beforeEach(async () => {
  await freshStore();
  jar.clear();
});

async function render(children: unknown) {
  const { default: Layout } = await import("../src/app/admin/(panel)/layout");
  return Layout({ children: children as never });
}

test("no session: the admin page redirects to the sign-in page", async () => {
  await assert.rejects(render("secret page"), (e: unknown) => /NEXT_REDIRECT/.test(String((e as { message?: string }).message)) && /\/admin\/login/.test(String((e as { digest?: string }).digest)));
});

test("a made-up session cookie does not pass", async () => {
  jar.set(SESSION_COOKIE, "0".repeat(64));
  await assert.rejects(render("secret page"), /NEXT_REDIRECT/);
});

test("a real admin session renders the page", async () => {
  jar.set(SESSION_COOKIE, await createSession(OWNER));
  assert.equal(await render("secret page"), "secret page");
});

test("the sign-in page is outside the guarded folder (no redirect loop), every other admin page is inside it", () => {
  const admin = resolve(__dirname, "../src/app/admin");
  assert.ok(existsSync(resolve(admin, "login/page.tsx")));
  assert.ok(!existsSync(resolve(admin, "(panel)/login")));
  for (const page of ["page.tsx", "queue/page.tsx", "users/page.tsx", "tests/page.tsx", "tests/[id]/print/page.tsx", "settings/page.tsx"]) {
    assert.ok(existsSync(resolve(admin, "(panel)", page)), page);
    assert.ok(!existsSync(resolve(admin, page)), `${page} must not sit outside the guard`);
  }
});
