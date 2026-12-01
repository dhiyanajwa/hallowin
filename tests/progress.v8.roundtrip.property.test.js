import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import {
  PROGRESS_VERSION,
  PROGRESS_KEYS,
  SCARE_IDS,
  serializeProgress,
  deserializeProgress,
} from '../src/game/progress.js';
import { QUEST_IDS } from '../src/game/quests.js';
import { THOUGHT_IDS } from '../src/game/thoughts.js';

const hintArb = fc.integer({ min: 0, max: 3 });

// lastSeenAt: a realistic ms timestamp or any finite double.
// -0 is left out because JSON has no -0 (it is written as 0).
const seenAtArb = fc.oneof(
  fc.integer({ min: 0, max: 4102444800000 }),
  fc.double({ noNaN: true, noDefaultInfinity: true }).filter((x) => !Object.is(x, -0)),
);

// Any valid version 8 Progress with clean id lists, fields in PROGRESS_KEYS order.
const v8Arb = fc.record({
  version: fc.constant(PROGRESS_VERSION),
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
  shownScareIds: fc.shuffledSubarray([...SCARE_IDS]),
  lastSeenAt: fc.oneof(fc.constant(null), seenAtArb),
  calmMode: fc.boolean(),
});

// Feature: hallowin-fourth-wall, Property 7: Version 8 Progress round-trips
// **Validates: Requirements 8.14**
test('Property 7: version 8 Progress round-trips through serialize and deserialize', () => {
  assert.equal(PROGRESS_VERSION, 8);
  fc.assert(
    fc.property(v8Arb, (p) => {
      const json = serializeProgress(p);
      const back = deserializeProgress(json);
      // deserialize(serialize(p)) equals p, keys in PROGRESS_KEYS order (R8.14).
      assert.deepEqual(back, p);
      assert.deepEqual(Object.keys(back), [...PROGRESS_KEYS]);
      // Serializing again gives the same string (R8.14).
      assert.equal(serializeProgress(back), json);
    }),
    { numRuns: 200 },
  );
});
