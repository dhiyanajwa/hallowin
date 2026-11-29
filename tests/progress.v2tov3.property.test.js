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

// Feature: hallowin-phase3-quest-notifications, Property 12: v2 to v3 migration keeps every field. For any valid version 2 object, migrateProgress returns the same field values with version: 5, default Chapter 2 to 6 fields and endingChosen, and shownQuestIds: [].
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

// Expected v5 result: same values, version 5, default Chapter 2 to 6 fields
// and endingChosen, empty shownQuestIds. Keys in PROGRESS_KEYS order.
const expectedV5 = (v2) => ({
  version: 5,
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
  shownQuestIds: [],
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

test('Property 12: valid v2 migrates to v5 keeping every value, with shownQuestIds []', () => {
  fc.assert(
    fc.property(v2Arb, (v2) => {
      const expected = expectedV5(v2);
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
