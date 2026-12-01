import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import {
  PROGRESS_VERSION,
  STORAGE_KEY,
  defaultProgress,
  serializeProgress,
  loadProgress,
  saveProgress,
  updateProgress,
  resetProgress,
  SCARE_IDS,
} from '../src/game/progress.js';
import { QUEST_IDS } from '../src/game/quests.js';
import { THOUGHT_IDS } from '../src/game/thoughts.js';

// The thirteen Desktop-owned fields (design.md "Field ownership", R11.9).
const DESKTOP_FIELDS = Object.freeze([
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
]);

// The other existing writers and the fields each one owns.
const OTHER_WRITERS = Object.freeze({
  lockscreen: ['bootSeen'],
  notes: ['stickyDismissed'],
  tutorialHints: ['hintLevel'],
  successTransition: ['tutorialComplete'],
  questNotifier: ['shownQuestIds'],
  thoughtBubble: ['shownThoughtIds'],
  calmToggle: ['calmMode'],
});
const OTHER_NAMES = Object.keys(OTHER_WRITERS);

// The seven new version 5 fields.
const NEW_FLAGS = ['chapter4Complete', 'chapter5Complete', 'chapter6Complete'];
const NEW_LEVELS = ['chapter4HintLevel', 'chapter5HintLevel', 'chapter6HintLevel'];

const FLAG_KEYS = [
  'bootSeen', 'stickyDismissed', 'tutorialComplete',
  'chapter1Complete', 'chapter2Complete', 'chapter3Complete', ...NEW_FLAGS,
];
const LEVEL_KEYS = [
  'hintLevel', 'chapter1HintLevel', 'chapter2HintLevel', 'chapter3HintLevel', ...NEW_LEVELS,
];

// Validity rules written from R16.9: booleans for flags, integers 0..3 for
// levels, and "A", "B", or null for endingChosen.
const isValidFlag = (v) => typeof v === 'boolean';
const isValidLevel = (v) => Number.isInteger(v) && v >= 0 && v <= 3;
const isValidEnding = (v) => v === 'A' || v === 'B' || v === null;

// Ending_Rank: null < "B" < "A".
const rankOf = (v) => (v === 'A' ? 2 : v === 'B' ? 1 : 0);

const levelArb = fc.integer({ min: 0, max: 3 });
const endingArb = fc.constantFrom('A', 'B', null);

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

// Thought ids for the thought writer, mixed the same way.
const thoughtListArb = fc.oneof(
  { weight: 3, arbitrary: fc.shuffledSubarray([...THOUGHT_IDS]) },
  {
    weight: 1,
    arbitrary: fc.array(
      fc.oneof(fc.constantFrom(...THOUGHT_IDS), fc.constantFrom('nope', '', 'T-DIARY')),
      { maxLength: 8 }
    ),
  }
);

// Valid v6 progress for the initial store.
const validProgressArb = fc.record({
  version: fc.constant(PROGRESS_VERSION),
  bootSeen: fc.boolean(),
  stickyDismissed: fc.boolean(),
  hintLevel: levelArb,
  tutorialComplete: fc.boolean(),
  chapter1Complete: fc.boolean(),
  chapter1HintLevel: levelArb,
  chapter2Complete: fc.boolean(),
  chapter2HintLevel: levelArb,
  chapter3Complete: fc.boolean(),
  chapter3HintLevel: levelArb,
  chapter4Complete: fc.boolean(),
  chapter4HintLevel: levelArb,
  chapter5Complete: fc.boolean(),
  chapter5HintLevel: levelArb,
  chapter6Complete: fc.boolean(),
  chapter6HintLevel: levelArb,
  endingChosen: endingArb,
  shownQuestIds: fc.shuffledSubarray([...QUEST_IDS]),
  shownThoughtIds: fc.shuffledSubarray([...THOUGHT_IDS]),
  shownScareIds: fc.shuffledSubarray(SCARE_IDS),
  lastSeenAt: fc.oneof(fc.constant(null), fc.integer({ min: 0, max: 4102444800000 })),
  calmMode: fc.boolean(),
});

// Fresh values for the other writers' fields (a writer picks only its own).
const otherFreshArb = fc.record({
  bootSeen: fc.boolean(),
  stickyDismissed: fc.boolean(),
  hintLevel: levelArb,
  tutorialComplete: fc.boolean(),
  shownQuestIds: shownListArb,
  shownThoughtIds: thoughtListArb,
  calmMode: fc.boolean(),
});

// Local Desktop edits to its session copy (solve a chapter, reveal a hint, choose an ending).
const desktopEditsArb = fc.record(
  {
    chapter1Complete: fc.boolean(),
    chapter1HintLevel: levelArb,
    chapter2Complete: fc.boolean(),
    chapter2HintLevel: levelArb,
    chapter3Complete: fc.boolean(),
    chapter3HintLevel: levelArb,
    chapter4Complete: fc.boolean(),
    chapter4HintLevel: levelArb,
    chapter5Complete: fc.boolean(),
    chapter5HintLevel: levelArb,
    chapter6Complete: fc.boolean(),
    chapter6HintLevel: levelArb,
    endingChosen: endingArb,
  },
  { requiredKeys: [] }
);

// Values for the seven new fields: the listed bad values plus valid ones.
const flagOrLevelValueArb = fc.constantFrom('true', 1, 4, -1, 1.5, null, true, false, 0, 2, 3);
const endingValueArb = fc.constantFrom('a', 'C', 0, undefined, 'A', 'B', null);
const badPatchArb = fc.record(
  {
    chapter4Complete: flagOrLevelValueArb,
    chapter4HintLevel: flagOrLevelValueArb,
    chapter5Complete: flagOrLevelValueArb,
    chapter5HintLevel: flagOrLevelValueArb,
    chapter6Complete: flagOrLevelValueArb,
    chapter6HintLevel: flagOrLevelValueArb,
    endingChosen: endingValueArb,
  },
  { requiredKeys: [] }
);

// How a save fails: not at all, the `save` callback throws, or setItem throws.
const failArb = fc.constantFrom('none', 'none', 'saveThrows', 'storageThrows');

// One step: a Desktop save, another writer's save, a bad-value patch, or a Reset.
const stepArb = fc.oneof(
  {
    weight: 4,
    arbitrary: fc.record({
      kind: fc.constant('desktop'),
      stale: fc.boolean(),
      staleIndex: fc.nat(),
      edits: desktopEditsArb,
      fail: failArb,
    }),
  },
  {
    weight: 3,
    arbitrary: fc.record({
      kind: fc.constant('other'),
      writer: fc.constantFrom(...OTHER_NAMES),
      fresh: otherFreshArb,
      stale: fc.boolean(),
      staleIndex: fc.nat(),
      fail: failArb,
    }),
  },
  {
    weight: 3,
    arbitrary: fc.record({ kind: fc.constant('bad'), patch: badPatchArb, fail: failArb }),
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

// Reference model: OR of valid flag writes, max of valid level writes,
// highest Ending_Rank of valid endingChosen writes, ordered union for quest
// and thought ids, last write for calmMode.
function modelApply(model, patch) {
  const next = {
    ...model,
    shownQuestIds: [...model.shownQuestIds],
    shownThoughtIds: [...model.shownThoughtIds],
  };
  for (const key of FLAG_KEYS) {
    if (key in patch && isValidFlag(patch[key])) next[key] = model[key] || patch[key];
  }
  for (const key of LEVEL_KEYS) {
    if (key in patch && isValidLevel(patch[key])) next[key] = Math.max(model[key], patch[key]);
  }
  if ('endingChosen' in patch && isValidEnding(patch.endingChosen)
    && rankOf(patch.endingChosen) > rankOf(model.endingChosen)) {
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

// Fake localStorage on globalThis, so the real loadProgress, saveProgress,
// and resetProgress run against it. setItem throws while `failSet` is on.
function installFakeStorage() {
  const map = new Map();
  let failSet = false;
  const storage = {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => {
      if (failSet) throw new Error('QuotaExceededError');
      map.set(k, String(v));
    },
    removeItem: (k) => map.delete(k),
  };
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
  return {
    raw: () => (map.has(STORAGE_KEY) ? map.get(STORAGE_KEY) : null),
    reset: (initial) => {
      map.clear();
      if (initial !== null) map.set(STORAGE_KEY, serializeProgress(initial));
    },
    setFailSet: (v) => { failSet = v; },
  };
}

// Builds the patch for a step from the stored-state history.
function patchFor(step, history) {
  const snapshot = step.stale ? history[step.staleIndex % history.length] : history[history.length - 1];
  if (step.kind === 'desktop') {
    // The Desktop's session copy: a possibly stale snapshot plus local edits.
    const sessionCopy = { ...snapshot, ...step.edits };
    return pick(sessionCopy, DESKTOP_FIELDS);
  }
  if (step.kind === 'other') {
    const source = step.stale ? snapshot : step.fresh;
    return pick(source, OTHER_WRITERS[step.writer]);
  }
  return { ...step.patch };
}

// Saves through updateProgress with the requested failure mode.
function saveThrough(patch, fail, storage) {
  const save = fail === 'saveThrows'
    ? () => { throw new Error('save failed'); }
    : saveProgress;
  storage.setFailSet(fail === 'storageThrows');
  try {
    return updateProgress(patch, { load: loadProgress, save });
  } finally {
    storage.setFailSet(false);
  }
}

// Feature: hallowin-chapters-4-6-ending, Property 3: Saves never downgrade `endingChosen` or revert the new chapter fields. For any interleaving of writer saves through updateProgress on a fake store (the Desktop writer sending pick(sessionCopy, DESKTOP_FIELDS) from possibly stale snapshots, the other existing writers, patches with invalid values for the seven new fields, saves that throw, and resetProgress calls), the stored Progress after every step matches a reference model: OR for chapter4/5/6Complete, maximum for chapter4/5/6HintLevel, highest Ending_Rank for endingChosen, the version 4 rules for every other field, and everything cleared by Reset.
// **Validates: Requirements 11.9, 16.9, 16.10, 16.11**
test('Property 3: saves never downgrade endingChosen or revert the new chapter fields', () => {
  const hadStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const hadMatchMedia = Object.getOwnPropertyDescriptor(globalThis, 'matchMedia');
  const storage = installFakeStorage();
  // No reduced-motion preference: an empty store loads as defaultProgress(false).
  Object.defineProperty(globalThis, 'matchMedia', {
    configurable: true,
    value: () => ({ matches: false }),
  });
  try {
    fc.assert(
      fc.property(
        fc.option(validProgressArb, { nil: null }),
        fc.array(stepArb, { maxLength: 40 }),
        (initial, steps) => {
          storage.reset(initial);
          let model = initial === null
            ? defaultProgress()
            : {
              ...initial,
              shownQuestIds: [...initial.shownQuestIds],
              shownThoughtIds: [...initial.shownThoughtIds],
            };
          // Every stored state seen so far: the pool of stale snapshots.
          const history = [loadProgress()];
          assert.deepEqual(history[0], model);

          for (const step of steps) {
            const before = loadProgress();

            if (step.kind === 'reset') {
              const fresh = resetProgress();
              model = defaultProgress(model.calmMode);
              assert.deepEqual(fresh, model, 'resetProgress returns defaults with calmMode kept');
            } else {
              const patch = patchFor(step, history);
              const wanted = modelApply(model, patch);
              const merged = saveThrough(patch, step.fail, storage);

              // The returned object carries the merge even when the save fails.
              assert.deepEqual(merged, wanted, 'updateProgress returns the merged object');
              if (step.fail === 'none') model = wanted;

              // Fields outside the patch are never changed by this save.
              const after = loadProgress();
              for (const key of Object.keys(before)) {
                if (!(key in patch)) assert.deepEqual(after[key], before[key], `${step.kind} changed ${key}`);
              }
              // The new fields never go backwards except through Reset.
              for (const key of NEW_FLAGS) if (before[key]) assert.equal(after[key], true, `${key} reverted`);
              for (const key of NEW_LEVELS) assert.ok(after[key] >= before[key], `${key} lowered`);
              assert.ok(
                rankOf(after.endingChosen) >= rankOf(before.endingChosen),
                `endingChosen downgraded from ${before.endingChosen} to ${after.endingChosen}`
              );
              assert.ok(isValidEnding(after.endingChosen), 'endingChosen stays a valid value');
            }

            // Stored Progress equals the reference model after every step.
            // (An empty store, after only failed saves, loads as defaults.)
            if (storage.raw() !== null) assert.equal(storage.raw(), serializeProgress(model));
            assert.deepEqual(loadProgress(), model);
            history.push(loadProgress());
          }
        }
      ),
      { numRuns: 200 }
    );
  } finally {
    if (hadStorage) Object.defineProperty(globalThis, 'localStorage', hadStorage);
    else delete globalThis.localStorage;
    if (hadMatchMedia) Object.defineProperty(globalThis, 'matchMedia', hadMatchMedia);
    else delete globalThis.matchMedia;
  }
});
