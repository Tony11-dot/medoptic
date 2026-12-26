"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Logo } from "@/components/ui/Logo";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import { LanguageSwitcher } from "@/components/site/LanguageSwitcher";
import { cn } from "@/lib/cn";
import { PhotoSync } from "@/components/admin/photos/PhotoSync";

const NAV = [
  { href: "/admin", key: "overview", icon: "▦" },
  { href: "/admin/queue", key: "appointments", icon: "🗓" },
  { href: "/admin/schedule", key: "schedule", icon: "🕑" },
  { href: "/admin/vacation", key: "vacation", icon: "🏖" },
  { href: "/admin/activity", key: "activity", icon: "📜" },
  { href: "/admin/access-log", key: "accessLog", icon: "🔒" },
  { href: "/admin/users", key: "users", icon: "👥", ownerOnly: true },
  { href: "/admin/tests", key: "tests", icon: "👁" },
  { href: "/admin/content", key: "content", icon: "✎" },
  { href: "/admin/sections", key: "sections", icon: "≣" },
  { href: "/admin/settings", key: "settings", icon: "⚙" },
] as const;

const EXPIRED = {
  en: "Your session ended. Your edits on this page are kept: sign in again in a new tab, then save.",
  he: "ההתחברות פגה. השינויים בעמוד נשמרו כאן: התחברו שוב בלשונית חדשה ואז שמרו.",
  ru: "Сеанс завершён. Ваши правки на этой странице сохранены: войдите снова в новой вкладке и сохраните.",
} as const;
const SIGN_IN = { en: "Sign in", he: "התחברות", ru: "Войти" } as const;

type AuthState = "loading" | "authed" | "denied";

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { t, locale } = useI18n();
  const [expired, setExpired] = useState(false);
  const [auth, setAuth] = useState<AuthState>("loading");
  const [admin, setAdmin] = useState<{ name: string; isOwner: boolean } | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/session")
      .then((r) => r.json())
      .then((d) => {
        if (!active) return;
        if (d.authed) {
          setAdmin(d.admin);
          setAuth("authed");
        } else {
          setAuth("denied");
          router.replace("/admin/login");
        }
      })
      .catch(() => active && setAuth("denied"));
    return () => {
      active = false;
    };
  }, [router]);

  // When any admin call answers 401 (the 8-hour session ended), keep the screen and
  // its unsaved edits and say so, instead of leaving a generic "could not save".
  useEffect(() => {
    const original = window.fetch;
    window.fetch = async (...args) => {
      const res = await original(...args);
      if (res.status === 401) {
        const url = String(args[0] instanceof Request ? args[0].url : args[0]);
        if (url.includes("/api/") && !url.includes("/api/auth/")) setExpired(true);
      }
      return res;
    };
    return () => {
      window.fetch = original;
    };
  }, []);

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/admin/login");
  }

  if (auth !== "authed") {
    return (
      <div className="grid min-h-screen place-items-center">
        <div className="flex items-center gap-3 text-muted">
          <span className="size-5 animate-spin rounded-full border-2 border-line border-t-brand" />
          {t.admin.loading}
        </div>
      </div>
    );
  }

  // Managing users is the owner's alone; everyone else doesn't see the entry.
  const nav = NAV.filter((item) => !("ownerOnly" in item) || admin?.isOwner);

  const isActive = (href: string) =>
    href === "/admin" ? pathname === "/admin" : pathname.startsWith(href);

  return (
    <div className="flex min-h-screen">
      {/* Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-line bg-white px-4 py-6 md:flex">
        <Link href="/admin" className="px-2">
          <Logo />
        </Link>
        <nav className="mt-8 flex flex-1 flex-col gap-1">
          {nav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition",
                isActive(item.href) ? "bg-brand text-white shadow-sm" : "text-ink/70 hover:bg-surface",
              )}
            >
              <span aria-hidden className="text-base">{item.icon}</span>
              {t.admin.nav[item.key]}
            </Link>
          ))}
        </nav>
        <div className="mt-auto space-y-1">
          {admin && (
            <p className="truncate px-3 pb-1 text-xs text-muted">
              {t.admin.signedInAs} {admin.name}
            </p>
          )}
          <div className="px-1 pb-2">
            <LanguageSwitcher />
          </div>
          <Link href="/" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-ink/70 transition hover:bg-surface">
            <span aria-hidden>↗</span> {t.admin.viewSite}
          </Link>
          <button
            type="button"
            onClick={logout}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-rose-600 transition hover:bg-rose-50"
          >
            <span aria-hidden>⎋</span> {t.admin.signOut}
          </button>
        </div>
      </aside>

      {/* Mobile top bar */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-line bg-white/90 px-4 py-3 backdrop-blur md:hidden">
          <Logo />
          <div className="flex items-center gap-2">
            <LanguageSwitcher />
            <button type="button" onClick={logout} className="text-sm font-semibold text-rose-600">
              {t.admin.signOut}
            </button>
          </div>
        </header>
        <nav className="flex gap-1 overflow-x-auto border-b border-line bg-white px-3 py-2 md:hidden">
          {nav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-semibold transition",
                isActive(item.href) ? "bg-brand text-white" : "text-ink/70",
              )}
            >
              {t.admin.nav[item.key]}
            </Link>
          ))}
        </nav>

        {expired && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2 bg-amber-100 px-4 py-3 text-sm font-semibold text-amber-900">
            <span>{EXPIRED[locale as keyof typeof EXPIRED] ?? EXPIRED.en}</span>
            <a href="/admin/login" target="_blank" rel="noopener" onClick={() => setExpired(false)} className="underline">
              {SIGN_IN[locale as keyof typeof SIGN_IN] ?? SIGN_IN.en}
            </a>
          </div>
        )}
        <PhotoSync />
        <main className="flex-1 p-5 md:p-8">{children}</main>
      </div>
    </div>
  );
}
