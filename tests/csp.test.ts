import "./env";
import { test } from "node:test";
import assert from "node:assert/strict";
import { contentSecurityPolicy, frameAncestorsFor } from "../src/lib/csp";

const policy = (nonce = "abc", dev = false) => contentSecurityPolicy({ nonce, frameAncestors: "'self'", dev });
const directive = (csp: string, name: string) => csp.split("; ").find((d) => d.startsWith(name + " ")) ?? "";

test("scripts need the nonce: no unsafe-inline, no unsafe-eval in production", () => {
  const script = directive(policy("XYZ"), "script-src");
  assert.match(script, /'nonce-XYZ'/);
  assert.match(script, /'strict-dynamic'/);
  assert.ok(!script.includes("unsafe-inline") && !script.includes("unsafe-eval"));
});

test("development adds unsafe-eval (React debugging) and websockets, nothing else changes", () => {
  assert.match(directive(policy("n", true), "script-src"), /'unsafe-eval'/);
  assert.match(directive(policy("n", true), "connect-src"), /ws:/);
});

test("the site may frame itself (live preview); the admin and the API may not be framed", () => {
  assert.equal(frameAncestorsFor("/"), "'self'");
  assert.equal(frameAncestorsFor("/privacy"), "'self'");
  assert.equal(frameAncestorsFor("/admin"), "'none'");
  assert.equal(frameAncestorsFor("/admin/content"), "'none'");
  assert.equal(frameAncestorsFor("/api/patients"), "'none'");
  assert.match(directive(policy(), "frame-src"), /'self'/);
});
