import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import {
  PROGRESS_VERSION,
  defaultProgress,
  serializeProgress,
  deserializeProgress,
  resetProgressObject,
  updateProgress,
  SCARE_IDS,
} from '../src/game/progress.js';
import { QUEST_IDS } from '../src/game/quests.js';
import { THOUGHT_IDS } from '../src/game/thoughts.js';

// Owner table rows from design.md "How saves merge". Each writer puts only
// its owned fields in a patch. The Desktop owns thirteen fields (persist re-sends all).
const WRITERS = Object.freeze({
  lockscreen: ['bootSeen'],
  notes: ['stickyDismissed'],
  tutorialHints: ['hintLevel'],
  successTransition: ['tutorialComplete'],
  desktop: [
    'chapter1Complete',
    'chapter1HintLevel',
    'chapter2Complete',
    'chapter2HintLevel',
    'chapter3Complete',
    'chapter3HintLevel',
    'chapter4Complete',
    'chapter4HintLevel',
    'chapter5Complete',
    'chapter5HintLevel',
    'chapter6Complete',
    'chapter6HintLevel',
    'endingChosen',
  ],
  questNotifier: ['shownQuestIds'],
  thoughtBubble: ['shownThoughtIds'],
  calmToggle: ['calmMode'],
});
const WRITER_NAMES = Object.keys(WRITERS);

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

// Ending_Rank: null < "B" < "A".
const ENDING_RANK = { null: 0, B: 1, A: 2 };

// Catalog ids, with unknown strings and duplicates mixed in at a low weight.
const shownListArb = fc.oneof(
  { weight: 3, arbitrary: fc.shuffledSubarray([...QUEST_IDS]) },
  {
    weight: 1,
    arbitrary: fc.array(
      fc.oneof(fc.constantFrom(...QUEST_IDS), fc.constantFrom('nope', '', 'FIND-DIARY')),
      { maxLength: 8 }
    ),
  }
);

// Fresh values for every field (a writer picks only its own).
const freshValuesArb = fc.record({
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
  shownThoughtIds: fc.shuffledSubarray([...THOUGHT_IDS]),
  calmMode: fc.boolean(),
});

// Valid v6 progress for the initial store.
const validProgressArb = fc.record({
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
  shownQuestIds: fc.shuffledSubarray([...QUEST_IDS]),
  shownThoughtIds: fc.shuffledSubarray([...THOUGHT_IDS]),
  shownScareIds: fc.shuffledSubarray(SCARE_IDS),
  lastSeenAt: fc.oneof(fc.constant(null), fc.integer({ min: 0, max: 4102444800000 })),
  calmMode: fc.boolean(),
});

// One step: a writer save (fresh or from a stale snapshot, maybe failing) or a Reset.
const stepArb = fc.oneof(
  {
    weight: 9,
    arbitrary: fc.record({
      kind: fc.constant('write'),
      writer: fc.constantFrom(...WRITER_NAMES),
      fresh: freshValuesArb,
      stale: fc.boolean(),
      staleIndex: fc.nat(),
      fail: fc.boolean(),
    }),
  },
  { weight: 1, arbitrary: fc.record({ kind: fc.constant('reset') }) }
);

// Ordered union of catalog ids, first occurrence kept.
function unionIds(stored, added, catalog = QUEST_IDS) {
  const out = [];
  for (const id of [...stored, ...added]) {
    if (catalog.includes(id) && !out.includes(id)) out.push(id);
  }
  return out;
}

// Reference model: OR for flags, max for levels, highest Ending_Rank for endingChosen,
// ordered union for quest and thought ids, last write for calmMode.
function modelApply(model, patch) {
  const next = {
    ...model,
    shownQuestIds: [...model.shownQuestIds],
    shownThoughtIds: [...model.shownThoughtIds],
  };
  for (const key of FLAG_KEYS) if (key in patch) next[key] = model[key] || patch[key];
  for (const key of LEVEL_KEYS) if (key in patch) next[key] = Math.max(model[key], patch[key]);
  if ('endingChosen' in patch && ENDING_RANK[patch.endingChosen] > ENDING_RANK[model.endingChosen]) {
    next.endingChosen = patch.endingChosen;
  }
  if ('shownQuestIds' in patch) next.shownQuestIds = unionIds(model.shownQuestIds, patch.shownQuestIds);
  if ('shownThoughtIds' in patch) {
    next.shownThoughtIds = unionIds(model.shownThoughtIds, patch.shownThoughtIds, THOUGHT_IDS);
  }
  if ('calmMode' in patch) next.calmMode = patch.calmMode;
  return next;
}

// Keeps only the listed fields of `source`.
function pick(source, keys) {
  const out = {};
  for (const key of keys) {
    out[key] = Array.isArray(source[key]) ? [...source[key]] : source[key];
  }
  return out;
}

// Fake store: one serialized string, never real localStorage.
function createFakeStore(initial) {
  let raw = initial === null ? null : serializeProgress(initial);
  let failNext = false;
  return {
    load: () => (raw === null ? defaultProgress() : deserializeProgress(raw)),
    save: (p) => {
      if (failNext) throw new Error('QuotaExceededError');
      raw = serializeProgress(p);
    },
    remove: () => { raw = null; },
    setFail: (v) => { failNext = v; },
    raw: () => raw,
  };
}

// Feature: hallowin-phase3-quest-notifications, Property 17: For any interleaving of writers on a fake store, where each writer saves its owned fields through updateProgress from a possibly stale snapshot, some saves fail, and Resets (resetProgress) are mixed in, the stored progress after every step equals a reference model: each monotonic flag is the OR of all its writes since the last Reset; each hint level is the max of its writes since the last Reset; shownQuestIds is the ordered union of its writes since the last Reset; calmMode is its last write. In particular, a save from one module never changes a field owned by another, and shownQuestIds never loses an entry except through Reset.
// **Validates: Requirements 9.8, 9.9, 9.10**
test('Property 17: merged saves never revert another module\'s fields', () => {
  fc.assert(
    fc.property(
      fc.option(validProgressArb, { nil: null }),
      fc.array(stepArb, { maxLength: 40 }),
      (initial, steps) => {
        const store = createFakeStore(initial);
        let model = initial === null ? defaultProgress() : deserializeProgress(serializeProgress(initial));
        // Every stored state seen so far: the pool of stale snapshots.
        const history = [store.load()];

        for (const step of steps) {
          const before = store.load();

          if (step.kind === 'reset') {
            // resetProgress-style: read, reset object, remove key, save. Reset saves succeed.
            const fresh = resetProgressObject(store.load());
            store.remove();
            store.setFail(false);
            store.save(fresh);
            model = defaultProgress(model.calmMode);
          } else {
            const owned = WRITERS[step.writer];
            const source = step.stale ? history[step.staleIndex % history.length] : step.fresh;
            const patch = pick(source, owned);
            const wanted = modelApply(model, patch);

            store.setFail(step.fail);
            const merged = updateProgress(patch, { load: store.load, save: store.save });
            store.setFail(false);

            // The returned object carries the merge even when the save fails (R9.10).
            assert.deepEqual(merged, wanted, 'updateProgress returns the merged object');
            if (!step.fail) model = wanted;

            // Fields owned by other modules are unchanged by this save.
            const after = store.load();
            for (const key of Object.keys(before)) {
              if (!owned.includes(key)) assert.deepEqual(after[key], before[key], `${step.writer} changed ${key}`);
            }
          }

          // Stored progress equals the reference model after every step.
          // (An empty store, after only failed saves, loads as defaults.)
          if (store.raw() !== null) assert.equal(store.raw(), serializeProgress(model));
          assert.deepEqual(store.load(), model);

          // shownQuestIds never loses an entry except through Reset.
          if (step.kind !== 'reset') {
            const now = store.load().shownQuestIds;
            assert.deepEqual(now.slice(0, before.shownQuestIds.length), before.shownQuestIds);
          }
          history.push(store.load());
        }
      }
    ),
    { numRuns: 200 }
  );
});
