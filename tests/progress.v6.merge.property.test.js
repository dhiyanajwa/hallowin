import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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

// DESKTOP_FIELDS is private to src/os/desktop.js, so read the real list from its source.
function readDesktopFields() {
  const source = readFileSync(new URL('../src/os/desktop.js', import.meta.url), 'utf8');
  const block = source.match(/const DESKTOP_FIELDS = Object\.freeze\(\[([\s\S]*?)\]\)/);
  assert.ok(block, 'DESKTOP_FIELDS found in src/os/desktop.js');
  return Object.freeze([...block[1].matchAll(/'([^']+)'/g)].map((m) => m[1]));
}
const DESKTOP_FIELDS = readDesktopFields();

// The lock screen flow writers and the fields each one owns (design.md "Field ownership").
const SMALL_WRITERS = Object.freeze({
  lockscreen: ['bootSeen'],
  notes: ['stickyDismissed'],
  tutorialHints: ['hintLevel'],
  successTransition: ['tutorialComplete'],
});
const SMALL_NAMES = Object.keys(SMALL_WRITERS);

const FLAG_KEYS = [
  'bootSeen', 'stickyDismissed', 'tutorialComplete',
  'chapter1Complete', 'chapter2Complete', 'chapter3Complete',
  'chapter4Complete', 'chapter5Complete', 'chapter6Complete',
];
const LEVEL_KEYS = [
  'hintLevel', 'chapter1HintLevel', 'chapter2HintLevel', 'chapter3HintLevel',
  'chapter4HintLevel', 'chapter5HintLevel', 'chapter6HintLevel',
];

// Validity rules written from R7.9 and R7.10.
const isValidFlag = (v) => typeof v === 'boolean';
const isValidLevel = (v) => Number.isInteger(v) && v >= 0 && v <= 3;
const isValidEnding = (v) => v === 'A' || v === 'B' || v === null;
// Every slot, holes included, holds a string.
const isStringList = (v) => Array.isArray(v) && Array.from(v).every((x) => typeof x === 'string');

// Ending_Rank: null < "B" < "A".
const rankOf = (v) => (v === 'A' ? 2 : v === 'B' ? 1 : 0);

const levelArb = fc.integer({ min: 0, max: 3 });
const endingArb = fc.constantFrom('A', 'B', null);

// Quest ids, with unknown strings and duplicates mixed in at a low weight.
const questListArb = fc.oneof(
  { weight: 3, arbitrary: fc.shuffledSubarray([...QUEST_IDS]) },
  {
    weight: 1,
    arbitrary: fc.array(
      fc.oneof(fc.constantFrom(...QUEST_IDS), fc.constantFrom('nope', '', 'FIND-DIARY')),
      { maxLength: 8 }
    ),
  }
);

// New thought ids a bubble session adds to its list.
const newThoughtsArb = fc.oneof(
  { weight: 3, arbitrary: fc.shuffledSubarray([...THOUGHT_IDS], { maxLength: 4 }) },
  {
    weight: 1,
    arbitrary: fc.array(fc.constantFrom(...THOUGHT_IDS), { maxLength: 6 }),
  }
);

// Sparse array: a hole before a valid id.
function sparseList() {
  const list = [];
  list[1] = 't-desktop';
  return list;
}

// shownThoughtIds patch values: not arrays, arrays with non-string slots,
// and string arrays with unknown ids (the last kind is valid and merges).
const oddThoughtValueArb = fc.oneof(
  fc.constantFrom(
    't-desktop', '', 1, 0, null, undefined, true, {}, { length: 1, 0: 't-desktop' },
    [1], [null], [undefined], ['t-desktop', 2], [['t-diary']], [{}]
  ),
  fc.constant(null).map(() => sparseList()),
  fc.array(
    fc.oneof(fc.constantFrom(...THOUGHT_IDS), fc.constantFrom('nope', '', 'T-DIARY', 't-desktop ', 'toString')),
    { maxLength: 8 }
  ),
  fc.anything()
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
    // A stale session copy may also carry other values; pick drops them.
    shownThoughtIds: fc.constant([]),
    calmMode: fc.boolean(),
  },
  { requiredKeys: [] }
);

// Fresh values for the lock screen flow writers.
const smallFreshArb = fc.record({
  bootSeen: fc.boolean(),
  stickyDismissed: fc.boolean(),
  hintLevel: levelArb,
  tutorialComplete: fc.boolean(),
});

// Edits a full-object writer makes on top of `{ ...load() }`.
const fullEditsArb = fc.record(
  {
    bootSeen: fc.boolean(),
    stickyDismissed: fc.boolean(),
    hintLevel: levelArb,
    tutorialComplete: fc.boolean(),
  },
  { requiredKeys: [] }
);

// How a save fails: not at all, the `save` callback throws, or setItem throws.
const failArb = fc.constantFrom('none', 'none', 'saveThrows', 'storageThrows');

// A snapshot choice: the latest stored state, or a stale one from history.
const staleFields = { stale: fc.boolean(), staleIndex: fc.nat(), fail: failArb };

const stepArb = fc.oneof(
  {
    weight: 4,
    arbitrary: fc.record({ kind: fc.constant('thought'), added: newThoughtsArb, ...staleFields }),
  },
  {
    weight: 3,
    arbitrary: fc.record({ kind: fc.constant('desktop'), edits: desktopEditsArb, ...staleFields }),
  },
  {
    weight: 2,
    arbitrary: fc.record({ kind: fc.constant('quest'), added: questListArb, ...staleFields }),
  },
  {
    weight: 2,
    arbitrary: fc.record({
      kind: fc.constant('full'),
      calmMode: fc.boolean(),
      edits: fullEditsArb,
      ...staleFields,
    }),
  },
  {
    weight: 1,
    arbitrary: fc.record({
      kind: fc.constant('small'),
      writer: fc.constantFrom(...SMALL_NAMES),
      fresh: smallFreshArb,
      ...staleFields,
    }),
  },
  {
    weight: 3,
    arbitrary: fc.record({ kind: fc.constant('badThought'), value: oddThoughtValueArb, fail: failArb }),
  },
  { weight: 1, arbitrary: fc.record({ kind: fc.constant('reset') }) }
);

// Ordered union of catalog ids, first occurrence kept.
function unionIds(stored, added, catalog) {
  const out = [];
  for (const id of [...stored, ...added]) {
    if (catalog.includes(id) && !out.includes(id)) out.push(id);
  }
  return out;
}

const own = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);

// Reference model: OR for flags, max for levels, highest Ending_Rank for
// endingChosen, ordered union for the id lists (string arrays only), max for
// lastSeenAt (finite values only, null lowest), replace for calmMode.
// Invalid values are ignored.
function modelApply(model, patch) {
  const next = {
    ...model,
    shownQuestIds: [...model.shownQuestIds],
    shownThoughtIds: [...model.shownThoughtIds],
    shownScareIds: [...model.shownScareIds],
  };
  for (const key of FLAG_KEYS) {
    if (own(patch, key) && isValidFlag(patch[key])) next[key] = model[key] || patch[key];
  }
  for (const key of LEVEL_KEYS) {
    if (own(patch, key) && isValidLevel(patch[key])) next[key] = Math.max(model[key], patch[key]);
  }
  if (own(patch, 'endingChosen') && isValidEnding(patch.endingChosen)
    && rankOf(patch.endingChosen) > rankOf(model.endingChosen)) {
    next.endingChosen = patch.endingChosen;
  }
  if (own(patch, 'shownQuestIds') && isStringList(patch.shownQuestIds)) {
    next.shownQuestIds = unionIds(model.shownQuestIds, patch.shownQuestIds, QUEST_IDS);
  }
  if (own(patch, 'shownThoughtIds') && isStringList(patch.shownThoughtIds)) {
    next.shownThoughtIds = unionIds(model.shownThoughtIds, patch.shownThoughtIds, THOUGHT_IDS);
  }
  if (own(patch, 'shownScareIds') && isStringList(patch.shownScareIds)) {
    next.shownScareIds = unionIds(model.shownScareIds, patch.shownScareIds, SCARE_IDS);
  }
  if (own(patch, 'lastSeenAt') && Number.isFinite(patch.lastSeenAt)) {
    next.lastSeenAt = model.lastSeenAt === null ? patch.lastSeenAt : Math.max(model.lastSeenAt, patch.lastSeenAt);
  }
  if (own(patch, 'calmMode') && isValidFlag(patch.calmMode)) next.calmMode = patch.calmMode;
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
  const latest = history[history.length - 1];
  const snapshot = step.stale ? history[step.staleIndex % history.length] : latest;
  switch (step.kind) {
    case 'thought':
      // The bubble's session list: a possibly stale stored list plus new ids.
      return { shownThoughtIds: [...snapshot.shownThoughtIds, ...step.added] };
    case 'desktop':
      return pick({ ...snapshot, ...step.edits }, DESKTOP_FIELDS);
    case 'quest':
      return { shownQuestIds: [...snapshot.shownQuestIds, ...step.added] };
    case 'full':
      // `{ ...load(), calmMode }` with a load that may have happened earlier.
      return { ...snapshot, ...step.edits, calmMode: step.calmMode };
    case 'small':
      return pick(step.stale ? snapshot : step.fresh, SMALL_WRITERS[step.writer]);
    default:
      return { shownThoughtIds: step.value };
  }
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

// True when `prefix` is the start of `list`.
const startsWith = (list, prefix) => prefix.every((id, i) => list[i] === id);

// Feature: hallowin-inner-thoughts, Property 5: Saves never remove a shown thought id
// **Validates: Requirements 7.9, 7.10, 7.11, 7.13**
test('Property 5: saves never remove a shown thought id', () => {
  const hadStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const hadMatchMedia = Object.getOwnPropertyDescriptor(globalThis, 'matchMedia');
  const storage = installFakeStorage();
  // No reduced-motion preference: an empty store loads as defaultProgress(false).
  Object.defineProperty(globalThis, 'matchMedia', {
    configurable: true,
    value: () => ({ matches: false }),
  });
  assert.ok(DESKTOP_FIELDS.length > 0);
  assert.ok(!DESKTOP_FIELDS.includes('shownThoughtIds'), 'the Desktop does not own shownThoughtIds');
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
              shownScareIds: [...initial.shownScareIds],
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
              assert.deepEqual(loadProgress().shownThoughtIds, [], 'Reset clears shownThoughtIds');
            } else {
              const patch = patchFor(step, history);
              const wanted = modelApply(model, patch);
              const merged = saveThrough(patch, step.fail, storage);

              // The returned object carries the merge even when the save fails.
              assert.deepEqual(merged, wanted, 'updateProgress returns the merged object');
              if (step.fail === 'none') model = wanted;

              // No save removes or reorders a stored thought id.
              const after = loadProgress();
              assert.ok(
                startsWith(after.shownThoughtIds, before.shownThoughtIds),
                `${step.kind} save removed a thought id: ${JSON.stringify(before.shownThoughtIds)} -> ${JSON.stringify(after.shownThoughtIds)}`
              );
              // Only catalog ids, each once.
              assert.equal(new Set(after.shownThoughtIds).size, after.shownThoughtIds.length);
              for (const id of after.shownThoughtIds) assert.ok(THOUGHT_IDS.includes(id), `unknown id ${id}`);
              // Fields outside the patch are never changed by this save.
              for (const key of Object.keys(before)) {
                if (!own(patch, key)) assert.deepEqual(after[key], before[key], `${step.kind} changed ${key}`);
              }
            }

            // Stored Progress equals the reference model after every step.
            // (An empty store, after only failed saves, loads as defaults.)
            if (storage.raw() !== null) assert.equal(storage.raw(), serializeProgress(model));
            assert.deepEqual(loadProgress(), model);
            history.push(loadProgress());
          }
        }
      ),
      { numRuns: 250 }
    );
  } finally {
    if (hadStorage) Object.defineProperty(globalThis, 'localStorage', hadStorage);
    else delete globalThis.localStorage;
    if (hadMatchMedia) Object.defineProperty(globalThis, 'matchMedia', hadMatchMedia);
    else delete globalThis.matchMedia;
  }
});
