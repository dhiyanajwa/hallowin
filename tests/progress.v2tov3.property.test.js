import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import {
  PROGRESS_KEYS,
  STORAGE_KEY,
  deserializeProgress,
  loadProgress,
  migrateProgress,
} from '../src/game/progress.js';

// Feature: hallowin-phase3-quest-notifications, Property 12: v2 to v3 migration keeps every field. For any valid version 2 object, migrateProgress returns the same field values with version: 8, default Chapter 2 to 6 fields and endingChosen, shownQuestIds equal to the Note_Catch_Up_Ids, shownThoughtIds equal to the Catch_Up_Ids of the save, shownScareIds: [], and lastSeenAt: null.
// **Validates: Requirements 9.2, 12.2**

// A valid Phase 2 save: every v2 field with a valid type and range.
const v2Arb = fc.record({
  version: fc.constant(2),
  bootSeen: fc.boolean(),
  stickyDismissed: fc.boolean(),
  hintLevel: fc.integer({ min: 0, max: 3 }),
  tutorialComplete: fc.boolean(),
  chapter1Complete: fc.boolean(),
  chapter1HintLevel: fc.integer({ min: 0, max: 3 }),
  calmMode: fc.boolean(),
});

// Independent oracle of the R8.1 Catch_Up_Condition table, in Thought_Catalog order.
const CHAPTER_FLAGS = [
  'chapter1Complete',
  'chapter2Complete',
  'chapter3Complete',
  'chapter4Complete',
  'chapter5Complete',
  'chapter6Complete',
];
const CATCH_UP_TABLE = [
  ['t-desktop', (p, level) => p.tutorialComplete === true || level >= 1],
  ['t-diary', (p, level) => level >= 1],
  ['t-teamlink', (p, level) => level >= 1],
  ['t-messages', (p, level) => level >= 2],
  ['t-underneath', (p, level) => level >= 2],
  ['t-contacts', (p, level) => level >= 3],
  ['t-checkaddress', (p, level) => level >= 3],
  ['t-private', (p, level) => level >= 4],
  ['t-lookdeeper', (p, level) => level >= 4],
  ['t-doorlog', (p, level) => level >= 5],
  ['t-trace', (p, level) => level >= 6],
  ['t-choice', (p, level) => level >= 6],
];

// Chapter_Level chain rule: count flags until the first one not exactly true.
function chapterLevel(p) {
  let level = 0;
  for (const flag of CHAPTER_FLAGS) {
    if (p[flag] !== true) break;
    level += 1;
  }
  return level;
}

const expectedCatchUp = (p) => {
  const level = chapterLevel(p);
  return CATCH_UP_TABLE.filter(([, holds]) => holds(p, level)).map(([id]) => id);
};

// Independent oracle of the python-notes R2.1 Note_Unlock_Rule table,
// as Note_Quest ids in Quest_Catalog order.
const NOTE_TABLE = [
  ['note-print', 0],
  ['note-variables', 1],
  ['note-slicing', 2],
  ['note-lists', 3],
  ['note-loops', 4],
  ['note-if-else', 5],
  ['note-functions', 6],
];

const expectedNoteCatchUp = (p) => {
  if (p.tutorialComplete !== true) return [];
  const level = chapterLevel(p);
  return NOTE_TABLE.filter(([, min]) => level >= min).map(([id]) => id);
};

// Expected v8 result: same values, version 8, default Chapter 2 to 6 fields
// and endingChosen, note catch-up shownQuestIds, catch-up shownThoughtIds,
// empty shownScareIds and null lastSeenAt.
// Keys in PROGRESS_KEYS order.
const expectedV7 = (v2) => ({
  version: 8,
  bootSeen: v2.bootSeen,
  stickyDismissed: v2.stickyDismissed,
  hintLevel: v2.hintLevel,
  tutorialComplete: v2.tutorialComplete,
  chapter1Complete: v2.chapter1Complete,
  chapter1HintLevel: v2.chapter1HintLevel,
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
  shownQuestIds: expectedNoteCatchUp(v2),
  shownThoughtIds: expectedCatchUp(v2),
  shownScareIds: [],
  lastSeenAt: null,
  calmMode: v2.calmMode,
});

// Runs fn with a fake localStorage that holds one raw saved string.
const withSavedString = (raw, fn) => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    writable: true,
    value: {
      getItem: (key) => (key === STORAGE_KEY ? raw : null),
      setItem() {},
      removeItem() {},
    },
  });
  try {
    return fn();
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  }
};

test('Property 12: valid v2 migrates to v8 keeping every value, with note catch-up shownQuestIds and catch-up shownThoughtIds', () => {
  fc.assert(
    fc.property(v2Arb, (v2) => {
      const expected = expectedV7(v2);
      const migrated = migrateProgress(v2);
      assert.deepEqual(migrated, expected);
      assert.deepEqual(Object.keys(migrated), [...PROGRESS_KEYS]);

      // Same result from the JSON and storage paths.
      const raw = JSON.stringify(v2);
      assert.deepEqual(deserializeProgress(raw), expected);
      assert.deepEqual(withSavedString(raw, () => loadProgress()), expected);

      // Migration does not mutate its input.
      assert.equal(v2.version, 2);
      assert.equal('shownQuestIds' in v2, false);
    }),
    { numRuns: 200 },
  );
});
