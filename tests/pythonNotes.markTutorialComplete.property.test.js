// Feature: hallowin-python-notes, Property 7: markTutorialComplete changes only tutorialComplete in the session copy
// **Validates: Requirements 11.11, 11.12**
//
// Mounts the real Desktop on tests/fakeDom.js with a generated Session_Progress
// (valid version 8 Progress, and plain objects with extra keys, missing keys,
// or wrongly typed fields), then calls markTutorialComplete(). The session copy
// must match mergeProgress (valid) or a plain copy (anything else), with no
// save, no hook, and no focus move. After destroy() the call changes nothing.
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { mountDesktop } from "../src/os/desktop.js";
import {
  PROGRESS_KEYS,
  PROGRESS_VERSION,
  SCARE_IDS,
  defaultProgress,
  isCurrentProgress,
  mergeProgress,
} from "../src/game/progress.js";
import { QUEST_IDS } from "../src/game/quests.js";
import { THOUGHT_IDS } from "../src/game/thoughts.js";
import { applyCalmMode } from "../src/os/controls.js";
import { makeDoc } from "./fakeDom.js";

// Every callback option the Desktop may call: quest hooks, scare requests,
// ending and reset callbacks, and the solve stub.
const HOOKS = [
  "onDesktopShown",
  "onAppOpened",
  "onDiaryOpenedAfterSolve",
  "onFileOpenedAfterSolve",
  "onDialogOpen",
  "onDialogClose",
  "onCountdownEnded",
  "onEndingChosen",
  "onReset",
  "onSolved",
  "requestWallpaperScare",
  "requestCorvinMessage",
  "requestCorvinSecond",
  "showSignInToast",
];

const BOOL_KEYS = [
  "bootSeen",
  "stickyDismissed",
  "tutorialComplete",
  "chapter1Complete",
  "chapter2Complete",
  "chapter3Complete",
  "chapter4Complete",
  "chapter5Complete",
  "chapter6Complete",
  "calmMode",
];
const HINT_KEYS = [
  "hintLevel",
  "chapter1HintLevel",
  "chapter2HintLevel",
  "chapter3HintLevel",
  "chapter4HintLevel",
  "chapter5HintLevel",
  "chapter6HintLevel",
];

// Fake Python_Runner: never used by this property, but keeps the Desktop
// from creating a real worker.
function makeRunner() {
  return {
    status: "ready",
    onStatusChange: null,
    run: () => Promise.resolve({ stdout: "" }),
    restart: () => Promise.resolve(),
  };
}

// Mounts a Desktop with counting saveProgress and counting hooks.
function mount(progress) {
  const doc = makeDoc();
  const live = doc.createElement("div");
  doc.getElementById = () => live;
  globalThis.document = doc;
  const root = doc.createElement("div");
  const counts = { saves: 0, loads: 0, hooks: 0, announces: 0 };
  const hooks = {};
  for (const name of HOOKS) hooks[name] = () => { counts.hooks += 1; };
  const desktop = mountDesktop(root, {
    doc,
    progress,
    runner: makeRunner(),
    loadProgress: () => { counts.loads += 1; return defaultProgress(); },
    saveProgress: () => { counts.saves += 1; },
    announce: () => { counts.announces += 1; },
    playSuccessChime: () => {},
    screen: () => ({ width: 1280, height: 720 }),
    renderers: { notes: () => {} },
    ...hooks,
  });
  return { doc, desktop, counts };
}

// --- Generators ---

const idList = (catalog) =>
  fc.array(fc.oneof(fc.constantFrom(...catalog), fc.string({ maxLength: 8 })), { maxLength: 6 });

// Any valid version 8 Progress (ids may hold unknown strings and duplicates).
const validArb = fc.record({
  version: fc.constant(PROGRESS_VERSION),
  ...Object.fromEntries(BOOL_KEYS.map((k) => [k, fc.boolean()])),
  ...Object.fromEntries(HINT_KEYS.map((k) => [k, fc.integer({ min: 0, max: 3 })])),
  endingChosen: fc.constantFrom("A", "B", null),
  shownQuestIds: idList(QUEST_IDS),
  shownThoughtIds: idList(THOUGHT_IDS),
  shownScareIds: fc.shuffledSubarray(SCARE_IDS),
  lastSeenAt: fc.oneof(fc.constant(null), fc.integer({ min: 0, max: 4102444800000 })),
});

// Extra keys outside PROGRESS_KEYS.
const extraArb = fc.dictionary(
  fc.string({ minLength: 1, maxLength: 8 }).filter((k) => !PROGRESS_KEYS.includes(k)),
  fc.anything(),
  { maxKeys: 4 },
);

// A value of the wrong type for `key`.
function wrongValueArb(key) {
  if (key === "version") {
    return fc.oneof(fc.integer({ min: -2, max: 10 }).filter((v) => v !== PROGRESS_VERSION), fc.string(), fc.constant(null));
  }
  if (BOOL_KEYS.includes(key)) return fc.oneof(fc.integer(), fc.string(), fc.constant(null), fc.constant(undefined));
  if (HINT_KEYS.includes(key)) return fc.oneof(fc.integer({ min: 4, max: 99 }), fc.integer({ min: -9, max: -1 }), fc.double(), fc.string(), fc.boolean());
  if (key === "endingChosen") return fc.oneof(fc.string().filter((s) => s !== "A" && s !== "B"), fc.integer(), fc.boolean());
  return fc.oneof(fc.string(), fc.integer(), fc.constant(null), fc.array(fc.integer(), { maxLength: 3 }), fc.dictionary(fc.string(), fc.string(), { maxKeys: 2 }));
}

// A valid Progress with some keys removed, some keys set to a wrong type,
// and some extra keys added.
const unusualArb = fc
  .record({
    base: validArb,
    extra: extraArb,
    drop: fc.subarray(PROGRESS_KEYS),
    wrongKeys: fc.subarray(PROGRESS_KEYS, { maxLength: 4 }),
  })
  .chain(({ base, extra, drop, wrongKeys }) =>
    fc.tuple(...wrongKeys.map(wrongValueArb)).map((values) => {
      const p = { ...base, ...extra };
      for (const k of drop) delete p[k];
      wrongKeys.forEach((k, i) => { p[k] = values[i]; });
      return p;
    }),
  );

const progressArb = fc.oneof(
  { weight: 3, arbitrary: validArb },
  { weight: 2, arbitrary: fc.tuple(validArb, extraArb).map(([p, e]) => ({ ...p, ...e })) },
  { weight: 4, arbitrary: unusualArb },
  { weight: 1, arbitrary: fc.object({ maxKeys: 5 }) },
);

// --- Property ---

test("Property 7: markTutorialComplete changes only tutorialComplete in the session copy", () => {
  mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  let validSeen = 0;
  let unusualSeen = 0;
  try {
    fc.assert(
      fc.property(progressArb, fc.boolean(), (p, destroyFirst) => {
        const current = isCurrentProgress(p);
        if (current) validSeen += 1;
        else unusualSeen += 1;
        const { doc, desktop, counts } = mount(p);
        try {
          if (destroyFirst) desktop.destroy();
          const before = desktop.getProgress();
          const beforeSnapshot = structuredClone(before);
          const inputSnapshot = structuredClone(p);
          const focusBefore = doc.activeElement;
          counts.saves = 0;
          counts.loads = 0;
          counts.hooks = 0;
          counts.announces = 0;

          assert.doesNotThrow(() => desktop.markTutorialComplete());

          const after = desktop.getProgress();
          if (destroyFirst) {
            // No-op after destroy(): same object, same contents.
            assert.equal(after, before);
            assert.deepStrictEqual(after, beforeSnapshot);
          } else {
            const expected = current
              ? mergeProgress(inputSnapshot, { tutorialComplete: true })
              : { ...inputSnapshot, tutorialComplete: true };
            assert.deepStrictEqual(after, expected);
            assert.equal(after.tutorialComplete, true);
            if (!current) {
              // Every other own field keeps its value.
              for (const key of Object.keys(inputSnapshot)) {
                if (key !== "tutorialComplete") assert.deepStrictEqual(after[key], inputSnapshot[key]);
              }
            }
          }
          // The generated object passed as opts.progress is never mutated.
          assert.deepStrictEqual(p, inputSnapshot);
          assert.equal(counts.saves, 0, "no saveProgress call");
          assert.equal(counts.loads, 0, "no loadProgress call");
          assert.equal(counts.hooks, 0, "no hook fired");
          assert.equal(counts.announces, 0, "no announcement");
          assert.equal(doc.activeElement, focusBefore, "focus unchanged");
        } finally {
          desktop.destroy();
          applyCalmMode(false);
        }
      }),
      { numRuns: 200 },
    );
  } finally {
    mock.timers.reset();
  }
  // Both oracle branches were exercised.
  assert.ok(validSeen > 0, "some valid version 8 Progress generated");
  assert.ok(unusualSeen > 0, "some unusual objects generated");
});
