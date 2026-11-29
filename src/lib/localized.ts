// The site's three languages, and text held in all of them.
import type { Locale, Localized } from "./types";

export const LOCALES: readonly Locale[] = ["he", "en", "ru"];

export const emptyLocalized = (): Localized => ({ he: "", en: "", ru: "" });

/** Text in every language from a request body, trimmed. Languages it leaves out
 * keep `fallback`'s text; with no value at all, `fallback` itself. */
export function parseLocalized(v: unknown, fallback: Localized = emptyLocalized()): Localized {
  if (v == null) return fallback;
  const o = v as Record<string, unknown>;
  const out = emptyLocalized();
  for (const locale of LOCALES) out[locale] = String(o[locale] ?? fallback[locale]).trim();
  return out;
}

export const isBlank = (v: Localized) => LOCALES.every((locale) => !v[locale]);
