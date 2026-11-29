import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { deserializeProgress } from '../src/game/progress.js';
import { QUEST_IDS } from '../src/game/quests.js';
import { shouldRestoreMira } from '../src/game/teamRestore.js';

// Feature: hallowin-chapters-4-6-ending, Property 11: The team page restores Mira exactly after Ending_A
// **Validates: Requirements 17.1, 17.2, 17.3**

const RUNS = { numRuns: 300 };

// --- Field generators ---
const hint = fc.integer({ min: 0, max: 3 });
const ids = fc.array(fc.oneof(fc.constantFrom(...QUEST_IDS), fc.string()), { maxLength: 6 });

// Fields each save version adds on top of the previous one.
const V1 = {
  bootSeen: fc.boolean(),
  stickyDismissed: fc.boolean(),
  hintLevel: hint,
  tutorialComplete: fc.boolean(),
  calmMode: fc.boolean(),
};
const V2 = { ...V1, chapter1Complete: fc.boolean(), chapter1HintLevel: hint };
const V3 = { ...V2, shownQuestIds: ids };
const V4 = {
  ...V3,
  chapter2Complete: fc.boolean(),
  chapter2HintLevel: hint,
  chapter3Complete: fc.boolean(),
  chapter3HintLevel: hint,
};
// Version 5 fields without endingChosen (the chapter flags are arbitrary).
const V5_BASE = {
  ...V4,
  chapter4Complete: fc.boolean(),
  chapter4HintLevel: hint,
  chapter5Complete: fc.boolean(),
  chapter5HintLevel: hint,
  chapter6Complete: fc.boolean(),
  chapter6HintLevel: hint,
};
const FIELDS_BY_VERSION = { 1: V1, 2: V2, 3: V3, 4: V4 };

// Values that are not a valid Ending_Choice and stay the same through JSON.
const invalidEnding = fc.oneof(
  fc.constantFrom('a', 'b', ' A', 'A ', 'AB', 'Ending_A', '', 'null', 0, 1, true, false, [], {}),
  fc.string().filter((s) => s !== 'A' && s !== 'B'),
  fc.integer(),
  fc.constant(['A']),
  fc.constant({ endingChosen: 'A' }),
  fc.constant(undefined), // dropped by JSON.stringify: the field is missing
);

// --- Tagged raw-save generators: { kind, raw, expected } ---
// expected is the independent answer per kind; 'oracle' means use expectFromSpec.

const arbitraryString = fc.string().map((raw) => ({ kind: 'string', raw, expected: 'oracle' }));
const arbitraryJson = fc.json().map((raw) => ({ kind: 'json', raw, expected: 'oracle' }));

// Valid v1 to v4 saves, sometimes with a stray endingChosen "A" that must be ignored.
const legacySave = fc
  .integer({ min: 1, max: 4 })
  .chain((version) =>
    fc.tuple(
      fc.constant(version),
      fc.record(FIELDS_BY_VERSION[version]),
      fc.option(fc.constantFrom('A', 'B'), { nil: undefined }),
    ),
  )
  .map(([version, fields, stray]) => {
    const save = { version, ...fields };
    if (stray !== undefined) save.endingChosen = stray;
    return { kind: 'legacy', raw: JSON.stringify(save), expected: false };
  });

// Valid v5 saves: restore exactly when endingChosen is "A".
const v5Save = fc
  .tuple(fc.record(V5_BASE), fc.constantFrom('A', 'B', null))
  .map(([fields, ending]) => ({
    kind: `v5-${ending}`,
    raw: JSON.stringify({ version: 5, ...fields, endingChosen: ending }),
    expected: ending === 'A',
  }));

// v5 saves whose endingChosen is invalid: the save falls back to defaults.
const v5InvalidEnding = fc
  .tuple(fc.record(V5_BASE), invalidEnding)
  .map(([fields, ending]) => ({
    kind: 'v5-invalid',
    raw: JSON.stringify({ version: 5, ...fields, endingChosen: ending }),
    expected: false,
  }));

// A valid Ending_A save string, used to build non-string look-alikes.
const ENDING_A_OBJECT = {
  version: 5, bootSeen: true, stickyDismissed: true, hintLevel: 0, tutorialComplete: true,
  chapter1Complete: true, chapter1HintLevel: 0, chapter2Complete: true, chapter2HintLevel: 0,
  chapter3Complete: true, chapter3HintLevel: 0, chapter4Complete: true, chapter4HintLevel: 0,
  chapter5Complete: true, chapter5HintLevel: 0, chapter6Complete: true, chapter6HintLevel: 0,
  endingChosen: 'A', shownQuestIds: [], calmMode: false,
};
const ENDING_A_RAW = JSON.stringify(ENDING_A_OBJECT);

// Non-string values, including look-alikes of a valid Ending_A save.
const nonString = fc
  .oneof(
    fc.anything().filter((v) => typeof v !== 'string'),
    fc.constantFrom(
      undefined, null, 0, NaN, true, [], {},
      ENDING_A_OBJECT,
      [ENDING_A_RAW],
      new String(ENDING_A_RAW), // boxed string: typeof is "object"
      { toString: () => ENDING_A_RAW },
      { toString() { throw new Error('boom'); }, valueOf() { throw new Error('boom'); } },
      Symbol('save'),
      10n,
      () => ENDING_A_RAW,
    ),
  )
  .map((raw) => ({ kind: 'non-string', raw, expected: false }));

const anyRaw = fc.oneof(
  arbitraryString,
  arbitraryJson,
  legacySave,
  v5Save,
  v5InvalidEnding,
  nonString,
);

// --- Independent oracle written from Requirements 16 and 17 ---
const isBool = (v) => v === true || v === false;
const isHintValue = (v) => v === 0 || v === 1 || v === 2 || v === 3;
const BOOL_KEYS = [
  'bootSeen', 'stickyDismissed', 'tutorialComplete', 'calmMode', 'chapter1Complete',
  'chapter2Complete', 'chapter3Complete', 'chapter4Complete', 'chapter5Complete', 'chapter6Complete',
];
const HINT_KEYS = [
  'hintLevel', 'chapter1HintLevel', 'chapter2HintLevel', 'chapter3HintLevel',
  'chapter4HintLevel', 'chapter5HintLevel', 'chapter6HintLevel',
];

// True only for a string that parses to a valid version 5 save with endingChosen "A".
function expectFromSpec(raw) {
  if (typeof raw !== 'string') return false;
  let v;
  try {
    v = JSON.parse(raw);
  } catch {
    return false;
  }
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false;
  if (v.version !== 5 || v.endingChosen !== 'A') return false;
  if (!BOOL_KEYS.every((k) => isBool(v[k]))) return false;
  if (!HINT_KEYS.every((k) => isHintValue(v[k]))) return false;
  const list = v.shownQuestIds;
  if (!Array.isArray(list)) return false;
  for (let i = 0; i < list.length; i += 1) if (typeof list[i] !== 'string') return false;
  return true;
}

// Restore answer per the Property 11 wording (via the Progress_Store).
function expectFromProgress(raw) {
  return typeof raw === 'string' && deserializeProgress(raw).endingChosen === 'A';
}

test('Property 11: shouldRestoreMira never throws and is true exactly after Ending_A', () => {
  fc.assert(
    fc.property(anyRaw, ({ kind, raw, expected }) => {
      let got;
      assert.doesNotThrow(() => {
        got = shouldRestoreMira(raw);
      }, `kind ${kind}`);
      assert.equal(typeof got, 'boolean', `kind ${kind}`);
      // Matches the Progress_Store reading of the save.
      assert.equal(got, expectFromProgress(raw), `kind ${kind}`);
      // Matches the independent oracle.
      assert.equal(got, expectFromSpec(raw), `kind ${kind}`);
      // Matches the expected value for this generator kind.
      if (expected !== 'oracle') assert.equal(got, expected, `kind ${kind}`);
    }),
    RUNS,
  );
});

test('Property 11: every kind of raw save is generated', () => {
  const seen = new Set();
  fc.assert(
    fc.property(anyRaw, ({ kind }) => {
      seen.add(kind);
    }),
    RUNS,
  );
  for (const kind of ['string', 'json', 'legacy', 'v5-A', 'v5-B', 'v5-null', 'v5-invalid', 'non-string']) {
    assert.ok(seen.has(kind), `generator kind ${kind} was not produced`);
  }
});
