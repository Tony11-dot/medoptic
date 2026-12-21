import "./env";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_NOTE_LENGTH,
  daySlots,
  formatDays,
  formatOpeningRows,
  noteText,
  parseBookingSettings,
  parseRuleNote,
} from "../src/lib/schedule";
import type { BookingSettings } from "../src/lib/types";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

test("a rule's note is kept, cleaned and cut to length", () => {
  const settings = parseBookingSettings({
    windowDays: 14,
    rules: [
      { id: "a", days: [0, 1, 2, 3, 4], start: "09:00", end: "19:00", note: { he: "  הפסקה\n13:00–14:00 ", en: "", ru: "" } },
      { id: "b", days: [5], start: "09:00", end: "13:00", note: { he: "x".repeat(400), en: 5, ru: null } },
      { id: "c", days: [6], start: "10:00", end: "12:00", note: { he: "   ", en: "", ru: "" } },
      { id: "d", days: [6], start: "13:00", end: "14:00", note: "not an object" },
    ],
  });
  assert.ok(settings);
  assert.deepEqual(settings.rules[0].note, { he: "הפסקה 13:00–14:00", en: "", ru: "" });
  assert.equal(settings.rules[1].note?.he.length, MAX_NOTE_LENGTH);
  assert.equal(settings.rules[1].note?.en, "");
  assert.equal(settings.rules[2].note, undefined, "an all-blank note is no note");
  assert.equal(settings.rules[3].note, undefined);
  assert.equal(parseRuleNote({ he: "a\u0000b" })?.he, "a b", "control characters go");
});

test("a note shows in the reader's language, or in any language it was written in", () => {
  const note = { he: "הפסקה", en: "", ru: "Перерыв" };
  assert.equal(noteText(note, "he"), "הפסקה");
  assert.equal(noteText(note, "en"), "הפסקה", "English left empty: Hebrew stands in");
  assert.equal(noteText(note, "ru"), "Перерыв");
  assert.equal(noteText(undefined, "en"), "");
});

test("the opening rows carry each rule's note", () => {
  const rows = formatOpeningRows(
    [
      { id: "a", days: [0, 1, 2, 3, 4], start: "09:00", end: "19:00", note: { he: "n", en: "note", ru: "" } },
      { id: "b", days: [5], start: "09:00", end: "13:00" },
    ],
    DAYS,
  );
  assert.deepEqual(rows, [
    { text: "Sun–Thu 09:00–19:00", note: { he: "n", en: "note", ru: "" } },
    { text: "Fri 09:00–13:00" },
  ]);
});

test("the booking grid's day carries the notes of the rules for its weekday", () => {
  const settings: BookingSettings = {
    windowDays: 7,
    rules: [
      { id: "a", days: [0, 1, 2, 3, 4], start: "09:00", end: "13:00", note: { he: "בוקר", en: "Morning", ru: "" } },
      { id: "b", days: [1], start: "16:00", end: "19:00", note: { he: "ערב", en: "Evening", ru: "" } },
      { id: "c", days: [5], start: "09:00", end: "13:00" },
    ],
  };
  const past = Date.UTC(2020, 0, 1);
  // 2030-01-07 is a Monday; 2030-01-11 a Friday.
  const monday = daySlots("2030-01-07", settings, 15, [], past);
  assert.deepEqual(monday.notes?.map((n) => n.en), ["Morning", "Evening"]);
  const friday = daySlots("2030-01-11", settings, 15, [], past);
  assert.equal(friday.notes, undefined);
  const onVacation = daySlots("2030-01-07", settings, 15, [], past, [
    { id: "v", start: "2030-01-07", end: "2030-01-07", createdAt: "2029-12-01T00:00:00Z" },
  ]);
  assert.equal(onVacation.notes, undefined, "a closed day shows no hours note");
});

test("weekdays are written as the shop writes them", () => {
  assert.equal(formatDays([4, 0, 1, 2, 3], DAYS), "Sun–Thu");
  assert.equal(formatDays([0, 1, 2, 3, 4, 6], DAYS), "Sun–Thu, Sat");
  assert.equal(formatDays([1, 3], DAYS), "Mon, Wed");
  assert.equal(formatDays([], DAYS), "");
});
