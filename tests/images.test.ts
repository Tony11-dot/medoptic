import "./env";
import { test } from "node:test";
import assert from "node:assert/strict";
import { IMAGE_EXTENSIONS, IMAGE_TYPES } from "../src/lib/images";

test("SVG is not an accepted upload type (it can carry scripts)", () => {
  assert.ok(!IMAGE_TYPES.includes("image/svg+xml"));
  assert.equal(IMAGE_EXTENSIONS["image/svg+xml"], undefined);
  assert.ok(IMAGE_TYPES.includes("image/png"));
});
