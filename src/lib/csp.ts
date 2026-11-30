// The Content-Security-Policy, built in one place and applied by proxy.ts to
// every page and API response. Scripts: only this site's, plus inline ones that
// carry the per-request nonce (Next's bootstrap and the accessibility script);
// 'strict-dynamic' lets those load the chunks they need. Styles keep
// 'unsafe-inline': React's style="" attributes and framer-motion's animated
// styles cannot carry a nonce, and style injection cannot run code.
// - images: any https (admin-pasted product photos, Blob, Google review avatars)
// - frames: the Google Maps embed; this site itself (the admin's live preview
//   shows "/"), which frame-ancestors on the other side allows only for "/"
// - connect: this site, plus the browser-to-Blob image upload
// - no plugins, no <base> tricks, forms post only to this site

export function contentSecurityPolicy(options: { nonce: string; frameAncestors: "'self'" | "'none'"; dev: boolean }): string {
  const { nonce, frameAncestors, dev } = options;
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    `connect-src 'self' https://vercel.com https://*.vercel-storage.com${dev ? " ws: wss:" : ""}`,
    "frame-src 'self' https://www.google.com https://maps.google.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    `frame-ancestors ${frameAncestors}`,
  ].join("; ");
}

/** The site may frame itself (the admin's live preview shows "/"); the admin
 * and the API may not be framed by anyone. */
export function frameAncestorsFor(pathname: string): "'self'" | "'none'" {
  return pathname === "/admin" || pathname.startsWith("/admin/") || pathname.startsWith("/api/") ? "'none'" : "'self'";
}
