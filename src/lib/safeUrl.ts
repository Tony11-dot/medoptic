// Links typed by an admin (buttons, social icons, highlight reels, IBBA links) end up in
// <a href> and <iframe src> on the public site. Only http, https, mailto and tel may carry
// a scheme; "javascript:", "data:", "vbscript:", "file:" and the like are refused, both when
// they are saved (the API answers 422) and when they are drawn (the link is left out).
// A value with no scheme at all (a path like "/privacy" or an anchor like "#register")
// is not a scheme problem and is left as it was.

const ALLOWED = new Set(["http", "https", "mailto", "tel"]);

/** The scheme a browser would see: browsers drop tabs, newlines and spaces/control chars
 * from the front and from inside a scheme ("java\tscript:" is "javascript:"). */
function schemeOf(value: string): string | null {
  const flat = value.replace(/[\u0000-\u0020\u007f-\u009f\u200b-\u200f\u2028\u2029\ufeff]/g, "");
  const m = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(flat);
  return m ? m[1].toLowerCase() : null;
}

/** True when the value is empty, scheme-less, or uses an allowed scheme. */
export function isSafeLink(value: unknown): boolean {
  if (value == null || value === "") return true;
  if (typeof value !== "string") return false;
  const scheme = schemeOf(value);
  return scheme === null || ALLOWED.has(scheme);
}

/** The value for an href/src, or undefined when it must not be used. */
export function safeHref(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  return isSafeLink(value) ? value : undefined;
}

/** True when any of the values is a link with a forbidden scheme (for save-time checks). */
export const hasUnsafeLink = (...values: unknown[]): boolean => values.some((v) => !isSafeLink(v));

/** Every link an admin can type into a site content update (PATCH /api/content). */
export function contentHasUnsafeLink(body: {
  blocks?: { href?: unknown; image?: unknown }[];
  footer?: { social?: { url?: unknown }[] };
}): boolean {
  const blocks = Array.isArray(body.blocks) ? body.blocks : [];
  const social = Array.isArray(body.footer?.social) ? body.footer!.social! : [];
  return blocks.some((b) => hasUnsafeLink(b?.href, b?.image)) || social.some((s) => hasUnsafeLink(s?.url));
}

export const UNSAFE_LINK_RESPONSE = () =>
  Response.json({ error: "Links may only start with http:, https:, mailto: or tel:" }, { status: 422 });
