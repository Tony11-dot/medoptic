"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore } from "react";
import type { Locale, Localized } from "../types";
import { DEFAULT_LOCALE, LOCALES, dictionaries, type Dict } from "./dictionary";

interface I18nValue {
  locale: Locale;
  setLocale: (l: Locale) => void;
  t: Dict;
  /** Resolve a localized value to the active language (falls back to Hebrew). */
  pick: (value: Localized) => string;
  locales: Locale[];
}

const I18nContext = createContext<I18nValue | null>(null);
const STORAGE_KEY = "medoptic.locale";

function isLocale(v: string | null): v is Locale {
  return v === "he" || v === "en" || v === "ru";
}

// The saved language lives in localStorage, an outside store, so it is read
// with useSyncExternalStore: the server and the first client render use the
// default (no SSR/CSR mismatch), then the saved choice takes over.
const listeners = new Set<() => void>();
const subscribe = (onChange: () => void) => {
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
};
// The choice made in this page's lifetime, so switching still works when storage is blocked.
let chosen: Locale | null = null;
function savedLocale(): Locale {
  if (chosen) return chosen;
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return isLocale(saved) ? saved : DEFAULT_LOCALE;
  } catch {
    return DEFAULT_LOCALE; // storage blocked (private mode etc.)
  }
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const locale = useSyncExternalStore(subscribe, savedLocale, () => DEFAULT_LOCALE);

  // Keep <html lang/dir> in sync with the active language.
  useEffect(() => {
    const dir = dictionaries[locale].dir;
    document.documentElement.lang = locale;
    document.documentElement.dir = dir;
  }, [locale]);

  const setLocale = useCallback((l: Locale) => {
    chosen = l;
    try {
      localStorage.setItem(STORAGE_KEY, l);
    } catch {
      /* ignore storage failures (private mode etc.) */
    }
    listeners.forEach((notify) => notify());
  }, []);

  const value = useMemo<I18nValue>(() => {
    const t = dictionaries[locale];
    return {
      locale,
      setLocale,
      t,
      pick: (v) => v?.[locale] ?? v?.he ?? "",
      locales: LOCALES,
    };
  }, [locale, setLocale]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used within <LanguageProvider>");
  return ctx;
}
