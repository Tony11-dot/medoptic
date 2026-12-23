// Perf audit items 1, 3, 5: the hero picture is fetched first, the logo is a small copy with its own size, photos shrink in the browser.
import "./env";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fitWithin, MAX_SIDE } from "../src/lib/downscaleImage";

const src = (p: string) => readFileSync(path.resolve(__dirname, "..", p), "utf8");

test("downscale: the long side becomes at most 2400, the ratio stays, small images are never enlarged", () => {
  assert.deepEqual(fitWithin(4000, 3000), { width: 2400, height: 1800 });
  assert.deepEqual(fitWithin(3000, 4000), { width: 1800, height: 2400 });
  assert.deepEqual(fitWithin(800, 600), { width: 800, height: 600 });
  assert.deepEqual(fitWithin(MAX_SIDE, 10), { width: MAX_SIDE, height: 10 });
});

test("only the hero opts into priority; everything else stays lazy by default", () => {
  const block = src("src/components/ui/ImageBlock.tsx");
  assert.match(block, /priority = false/);
  assert.match(block, /loading=\{priority \? "eager" : "lazy"\}/);
  assert.match(block, /fetchPriority=\{priority \? "high" : undefined\}/);
  const bg = src("src/components/site/SectionBg.tsx");
  assert.match(bg, /priority = false/);
  const withPriority = ["src/components/site/Hero.tsx"];
  for (const f of withPriority) assert.match(src(f), /priority/);
  // no other component passes priority
  for (const f of ["Gallery", "Services", "Optometrists", "Products", "Essays", "Reviews", "Blocks", "Footer"]) {
    assert.doesNotMatch(src(`src/components/site/${f}.tsx`), /\bpriority\b/, f);
  }
});

test("the logo is a small WebP copy with its own width and height; the PNG stays for the emails", () => {
  assert.ok(statSync(path.resolve(__dirname, "../public/logo-web-420.webp")).size < 30 * 1024);
  const logo = src("src/components/ui/Logo.tsx");
  assert.match(logo, /logo-web-420\.webp/);
  assert.match(logo, /width=\{420\}/);
  assert.match(logo, /height=\{280\}/);
  assert.match(src("src/lib/notify.ts"), /logo-web\.png/);
});

test("no next/image (no paid optimization), and every upload goes through the browser downscale", () => {
  for (const f of ["src/components/ui/ImageBlock.tsx", "src/components/ui/Logo.tsx", "src/components/site/Hero.tsx"]) assert.doesNotMatch(src(f), /from "next\/image"/, f);
  assert.doesNotMatch(src("next.config.ts"), /images\s*:/);
  assert.match(src("src/components/admin/ImageUpload.tsx"), /downscaleImage\(chosen\)/);
});
