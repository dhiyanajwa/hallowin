import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import {
  PROGRESS_VERSION,
  STORAGE_KEY,
  normalizeShownIds,
  migrateProgress,
  deserializeProgress,
  loadProgress,
  SCARE_IDS,
} from '../src/game/progress.js';
import { QUEST_IDS } from '../src/game/quests.js';
import { THOUGHT_IDS } from '../src/game/thoughts.js';

// Reference model: first occurrence of each catalog id, original order.
function expectedIds(list) {
  const out = [];
  for (const id of list) {
    if (QUEST_IDS.includes(id) && !out.includes(id)) out.push(id);
  }
  return out;
}

// Unknown strings: random text plus near misses of real ids.
const unknownIdArb = fc.oneof(
  fc.string(),
  fc.constantFrom('__proto__', 'constructor', 'toString', ''),
  fc.constantFrom(...QUEST_IDS).map((id) => id.toUpperCase()),
  fc.constantFrom(...QUEST_IDS).map((id) => ` ${id}`),
  fc.constantFrom(...QUEST_IDS).map((id) => `${id}-x`)
);

// Catalog ids weighted up so duplicates are common.
const idArb = fc.oneof(
  { weight: 3, arbitrary: fc.constantFrom(...QUEST_IDS) },
  { weight: 2, arbitrary: unknownIdArb }
);

const shownListArb = fc.array(idArb, { maxLength: 20 });

// Valid v6 save whose shownQuestIds is any array of strings.
const v6SaveArb = fc.record({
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
  shownQuestIds: shownListArb,
  shownThoughtIds: fc.shuffledSubarray(THOUGHT_IDS),
  shownScareIds: fc.shuffledSubarray(SCARE_IDS),
  lastSeenAt: fc.oneof(fc.constant(null), fc.integer({ min: 0, max: 4102444800000 })),
  calmMode: fc.boolean(),
});

// Feature: hallowin-phase3-quest-notifications, Property 16: For any valid version 3 object whose shownQuestIds is an array of strings mixing catalog ids, unknown strings and duplicates, the loaded shownQuestIds equals the first occurrences of the catalog ids in their original order.
// **Validates: Requirements 9.4**
test('Property 16: normalizeShownIds keeps first catalog occurrences in order', () => {
  fc.assert(
    fc.property(shownListArb, (list) => {
      const copy = [...list];
      assert.deepEqual(normalizeShownIds(list), expectedIds(list));
      assert.deepEqual(list, copy, 'input array is not mutated');
    }),
    { numRuns: 200 }
  );
});

test('Property 16: migrating or deserializing a valid v6 save normalizes shownQuestIds', () => {
  fc.assert(
    fc.property(v6SaveArb, (save) => {
      const want = { ...save, shownQuestIds: expectedIds(save.shownQuestIds) };
      assert.deepEqual(migrateProgress(save), want);
      assert.deepEqual(deserializeProgress(JSON.stringify(save)), want);
    }),
    { numRuns: 200 }
  );
});

test('Property 16: loadProgress from storage normalizes shownQuestIds', () => {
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
      fc.property(v6SaveArb, (save) => {
        store.clear();
        store.set(STORAGE_KEY, JSON.stringify(save));
        const loaded = loadProgress();
        assert.deepEqual(loaded, { ...save, shownQuestIds: expectedIds(save.shownQuestIds) });
      }),
      { numRuns: 200 }
    );
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  }
});
