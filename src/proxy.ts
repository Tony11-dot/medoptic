// Runs before every page and API request: gives it a fresh nonce and the
// Content-Security-Policy that goes with it (rules in lib/csp.ts). Next reads
// the nonce from the request's CSP header and stamps it on its own inline
// scripts; the root layout reads `x-nonce` for the accessibility script.
// This is why every page is rendered per request rather than prebuilt.
import { NextResponse, type NextRequest } from "next/server";
import { contentSecurityPolicy, frameAncestorsFor } from "@/lib/csp";

export function proxy(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const csp = contentSecurityPolicy({
    nonce,
    frameAncestors: frameAncestorsFor(request.nextUrl.pathname),
    dev: process.env.NODE_ENV !== "production",
  });

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  // Everything except build assets and files with an extension (images, icon).
  matcher: ["/((?!_next/static|_next/image|.*\\..*).*)"],
};
