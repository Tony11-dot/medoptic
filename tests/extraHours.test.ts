import "./env";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_EXTRA_HOURS,
  busyIntervals,
  daySlots,
  isCalendarDate,
  isOfferedSlot,
  mergeWindows,
  parseBookingSettings,
  parseExtraHours,
  upcomingExtraHours,
  windowAvailability,
  zonedToUtc,
} from "../src/lib/schedule";
import type { Appointment, BookingSettings } from "../src/lib/types";

// 2030-01-10 is a Thursday, 2030-01-12 a Saturday.
const THURSDAY = "2030-01-10";
const SATURDAY = "2030-01-12";
const PAST = Date.UTC(2020, 0, 1);

const regular: BookingSettings = {
  windowDays: 21,
  rules: [
    { id: "week", days: [0, 1, 2, 3, 4], start: "09:00", end: "19:00" },
    { id: "fri", days: [5], start: "09:00", end: "13:00" },
  ],
};

const labels = (date: string, settings: BookingSettings, minutes = 15) =>
  daySlots(date, settings, minutes, [], PAST).slots.map((s) => s.label);

test("extra hours are kept, checked and put in date order", () => {
  const settings = parseBookingSettings({
    ...regular,
    extraHours: [
      { id: "b", date: SATURDAY, start: "10:00", end: "12:00", note: { he: " שבת  פתוחה ", en: "", ru: "" } },
      { id: "a", date: THURSDAY, start: "19:00", end: "21:00" },
    ],
  });
  assert.ok(settings);
  assert.deepEqual(
    settings.extraHours?.map((x) => [x.id, x.date, x.start, x.end]),
    [
      ["a", THURSDAY, "19:00", "21:00"],
      ["b", SATURDAY, "10:00", "12:00"],
    ],
  );
  assert.deepEqual(settings.extraHours?.[1].note, { he: "שבת פתוחה", en: "", ru: "" });

  const bad = (x: object) => parseBookingSettings({ ...regular, extraHours: [x] });
  assert.equal(bad({ date: "2030-02-30", start: "10:00", end: "12:00" }), null, "not a real date");
  assert.equal(bad({ date: "10/01/2030", start: "10:00", end: "12:00" }), null);
  assert.equal(bad({ date: THURSDAY, start: "21:00", end: "19:00" }), null, "ends before it starts");
  assert.equal(bad({ date: THURSDAY, start: "19:00", end: "19:00" }), null);
  assert.equal(bad({ date: THURSDAY, start: "7pm", end: "21:00" }), null);
  assert.equal(parseBookingSettings({ ...regular, extraHours: "x" }), null);
  const many = Array.from({ length: MAX_EXTRA_HOURS + 1 }, () => ({ date: THURSDAY, start: "19:00", end: "20:00" }));
  assert.equal(parseExtraHours(many), null, "the list is capped");
});

test("settings without extra hours stay as they were", () => {
  const settings = parseBookingSettings(regular);
  assert.ok(settings);
  assert.equal("extraHours" in settings, false);
  assert.deepEqual(parseBookingSettings({ ...regular, extraHours: [] }), settings);
});

test("only real calendar dates count", () => {
  assert.equal(isCalendarDate("2030-01-31"), true);
  assert.equal(isCalendarDate("2030-04-31"), false);
  assert.equal(isCalendarDate("2028-02-29"), true);
  assert.equal(isCalendarDate("2030-02-29"), false);
});

test("extra hours after closing run straight on from the regular hours", () => {
  const before = labels(THURSDAY, regular, 45);
  assert.equal(before.at(-1), "18:00", "45-minute visits: 18:00 is the last that ends by 19:00");

  const settings: BookingSettings = {
    ...regular,
    extraHours: [{ id: "x", date: THURSDAY, start: "19:00", end: "21:00" }],
  };
  const after = labels(THURSDAY, settings, 45);
  assert.deepEqual(after.slice(-4), ["18:00", "18:45", "19:30", "20:15"], "no gap at 19:00");
  assert.equal(after[0], "09:00", "the regular hours still apply");

  const day = daySlots(THURSDAY, settings, 45, [], PAST);
  assert.deepEqual(day.extra, [{ start: "19:00", end: "21:00" }]);
  assert.equal(labels("2030-01-09", settings, 45).at(-1), "18:00", "other days are untouched");
});

test("extra hours open a day that is normally closed", () => {
  assert.equal(daySlots(SATURDAY, regular, 30, [], PAST).open, false);
  const settings: BookingSettings = {
    ...regular,
    extraHours: [
      { id: "x", date: SATURDAY, start: "10:00", end: "12:00", note: { he: "שבת", en: "Saturday", ru: "" } },
    ],
  };
  const day = daySlots(SATURDAY, settings, 30, [], PAST);
  assert.equal(day.open, true);
  assert.deepEqual(day.slots.map((s) => s.label), ["10:00", "10:30", "11:00", "11:30"]);
  assert.deepEqual(day.extra, [{ start: "10:00", end: "12:00", note: { he: "שבת", en: "Saturday", ru: "" } }]);
  assert.equal(day.notes, undefined, "a date's note travels with its extra hours, not the weekly notes");
});

test("a vacation still closes a date with extra hours", () => {
  const settings: BookingSettings = {
    ...regular,
    extraHours: [{ id: "x", date: THURSDAY, start: "19:00", end: "21:00" }],
  };
  const day = daySlots(THURSDAY, settings, 15, [], PAST, [
    { id: "v", start: THURSDAY, end: THURSDAY, createdAt: "2029-12-01T00:00:00Z" },
  ]);
  assert.equal(day.open, false);
  assert.deepEqual(day.slots, []);
  assert.equal(day.extra, undefined);
});

test("a booking in the extra hours passes the server's check, and blocks the slot after", () => {
  const settings: BookingSettings = {
    ...regular,
    extraHours: [{ id: "x", date: THURSDAY, start: "19:00", end: "21:00" }],
  };
  const now = zonedToUtc("2030-01-05", "12:00").getTime();
  const at20 = zonedToUtc(THURSDAY, "20:00").toISOString();
  assert.equal(isOfferedSlot(at20, regular, 15, [], now), false, "outside the regular hours");
  assert.equal(isOfferedSlot(at20, settings, 15, [], now), true);

  const booked: Appointment[] = [
    { id: "a", status: "approved", appointmentAt: at20, durationMinutes: 15, service: "eye-test" } as Appointment,
  ];
  assert.equal(isOfferedSlot(at20, settings, 15, busyIntervals(booked), now), false, "taken");
  const days = windowAvailability(settings, 15, booked, now);
  const thursday = days.find((d) => d.date === THURSDAY);
  assert.ok(thursday);
  assert.equal(thursday.slots.some((s) => s.label === "20:00"), false);
  assert.equal(thursday.slots.some((s) => s.label === "20:15"), true);
});

test("overlapping or touching windows join", () => {
  assert.deepEqual(
    mergeWindows([
      { start: "19:00", end: "21:00" },
      { start: "09:00", end: "19:00" },
      { start: "08:00", end: "10:00" },
      { start: "21:30", end: "22:00" },
      { start: "12:00", end: "13:00" },
    ]),
    [
      { start: "08:00", end: "21:00" },
      { start: "21:30", end: "22:00" },
    ],
  );
});

test("the extra hours shown to customers are the ones still ahead, inside the booking window", () => {
  const settings: BookingSettings = {
    ...regular,
    windowDays: 8, // 5 Jan to 12 Jan
    extraHours: [
      { id: "past", date: "2030-01-04", start: "19:00", end: "21:00" },
      { id: "sat", date: SATURDAY, start: "10:00", end: "12:00" },
      { id: "today", date: "2030-01-05", start: "19:00", end: "20:00" },
      { id: "far", date: "2030-02-01", start: "19:00", end: "21:00" },
    ],
  };
  assert.deepEqual(
    upcomingExtraHours(settings, "2030-01-05").map((x) => x.id),
    ["today", "sat"],
  );
  const closed = [{ id: "v", start: SATURDAY, end: SATURDAY, createdAt: "2029-12-01T00:00:00Z" }];
  assert.deepEqual(
    upcomingExtraHours(settings, "2030-01-05", closed).map((x) => x.id),
    ["today"],
    "a vacation day isn't offered",
  );
});
