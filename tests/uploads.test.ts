// 23 Dec 2026 audit, 12b: uploads are judged by their bytes, and only this project's own Blob store is touched.
import "./env";
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import path from "node:path";
import { freshStore } from "./helpers";
import { createSession, OWNER } from "../src/lib/session";
import { SESSION_COOKIE } from "../src/lib/authCookie";
import { SNIFF_BYTES, sniffImageType } from "../src/lib/images";

const jar = (globalThis as unknown as { __cookieJar: Map<string, string> }).__cookieJar;
const bytes = (...parts: (number[] | string | Buffer)[]) => Buffer.concat(parts.map((p) => (typeof p === "string" ? Buffer.from(p, "latin1") : Buffer.from(p))));
const PAD = Buffer.alloc(24, 7);
const GOOD: Record<string, Buffer> = {
  "image/jpeg": bytes([0xff, 0xd8, 0xff, 0xe0], PAD),
  "image/png": bytes([0x89], "PNG\r\n", [0x1a, 0x0a], PAD),
  "image/gif": bytes("GIF89a", PAD),
  "image/webp": bytes("RIFF", [1, 2, 3, 4], "WEBP", PAD),
};
const HOSTILE: Record<string, Buffer> = {
  html: Buffer.from("<!doctype html><script>alert(1)</script>"),
  svg: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>'),
  js: Buffer.from("fetch('/api/x')"),
  pdf: Buffer.from("%PDF-1.7\n"),
  zip: Buffer.from([0x50, 0x4b, 3, 4, 0, 0, 0, 0]),
  empty: Buffer.alloc(0),
};
const URL_OK = "https://abc123.public.blob.vercel-storage.com/uploads/photo-xyz.png";
const realFetch = globalThis.fetch;
const deleted: string[] = [];

beforeEach(async () => {
  const { useBlobDeleterForTests } = await import("../src/lib/blobVerify");
  useBlobDeleterForTests(async (url) => void deleted.push(url)); // nothing here ever reaches the network
  await freshStore();
  jar.clear();
  deleted.length = 0;
  process.env.BLOB_READ_WRITE_TOKEN = "vercel_blob_rw_abc123_secretpart"; // this project's store is "abc123"
});
afterEach(() => {
  globalThis.fetch = realFetch;
  delete process.env.BLOB_READ_WRITE_TOKEN;
});

const stubBlob = (body: Buffer, status = 200) => {
  const calls: string[] = [];
  globalThis.fetch = (async (input: unknown) => {
    calls.push(String(input));
    return new Response(status === 200 ? new Uint8Array(body) : null, { status });
  }) as typeof fetch;
  return calls;
};
const verify = async (body: unknown) => {
  const { POST } = await import("../src/app/api/upload/verify/route");
  return POST(new Request("http://localhost/api/upload/verify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }), { params: Promise.resolve({}) });
};
const signIn = async () => void jar.set(SESSION_COOKIE, await createSession(OWNER));

test("sniffImageType recognises each allowed picture by its first bytes and refuses everything else", () => {
  for (const [type, head] of Object.entries(GOOD)) assert.equal(sniffImageType(head.subarray(0, SNIFF_BYTES)), type);
  for (const [name, head] of Object.entries(HOSTILE)) assert.equal(sniffImageType(head), null, name);
});

test("verify is admin only", async () => {
  const calls = stubBlob(GOOD["image/png"]);
  assert.equal((await verify({ url: URL_OK })).status, 401);
  assert.equal(calls.length, 0);
});

test("verify lets a real picture through", async () => {
  await signIn();
  stubBlob(GOOD["image/png"]);
  const res = await verify({ url: URL_OK });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true, type: "image/png" });
});

test("verify refuses a file that only claims to be a picture (HTML, SVG, script, ...)", async () => {
  await signIn();
  for (const [name, body] of Object.entries(HOSTILE)) {
    stubBlob(body);
    assert.equal((await verify({ url: URL_OK })).status, 422, name);
  }
  assert.equal(deleted.length, Object.keys(HOSTILE).length); // every refused file was taken down
});

test("verify only ever fetches this project's own public Blob store", async () => {
  await signIn();
  const calls = stubBlob(GOOD["image/png"]);
  for (const url of [
    "http://abc123.public.blob.vercel-storage.com/x.png",
    "https://evil.example/x.png",
    "https://abc123.public.blob.vercel-storage.com.evil.example/x.png",
    "https://169.254.169.254/latest/meta-data",
    "https://abc.private.blob.vercel-storage.com/x.png",
    "https://other999.public.blob.vercel-storage.com/x.png",
    "file:///etc/passwd",
    "not a url",
    "",
  ]) {
    assert.equal((await verify({ url })).status, 400, url);
  }
  assert.equal((await verify({})).status, 400);
  assert.equal(calls.length, 0);
});

test("with no Blob store configured, every URL is refused", async () => {
  await signIn();
  delete process.env.BLOB_READ_WRITE_TOKEN;
  const calls = stubBlob(GOOD["image/png"]);
  assert.equal((await verify({ url: URL_OK })).status, 400);
  assert.equal(calls.length, 0);
});

test("a stored file is checked by the server itself when the upload completes (no browser call needed)", async () => {
  const { checkUploadedBlob } = await import("../src/lib/blobVerify");
  stubBlob(HOSTILE.html);
  assert.deepEqual(await checkUploadedBlob(URL_OK), { ok: false, reason: "unsupported_content" });
  assert.deepEqual(deleted, [URL_OK]);
  stubBlob(GOOD["image/jpeg"]);
  assert.deepEqual(await checkUploadedBlob(URL_OK), { ok: true, type: "image/jpeg" });
});

test("the token route wires the completion check and allows no SVG or HTML", async () => {
  const src = await fs.readFile(path.resolve(__dirname, "../src/app/api/upload/route.ts"), "utf8");
  assert.match(src, /onUploadCompleted:[\s\S]*checkUploadedBlob/);
  const { IMAGE_TYPES } = await import("../src/lib/images");
  assert.ok(!IMAGE_TYPES.includes("image/svg+xml") && !IMAGE_TYPES.includes("text/html"));
});

test("upload-local judges the bytes, not the declared type, and names the file itself", async () => {
  const { POST } = await import("../src/app/api/upload-local/route");
  await signIn();
  const send = (body: Buffer, name: string, type: string) => {
    const form = new FormData();
    form.append("file", new File([new Uint8Array(body)], name, { type }));
    return POST(new Request("http://localhost/api/upload-local", { method: "POST", body: form }), { params: Promise.resolve({}) });
  };
  for (const [name, body] of Object.entries(HOSTILE)) assert.equal((await send(body, "photo.png", "image/png")).status, 415, name);
  jar.clear();
  assert.equal((await send(GOOD["image/png"], "photo.png", "image/png")).status, 401);
  await signIn();
  const ok = await send(GOOD["image/png"], "../../evil.html", "text/html"); // a real PNG with a lying name and type
  assert.equal(ok.status, 201);
  const { url } = (await ok.json()) as { url: string };
  assert.match(url, /^\/uploads\/[0-9a-f-]{36}\.png$/);
  await fs.rm(path.join(process.cwd(), "public", url), { force: true });
});
