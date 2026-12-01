import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import {
  PROGRESS_KEYS,
  PROGRESS_VERSION,
  SCARE_IDS,
  defaultProgress,
  migrateProgress,
  resetProgressObject,
} from '../src/game/progress.js';
import { QUEST_IDS } from '../src/game/quests.js';
import { THOUGHT_IDS } from '../src/game/thoughts.js';

const hintArb = fc.integer({ min: 0, max: 3 });

// Any valid version 8 Progress, fields in PROGRESS_KEYS order.
// shownQuestIds and shownThoughtIds are shuffled subarrays of QUEST_IDS and
// THOUGHT_IDS (catalog ids, no duplicates).
const v6Arb = fc.record({
  version: fc.constant(8),
  bootSeen: fc.boolean(),
  stickyDismissed: fc.boolean(),
  hintLevel: hintArb,
  tutorialComplete: fc.boolean(),
  chapter1Complete: fc.boolean(),
  chapter1HintLevel: hintArb,
  chapter2Complete: fc.boolean(),
  chapter2HintLevel: hintArb,
  chapter3Complete: fc.boolean(),
  chapter3HintLevel: hintArb,
  chapter4Complete: fc.boolean(),
  chapter4HintLevel: hintArb,
  chapter5Complete: fc.boolean(),
  chapter5HintLevel: hintArb,
  chapter6Complete: fc.boolean(),
  chapter6HintLevel: hintArb,
  endingChosen: fc.constantFrom('A', 'B', null),
  shownQuestIds: fc.shuffledSubarray([...QUEST_IDS]),
  shownThoughtIds: fc.shuffledSubarray([...THOUGHT_IDS]),
  shownScareIds: fc.shuffledSubarray(SCARE_IDS),
  lastSeenAt: fc.oneof(fc.constant(null), fc.integer({ min: 0, max: 4102444800000 })),
  calmMode: fc.boolean(),
});

// Every chapter flag and every hint level, listed locally.
const FLAG_KEYS = [
  'bootSeen',
  'stickyDismissed',
  'tutorialComplete',
  'chapter1Complete',
  'chapter2Complete',
  'chapter3Complete',
  'chapter4Complete',
  'chapter5Complete',
  'chapter6Complete',
];
const LEVEL_KEYS = [
  'hintLevel',
  'chapter1HintLevel',
  'chapter2HintLevel',
  'chapter3HintLevel',
  'chapter4HintLevel',
  'chapter5HintLevel',
  'chapter6HintLevel',
];

// Feature: hallowin-chapters-4-6-ending, Property 9: Reset keeps only Calm_Mode
// **Validates: Requirements 16.12**
test('Property 9: resetProgressObject(p) deep-equals defaultProgress(p.calmMode) for valid v8 Progress', () => {
  assert.equal(PROGRESS_VERSION, 8);
  fc.assert(
    fc.property(v6Arb, (p) => {
      // The generated object is valid v8: migration keeps it unchanged.
      assert.deepStrictEqual(migrateProgress(p), p);
      const before = structuredClone(p);

      const out = resetProgressObject(p);

      // Same as a fresh game with the player's Calm_Mode.
      assert.deepStrictEqual(out, defaultProgress(p.calmMode));
      assert.deepEqual(Object.keys(out), [...PROGRESS_KEYS]);

      // Literal field checks (not only through defaultProgress).
      assert.equal(out.version, 8);
      for (const key of FLAG_KEYS) assert.equal(out[key], false, key);
      for (const key of LEVEL_KEYS) assert.equal(out[key], 0, key);
      assert.equal(out.endingChosen, null);
      assert.deepStrictEqual(out.shownQuestIds, []);
      assert.deepStrictEqual(out.shownThoughtIds, []);
      assert.equal(out.calmMode, p.calmMode);

      // Input is not mutated and the result shares no array with it.
      assert.deepStrictEqual(p, before);
      assert.notEqual(out, p);
      assert.notEqual(out.shownQuestIds, p.shownQuestIds);
      assert.notEqual(out.shownThoughtIds, p.shownThoughtIds);
    }),
    { numRuns: 200 }
  );
});
