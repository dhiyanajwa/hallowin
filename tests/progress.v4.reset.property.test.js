import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import {
  PROGRESS_KEYS,
  SCARE_IDS,
  defaultProgress,
  migrateProgress,
  resetProgressObject,
} from '../src/game/progress.js';
import { QUEST_IDS } from '../src/game/quests.js';
import { THOUGHT_IDS } from '../src/game/thoughts.js';

// Feature: hallowin-chapters-2-3, Property 12: Reset keeps only Calm_Mode
// **Validates: Requirements 10.13**

const RUNS = { numRuns: 200 };

const hint = fc.integer({ min: 0, max: 3 });

// Any valid v8 Progress: every field set, shownQuestIds a unique subset of the catalog.
const v4Progress = fc.record({
  version: fc.constant(8),
  bootSeen: fc.boolean(),
  stickyDismissed: fc.boolean(),
  hintLevel: hint,
  tutorialComplete: fc.boolean(),
  chapter1Complete: fc.boolean(),
  chapter1HintLevel: hint,
  chapter2Complete: fc.boolean(),
  chapter2HintLevel: hint,
  chapter3Complete: fc.boolean(),
  chapter3HintLevel: hint,
  chapter4Complete: fc.boolean(),
  chapter4HintLevel: fc.integer({ min: 0, max: 3 }),
  chapter5Complete: fc.boolean(),
  chapter5HintLevel: fc.integer({ min: 0, max: 3 }),
  chapter6Complete: fc.boolean(),
  chapter6HintLevel: fc.integer({ min: 0, max: 3 }),
  endingChosen: fc.constantFrom('A', 'B', null),
  shownQuestIds: fc.uniqueArray(fc.constantFrom(...QUEST_IDS), { maxLength: QUEST_IDS.length }),
  shownThoughtIds: fc.shuffledSubarray([...THOUGHT_IDS]),
  shownScareIds: fc.shuffledSubarray(SCARE_IDS),
  lastSeenAt: fc.oneof(fc.constant(null), fc.integer({ min: 0, max: 4102444800000 })),
  calmMode: fc.boolean(),
});

test('Property 12: resetProgressObject(p) deep-equals defaultProgress(p.calmMode)', () => {
  fc.assert(
    fc.property(v4Progress, (p) => {
      // The generated object is valid v8: migration keeps it unchanged.
      assert.deepStrictEqual(migrateProgress(p), p);
      const before = structuredClone(p);

      const out = resetProgressObject(p);

      assert.deepStrictEqual(out, defaultProgress(p.calmMode));
      assert.deepEqual(Object.keys(out), [...PROGRESS_KEYS]);
      assert.equal(out.calmMode, p.calmMode);
      assert.equal(out.chapter2Complete, false);
      assert.equal(out.chapter3Complete, false);
      assert.equal(out.chapter2HintLevel, 0);
      assert.equal(out.chapter3HintLevel, 0);
      assert.deepStrictEqual(out.shownQuestIds, []);
      assert.deepStrictEqual(out.shownThoughtIds, []);
      // Input is not mutated and the result is a fresh object.
      assert.deepStrictEqual(p, before);
      assert.notEqual(out, p);
      assert.notEqual(out.shownQuestIds, p.shownQuestIds);
      assert.notEqual(out.shownThoughtIds, p.shownThoughtIds);
    }),
    RUNS,
  );
});
