import { test } from "node:test";
import assert from "node:assert/strict";
import { formatClock } from "../src/os/clockText.js";
// **Validates: Requirements 2.5**

test("date text is always Oct 31", () => {
  for (const d of [new Date(2020, 0, 1, 5, 3), new Date(2031, 6, 15, 23, 59), new Date(NaN)]) {
    assert.equal(formatClock(d).dateText, "Oct 31");
    assert.equal(formatClock(d, { hour12: false }).dateText, "Oct 31");
  }
});

test("12-hour format", () => {
  assert.equal(formatClock(new Date(2024, 2, 3, 0, 5)).time, "12:05 AM");
  assert.equal(formatClock(new Date(2024, 2, 3, 12, 0)).time, "12:00 PM");
  assert.equal(formatClock(new Date(2024, 2, 3, 15, 7)).time, "3:07 PM");
  assert.equal(formatClock(new Date(2024, 2, 3, 9, 30), { hour12: true }).time, "9:30 AM");
});

test("24-hour format", () => {
  assert.equal(formatClock(new Date(2024, 2, 3, 0, 5), { hour12: false }).time, "00:05");
  assert.equal(formatClock(new Date(2024, 2, 3, 15, 7), { hour12: false }).time, "15:07");
});

test("invalid date gives placeholder time and still Oct 31", () => {
  const r = formatClock(new Date(NaN));
  assert.equal(r.time, "--:--");
  assert.equal(r.dateText, "Oct 31");
  assert.equal(formatClock("nope").time, "--:--");
});
