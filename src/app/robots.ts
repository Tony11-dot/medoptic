import type { MetadataRoute } from "next";

// The public site may be crawled; the admin area and the API may not.
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/api"] } };
}
