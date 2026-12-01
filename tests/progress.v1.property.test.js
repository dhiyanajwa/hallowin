import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { migrateProgress } from '../src/game/progress.js';

// Feature: hallowin-phase2-desktop, Property 25: v1 to v2 migration keeps fields
// **Validates: Requirements 12.3**
const v1Arb = fc.record({
  version: fc.constant(1),
  bootSeen: fc.boolean(),
  stickyDismissed: fc.boolean(),
  hintLevel: fc.integer({ min: 0, max: 3 }),
  tutorialComplete: fc.boolean(),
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

test('Property 25: valid v1 keeps every value and new fields default', () => {
  fc.assert(
    fc.property(v1Arb, (v1) => {
      assert.deepEqual(migrateProgress(v1), {
        ...v1,
        version: 8,
        chapter1Complete: false,
        chapter1HintLevel: 0,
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
        shownQuestIds: expectedNoteCatchUp(v1),
        shownThoughtIds: expectedCatchUp(v1),
        shownScareIds: [],
        lastSeenAt: null,
      });
    }),
    { numRuns: 100 },
  );
});
