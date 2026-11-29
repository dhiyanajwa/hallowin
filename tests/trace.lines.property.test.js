import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import {
  buildTraceLines,
  TRACE_HEADING,
  TRACE_FINAL_LINE,
  TRACE_FIXED_LOGINS,
  TRACE_FALLBACK,
} from "../src/chapters/chapter6.js";

// Feature: hallowin-chapters-4-6-ending, Property 12: Trace lines put Today last and keep only earlier logins
// **Validates: Requirements 10.2, 10.3, 10.4, 10.5**

const LOGIN_LINE = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}  login from mira-laptop$/;
const pad2 = (n) => String(n).padStart(2, "0");

// Local Date; setFullYear avoids the constructor mapping years 0-99 to 1900s.
function localDate({ year, month, day, hours, minutes }) {
  const d = new Date(2000, month, day, hours, minutes);
  d.setFullYear(year, month, day);
  return d;
}

// Clock values the trace should use: the Date's own local getters, or the fallback.
function expectedClock(date) {
  if (Number.isNaN(date.getTime())) return TRACE_FALLBACK;
  const year = date.getFullYear();
  if (year < 1000 || year > 9999) return TRACE_FALLBACK;
  return { year, hours: date.getHours(), minutes: date.getMinutes() };
}

// Login date is before October 31 of year Y, compared by numeric parts.
function isBeforeToday(isoDate, year) {
  const [y, m, d] = isoDate.split("-").map(Number);
  if (y !== year) return y < year;
  if (m !== 10) return m < 10;
  return d < 31;
}

const validDate = fc
  .record({
    year: fc.integer({ min: 1000, max: 9999 }),
    month: fc.integer({ min: 0, max: 11 }),
    day: fc.integer({ min: 1, max: 31 }),
    hours: fc.integer({ min: 0, max: 23 }),
    minutes: fc.integer({ min: 0, max: 59 }),
  })
  .map(localDate);

const invalidDate = fc.constantFrom(
  () => new Date(NaN),
  () => new Date("not a date"),
  () => new Date(8.64e15 + 1),
  () => {
    const d = new Date(2025, 9, 31);
    d.setFullYear(NaN);
    return d;
  },
).map((make) => make());

const anyDate = fc.oneof({ weight: 5, arbitrary: validDate }, { weight: 1, arbitrary: invalidDate });

test("trace lines put Today last and keep only earlier logins", () => {
  fc.assert(
    fc.property(anyDate, (date) => {
      let lines;
      assert.doesNotThrow(() => {
        lines = buildTraceLines(date);
      });

      const { year, hours, minutes } = expectedClock(date);
      const today = `${year}-10-31`;
      const kept = TRACE_FIXED_LOGINS.filter((l) => isBeforeToday(l.date, year)).map(
        (l) => `${l.date} ${l.time}  login from mira-laptop`,
      );
      const todayLine = `${today} ${pad2(hours)}:${pad2(minutes)}  login from mira-laptop`;

      assert.equal(lines[0], TRACE_HEADING);
      assert.equal(lines[lines.length - 1], TRACE_FINAL_LINE);
      assert.equal(lines[lines.length - 2], todayLine);
      assert.deepEqual(lines.slice(1, -2), kept);
      for (const line of lines.slice(1, -1)) assert.match(line, LOGIN_LINE);
    }),
    { numRuns: 300 },
  );
});
