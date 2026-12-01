import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { PROGRESS_VERSION, SCARE_IDS, resetProgressObject } from '../src/game/progress.js';
import { QUEST_IDS } from '../src/game/quests.js';
import { THOUGHT_IDS } from '../src/game/thoughts.js';

// Feature: hallowin-phase1-intro, Property 5: Reset preserves Calm Mode only
// **Validates: Requirements 11.8, 11.9**

const progressArb = fc.record({
  version: fc.constant(PROGRESS_VERSION),
  bootSeen: fc.boolean(),
  stickyDismissed: fc.boolean(),
  hintLevel: fc.integer({ min: 0, max: 3 }),
  tutorialComplete: fc.boolean(),
  chapter1Complete: fc.boolean(),
  chapter1HintLevel: fc.integer({ min: 0, max: 3 }),
  chapter2Complete: fc.boolean(),
  chapter2HintLevel: fc.integer({ min: 0, max: 3 }),
  chapter3Complete: fc.boolean(),
  chapter3HintLevel: fc.integer({ min: 0, max: 3 }),
  chapter4Complete: fc.boolean(),
  chapter4HintLevel: fc.integer({ min: 0, max: 3 }),
  chapter5Complete: fc.boolean(),
  chapter5HintLevel: fc.integer({ min: 0, max: 3 }),
  chapter6Complete: fc.boolean(),
  chapter6HintLevel: fc.integer({ min: 0, max: 3 }),
  endingChosen: fc.constantFrom('A', 'B', null),
  shownQuestIds: fc.shuffledSubarray(QUEST_IDS),
  shownThoughtIds: fc.shuffledSubarray(THOUGHT_IDS),
  shownScareIds: fc.shuffledSubarray(SCARE_IDS),
  lastSeenAt: fc.oneof(fc.constant(null), fc.integer({ min: 0, max: 4102444800000 })),
  calmMode: fc.boolean(),
});

test('Property 5: reset keeps calmMode and defaults every other field', () => {
  fc.assert(
    fc.property(progressArb, (progress) => {
      const reset = resetProgressObject(progress);
      assert.deepEqual(reset, {
        version: PROGRESS_VERSION,
        bootSeen: false,
        stickyDismissed: false,
        hintLevel: 0,
        tutorialComplete: false,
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
        shownQuestIds: [],
        shownThoughtIds: [],
        shownScareIds: [],
        lastSeenAt: null,
        calmMode: progress.calmMode,
      });
    }),
    { numRuns: 100 },
  );
});
