import type { NextConfig } from "next";
import path from "node:path";

const isDev = process.env.NODE_ENV !== "production";

// What the pages may load. Next.js and the accessibility script inject inline
// scripts/styles, so those two keep 'unsafe-inline' (a nonce setup would make
// every page dynamic); everything else is pinned down: scripts only from this
// site, no plugins, no <base> tricks, forms post only to this site.
// - images: any https (admin-pasted product photos, Blob, Google review avatars)
// - frames: the Google Maps embed on the contact section
// - connect: this site, plus the browser-to-Blob image upload
function contentSecurityPolicy(frameAncestors: "'self'" | "'none'"): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    `connect-src 'self' https://vercel.com https://*.vercel-storage.com${isDev ? " ws: wss:" : ""}`,
    "frame-src https://www.google.com https://maps.google.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    `frame-ancestors ${frameAncestors}`,
  ].join("; ");
}

const commonHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  // Pin the workspace root to this project — a stray lockfile in the home
  // directory otherwise makes Next infer the wrong root.
  turbopack: {
    root: path.resolve(__dirname),
  },
  // The accessibility button owns the bottom-left corner.
  devIndicators: {
    position: "bottom-right",
  },
  async headers() {
    // Later entries win for the same header, so the admin and API rules come
    // last. The site may frame itself (the admin's live preview shows "/");
    // the admin and the API may not be framed by anyone.
    return [
      {
        source: "/:path*",
        headers: [
          ...commonHeaders,
          { key: "Content-Security-Policy", value: contentSecurityPolicy("'self'") },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
        ],
      },
      {
        source: "/admin/:path*",
        headers: [
          { key: "Content-Security-Policy", value: contentSecurityPolicy("'none'") },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Cache-Control", value: "no-store" },
        ],
      },
      {
        source: "/api/:path*",
        headers: [
          { key: "Content-Security-Policy", value: contentSecurityPolicy("'none'") },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
    ];
  },
};

export default nextConfig;
