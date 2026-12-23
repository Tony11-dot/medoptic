import { cn } from "@/lib/cn";

// The official MEDOPTIC logo (full lockup: mark + wordmark + tagline) lives in
// /public/uploads. Rendered as a plain <img> so it works without next/image
// config. `className` controls the height (default h-10).
// A 420 px WebP copy (14 KB) of /public/logo-web.png (74 KB, 700 x 466, still used by the emails). The
// width/height are the file's own, so the box is reserved before it loads (CSS keeps w-auto).
const LOGO_SRC = "/logo-web-420.webp";

export function Logo({ className }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={LOGO_SRC}
      alt="MEDOPTIC"
      width={420}
      height={280}
      decoding="async"
      className={cn("h-24 w-auto select-none", className)}
    />
  );
}
