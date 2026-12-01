// Version 6 Progress unit tests (R7, R15.2g).
// Part 1 (task 4.7): pure checks. Part 2 (task 7.4) appends the bubble save checks below.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  PROGRESS_VERSION,
  PROGRESS_KEYS,
  defaultProgress,
  deserializeProgress,
  mergeProgress,
  migrateProgress,
  normalizeShownThoughtIds,
  resetProgressObject,
  serializeProgress,
} from '../src/game/progress.js';

// ---------- Shared helpers (also for the bubble save checks) ----------

// deepEqual ignores key order, so also check the keys in order.
function assertExact(actual, expected) {
  assert.deepEqual(actual, expected);
  assert.deepEqual(Object.keys(actual), Object.keys(expected));
}

// The R7.2 key order, written literally.
const V6_KEYS = [
  'version',
  'bootSeen',
  'stickyDismissed',
  'hintLevel',
  'tutorialComplete',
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
  'shownQuestIds',
  'shownThoughtIds',
  'shownScareIds',
  'lastSeenAt',
  'calmMode',
];

// The exact v8 default object (R7.1), written literally.
const DEFAULTS = {
  version: 8,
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
  calmMode: false,
};

// A valid v6 save with non-default values everywhere; `overrides` replaces fields.
function fullV6(overrides = {}) {
  return {
    version: 6,
    bootSeen: true,
    stickyDismissed: true,
    hintLevel: 2,
    tutorialComplete: true,
    chapter1Complete: true,
    chapter1HintLevel: 1,
    chapter2Complete: true,
    chapter2HintLevel: 3,
    chapter3Complete: false,
    chapter3HintLevel: 2,
    chapter4Complete: false,
    chapter4HintLevel: 0,
    chapter5Complete: false,
    chapter5HintLevel: 0,
    chapter6Complete: false,
    chapter6HintLevel: 0,
    endingChosen: null,
    shownQuestIds: ['learn-print'],
    shownThoughtIds: ['t-desktop', 't-diary'],
    shownScareIds: [],
    lastSeenAt: null,
    calmMode: false,
    ...overrides,
  };
}

// ---------- Part 1: pure checks (task 4.7) ----------

test('v8: PROGRESS_VERSION is 8', () => {
  assert.equal(PROGRESS_VERSION, 8);
});

test('v6: defaultProgress is the exact default object with shownThoughtIds []', () => {
  assertExact(defaultProgress(), DEFAULTS);
  assertExact(defaultProgress(true), { ...DEFAULTS, calmMode: true });
  // A fresh array each call.
  assert.notEqual(defaultProgress().shownThoughtIds, defaultProgress().shownThoughtIds);
});

test('v6: PROGRESS_KEYS has shownThoughtIds right after shownQuestIds', () => {
  assert.deepEqual([...PROGRESS_KEYS], V6_KEYS);
  const i = PROGRESS_KEYS.indexOf('shownQuestIds');
  assert.equal(PROGRESS_KEYS[i + 1], 'shownThoughtIds');
});

test('v6: serialized keys follow the fixed order and drop unknown fields', () => {
  const saved = JSON.parse(serializeProgress({ extra: 1, ...fullV6() }));
  assert.deepEqual(Object.keys(saved), V6_KEYS);
  assertExact(saved, fullV6());
});

test('v8: {"version":9} gives defaults', () => {
  assertExact(deserializeProgress('{"version":9}'), DEFAULTS);
  assertExact(migrateProgress({ version: 9 }), DEFAULTS);
  // A full save marked version 9 is still unknown.
  assertExact(migrateProgress(fullV6({ version: 9 })), DEFAULTS);
});

test('v6: shownThoughtIds "t-desktop" in a v6 save gives defaults', () => {
  const bad = fullV6({ shownThoughtIds: 't-desktop' });
  assertExact(migrateProgress(bad), DEFAULTS);
  assertExact(deserializeProgress(JSON.stringify(bad)), DEFAULTS);
});

test('v6: shownThoughtIds [1] in a v6 save gives defaults', () => {
  const bad = fullV6({ shownThoughtIds: [1] });
  assertExact(migrateProgress(bad), DEFAULTS);
  assertExact(deserializeProgress(JSON.stringify(bad)), DEFAULTS);
});

test('v6: a v6 save missing shownThoughtIds gives defaults', () => {
  const bad = fullV6();
  delete bad.shownThoughtIds;
  assertExact(migrateProgress(bad), DEFAULTS);
});

test('v6: load drops unknown and repeated thought ids, keeping first order', () => {
  const save = fullV6({ shownThoughtIds: ['t-diary', 'nope', 't-desktop', 't-diary', 'T-DESKTOP'] });
  const loaded = deserializeProgress(JSON.stringify(save));
  // The v6 save migrates to v8 and catches up the notes of Chapter_Level 2.
  assertExact(
    loaded,
    fullV6({
      version: 8,
      shownQuestIds: ['learn-print', 'note-print', 'note-variables', 'note-slicing'],
      shownThoughtIds: ['t-diary', 't-desktop'],
    }),
  );
  // A valid v6 save gets no catch-up ids added (only its own cleaned list).
  assert.deepEqual(migrateProgress(fullV6({ shownThoughtIds: [] })).shownThoughtIds, []);
});

test('v6: serialize drops unknown and repeated thought ids', () => {
  const saved = JSON.parse(serializeProgress(fullV6({ shownThoughtIds: ['t-messages', 'x', 't-messages', 't-diary'] })));
  assert.deepEqual(saved.shownThoughtIds, ['t-messages', 't-diary']);
  // A non-array is saved as [].
  assert.deepEqual(JSON.parse(serializeProgress(fullV6({ shownThoughtIds: 'oops' }))).shownThoughtIds, []);
});

test('v6: normalizeShownThoughtIds keeps catalog ids once, in order, and never throws', () => {
  assert.deepEqual(normalizeShownThoughtIds(['t-trace', 't-trace', 'bad', 't-desktop']), ['t-trace', 't-desktop']);
  for (const v of [undefined, null, 't-desktop', 1, {}, { length: 1, 0: 't-desktop' }]) {
    assert.deepEqual(normalizeShownThoughtIds(v), []);
  }
  // Prototype names are never catalog ids.
  assert.deepEqual(normalizeShownThoughtIds(['toString', '__proto__', 'constructor']), []);
});

test('v6 merge: ordered union, stored order first, then new ids in patch order', () => {
  const stored = fullV6({ version: 8, shownThoughtIds: ['t-diary', 't-desktop'] });
  const merged = mergeProgress(stored, { shownThoughtIds: ['t-messages', 't-desktop', 't-teamlink'] });
  assert.deepEqual(merged.shownThoughtIds, ['t-diary', 't-desktop', 't-messages', 't-teamlink']);
  // Other fields are untouched.
  assertExact(merged, fullV6({ version: 8, shownThoughtIds: ['t-diary', 't-desktop', 't-messages', 't-teamlink'] }));
});

test('v6 merge: a stale list removes no stored id', () => {
  const stored = fullV6({ version: 8, shownThoughtIds: ['t-desktop', 't-diary', 't-teamlink'] });
  assert.deepEqual(mergeProgress(stored, { shownThoughtIds: ['t-desktop'] }).shownThoughtIds, [
    't-desktop',
    't-diary',
    't-teamlink',
  ]);
  assert.deepEqual(mergeProgress(stored, { shownThoughtIds: [] }).shownThoughtIds, ['t-desktop', 't-diary', 't-teamlink']);
});

test('v6 merge: a patch without shownThoughtIds keeps the stored list', () => {
  const stored = fullV6({ version: 8, shownThoughtIds: ['t-desktop', 't-diary'] });
  assert.deepEqual(mergeProgress(stored, { chapter3Complete: true }).shownThoughtIds, ['t-desktop', 't-diary']);
  assert.deepEqual(mergeProgress(stored, { calmMode: true }).shownThoughtIds, ['t-desktop', 't-diary']);
});

test('v6 merge: an invalid shownThoughtIds patch is ignored', () => {
  const stored = fullV6({ version: 8, shownThoughtIds: ['t-desktop'] });
  const invalid = ['t-diary', 1, null, {}, [1], ['t-diary', 2], [null], [, 't-diary']]; // last one is sparse
  for (const value of invalid) {
    assertExact(mergeProgress(stored, { shownThoughtIds: value }), stored);
  }
});

test('v6 merge: unknown and repeated ids in a patch are dropped', () => {
  const stored = fullV6({ version: 8, shownThoughtIds: ['t-desktop'] });
  const merged = mergeProgress(stored, { shownThoughtIds: ['bogus', 't-diary', 't-diary', 't-desktop', 'toString'] });
  assert.deepEqual(merged.shownThoughtIds, ['t-desktop', 't-diary']);
});

test('v6 merge: does not mutate the stored object or the patch', () => {
  const stored = fullV6({ shownThoughtIds: ['t-desktop'] });
  const patch = { shownThoughtIds: ['t-diary'] };
  mergeProgress(stored, patch);
  assert.deepEqual(stored.shownThoughtIds, ['t-desktop']);
  assert.deepEqual(patch.shownThoughtIds, ['t-diary']);
});

test('v6 reset: keeps only calmMode and clears shownThoughtIds', () => {
  const full = fullV6({ shownThoughtIds: ['t-desktop', 't-diary', 't-teamlink'], endingChosen: 'A' });
  assertExact(resetProgressObject({ ...full, calmMode: true }), { ...DEFAULTS, calmMode: true });
  assertExact(resetProgressObject({ ...full, calmMode: false }), DEFAULTS);
  assert.deepEqual(resetProgressObject(full).shownThoughtIds, []);
});

// Reads the DESKTOP_FIELDS literal from src/os/desktop.js (it is not exported).
function readDesktopFields() {
  const src = readFileSync(new URL('../src/os/desktop.js', import.meta.url), 'utf8');
  const match = src.match(/const DESKTOP_FIELDS = Object\.freeze\(\[([\s\S]*?)\]\);/);
  assert.ok(match, 'DESKTOP_FIELDS literal not found in src/os/desktop.js');
  return [...match[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
}

test('v6: DESKTOP_FIELDS is unchanged and holds no shownThoughtIds (R7.12)', () => {
  assert.deepEqual(readDesktopFields(), [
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
});

// ---------- Part 2: bubble save checks (task 7.4) go below ----------

// The bubble imports updateProgress straight from progress.js, so the patch it
// builds is not visible through its injected load/save. A resolve hook sends the
// bubble's import of '../game/progress.js' to a wrapper module that re-exports the
// real progress.js and records each patch object before calling the real
// updateProgress. thoughtSim.js (and so thoughtBubble.js) is imported only after
// the hook is in place. The hook runs only in this test process.
import { registerHooks } from 'node:module';

const PROGRESS_URL = new URL('../src/game/progress.js', import.meta.url).href;
const BUBBLE_URL = new URL('../src/os/thoughtBubble.js', import.meta.url).href;
const PATCH_LOG = '__hallowinBubblePatches';
globalThis[PATCH_LOG] = [];

const SPY_SOURCE = [
  `import { updateProgress as realUpdate } from ${JSON.stringify(PROGRESS_URL)};`,
  `export * from ${JSON.stringify(PROGRESS_URL)};`,
  'export function updateProgress(patch, options) {',
  `  globalThis[${JSON.stringify(PATCH_LOG)}].push(patch);`,
  '  return realUpdate(patch, options);',
  '}',
].join('\n');
const SPY_URL = `data:text/javascript,${encodeURIComponent(SPY_SOURCE)}`;

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (context.parentURL === BUBBLE_URL && specifier === '../game/progress.js') {
      return { url: SPY_URL, format: 'module', shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});

const { createShellSim } = await import('./thoughtSim.js');

// Clears the patch log and returns it.
function freshPatchLog() {
  globalThis[PATCH_LOG].length = 0;
  return globalThis[PATCH_LOG];
}

// Words that would point at engine or timer state in a save.
const TRANSIENT_KEY = /queue|due|visible|timer|wake|pending|hold|lastclose/i;

// Checks one serialized save: exactly PROGRESS_KEYS in order, nothing transient.
function assertCleanSave(raw, expectedThoughtIds) {
  assert.equal(typeof raw, 'string');
  const saved = JSON.parse(raw);
  assert.deepEqual(Object.keys(saved), [...PROGRESS_KEYS]);
  for (const key of Object.keys(saved)) assert.doesNotMatch(key, TRANSIENT_KEY);
  assert.deepEqual(saved.shownThoughtIds, expectedThoughtIds);
  // Every value is plain JSON data of the R7.1 shape: no nested queue entries.
  for (const key of PROGRESS_KEYS) {
    const value = saved[key];
    if (Array.isArray(value)) {
      assert.ok(value.every((v) => typeof v === 'string'), `${key} holds only strings`);
    } else if (value !== null) {
      assert.notEqual(typeof value, 'object', `${key} is not an object`);
    }
  }
}

test('v6 bubble: the patch passed to updateProgress has the single key shownThoughtIds (R7.12)', () => {
  const patches = freshPatchLog();
  const stored = { ...DEFAULTS, bootSeen: true, tutorialComplete: true, chapter1Complete: true };
  const sim = createShellSim({ stored });
  // Shell 1: t-desktop, then the catch-up t-diary, then its Follower t-teamlink.
  sim.run([{ event: { type: 'desktopShown' } }, { dt: 40000 }]);
  // Shell 2 after a reload: a Desktop save, then t-messages and its Follower.
  sim.run([
    { reload: true },
    { event: { type: 'desktopShown' } },
    { progress: { chapter2Complete: true } },
    { event: { type: 'fileOpenedAfterSolve', fileId: 'messages.db' } },
    { dt: 40000 },
  ]);
  const result = sim.result();

  assert.deepEqual(
    result.starts.map((s) => s.id),
    ['t-desktop', 't-diary', 't-teamlink', 't-messages', 't-underneath'],
  );
  // The spy saw every bubble save, one patch per save.
  assert.equal(patches.length, result.bubbleSaves.length);
  assert.ok(patches.length >= result.starts.length);

  patches.forEach((patch, i) => {
    assert.equal(Object.getPrototypeOf(patch), Object.prototype, 'patch is a plain object');
    assert.deepEqual(Reflect.ownKeys(patch), ['shownThoughtIds']);
    assert.ok(Array.isArray(patch.shownThoughtIds));
    // The patch carries the engine's shownIds at save time.
    assert.deepEqual(patch.shownThoughtIds, result.bubbleSaves[i].stateIds);
    // The injected save got the merged Progress with only the v6 keys.
    assertCleanSave(serializeProgress(result.bubbleSaves[i].saved), result.bubbleSaves[i].saved.shownThoughtIds);
  });

  // The Desktop's own save kept the shown ids, and the final save holds all five.
  assert.ok(result.saves.some((s) => s.writer === 'desktop' && s.ok));
  assertCleanSave(sim.store.raw(), ['t-desktop', 't-diary', 't-teamlink', 't-messages', 't-underneath']);
});

test('v6 bubble: a queued, not yet shown Thought is never saved (R7.14)', () => {
  const patches = freshPatchLog();
  const stored = { ...DEFAULTS, bootSeen: true };
  const sim = createShellSim({ stored });
  // The dialog hold keeps t-desktop queued past its Due_Time; a Desktop save runs meanwhile.
  sim.run([
    { dialog: 'open' },
    { event: { type: 'desktopShown' } },
    { dt: 5000 },
    { progress: { tutorialComplete: true } },
    { dt: 5000 },
  ]);

  const state = sim.state();
  assert.deepEqual(
    state.queue.map((q) => q.id),
    ['t-desktop'],
  );
  assert.equal(state.visible, null);
  assert.equal(patches.length, 0);
  assert.equal(sim.result().bubbleSaves.length, 0);

  const raw = sim.store.raw();
  assertCleanSave(raw, []);
  assert.equal(JSON.parse(raw).tutorialComplete, true);
  assert.ok(!raw.includes('t-desktop'), 'the queued id is not in the save');

  // A reload starts with an empty queue: nothing of the old queue came back.
  sim.reload();
  assert.deepEqual(sim.state().queue, []);
  assert.deepEqual(sim.state().shownIds, []);
  assertCleanSave(sim.store.raw(), []);
});

test('v6 bubble: with one bubble visible and one queued, the save holds only the shown id (R7.14)', () => {
  const patches = freshPatchLog();
  const stored = { ...DEFAULTS, bootSeen: true, tutorialComplete: true, chapter1Complete: true };
  const sim = createShellSim({ stored });
  // t-desktop starts at 1000; t-diary (catch-up) waits behind it.
  sim.run([{ event: { type: 'desktopShown' } }, { dt: 2000 }]);

  const state = sim.state();
  assert.equal(state.visible && state.visible.id, 't-desktop');
  assert.deepEqual(
    state.queue.map((q) => q.id),
    ['t-diary'],
  );
  assert.equal(patches.length, 1);
  assert.deepEqual(patches[0], { shownThoughtIds: ['t-desktop'] });

  const raw = sim.store.raw();
  assertCleanSave(raw, ['t-desktop']);
  assert.ok(!raw.includes('t-diary'), 'the queued id is not in the save');
});
