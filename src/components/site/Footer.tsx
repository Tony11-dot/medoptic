"use client";

import Link from "next/link";
import { safeHref } from "@/lib/safeUrl";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import type { ExtraHours, OpeningRule, SiteContent } from "@/lib/types";
import { Logo } from "@/components/ui/Logo";
import { styleToCss } from "@/lib/textStyle";
import { formatOpeningRows, noteText } from "@/lib/schedule";
import { wazeUrl } from "@/lib/location";
import { SocialIcon, socialHref } from "./SocialIcon";
import { ExtraHoursList } from "./ExtraHoursList";

export function Footer({
  footer,
  styles,
  openingRules,
  extraHours,
}: {
  footer: SiteContent["footer"];
  styles?: SiteContent["styles"];
  /** Admin-managed opening hours (Admin → Schedule). When present they replace
   * the manually-typed footer hours, so the footer always matches the booking
   * system automatically. */
  openingRules?: OpeningRule[];
  /** The upcoming dates the shop opened for extra hours. */
  extraHours?: ExtraHours[];
}) {
  const { t, pick, locale } = useI18n();
  const hourRows = formatOpeningRows(openingRules ?? [], t.weekdaysShort);
  const hasContact = !!(footer.phone || footer.email);

  return (
    <footer id="contact" className="scroll-mt-20 brand-gradient text-white">
      <div className="container-x py-10">
        {/* Single full-width row — spreads edge to edge on desktop, stacks
            centred on mobile. */}
        <div className="flex flex-col items-center gap-8 text-center md:flex-row md:items-start md:justify-between md:gap-10 md:text-start">
          {/* brand + address (the address links straight into Waze navigation) */}
          <div className="flex flex-col items-center gap-3 md:items-start">
            <Logo className="h-16 w-auto brightness-0 invert" />
            {pick(footer.address) && (
              <a
                href={wazeUrl(footer.address)}
                target="_blank"
                rel="noopener noreferrer"
                title={t.footer.directions}
                className="group max-w-xs whitespace-pre-line text-sm text-white/80 transition hover:text-white"
                style={styleToCss(styles?.["footer.address"])}
              >
                📍 {pick(footer.address)}
                <span className="mt-0.5 block text-xs text-white/55 transition group-hover:text-white/80">
                  {t.footer.directions} ↗
                </span>
              </a>
            )}
          </div>

          {hasContact && (
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-white/60">{t.footer.contact}</h3>
              <ul className="mt-2 space-y-1 text-sm">
                {footer.phone && (
                  <li>
                    <a href={`tel:${footer.phone.replace(/\s/g, "")}`} className="text-white/90 transition hover:text-white" dir="ltr">
                      {footer.phone}
                    </a>
                  </li>
                )}
                {footer.email && (
                  <li>
                    <a href={`mailto:${footer.email}`} className="text-white/90 transition hover:text-white">
                      {footer.email}
                    </a>
                  </li>
                )}
              </ul>
            </div>
          )}

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-white/60">{t.footer.hours}</h3>
            {hourRows.length > 0 ? (
              <div className="mt-2 space-y-1.5 text-sm text-white/90" style={styleToCss(styles?.["footer.hours"])}>
                {hourRows.map((row, i) => (
                  <div key={i}>
                    <p>{row.text}</p>
                    {noteText(row.note, locale) && (
                      <p className="max-w-56 text-xs text-white/70 md:max-w-64">{noteText(row.note, locale)}</p>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-2 whitespace-pre-line text-sm text-white/90" style={styleToCss(styles?.["footer.hours"])}>{pick(footer.hours)}</p>
            )}
            <ExtraHoursList extraHours={extraHours} tone="dark" className="mt-3 text-sm text-white/90" />
          </div>

          {/* follow */}
          <div className="flex flex-col items-center gap-2.5 md:items-end">
            <h3 className="text-xs font-bold uppercase tracking-wider text-white/60">{t.footer.follow}</h3>
            <ul className="flex flex-wrap justify-center gap-2.5">
              {footer.social.map((s) => {
                const href = safeHref(socialHref(s.label, s.url));
                if (!href) return null;
                return (
                  <li key={s.label}>
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={s.label}
                      title={s.label}
                      className="grid size-10 place-items-center rounded-xl bg-white/10 text-white transition hover:-translate-y-0.5 hover:bg-white/20"
                    >
                      <SocialIcon label={s.label} />
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        <div className="mt-8 flex flex-col items-center gap-3 border-t border-white/15 pt-5 text-center text-sm text-white/70">
          <p>© {new Date().getFullYear()} MEDOPTIC. {t.footer.rights}</p>
          <nav className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs text-white/60">
            <Link href="/privacy" className="transition hover:text-white">{t.footer.privacy}</Link>
            <Link href="/cookies" className="transition hover:text-white">{t.footer.cookies}</Link>
            <Link href="/terms" className="transition hover:text-white">{t.footer.terms}</Link>
            <Link href="/accessibility" className="transition hover:text-white">{t.footer.accessibility}</Link>
          </nav>
          <p className="text-xs text-white/50">
            {t.footer.credit}{" "}
            <a
              href="https://github.com/Tony11-dot"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-white/70 transition hover:text-white"
            >
              Tony Aboud
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}
