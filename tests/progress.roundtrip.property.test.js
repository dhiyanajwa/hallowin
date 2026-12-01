import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import {
  PROGRESS_VERSION,
  STORAGE_KEY,
  serializeProgress,
  deserializeProgress,
  saveProgress,
  SCARE_IDS,
} from '../src/game/progress.js';
import { QUEST_IDS } from '../src/game/quests.js';
import { THOUGHT_IDS } from '../src/game/thoughts.js';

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

// Feature: hallowin-phase1-intro, Property 4: Progress round-trip and idempotent save
// **Validates: Requirements 11.12, 11.13, 8.7**
test('Property 4: deserialize(serialize(p)) equals p', () => {
  fc.assert(
    fc.property(progressArb, (p) => {
      assert.deepEqual(deserializeProgress(serializeProgress(p)), p);
    }),
    { numRuns: 100 }
  );
});

test('Property 4: saving twice stores the same string as saving once', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const store = new Map();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    },
  });
  try {
    fc.assert(
      fc.property(progressArb, (p) => {
        store.clear();
        saveProgress(p);
        const once = store.get(STORAGE_KEY);
        saveProgress(p);
        const twice = store.get(STORAGE_KEY);
        assert.equal(twice, once);
        assert.equal(once, serializeProgress(p));
      }),
      { numRuns: 100 }
    );
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  }
});
