import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import {
  PROGRESS_KEYS,
  deserializeProgress,
  migrateProgress,
  normalizeShownIds,
} from '../src/game/progress.js';
import { QUEST_IDS } from '../src/game/quests.js';

// Feature: hallowin-chapters-4-6-ending, Property 7: Older saves migrate to version 6 without losing a field
// **Validates: Requirements 16.3, 16.4**

const RUNS = { numRuns: 200 };

// The seven version 5 fields, always at their defaults after migrating an older save.
const LATE_DEFAULTS = Object.freeze({
  chapter4Complete: false,
  chapter4HintLevel: 0,
  chapter5Complete: false,
  chapter5HintLevel: 0,
  chapter6Complete: false,
  chapter6HintLevel: 0,
  endingChosen: null,
});

// Version 4 fields that versions 1 to 3 do not have (Phase 4 defaults).
const CHAPTER2_3_DEFAULTS = Object.freeze({
  chapter2Complete: false,
  chapter2HintLevel: 0,
  chapter3Complete: false,
  chapter3HintLevel: 0,
});

// --- Generators ---------------------------------------------------------

const hint = fc.integer({ min: 0, max: 3 });

// Catalog ids mixed with unknown strings and repeats, so cleaning matters.
const shownIds = fc.array(fc.oneof(fc.constantFrom(...QUEST_IDS), fc.string()), { maxLength: 10 });

const v1Fields = fc.record({
  bootSeen: fc.boolean(),
  stickyDismissed: fc.boolean(),
  hintLevel: hint,
  tutorialComplete: fc.boolean(),
  calmMode: fc.boolean(),
});

const v1 = v1Fields.map((f) => ({ version: 1, ...f }));
const v2 = fc
  .tuple(v1Fields, fc.boolean(), hint)
  .map(([f, c1, h1]) => ({ version: 2, ...f, chapter1Complete: c1, chapter1HintLevel: h1 }));
const v3 = fc.tuple(v2, shownIds).map(([s, ids]) => ({ ...s, version: 3, shownQuestIds: ids }));
const v4 = fc
  .tuple(v3, fc.boolean(), hint, fc.boolean(), hint)
  .map(([s, c2, h2, c3, h3]) => ({
    ...s,
    version: 4,
    chapter2Complete: c2,
    chapter2HintLevel: h2,
    chapter3Complete: c3,
    chapter3HintLevel: h3,
  }));

// Unknown keys, plus fields a save of that version does not have yet
// (including valid-looking version 5 values). Migration must ignore them.
const strayValue = fc.oneof(
  fc.boolean(),
  hint,
  fc.constantFrom('A', 'B', null),
  fc.array(fc.constantFrom(...QUEST_IDS)),
  fc.jsonValue(),
);
const unknownKey = fc.string().filter((k) => !PROGRESS_KEYS.includes(k) && k !== '__proto__');
const strays = (laterKeys) =>
  fc.dictionary(fc.oneof(unknownKey, fc.constantFrom(...laterKeys)), strayValue, { maxKeys: 4 });

const LATE_KEYS = Object.keys(LATE_DEFAULTS);
const V4_LATER = LATE_KEYS;
const V3_LATER = [...Object.keys(CHAPTER2_3_DEFAULTS), ...LATE_KEYS];
const V2_LATER = ['shownQuestIds', ...V3_LATER];
const V1_LATER = ['chapter1Complete', 'chapter1HintLevel', ...V2_LATER];

// Strays go first so the real save fields always win.
const withStrays = (saveArb, laterKeys) =>
  fc.tuple(saveArb, strays(laterKeys)).map(([save, extra]) => Object.assign({}, extra, save));

// --- Expected results ---------------------------------------------------

// Independent copy of the R8.1 catch-up table (not catchUpIds), in catalog
// order: each Thought with the lowest Chapter_Level that catches it up.
// `t-desktop` also holds when tutorialComplete is exactly true.
const CATCH_UP_TABLE = [
  ['t-desktop', 1],
  ['t-diary', 1],
  ['t-teamlink', 1],
  ['t-messages', 2],
  ['t-underneath', 2],
  ['t-contacts', 3],
  ['t-checkaddress', 3],
  ['t-private', 4],
  ['t-lookdeeper', 4],
  ['t-doorlog', 5],
  ['t-trace', 6],
  ['t-choice', 6],
];

// Chapter_Level chain rule: stop at the first flag that is not exactly true.
function chapterLevelOf(p) {
  let level = 0;
  while (level < 6 && p[`chapter${level + 1}Complete`] === true) level += 1;
  return level;
}

// Expected Catch_Up_Ids of a migrated object, in catalog order.
function expectedCatchUp(p) {
  const level = chapterLevelOf(p);
  return CATCH_UP_TABLE.filter(
    ([id, min]) => level >= min || (id === 't-desktop' && p.tutorialComplete === true),
  ).map(([id]) => id);
}

// Independent copy of the Requirement 2.1 note unlock table (hallowin-python-notes):
// each Note_Quest id with the lowest Chapter_Level that unlocks its Note.
// Every Note also needs tutorialComplete === true.
const NOTE_TABLE = [
  ['note-print', 0],
  ['note-variables', 1],
  ['note-slicing', 2],
  ['note-lists', 3],
  ['note-loops', 4],
  ['note-if-else', 5],
  ['note-functions', 6],
];

// Stored ids followed by the missing Note_Catch_Up_Ids, in catalog order.
function withNoteCatchUp(p, ids) {
  const level = chapterLevelOf(p);
  const notes = NOTE_TABLE.filter(([, min]) => p.tutorialComplete === true && level >= min)
    .map(([id]) => id)
    .filter((id) => !ids.includes(id));
  return [...ids, ...notes];
}

// Expected v8 object, keys in PROGRESS_KEYS order.
function expectedV6(save, chapter1, chapters23, shownQuestIds) {
  const out = {
    version: 8,
    bootSeen: save.bootSeen,
    stickyDismissed: save.stickyDismissed,
    hintLevel: save.hintLevel,
    tutorialComplete: save.tutorialComplete,
    chapter1Complete: chapter1.chapter1Complete,
    chapter1HintLevel: chapter1.chapter1HintLevel,
    chapter2Complete: chapters23.chapter2Complete,
    chapter2HintLevel: chapters23.chapter2HintLevel,
    chapter3Complete: chapters23.chapter3Complete,
    chapter3HintLevel: chapters23.chapter3HintLevel,
    ...LATE_DEFAULTS,
    shownQuestIds,
    shownThoughtIds: [],
    shownScareIds: [],
    lastSeenAt: null,
    calmMode: save.calmMode,
  };
  // Older saves gain the Catch_Up_Ids of their migrated fields (R7.5, R8.5).
  out.shownThoughtIds = expectedCatchUp(out);
  // v7: they also gain the missing Note_Catch_Up_Ids.
  out.shownQuestIds = withNoteCatchUp(out, out.shownQuestIds);
  return out;
}

// Checks migrateProgress and deserializeProgress against `expected`.
function checkMigration(save, expected) {
  const before = JSON.stringify(save);
  const migrated = migrateProgress(save);
  assert.deepStrictEqual(migrated, expected);
  assert.deepEqual(Object.keys(migrated), [...PROGRESS_KEYS]);
  assert.deepStrictEqual(deserializeProgress(before), expected);
  // Migration does not mutate its input.
  assert.equal(JSON.stringify(save), before);
}

// --- Properties ---------------------------------------------------------

test('Property 7: valid v4 keeps every field, cleans shownQuestIds, seven new fields default', () => {
  fc.assert(
    fc.property(withStrays(v4, V4_LATER), (save) => {
      const expected = expectedV6(save, save, save, normalizeShownIds(save.shownQuestIds));
      checkMigration(save, expected);
    }),
    RUNS,
  );
});

test('Property 7: valid v3 follows the v3 rules, seven new fields default', () => {
  fc.assert(
    fc.property(withStrays(v3, V3_LATER), (save) => {
      const expected = expectedV6(save, save, CHAPTER2_3_DEFAULTS, normalizeShownIds(save.shownQuestIds));
      checkMigration(save, expected);
    }),
    RUNS,
  );
});

test('Property 7: valid v2 follows the v2 rules, seven new fields default', () => {
  fc.assert(
    fc.property(withStrays(v2, V2_LATER), (save) => {
      checkMigration(save, expectedV6(save, save, CHAPTER2_3_DEFAULTS, []));
    }),
    RUNS,
  );
});

test('Property 7: valid v1 follows the v1 rules, seven new fields default', () => {
  fc.assert(
    fc.property(withStrays(v1, V1_LATER), (save) => {
      const chapter1 = { chapter1Complete: false, chapter1HintLevel: 0 };
      checkMigration(save, expectedV6(save, chapter1, CHAPTER2_3_DEFAULTS, []));
    }),
    RUNS,
  );
});
