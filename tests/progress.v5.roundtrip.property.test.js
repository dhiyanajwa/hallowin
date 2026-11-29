import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import {
  PROGRESS_KEYS,
  PROGRESS_VERSION,
  serializeProgress,
  deserializeProgress,
} from '../src/game/progress.js';
import { QUEST_IDS } from '../src/game/quests.js';

const hintArb = fc.integer({ min: 0, max: 3 });

// Any valid version 5 Progress, fields in PROGRESS_KEYS order.
// shownQuestIds is a shuffled subarray of QUEST_IDS: catalog ids only and no
// duplicates, so normalizeShownIds keeps it unchanged (order included).
const v5Arb = fc.record({
  version: fc.constant(5),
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
  calmMode: fc.boolean(),
});

// Feature: hallowin-chapters-4-6-ending, Property 8: Version 5 Progress round-trips
// **Validates: Requirements 16.5, 16.8**
test('Property 8: version 5 progress round-trips and re-serializes to the same string', () => {
  assert.equal(PROGRESS_VERSION, 5);
  fc.assert(
    fc.property(v5Arb, (p) => {
      const json = serializeProgress(p);
      const loaded = deserializeProgress(json);
      // Deserialize after serialize gives back the input.
      assert.deepEqual(loaded, p);
      // Serializing again gives the same string.
      assert.equal(serializeProgress(loaded), json);
      // The save holds exactly the known keys, in order.
      assert.deepEqual(Object.keys(JSON.parse(json)), [...PROGRESS_KEYS]);
    }),
    { numRuns: 200 }
  );
});
