import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import fc from 'fast-check';
import {
  PROGRESS_VERSION,
  STORAGE_KEY,
  SCARE_IDS,
  defaultProgress,
  serializeProgress,
  loadProgress,
  saveProgress,
  updateProgress,
  resetProgress,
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

const levelArb = fc.integer({ min: 0, max: 3 });
const endingArb = fc.constantFrom('A', 'B', null);

// Clock times in ms: integers and fractions, never -0 (JSON turns -0 into 0).
const clockArb = fc.oneof(
  { weight: 3, arbitrary: fc.integer({ min: 0, max: 4102444800000 }) },
  { weight: 1, arbitrary: fc.double({ min: 0, max: 4102444800000, noNaN: true }).map((v) => v + 0) }
);

// Valid v8 progress for the initial store.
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
  shownScareIds: fc.shuffledSubarray([...SCARE_IDS]),
  lastSeenAt: fc.oneof(fc.constant(null), clockArb),
  calmMode: fc.boolean(),
});

// Sparse array: a hole before a valid Scare_Id.
function sparseScareList() {
  const list = [];
  list[1] = 'fileGlitch';
  return list;
}

// lastSeenAt patch values that are not finite numbers (all ignored by the merge).
const badSeenAtArb = fc.oneof(
  fc.constantFrom(NaN, Infinity, -Infinity, null, undefined, '1700000000000', '', true, {}, [5]),
  fc.anything().filter((v) => !Number.isFinite(v))
);

// shownScareIds patch values: not arrays, arrays with non-string slots, and
// string arrays with unknown ids (the last kind is valid and merges, keeping only Scare_Ids).
const oddScareValueArb = fc.oneof(
  fc.constantFrom(
    'fileGlitch', '', 1, null, undefined, true, {}, { length: 1, 0: 'lateNight' },
    [1], [null], [undefined], ['ghostCursor', 2], [['fileGlitch']], [{}]
  ),
  fc.constant(null).map(() => sparseScareList()),
  fc.array(
    fc.oneof(fc.constantFrom(...SCARE_IDS), fc.constantFrom('nope', '', 'FILEGLITCH', 'lateNight ', 'toString')),
    { maxLength: 6 }
  ),
  fc.anything()
);

// Local Desktop edits to its session copy (a stale copy may carry old values).
const desktopEditsArb = fc.record(
  {
    chapter1Complete: fc.boolean(),
    chapter2HintLevel: levelArb,
    chapter4Complete: fc.boolean(),
    chapter6HintLevel: levelArb,
    endingChosen: endingArb,
    calmMode: fc.boolean(),
  },
  { requiredKeys: [] }
);

// How a save fails: not at all, the `save` callback throws, or setItem throws.
const failArb = fc.constantFrom('none', 'none', 'saveThrows', 'storageThrows');

// A snapshot choice: the latest stored state, or a stale one from history.
const staleFields = { stale: fc.boolean(), staleIndex: fc.nat(), fail: failArb };

const stepArb = fc.oneof(
  // Fourth_Wall install or page-hidden save: { lastSeenAt: <Clock time> } (R5.1, R5.2).
  // The clock may be behind the stored value (another tab, a clock change).
  { weight: 4, arbitrary: fc.record({ kind: fc.constant('seenAt'), at: clockArb, fail: failArb }) },
  // Fourth_Wall scare record: { shownScareIds: [id] }.
  {
    weight: 3,
    arbitrary: fc.record({ kind: fc.constant('scare'), id: fc.constantFrom(...SCARE_IDS), fail: failArb }),
  },
  // A session list: a possibly stale stored list plus a new id.
  {
    weight: 2,
    arbitrary: fc.record({ kind: fc.constant('scareList'), id: fc.constantFrom(...SCARE_IDS), ...staleFields }),
  },
  { weight: 2, arbitrary: fc.record({ kind: fc.constant('badSeenAt'), value: badSeenAtArb, fail: failArb }) },
  { weight: 2, arbitrary: fc.record({ kind: fc.constant('badScare'), value: oddScareValueArb, fail: failArb }) },
  // Existing writers: the Desktop's DESKTOP_FIELDS save from its session copy.
  {
    weight: 3,
    arbitrary: fc.record({ kind: fc.constant('desktop'), edits: desktopEditsArb, ...staleFields }),
  },
  // Full-object writer `{ ...load(), calmMode }`: carries old lastSeenAt and shownScareIds.
  {
    weight: 3,
    arbitrary: fc.record({ kind: fc.constant('full'), calmMode: fc.boolean(), ...staleFields }),
  },
  // Thought bubble and quest notifier saves.
  {
    weight: 1,
    arbitrary: fc.record({
      kind: fc.constant('thought'),
      added: fc.shuffledSubarray([...THOUGHT_IDS], { maxLength: 3 }),
      ...staleFields,
    }),
  },
  {
    weight: 1,
    arbitrary: fc.record({
      kind: fc.constant('quest'),
      added: fc.shuffledSubarray([...QUEST_IDS], { maxLength: 3 }),
      ...staleFields,
    }),
  },
  { weight: 1, arbitrary: fc.record({ kind: fc.constant('reset') }) }
);

const own = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);

// Every slot, holes included, holds a string.
const isStringList = (v) => Array.isArray(v) && Array.from(v).every((x) => typeof x === 'string');

// Keeps only the listed fields of `source`.
function pick(source, keys) {
  const out = {};
  for (const key of keys) {
    out[key] = Array.isArray(source[key]) ? [...source[key]] : source[key];
  }
  return out;
}

// Builds the patch for a step from the stored-state history.
function patchFor(step, history) {
  const latest = history[history.length - 1];
  const snapshot = step.stale ? history[step.staleIndex % history.length] : latest;
  switch (step.kind) {
    case 'seenAt':
      return { lastSeenAt: step.at };
    case 'scare':
      return { shownScareIds: [step.id] };
    case 'scareList':
      return { shownScareIds: [...snapshot.shownScareIds, step.id] };
    case 'badSeenAt':
      return { lastSeenAt: step.value };
    case 'badScare':
      return { shownScareIds: step.value };
    case 'desktop':
      return pick({ ...snapshot, ...step.edits }, DESKTOP_FIELDS);
    case 'full':
      return { ...snapshot, calmMode: step.calmMode };
    case 'thought':
      return { shownThoughtIds: [...snapshot.shownThoughtIds, ...step.added] };
    default:
      return { shownQuestIds: [...snapshot.shownQuestIds, ...step.added] };
  }
}

// Reference model for the two v8 fields only (R8.10, R8.11).
function modelApply(model, patch) {
  const next = { lastSeenAt: model.lastSeenAt, shownScareIds: [...model.shownScareIds] };
  if (own(patch, 'shownScareIds') && isStringList(patch.shownScareIds)) {
    for (const id of patch.shownScareIds) {
      if (SCARE_IDS.includes(id) && !next.shownScareIds.includes(id)) next.shownScareIds.push(id);
    }
  }
  if (own(patch, 'lastSeenAt') && Number.isFinite(patch.lastSeenAt)) {
    next.lastSeenAt = model.lastSeenAt === null ? patch.lastSeenAt : Math.max(model.lastSeenAt, patch.lastSeenAt);
  }
  return next;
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
    reset: (initial) => {
      map.clear();
      if (initial !== null) map.set(STORAGE_KEY, serializeProgress(initial));
    },
    setFailSet: (v) => { failSet = v; },
  };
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

// null is lower than every finite number.
const seenAtAtLeast = (after, before) => before === null || (after !== null && after >= before);

// True when `prefix` is the start of `list`.
const startsWith = (list, prefix) => prefix.every((id, i) => list[i] === id);

// Feature: hallowin-fourth-wall, Property 6: Merge never lowers lastSeenAt and never drops a Scare_Id
// **Validates: Requirements 5.1, 5.2, 8.10, 8.11**
test('Property 6: merge never lowers lastSeenAt and never drops a Scare_Id', () => {
  const hadStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const hadMatchMedia = Object.getOwnPropertyDescriptor(globalThis, 'matchMedia');
  const storage = installFakeStorage();
  // No reduced-motion preference: an empty store loads as defaultProgress(false).
  Object.defineProperty(globalThis, 'matchMedia', {
    configurable: true,
    value: () => ({ matches: false }),
  });
  assert.ok(DESKTOP_FIELDS.length > 0);
  try {
    fc.assert(
      fc.property(
        fc.option(validProgressArb, { nil: null }),
        fc.array(stepArb, { maxLength: 40 }),
        (initial, steps) => {
          storage.reset(initial);
          const start = initial ?? defaultProgress();
          let model = { lastSeenAt: start.lastSeenAt, shownScareIds: [...start.shownScareIds] };
          // Every stored state seen so far: the pool of stale snapshots.
          const history = [loadProgress()];

          for (const step of steps) {
            const before = loadProgress();

            if (step.kind === 'reset') {
              // "Reset game" is the only way to clear both fields.
              const fresh = resetProgress();
              assert.deepEqual(fresh.shownScareIds, []);
              assert.equal(fresh.lastSeenAt, null);
              model = { lastSeenAt: null, shownScareIds: [] };
            } else {
              const patch = patchFor(step, history);
              const wanted = modelApply(model, patch);
              const merged = saveThrough(patch, step.fail, storage);

              // The returned object carries the merge even when the save fails.
              assert.equal(merged.lastSeenAt, wanted.lastSeenAt, `${step.kind}: returned lastSeenAt`);
              assert.deepEqual(merged.shownScareIds, wanted.shownScareIds, `${step.kind}: returned shownScareIds`);
              if (step.fail === 'none') model = wanted;

              const after = loadProgress();
              // The stored lastSeenAt never decreases.
              assert.ok(
                seenAtAtLeast(after.lastSeenAt, before.lastSeenAt),
                `${step.kind} lowered lastSeenAt: ${before.lastSeenAt} -> ${after.lastSeenAt}`
              );
              // The stored shownScareIds never loses or reorders an id.
              assert.ok(
                startsWith(after.shownScareIds, before.shownScareIds),
                `${step.kind} dropped a Scare_Id: ${JSON.stringify(before.shownScareIds)} -> ${JSON.stringify(after.shownScareIds)}`
              );
              // Only Scare_Ids, each once.
              assert.equal(new Set(after.shownScareIds).size, after.shownScareIds.length);
              for (const id of after.shownScareIds) assert.ok(SCARE_IDS.includes(id), `unknown id ${id}`);
            }

            // The stored fields equal the reference model after every step.
            const now = loadProgress();
            assert.equal(now.lastSeenAt, model.lastSeenAt, 'stored lastSeenAt matches the model');
            assert.deepEqual(now.shownScareIds, model.shownScareIds, 'stored shownScareIds matches the model');
            history.push(now);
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
