// Unit tests for the pure Fourth_Wall_Rules module: exact constants, the
// Late_Night_Window, the Absence_Threshold edges, Previous_Seen_At reading,
// the glitch row pick, the Ghost_Cursor start point, and the once-only check.
// **Validates: Requirements 4.11, 5.3, 5.4, 12.1**
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as rules from "../src/game/fourthWallRules.js";
import { SCARE_IDS as PROGRESS_SCARE_IDS } from "../src/game/progress.js";

const {
  isLateNightHour,
  isLongAbsence,
  readPreviousSeenAt,
  pickGlitchIndex,
  ghostStartPoint,
  mayStartOnceOnly,
} = rules;

const RULES_PATH = fileURLToPath(new URL("../src/game/fourthWallRules.js", import.meta.url));

// ---- Constants ------------------------------------------------------------------

test("constants have the exact values of the design", () => {
  assert.equal(rules.GLITCH_IDLE_MS, 3000);
  assert.equal(rules.GLITCH_DURATION_MS, 400);
  assert.equal(rules.GHOST_IDLE_MS, 20000);
  assert.equal(rules.DRIFT_TIME_MS, 2000);
  assert.equal(rules.GHOST_PAUSE_MS, 500);
  assert.equal(rules.REDUCED_WAIT_MS, 1000);
  assert.equal(rules.ABSENCE_THRESHOLD_MS, 43200000);
  assert.equal(rules.COME_BACK_TITLE, "come back...");
  assert.equal(rules.GLITCH_NAME, "n_corvin");
  assert.equal(rules.LATE_NIGHT_MESSAGE, "Up late again? So was she.");
  assert.equal(rules.TAB_TITLE_MIN_LEVEL, 2);
  assert.equal(rules.FILE_GLITCH_MIN_LEVEL, 2);
  assert.equal(rules.GHOST_MIN_LEVEL, 4);
  assert.equal(rules.GHOST_MAX_CANCELLED, 2);
});

test("SCARE_IDS is re-exported from progress.js unchanged", () => {
  assert.equal(rules.SCARE_IDS, PROGRESS_SCARE_IDS);
  assert.deepStrictEqual([...rules.SCARE_IDS], ["fileGlitch", "lateNight", "ghostCursor"]);
});

// ---- isLateNightHour (R4.11) ----------------------------------------------------

test("isLateNightHour is true for hours 0 to 3", () => {
  for (const hour of [0, 1, 2, 3]) assert.equal(isLateNightHour(hour), true, `hour ${hour}`);
});

test("isLateNightHour is false for 23, 4, other hours, NaN, and non-numbers", () => {
  for (let hour = 4; hour <= 23; hour++) assert.equal(isLateNightHour(hour), false, `hour ${hour}`);
  for (const bad of [NaN, -1, 1.5, Infinity, "1", null, undefined, {}, [], true]) {
    assert.equal(isLateNightHour(bad), false, `value ${String(bad)}`);
  }
});

// ---- isLongAbsence (R5.3, R5.4) -------------------------------------------------

test("isLongAbsence is false at 43,199,999 ms and true at 43,200,000 ms", () => {
  const prev = 1_700_000_000_000;
  assert.equal(isLongAbsence(prev, prev + 43_199_999), false);
  assert.equal(isLongAbsence(prev, prev + 43_200_000), true);
  assert.equal(isLongAbsence(prev, prev + 100_000_000), true);
  assert.equal(isLongAbsence(prev, prev), false);
  assert.equal(isLongAbsence(prev, prev - 43_200_000), false);
});

test("isLongAbsence is false for null and non-finite inputs", () => {
  const now = 1_700_000_000_000;
  for (const bad of [null, undefined, NaN, Infinity, -Infinity, "0", {}]) {
    assert.equal(isLongAbsence(bad, now), false, `prev ${String(bad)}`);
    assert.equal(isLongAbsence(0, bad), false, `now ${String(bad)}`);
  }
});

// ---- readPreviousSeenAt ---------------------------------------------------------

test("readPreviousSeenAt returns null for missing or invalid values", () => {
  for (const bad of [undefined, null, 0, "x", {}, { lastSeenAt: null }, { lastSeenAt: "123" },
    { lastSeenAt: NaN }, { lastSeenAt: Infinity }, { lastSeenAt: -Infinity }]) {
    assert.equal(readPreviousSeenAt(bad), null);
  }
  const throwing = { get lastSeenAt() { throw new Error("boom"); } };
  assert.equal(readPreviousSeenAt(throwing), null);
});

test("readPreviousSeenAt returns a finite lastSeenAt as is", () => {
  assert.equal(readPreviousSeenAt({ lastSeenAt: 0 }), 0);
  assert.equal(readPreviousSeenAt({ lastSeenAt: 1_700_000_000_000 }), 1_700_000_000_000);
});

// ---- pickGlitchIndex ------------------------------------------------------------

test("pickGlitchIndex returns -1 with 0 rows or invalid input", () => {
  assert.equal(pickGlitchIndex(0, 0), -1);
  assert.equal(pickGlitchIndex(0, 0.5), -1);
  assert.equal(pickGlitchIndex(-1, 0.5), -1);
  assert.equal(pickGlitchIndex(2.5, 0.5), -1);
  assert.equal(pickGlitchIndex("3", 0.5), -1);
  assert.equal(pickGlitchIndex(3, NaN), -1);
  assert.equal(pickGlitchIndex(3, undefined), -1);
});

test("pickGlitchIndex maps random 0 to 0 and values near 1 to the last row", () => {
  assert.equal(pickGlitchIndex(5, 0), 0);
  assert.equal(pickGlitchIndex(5, 0.5), 2);
  assert.equal(pickGlitchIndex(5, 0.9999999999999999), 4);
  assert.equal(pickGlitchIndex(5, 1), 4);
  assert.equal(pickGlitchIndex(5, 7), 4);
  assert.equal(pickGlitchIndex(5, -0.5), 0);
  assert.equal(pickGlitchIndex(1, 0.99), 0);
});

// ---- ghostStartPoint ------------------------------------------------------------

// True when { x, y } lies on the edge of a w x h area with (0,0) at top-left.
function onEdge(point, w, h) {
  const inside = point.x >= 0 && point.x <= w && point.y >= 0 && point.y <= h;
  const edge = point.x === 0 || point.x === w || point.y === 0 || point.y === h;
  return inside && edge;
}

test("ghostStartPoint maps known random values around the perimeter", () => {
  const area = { width: 100, height: 50 };
  assert.deepStrictEqual(ghostStartPoint(0, area), { x: 0, y: 0 });
  assert.deepStrictEqual(ghostStartPoint(0.25, area), { x: 75, y: 0 });
  assert.deepStrictEqual(ghostStartPoint(0.5, area), { x: 100, y: 50 });
  assert.deepStrictEqual(ghostStartPoint(0.75, area), { x: 25, y: 50 });
  assert.deepStrictEqual(ghostStartPoint(1, area), { x: 0, y: 0 });
});

test("ghostStartPoint always stays on the Work_Area edge", () => {
  const areas = [{ width: 100, height: 50 }, { width: 1280, height: 720 }, { width: 1, height: 999 }];
  for (const { width, height } of areas) {
    for (let i = 0; i <= 1000; i++) {
      const random = i / 1000;
      const point = ghostStartPoint(random, { width, height });
      assert.ok(onEdge(point, width, height), `random ${random} area ${width}x${height}: ${JSON.stringify(point)}`);
    }
    for (const random of [-5, -0.1, 0.9999999999999999, 1.5, 42]) {
      const point = ghostStartPoint(random, { width, height });
      assert.ok(onEdge(point, width, height), `clamped random ${random}: ${JSON.stringify(point)}`);
    }
  }
});

test("ghostStartPoint returns null for invalid input", () => {
  const area = { width: 100, height: 50 };
  assert.equal(ghostStartPoint(NaN, area), null);
  assert.equal(ghostStartPoint("0.5", area), null);
  for (const bad of [null, undefined, {}, { width: 100 }, { width: -1, height: 50 },
    { width: 100, height: NaN }, { width: Infinity, height: 50 }, "100x50"]) {
    assert.equal(ghostStartPoint(0.5, bad), null, JSON.stringify(bad));
  }
});

// ---- mayStartOnceOnly -----------------------------------------------------------

test("mayStartOnceOnly is true without the id and false with it", () => {
  for (const id of rules.SCARE_IDS) {
    assert.equal(mayStartOnceOnly(id, []), true);
    assert.equal(mayStartOnceOnly(id, rules.SCARE_IDS.filter((x) => x !== id)), true);
    assert.equal(mayStartOnceOnly(id, [id]), false);
    assert.equal(mayStartOnceOnly(id, [...rules.SCARE_IDS]), false);
  }
});

test("mayStartOnceOnly is false for an unknown id or a non-array list", () => {
  assert.equal(mayStartOnceOnly("tabTitle", []), false);
  assert.equal(mayStartOnceOnly(undefined, []), false);
  for (const bad of [null, undefined, "fileGlitch", {}, new Set()]) {
    assert.equal(mayStartOnceOnly("fileGlitch", bad), false);
  }
});

// ---- Module purity (R12.1) ------------------------------------------------------

test("module loads under Node with no DOM", () => {
  assert.equal(typeof globalThis.document, "undefined");
  assert.equal(typeof globalThis.window, "undefined");
  assert.equal(typeof isLateNightHour, "function");
});

test("fourthWallRules.js imports only ./progress.js", () => {
  const src = readFileSync(RULES_PATH, "utf8");
  const specifiers = [...src.matchAll(/^\s*(?:import|export)\b[^;]*?\bfrom\s*['"]([^'"]+)['"]/gm)]
    .map((m) => m[1]);
  const bare = [...src.matchAll(/^\s*import\s*['"]([^'"]+)['"]/gm)].map((m) => m[1]);
  const dynamic = [...src.matchAll(/\bimport\s*\(/g)];
  assert.ok(specifiers.length > 0);
  assert.deepStrictEqual([...new Set([...specifiers, ...bare])], ["./progress.js"]);
  assert.equal(dynamic.length, 0);
});
