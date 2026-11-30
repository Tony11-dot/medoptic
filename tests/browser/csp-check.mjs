// Loads real pages in headless Chrome and fails on any Content-Security-Policy
// violation. Needs a running production build; not part of `npm test`.
//   npm run build
//   ADMIN_PASSWORD=<throwaway> npx next start -p 3123 &
//   CSP_CHECK_PASSWORD=<same throwaway> npm run test:csp
// Uses a locally installed Chrome; set CHROME_PATH if it is not at the default.
import { chromium } from "playwright-core";

const base = process.env.CSP_CHECK_URL ?? "http://localhost:3123";
const password = process.env.CSP_CHECK_PASSWORD;
if (!password) throw new Error("set CSP_CHECK_PASSWORD to the throwaway ADMIN_PASSWORD of the local server");
const executablePath = process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const browser = await chromium.launch({ executablePath, headless: true });
const context = await browser.newContext();
const problems = [];

async function visit(label, path, afterLoad) {
  const page = await context.newPage();
  const found = [];
  // Violations in the page and in frames inside it (the live preview).
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (e) => {
      console.log(`CSPVIOLATION ${e.violatedDirective} ${e.blockedURI} ${e.sourceFile || ""}`);
    });
  });
  page.on("console", (m) => {
    const t = m.text();
    if (t.startsWith("CSPVIOLATION") || /content security policy|Refused to/i.test(t)) found.push(t);
  });
  page.on("pageerror", (e) => found.push(`pageerror: ${e.message}`));
  const response = await page.goto(base + path, { waitUntil: "networkidle" });
  const csp = response.headers()["content-security-policy"] ?? "";
  if (!/'nonce-[^']+'/.test(csp)) found.push("no nonce in the CSP header");
  if (/script-src[^;]*unsafe-inline/.test(csp)) found.push("script-src still allows unsafe-inline");
  if (afterLoad) await afterLoad(page, found);
  await page.waitForTimeout(500);
  console.log(`${found.length ? "FAIL" : "ok  "} ${label} (${path}): ${found.length} problem(s)`);
  for (const f of found) console.log("     " + f);
  problems.push(...found);
  await page.close();
}

await visit("home", "/");
await visit("privacy", "/privacy");
await visit("admin login", "/admin/login");
await visit("accessibility widget works", "/", async (page, found) => {
  await page.getByRole("button", { name: /נגישות|accessibility|доступност/i }).first().click({ timeout: 5000 }).catch(() => found.push("accessibility button not found"));
});

// Sign in (the cookie lands in the shared context), then the live preview.
const login = await context.request.post(`${base}/api/auth/login`, { data: { email: "", password } });
if (!login.ok()) throw new Error(`test login failed: ${login.status()}`);
await visit("admin content + live preview", "/admin/content", async (page, found) => {
  const frame = page.locator('iframe[title="Live preview"]');
  await frame.waitFor({ timeout: 10000 }).catch(() => found.push("live preview iframe not found"));
  await page.waitForTimeout(2000);
  const inner = page.frames().find((f) => f !== page.mainFrame() && new URL(f.url()).pathname === "/");
  if (!inner) found.push("live preview did not load the site");
  else if (!(await inner.locator("body").innerText()).trim()) found.push("live preview is empty");
});
await visit("admin users", "/admin/users");

await browser.close();
if (problems.length) process.exit(1);
console.log("no CSP violations");
