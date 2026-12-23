"use client";

import { useEffect, useState } from "react";
import { AdminShell } from "@/components/admin/AdminShell";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import {
  DEFAULT_DURATION_MINUTES,
  DEFAULT_WINDOW_DAYS,
  MAX_EXTRA_HOURS,
  MAX_NOTE_LENGTH,
  MAX_WINDOW_DAYS,
  addDays,
  dateStrInTz,
  formatOpeningRows,
  isVacationDate,
  noteText,
  parseDurationInput,
  timeToMinutes,
  upcomingExtraHours,
  weekdayOf,
  weekdayWindows,
} from "@/lib/schedule";
import {
  localizedOr,
  type BookingSettings,
  type ExtraHours,
  type Localized,
  type OpeningRule,
  type Service,
  type VacationRange,
} from "@/lib/types";
import { LocalizedField } from "@/components/admin/LocalizedField";
import { inputCls } from "@/components/admin/adminUi";
import { DateField, TimeField } from "@/components/ui/DatePicker";
import { ExtraHoursList } from "@/components/site/ExtraHoursList";
import { cn } from "@/lib/cn";

// Israel week: Sunday first.
const WEEK = [0, 1, 2, 3, 4, 5, 6] as const;

const EMPTY_SETTINGS: BookingSettings = { rules: [], windowDays: DEFAULT_WINDOW_DAYS };
const EMPTY_NOTE: Localized = { he: "", en: "", ru: "" };

// Number inputs briefly hold "" (=> 0) while the admin retypes — never let
// that reach storage. Invalid values fall back instead of clamping to nonsense.
const normalizeWindow = (v: number) =>
  Number.isFinite(v) && v >= 1 ? Math.min(MAX_WINDOW_DAYS, Math.round(v)) : DEFAULT_WINDOW_DAYS;
const normalizeDuration = (v: number | undefined) =>
  v && v > 0 ? parseDurationInput(v) ?? DEFAULT_DURATION_MINUTES : DEFAULT_DURATION_MINUTES;

/** "HH:MM" plus `hours`, kept inside the day. */
const plusHours = (time: string, hours: number) => {
  const m = Math.min(timeToMinutes(time) + hours * 60, 23 * 60 + 59);
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};

const windowsText = (windows: { start: string; end: string }[]) => windows.map((w) => `${w.start}–${w.end}`).join(", ");

const extraValid = (x: ExtraHours, today: string) =>
  !!x.date && x.date >= today && !!x.start && !!x.end && timeToMinutes(x.start) < timeToMinutes(x.end);

export default function SchedulePage() {
  const toast = useToast();
  const { t, locale } = useI18n();
  const [settings, setSettings] = useState<BookingSettings | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  // Durations as loaded, so saving only PATCHes services that actually changed.
  const [loadedDurations, setLoadedDurations] = useState<Map<string, number | undefined>>(new Map());
  const [saving, setSaving] = useState(false);
  // Closures, to warn when an extra date falls inside one (it stays closed).
  const [vacations, setVacations] = useState<VacationRange[]>([]);

  useEffect(() => {
    const today = dateStrInTz(new Date());
    fetch("/api/booking-settings")
      .then((r) => r.json())
      .then((d) => {
        const loaded: BookingSettings = d.settings ?? EMPTY_SETTINGS;
        // Dates already gone are of no use to anyone: leave them out, and the
        // next save drops them.
        setSettings({ ...loaded, extraHours: (loaded.extraHours ?? []).filter((x) => x.date >= today) });
      })
      .catch(() => setSettings(EMPTY_SETTINGS));
    fetch("/api/vacations")
      .then((r) => (r.ok ? r.json() : { vacations: [] }))
      .then((d) => setVacations(d.vacations ?? []))
      .catch(() => setVacations([]));
    fetch("/api/services?all=1")
      .then((r) => (r.ok ? r.json() : { services: [] }))
      .then((d) => {
        const list: Service[] = d.services ?? [];
        setServices(list);
        setLoadedDurations(new Map(list.map((s) => [s.id, s.durationMinutes])));
      })
      .catch(() => setServices([]));
  }, []);

  const updateRule = (id: string, patch: Partial<OpeningRule>) =>
    setSettings((s) => (s ? { ...s, rules: s.rules.map((r) => (r.id === id ? { ...r, ...patch } : r)) } : s));
  const removeRule = (id: string) =>
    setSettings((s) => (s ? { ...s, rules: s.rules.filter((r) => r.id !== id) } : s));
  const addRule = () =>
    setSettings((s) =>
      s ? { ...s, rules: [...s.rules, { id: `r-${Date.now()}`, days: [0, 1, 2, 3, 4], start: "09:00", end: "19:00" }] } : s,
    );
  const toggleDay = (rule: OpeningRule, day: number) =>
    updateRule(rule.id, {
      days: rule.days.includes(day) ? rule.days.filter((d) => d !== day) : [...rule.days, day].sort(),
    });

  const updateExtra = (id: string, patch: Partial<ExtraHours>) =>
    setSettings((s) =>
      s ? { ...s, extraHours: (s.extraHours ?? []).map((x) => (x.id === id ? { ...x, ...patch } : x)) } : s,
    );
  const removeExtra = (id: string) =>
    setSettings((s) => (s ? { ...s, extraHours: (s.extraHours ?? []).filter((x) => x.id !== id) } : s));
  // A new date starts today, from closing time for two hours (10:00–12:00 on
  // a day that's normally closed) — the usual "open a bit later" case.
  const addExtra = () =>
    setSettings((s) => {
      if (!s) return s;
      const date = dateStrInTz(new Date());
      const regular = weekdayWindows(s.rules, weekdayOf(date));
      const closing = regular.length ? regular[regular.length - 1].end : "";
      const start = closing && timeToMinutes(closing) <= 22 * 60 ? closing : "10:00";
      const extra: ExtraHours = { id: `x-${Date.now()}`, date, start, end: plusHours(start, 2) };
      return { ...s, extraHours: [...(s.extraHours ?? []), extra] };
    });

  const setDuration = (id: string, durationMinutes: number) =>
    setServices((list) => list.map((s) => (s.id === id ? { ...s, durationMinutes } : s)));

  const rulesValid = (s: BookingSettings) =>
    s.rules.every((r) => r.days.length > 0 && r.start && r.end && timeToMinutes(r.start) < timeToMinutes(r.end));

  async function save() {
    if (!settings) return;
    if (!rulesValid(settings)) {
      toast.error(t.admin.schedule.invalidRule);
      return;
    }
    const today = dateStrInTz(new Date());
    if (!(settings.extraHours ?? []).every((x) => extraValid(x, today))) {
      toast.error(t.admin.schedule.invalidExtra);
      return;
    }
    setSaving(true);
    try {
      // Normalize half-typed numbers and reflect what actually gets saved.
      const normalized: BookingSettings = {
        ...settings,
        windowDays: normalizeWindow(settings.windowDays),
        extraHours: [...(settings.extraHours ?? [])].sort(
          (a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start),
        ),
      };
      const fixedServices = services.map((s) => ({ ...s, durationMinutes: normalizeDuration(s.durationMinutes) }));
      setSettings(normalized);
      setServices(fixedServices);

      const changed = fixedServices.filter((s) => loadedDurations.get(s.id) !== s.durationMinutes);
      const responses = await Promise.all([
        fetch("/api/booking-settings", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(normalized),
        }),
        ...changed.map((s) =>
          fetch(`/api/services/${s.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ durationMinutes: s.durationMinutes }),
          }),
        ),
      ]);
      if (responses.some((r) => !r.ok)) throw new Error();
      setLoadedDurations(new Map(fixedServices.map((s) => [s.id, s.durationMinutes])));
      toast.success(t.admin.schedule.saved);
    } catch {
      toast.error(t.admin.toasts.saveError);
    } finally {
      setSaving(false);
    }
  }

  if (!settings) {
    return (
      <AdminShell>
        <p className="text-muted">{t.admin.loading}</p>
      </AdminShell>
    );
  }

  const previewRows = formatOpeningRows(settings.rules, t.weekdaysShort);
  const today = dateStrInTz(new Date());
  const windowDays = normalizeWindow(settings.windowDays);
  const extraHours = settings.extraHours ?? [];
  const shortDate = (date: string) =>
    new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`));

  return (
    <AdminShell>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-ink">{t.admin.schedule.title}</h1>
          <p className="mt-1 text-sm text-muted">{t.admin.schedule.subtitle}</p>
        </div>
        <Button onClick={save} disabled={saving}>{saving ? t.admin.saving : t.admin.save}</Button>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr] lg:items-start">
        <div className="space-y-6">
          {/* Opening hours rules */}
          <section className="rounded-2xl border border-line bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-ink">{t.admin.schedule.openingTitle}</h2>
                <p className="mt-0.5 text-sm text-muted">{t.admin.schedule.openingHint}</p>
              </div>
              <Button size="sm" variant="subtle" onClick={addRule}>+ {t.admin.schedule.addRule}</Button>
            </div>

            {settings.rules.length === 0 && (
              <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-700">
                {t.admin.schedule.noRules}
              </p>
            )}

            <div className="mt-4 space-y-4">
              {settings.rules.map((rule) => (
                <div key={rule.id} className="rounded-xl border border-line p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-ink">{t.admin.schedule.daysLabel}</span>
                    <button
                      type="button"
                      onClick={() => removeRule(rule.id)}
                      aria-label={t.admin.actions.delete}
                      className="grid size-8 place-items-center rounded-lg bg-rose-50 text-rose-600 transition hover:bg-rose-100"
                    >
                      ✕
                    </button>
                  </div>
                  {/* Multi-select day chips */}
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {WEEK.map((d) => {
                      const on = rule.days.includes(d);
                      return (
                        <button
                          key={d}
                          type="button"
                          onClick={() => toggleDay(rule, d)}
                          aria-pressed={on ? "true" : "false"}
                          className={cn(
                            "h-11 min-w-11 rounded-xl border-2 px-2 text-sm font-bold transition",
                            on
                              ? "border-brand bg-brand text-white shadow-sm"
                              : "border-line bg-white text-ink/60 hover:border-brand-200",
                          )}
                        >
                          {t.weekdaysShort[d]}
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-3 flex flex-wrap items-end gap-3">
                    <label className="block">
                      <span className="mb-1.5 block text-sm font-semibold text-ink">{t.admin.schedule.start}</span>
                      <TimeField
                        value={rule.start}
                        onChange={(v) => updateRule(rule.id, { start: v })}
                        ariaLabel={t.admin.schedule.start}
                        className="w-32"
                      />
                    </label>
                    <label className="block">
                      <span className="mb-1.5 block text-sm font-semibold text-ink">{t.admin.schedule.end}</span>
                      <TimeField
                        value={rule.end}
                        onChange={(v) => updateRule(rule.id, { end: v })}
                        ariaLabel={t.admin.schedule.end}
                        className="w-32"
                      />
                    </label>
                  </div>
                  {/* What customers should know about these days — shown beside
                      them wherever the hours appear and in the booking grid. */}
                  <div className="mt-3">
                    <LocalizedField
                      label={t.admin.schedule.noteLabel}
                      value={rule.note ?? EMPTY_NOTE}
                      onChange={(note) => updateRule(rule.id, { note })}
                      rows={2}
                      maxLength={MAX_NOTE_LENGTH}
                    />
                    {!noteText(rule.note, locale) && (
                      <p className="mt-1 text-xs text-muted">{t.admin.schedule.noteHint}</p>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <label className="mt-5 block max-w-sm border-t border-line pt-4">
              <span className="mb-1.5 block text-sm font-semibold text-ink">{t.admin.schedule.windowLabel}</span>
              <input
                type="number"
                min={1}
                max={MAX_WINDOW_DAYS}
                dir="ltr"
                value={settings.windowDays || ""}
                onChange={(e) => setSettings({ ...settings, windowDays: Number(e.target.value) })}
                className={cn(inputCls, "w-28")}
              />
              <span className="mt-1 block text-xs text-muted">{t.admin.schedule.windowHint}</span>
            </label>
          </section>

          {/* Extra hours on chosen dates — on top of the regular hours, which
              the day keeps following. */}
          <section className="rounded-2xl border border-line bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-ink">{t.admin.schedule.extraTitle}</h2>
                <p className="mt-0.5 text-sm text-muted">{t.admin.schedule.extraHint}</p>
              </div>
              <Button
                size="sm"
                variant="subtle"
                onClick={addExtra}
                disabled={extraHours.length >= MAX_EXTRA_HOURS}
                className="shrink-0"
              >
                + {t.admin.schedule.addExtra}
              </Button>
            </div>

            {extraHours.length === 0 && <p className="mt-4 text-sm text-muted">{t.admin.schedule.noExtra}</p>}

            <div className="mt-4 space-y-4">
              {extraHours.map((x) => {
                const regular = x.date ? weekdayWindows(settings.rules, weekdayOf(x.date)) : [];
                const times = !!x.start && !!x.end && timeToMinutes(x.start) < timeToMinutes(x.end);
                const valid = extraValid(x, today);
                const inVacation = !!x.date && isVacationDate(x.date, vacations);
                const lastBookable = addDays(today, windowDays - 1);
                const insideRegular =
                  times &&
                  regular.some(
                    (w) =>
                      timeToMinutes(w.start) <= timeToMinutes(x.start) && timeToMinutes(x.end) <= timeToMinutes(w.end),
                  );
                return (
                  <div key={x.id} className={cn("rounded-xl border p-4", valid ? "border-line" : "border-rose-300")}>
                    <div className="flex flex-wrap items-end justify-between gap-3">
                      <div className="flex flex-wrap items-end gap-3">
                        <label className="block">
                          <span className="mb-1.5 block text-sm font-semibold text-ink">{t.admin.schedule.dateLabel}</span>
                          <DateField
                            value={x.date}
                            onChange={(v) => updateExtra(x.id, { date: v })}
                            ariaLabel={t.admin.schedule.dateLabel}
                            className="w-40"
                          />
                        </label>
                        <label className="block">
                          <span className="mb-1.5 block text-sm font-semibold text-ink">{t.admin.schedule.start}</span>
                          <TimeField
                            value={x.start}
                            onChange={(v) => updateExtra(x.id, { start: v })}
                            ariaLabel={t.admin.schedule.start}
                            className="w-32"
                          />
                        </label>
                        <label className="block">
                          <span className="mb-1.5 block text-sm font-semibold text-ink">{t.admin.schedule.end}</span>
                          <TimeField
                            value={x.end}
                            onChange={(v) => updateExtra(x.id, { end: v })}
                            ariaLabel={t.admin.schedule.end}
                            className="w-32"
                          />
                        </label>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeExtra(x.id)}
                        aria-label={t.admin.actions.delete}
                        className="grid size-8 shrink-0 place-items-center rounded-lg bg-rose-50 text-rose-600 transition hover:bg-rose-100"
                      >
                        ✕
                      </button>
                    </div>

                    {/* The day's regular hours, which still apply — so it's
                        clear what the extra hours add. */}
                    {x.date && (
                      <p className="mt-2 text-xs text-muted">
                        {regular.length
                          ? t.admin.schedule.regularHours.replace("{hours}", windowsText(regular))
                          : t.admin.schedule.regularClosed}
                        {insideRegular && <> {t.admin.schedule.insideRegular}</>}
                      </p>
                    )}
                    {inVacation && (
                      <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
                        {t.admin.schedule.inVacation}
                      </p>
                    )}
                    {x.date > lastBookable && !inVacation && (
                      <p className="mt-2 text-xs text-muted">
                        {t.admin.schedule.fromDate.replace("{date}", shortDate(addDays(x.date, -(windowDays - 1))))}
                      </p>
                    )}

                    <div className="mt-3">
                      <LocalizedField
                        label={t.admin.schedule.noteLabel}
                        value={x.note ?? EMPTY_NOTE}
                        onChange={(note) => updateExtra(x.id, { note })}
                        rows={2}
                        maxLength={MAX_NOTE_LENGTH}
                      />
                      {!noteText(x.note, locale) && (
                        <p className="mt-1 text-xs text-muted">{t.admin.schedule.extraNoteHint}</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Per-service durations */}
          <section className="rounded-2xl border border-line bg-white p-6 shadow-sm">
            <h2 className="text-lg font-bold text-ink">{t.admin.schedule.durationsTitle}</h2>
            <p className="mt-0.5 text-sm text-muted">{t.admin.schedule.durationsHint}</p>
            <div className="mt-4 divide-y divide-line">
              {services.map((s) => (
                <div key={s.id} className="flex items-center justify-between gap-3 py-3">
                  <span className={cn("text-sm font-semibold", s.enabled ? "text-ink" : "text-ink/40 line-through")}>
                    {localizedOr(s.label, s.id)}
                  </span>
                  <label className="flex items-center gap-2">
                    <input
                      type="number"
                      min={5}
                      max={240}
                      step={5}
                      dir="ltr"
                      value={s.durationMinutes || ""}
                      placeholder={String(DEFAULT_DURATION_MINUTES)}
                      onChange={(e) => setDuration(s.id, Number(e.target.value))}
                      className={cn(inputCls, "w-24 text-center")}
                    />
                    <span className="text-sm text-muted">{t.admin.schedule.minutes}</span>
                  </label>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Live footer-hours preview */}
        <aside className="rounded-2xl border border-line bg-white p-6 shadow-sm lg:sticky lg:top-6">
          <h2 className="text-lg font-bold text-ink">{t.footer.hours}</h2>
          <p className="mt-0.5 text-sm text-muted">{t.admin.schedule.footerNote}</p>
          <div className="mt-4 rounded-xl brand-gradient p-5 text-white">
            <p className="text-xs font-bold uppercase tracking-wider text-white/60">{t.footer.hours}</p>
            <div className="mt-2 space-y-1 text-sm">
              {previewRows.length === 0 ? (
                <p className="text-white/60">—</p>
              ) : (
                previewRows.map((row, i) => (
                  <div key={i}>
                    <p>{row.text}</p>
                    {noteText(row.note, locale) && (
                      <p className="text-xs text-white/75">{noteText(row.note, locale)}</p>
                    )}
                  </div>
                ))
              )}
            </div>
            <ExtraHoursList
              extraHours={upcomingExtraHours(
                { extraHours: extraHours.filter((x) => extraValid(x, today)), windowDays },
                today,
                vacations,
              )}
              tone="dark"
              className="mt-3 text-sm"
            />
          </div>
        </aside>
      </div>
    </AdminShell>
  );
}
