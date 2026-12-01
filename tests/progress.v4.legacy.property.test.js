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

// Feature: hallowin-chapters-2-3, Property 9: Older saves migrate to version 4 without losing a field
// **Validates: Requirements 10.3, 10.4, 10.5**

const RUNS = { numRuns: 200 };

// New version 4 and version 5 fields, always at their defaults after migrating an older save.
const NEW_DEFAULTS = Object.freeze({
  chapter2Complete: false,
  chapter2HintLevel: 0,
  chapter3Complete: false,
  chapter3HintLevel: 0,
  chapter4Complete: false,
  chapter4HintLevel: 0,
  chapter5Complete: false,
  chapter5HintLevel: 0,
  chapter6Complete: false,
  chapter6HintLevel: 0,
  endingChosen: null,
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

// Unknown keys, plus fields a save of that version does not have yet.
// Migration must ignore them and use defaults instead.
const strayValue = fc.oneof(fc.boolean(), hint, fc.array(fc.constantFrom(...QUEST_IDS)), fc.jsonValue());
const unknownKey = fc.string().filter((k) => !PROGRESS_KEYS.includes(k) && k !== '__proto__');
const strays = (laterKeys) =>
  fc.dictionary(fc.oneof(unknownKey, fc.constantFrom(...laterKeys)), strayValue, { maxKeys: 4 });

const V1_LATER = ['chapter1Complete', 'chapter1HintLevel', 'shownQuestIds', ...Object.keys(NEW_DEFAULTS)];
const V2_LATER = ['shownQuestIds', ...Object.keys(NEW_DEFAULTS)];
const V3_LATER = Object.keys(NEW_DEFAULTS);

// Strays go first so the real save fields always win.
const withStrays = (saveArb, laterKeys) =>
  fc.tuple(saveArb, strays(laterKeys)).map(([save, extra]) => Object.assign({}, extra, save));

// --- Catch-up oracle ----------------------------------------------------

// Independent copy of the R8.1 table: thought id -> minimum Chapter_Level.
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

// Chapter_Level chain rule: count flags that are exactly true, in order, until one is not.
function oracleLevel(p) {
  let level = 0;
  for (let n = 1; n <= 6; n += 1) {
    if (p[`chapter${n}Complete`] !== true) break;
    level = n;
  }
  return level;
}

// Expected Catch_Up_Ids of migrated fields, in table order.
function oracleCatchUp(p) {
  const level = oracleLevel(p);
  return CATCH_UP_TABLE.filter(
    ([id, min]) => level >= min || (id === 't-desktop' && p.tutorialComplete === true),
  ).map(([id]) => id);
}

// Independent copy of the Requirement 2.1 note table: Note_Quest id -> minimum Chapter_Level.
// Every note also needs tutorialComplete exactly true.
const NOTE_TABLE = [
  ['note-print', 0],
  ['note-variables', 1],
  ['note-slicing', 2],
  ['note-lists', 3],
  ['note-loops', 4],
  ['note-if-else', 5],
  ['note-functions', 6],
];

// Expected Note_Catch_Up_Ids of migrated fields, in catalog order.
function oracleNoteCatchUp(p) {
  if (p.tutorialComplete !== true) return [];
  const level = oracleLevel(p);
  return NOTE_TABLE.filter(([, min]) => level >= min).map(([id]) => id);
}

// --- Expected results ---------------------------------------------------

// Expected v8 object, keys in PROGRESS_KEYS order.
function expectedV7(save, chapter1, shownQuestIds) {
  const expected = {
    version: 8,
    bootSeen: save.bootSeen,
    stickyDismissed: save.stickyDismissed,
    hintLevel: save.hintLevel,
    tutorialComplete: save.tutorialComplete,
    chapter1Complete: chapter1.chapter1Complete,
    chapter1HintLevel: chapter1.chapter1HintLevel,
    ...NEW_DEFAULTS,
    shownQuestIds,
    shownThoughtIds: [],
    shownScareIds: [],
    lastSeenAt: null,
    calmMode: save.calmMode,
  };
  // Catch-up is computed from the migrated fields, so stray later keys never count.
  expected.shownThoughtIds = oracleCatchUp(expected);
  // Cleaned stored ids, then the missing Note_Catch_Up_Ids.
  const missing = oracleNoteCatchUp(expected).filter((id) => !shownQuestIds.includes(id));
  expected.shownQuestIds = [...shownQuestIds, ...missing];
  return expected;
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

test('Property 9: valid v3 keeps every field, cleans shownQuestIds, new fields default', () => {
  fc.assert(
    fc.property(withStrays(v3, V3_LATER), (save) => {
      const expected = expectedV7(save, save, normalizeShownIds(save.shownQuestIds));
      checkMigration(save, expected);
    }),
    RUNS,
  );
});

test('Property 9: valid v2 keeps every field, shownQuestIds [], new fields default', () => {
  fc.assert(
    fc.property(withStrays(v2, V2_LATER), (save) => {
      checkMigration(save, expectedV7(save, save, []));
    }),
    RUNS,
  );
});

test('Property 9: valid v1 keeps every field, Chapter 1 defaults, shownQuestIds [], new fields default', () => {
  fc.assert(
    fc.property(withStrays(v1, V1_LATER), (save) => {
      const chapter1 = { chapter1Complete: false, chapter1HintLevel: 0 };
      checkMigration(save, expectedV7(save, chapter1, []));
    }),
    RUNS,
  );
});
