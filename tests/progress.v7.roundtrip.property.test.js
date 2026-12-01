import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import {
  PROGRESS_VERSION,
  SCARE_IDS,
  serializeProgress,
  deserializeProgress,
} from '../src/game/progress.js';
import { QUEST_IDS, NOTE_QUEST_IDS } from '../src/game/quests.js';
import { THOUGHT_IDS } from '../src/game/thoughts.js';

const hintArb = fc.integer({ min: 0, max: 3 });

// Quest ids that are not Note_Quest ids.
const OTHER_QUEST_IDS = QUEST_IDS.filter((id) => !NOTE_QUEST_IDS.includes(id));

// Strings that are not quest or thought catalog ids (a valid save may hold them).
const unknownIdArb = fc
  .string({ maxLength: 12 })
  .filter((s) => !QUEST_IDS.includes(s) && !THOUGHT_IDS.includes(s));

// Shown_Quest_Ids: at least one Note_Quest id, plus other quest ids,
// unknown strings, and repeats, in any order.
const shownQuestIdsArb = fc
  .tuple(
    fc.subarray([...NOTE_QUEST_IDS], { minLength: 1 }),
    fc.subarray(OTHER_QUEST_IDS),
    fc.array(unknownIdArb, { maxLength: 3 }),
    fc.array(fc.constantFrom(...QUEST_IDS), { maxLength: 3 }),
  )
  .chain(([notes, others, unknown, repeats]) =>
    fc.shuffledSubarray([...notes, ...others, ...unknown, ...repeats], {
      minLength: notes.length + others.length + unknown.length + repeats.length,
    }),
  );

// shownThoughtIds: catalog ids plus unknown strings, in any order.
const shownThoughtIdsArb = fc
  .tuple(fc.subarray([...THOUGHT_IDS]), fc.array(unknownIdArb, { maxLength: 3 }))
  .chain(([ids, unknown]) =>
    fc.shuffledSubarray([...ids, ...unknown], { minLength: ids.length + unknown.length }),
  );

// Any valid version 8 Progress, fields in PROGRESS_KEYS order.
const v7Arb = fc.record({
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
  shownQuestIds: shownQuestIdsArb,
  shownThoughtIds: shownThoughtIdsArb,
  shownScareIds: fc.shuffledSubarray(SCARE_IDS),
  lastSeenAt: fc.oneof(fc.constant(null), fc.integer({ min: 0, max: 4102444800000 })),
  calmMode: fc.boolean(),
});

// Feature: hallowin-python-notes, Property 6: Version 7 progress round-trips
// **Validates: Requirements 10.9**
test('Property 6: version 8 progress round-trips through deserialize and serialize', () => {
  assert.equal(PROGRESS_VERSION, 8);
  fc.assert(
    fc.property(v7Arb, (p) => {
      const json = serializeProgress(p);
      // serialize(deserialize(serialize(p))) === serialize(p) (R10.9).
      assert.equal(serializeProgress(deserializeProgress(json)), json);
    }),
    { numRuns: 200 },
  );
});
