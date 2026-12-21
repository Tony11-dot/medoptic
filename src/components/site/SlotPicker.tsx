"use client";

import { useMemo } from "react";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import { formatDays, noteText, type DayAvailability, type Slot } from "@/lib/schedule";
import type { Locale } from "@/lib/types";
import { cn } from "@/lib/cn";

// Localized labels for a "YYYY-MM-DD" business-tz calendar date.
export function useDateLabels() {
  const { t, locale } = useI18n();
  const monthFmt = useMemo(
    () => new Intl.DateTimeFormat(locale, { month: "short", timeZone: "UTC" }),
    [locale],
  );
  const dayNum = (date: string) => Number(date.slice(8, 10));
  const monthName = (date: string) => monthFmt.format(new Date(`${date}T12:00:00Z`));
  const fullDate = (date: string, weekday: number) =>
    `${t.weekdaysLong[weekday]}, ${dayNum(date)} ${monthName(date)}`;
  return { dayNum, monthName, fullDate };
}

/** A day's notes in `locale`, one line. */
function dayNoteText(day: DayAvailability, locale: Locale): string {
  return Array.from(new Set((day.notes ?? []).map((n) => noteText(n, locale)).filter(Boolean))).join(" · ");
}

/** A day's extra hours: the times ("19:00–21:00") and their notes. */
function dayExtraParts(day: DayAvailability, locale: Locale): { times: string; notes: string[] } {
  const extra = day.extra ?? [];
  return {
    times: extra.map((x) => `${x.start}–${x.end}`).join(", "),
    notes: Array.from(new Set(extra.map((x) => noteText(x.note, locale)).filter(Boolean))),
  };
}

/** A day's extra hours in `locale`, one line: "19:00–21:00 · Open late". */
function dayExtraText(day: DayAvailability, locale: Locale): string {
  const { times, notes } = dayExtraParts(day, locale);
  return times ? [times, ...notes].join(" · ") : "";
}

/** The same line as `dayExtraText`, each note isolated so a note in another
 * script (Hebrew in English) can't reorder the times beside it. */
function ExtraLine({ day, locale }: { day: DayAvailability; locale: Locale }) {
  const { times, notes } = dayExtraParts(day, locale);
  return (
    <>
      {times}
      {notes.map((n) => (
        <span key={n}>
          {" · "}
          <bdi>{n}</bdi>
        </span>
      ))}
    </>
  );
}

// The cinema-style day + hour grid shared by the booking form and the
// self-service "change date" page. `days === null` means still loading.
export function SlotPicker({
  days,
  selectedDay,
  selectedSlot,
  onDay,
  onSlot,
}: {
  days: DayAvailability[] | null;
  selectedDay: string | null;
  selectedSlot: Slot | null;
  onDay: (date: string) => void;
  onSlot: (slot: Slot) => void;
}) {
  const { t, locale } = useI18n();
  const { dayNum, monthName, fullDate } = useDateLabels();
  const selectedDayData = days?.find((d) => d.date === selectedDay) ?? null;
  const selectedNote = selectedDayData ? dayNoteText(selectedDayData, locale) : "";
  const selectedExtra = selectedDayData ? dayExtraText(selectedDayData, locale) : "";
  // The notes on the open days in view, each with the weekdays it is for —
  // the key to the dots in the grid.
  const noteKey = useMemo(() => {
    const byNote = new Map<string, number[]>();
    for (const d of days ?? []) {
      const note = d.open ? dayNoteText(d, locale) : "";
      if (!note) continue;
      const weekdays = byNote.get(note) ?? [];
      if (!weekdays.includes(d.weekday)) weekdays.push(d.weekday);
      byNote.set(note, weekdays);
    }
    return Array.from(byNote, ([note, weekdays]) => ({ note, weekdays }));
  }, [days, locale]);
  // The dates in view the shop opened for extra hours — the key to the "+".
  const extraKey = (days ?? []).filter((d) => d.open && d.extra?.length);

  if (days === null) {
    return (
      <div className="flex items-center gap-3 py-14 text-muted">
        <span className="size-5 animate-spin rounded-full border-2 border-line border-t-brand" />
        {t.booking.loadingSlots}
      </div>
    );
  }
  if (!days.some((d) => d.slots.length > 0)) {
    return <p className="py-14 text-center text-lg text-muted">{t.booking.noSlotsAtAll}</p>;
  }

  return (
    <>
      {/* Day picker — open days light up, closed/full days are off */}
      <p className="mt-5 text-base font-bold text-ink">{t.booking.chooseDay}</p>
      <div className="mt-2 grid grid-cols-4 gap-2 sm:grid-cols-7">
        {days.map((d) => {
          const enabled = d.slots.length > 0;
          const active = selectedDay === d.date;
          const note = enabled ? dayNoteText(d, locale) : "";
          const extra = enabled ? dayExtraText(d, locale) : "";
          return (
            <button
              key={d.date}
              type="button"
              disabled={!enabled}
              onClick={() => onDay(d.date)}
              aria-pressed={active ? "true" : "false"}
              title={[extra && `${t.booking.extraHours}: ${extra}`, note].filter(Boolean).join("\n") || undefined}
              className={cn(
                "relative flex min-h-16 flex-col items-center justify-center rounded-xl border-2 px-1 py-2 transition",
                active
                  ? "border-brand bg-brand text-white shadow-md"
                  : enabled
                    ? "border-brand-200 bg-brand-50/60 text-brand-dark hover:border-brand"
                    : "cursor-not-allowed border-line bg-surface text-ink/30",
              )}
            >
              <span className="text-xs font-semibold">{t.weekdaysShort[d.weekday]}</span>
              <span className="text-lg font-extrabold leading-tight">{dayNum(d.date)}</span>
              <span className="text-[10px] font-medium">
                {enabled ? monthName(d.date) : d.open ? t.booking.full : t.booking.closed}
              </span>
              {note && (
                <>
                  <span
                    aria-hidden
                    className={cn("absolute top-1.5 size-1.5 rounded-full end-1.5", active ? "bg-white" : "bg-amber-500")}
                  />
                  <span className="sr-only">{`${t.booking.dayNote}: ${note}`}</span>
                </>
              )}
              {extra && (
                <>
                  <span
                    aria-hidden
                    className={cn(
                      "absolute start-1 top-0.5 text-sm font-extrabold leading-none",
                      active ? "text-white" : "text-brand",
                    )}
                  >
                    +
                  </span>
                  <span className="sr-only">{`${t.booking.extraHours}: ${extra}`}</span>
                </>
              )}
            </button>
          );
        })}
      </div>

      {/* The key to the marks: the extra-hours dates ("+"), then each weekly
          note (dot) and the weekdays it is for. */}
      {(extraKey.length > 0 || noteKey.length > 0) && (
        <ul className="mt-3 space-y-1 text-sm text-ink/80">
          {extraKey.map((d) => (
            <li key={d.date} className="flex items-start gap-2">
              <span aria-hidden className="w-1.5 shrink-0 text-center text-sm font-extrabold leading-5 text-brand">+</span>
              <span>
                <span className="font-semibold text-ink">
                  {t.weekdaysShort[d.weekday]} {dayNum(d.date)} {monthName(d.date)}
                </span>
                {" — "}
                {t.booking.extraHours} <ExtraLine day={d} locale={locale} />
              </span>
            </li>
          ))}
          {noteKey.map(({ note, weekdays }) => (
            <li key={note} className="flex items-start gap-2">
              <span aria-hidden className="mt-1.5 size-1.5 shrink-0 rounded-full bg-amber-500" />
              <span>
                <span className="font-semibold text-ink">{formatDays(weekdays, t.weekdaysShort)}</span>
                {" — "}
                {note}
              </span>
            </li>
          ))}
        </ul>
      )}

      {/* Hour picker — taken slots simply aren't offered (cinema-style) */}
      {selectedDayData && (
        <>
          {selectedExtra && (
            <p className="mt-5 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-brand-dark">
              <span className="font-bold">{t.booking.extraHours}:</span> <ExtraLine day={selectedDayData} locale={locale} />
            </p>
          )}
          {selectedNote && (
            <p
              className={cn(
                "rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900",
                selectedExtra ? "mt-2" : "mt-5",
              )}
            >
              <span className="font-bold">{t.booking.dayNote}:</span> {selectedNote}
            </p>
          )}
          <p className="mt-6 text-base font-bold text-ink">{t.booking.chooseHour}</p>
          {selectedDayData.slots.length === 0 ? (
            <p className="mt-2 text-muted">{t.booking.noSlotsDay}</p>
          ) : (
            <div className="mt-2 grid grid-cols-4 gap-2 sm:grid-cols-5">
              {selectedDayData.slots.map((s) => {
                const active = selectedSlot?.iso === s.iso;
                return (
                  <button
                    key={s.iso}
                    type="button"
                    onClick={() => onSlot(s)}
                    aria-pressed={active ? "true" : "false"}
                    className={cn(
                      "h-12 rounded-xl border-2 text-base font-bold transition",
                      active
                        ? "border-brand bg-brand text-white shadow-md"
                        : "border-line bg-white text-ink hover:border-brand-200",
                    )}
                    dir="ltr"
                  >
                    {s.label}
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Confirm */}
      {selectedSlot && selectedDayData && (
        <div className="mt-6 rounded-2xl bg-brand-50 p-4 text-center">
          <p className="text-sm font-semibold text-muted">{t.booking.yourSlot}</p>
          <p className="mt-1 text-xl font-extrabold text-brand-dark">
            {fullDate(selectedDayData.date, selectedDayData.weekday)} · {selectedSlot.label}
          </p>
        </div>
      )}
    </>
  );
}
