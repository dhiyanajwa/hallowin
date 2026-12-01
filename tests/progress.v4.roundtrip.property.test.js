import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import {
  PROGRESS_KEYS,
  SCARE_IDS,
  serializeProgress,
  deserializeProgress,
} from '../src/game/progress.js';
import { QUEST_IDS } from '../src/game/quests.js';
import { THOUGHT_IDS } from '../src/game/thoughts.js';

const hintArb = fc.integer({ min: 0, max: 3 });

// Any valid version 8 Progress, fields in the R16.2 key order.
const v4Arb = fc.record({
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
  chapter4HintLevel: fc.integer({ min: 0, max: 3 }),
  chapter5Complete: fc.boolean(),
  chapter5HintLevel: fc.integer({ min: 0, max: 3 }),
  chapter6Complete: fc.boolean(),
  chapter6HintLevel: fc.integer({ min: 0, max: 3 }),
  endingChosen: fc.constantFrom('A', 'B', null),
  shownQuestIds: fc.shuffledSubarray([...QUEST_IDS]),
  shownThoughtIds: fc.shuffledSubarray([...THOUGHT_IDS]),
  shownScareIds: fc.shuffledSubarray(SCARE_IDS),
  lastSeenAt: fc.oneof(fc.constant(null), fc.integer({ min: 0, max: 4102444800000 })),
  calmMode: fc.boolean(),
});

// Feature: hallowin-chapters-2-3, Property 10: Version 4 progress round-trips
// **Validates: Requirements 10.2, 10.6, 10.9**
test('Property 10: version 8 progress round-trips and re-serializes to the same string', () => {
  fc.assert(
    fc.property(v4Arb, (p) => {
      const json = serializeProgress(p);
      const loaded = deserializeProgress(json);
      assert.deepEqual(loaded, p);
      assert.equal(serializeProgress(loaded), json);
      // Serialized keys follow the R10.2 order.
      assert.deepEqual(Object.keys(JSON.parse(json)), [...PROGRESS_KEYS]);
    }),
    { numRuns: 200 }
  );
});
