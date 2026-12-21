"use client";

import { useI18n } from "@/lib/i18n/LanguageProvider";
import { noteText, weekdayOf } from "@/lib/schedule";
import type { ExtraHours } from "@/lib/types";
import { cn } from "@/lib/cn";
import { useDateLabels } from "./SlotPicker";

/** The admin-opened extra hours coming up, one row per date ("Thu 24 Dec
 * 19:00–21:00") with its notes, under the weekly opening hours. `tone` picks
 * the colours for the dark footer or a light card. Renders nothing when there
 * are none. */
export function ExtraHoursList({
  extraHours,
  tone,
  className,
}: {
  extraHours?: ExtraHours[];
  tone: "dark" | "light";
  className?: string;
}) {
  const { t, locale } = useI18n();
  const { dayNum, monthName } = useDateLabels();
  const byDate = new Map<string, ExtraHours[]>();
  for (const x of extraHours ?? []) byDate.set(x.date, [...(byDate.get(x.date) ?? []), x]);
  if (byDate.size === 0) return null;

  return (
    <div className={className}>
      <p className={cn("text-xs font-bold", tone === "dark" ? "text-white/60" : "text-muted")}>{t.booking.extraHours}</p>
      <ul className="mt-1 space-y-1">
        {Array.from(byDate, ([date, list]) => {
          const notes = Array.from(new Set(list.map((x) => noteText(x.note, locale)).filter(Boolean)));
          return (
            <li key={date}>
              <p>
                <span className="font-semibold">
                  {t.weekdaysShort[weekdayOf(date)]} {dayNum(date)} {monthName(date)}
                </span>{" "}
                {list.map((x) => `${x.start}–${x.end}`).join(", ")}
              </p>
              {notes.length > 0 && (
                <p className={cn("text-xs", tone === "dark" ? "max-w-56 text-white/70 md:max-w-64" : "text-muted")}>
                  {notes.map((n, i) => (
                    <span key={n}>
                      {i > 0 && " · "}
                      <bdi>{n}</bdi>
                    </span>
                  ))}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
