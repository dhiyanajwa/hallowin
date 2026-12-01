// Version 8 Progress unit tests: version, key order, defaults, Scare_Ids,
// validity of the two new fields, migration, merge, Reset, and the import graph
// (hallowin-fourth-wall R8, R12.2i).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  PROGRESS_VERSION,
  PROGRESS_KEYS,
  STORAGE_KEY,
  SCARE_IDS,
  defaultProgress,
  deserializeProgress,
  loadProgress,
  mergeProgress,
  migrateProgress,
  normalizeShownScareIds,
  resetProgress,
  resetProgressObject,
  serializeProgress,
} from '../src/game/progress.js';

// ---------- Helpers ----------

// deepEqual ignores key order, so also check the keys in order.
function assertExact(actual, expected) {
  assert.deepEqual(actual, expected);
  assert.deepEqual(Object.keys(actual), Object.keys(expected));
}

// The version 8 key order (R8.2), written literally.
const KEYS = [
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

// The version 8 defaults (R8.3), written literally.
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

// A valid version 8 save with Tutorial_Done and Chapters 1 and 2 done.
function v8Save(overrides = {}) {
  return {
    ...DEFAULTS,
    bootSeen: true,
    stickyDismissed: true,
    hintLevel: 2,
    tutorialComplete: true,
    chapter1Complete: true,
    chapter1HintLevel: 1,
    chapter2Complete: true,
    chapter2HintLevel: 3,
    shownQuestIds: ['find-diary'],
    shownThoughtIds: ['t-desktop'],
    shownScareIds: ['fileGlitch'],
    lastSeenAt: 1700000000000,
    ...overrides,
  };
}

// Runs `fn` with a fake localStorage and matchMedia on globalThis, then restores them.
function withFakeBrowser({ raw = null, reducedMotion = false }, fn) {
  const items = new Map(raw === null ? [] : [[STORAGE_KEY, raw]]);
  const storage = {
    getItem: (key) => (items.has(key) ? items.get(key) : null),
    setItem: (key, value) => items.set(key, String(value)),
    removeItem: (key) => items.delete(key),
  };
  const fakes = {
    localStorage: storage,
    matchMedia: (query) => ({ matches: reducedMotion && query === '(prefers-reduced-motion: reduce)' }),
  };
  const saved = {};
  for (const name of Object.keys(fakes)) {
    saved[name] = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value: fakes[name], configurable: true, writable: true });
  }
  try {
    return fn(items);
  } finally {
    for (const name of Object.keys(fakes)) {
      if (saved[name]) Object.defineProperty(globalThis, name, saved[name]);
      else delete globalThis[name];
    }
  }
}

// ---------- Version, keys, defaults (R8.1, R8.2, R8.3) ----------

test('v8: PROGRESS_VERSION is 8', () => {
  assert.equal(PROGRESS_VERSION, 8);
});

test('v8: PROGRESS_KEYS has shownScareIds and lastSeenAt right after shownThoughtIds', () => {
  assert.deepEqual([...PROGRESS_KEYS], KEYS);
  assert.ok(Object.isFrozen(PROGRESS_KEYS));
  const at = PROGRESS_KEYS.indexOf('shownThoughtIds');
  assert.equal(PROGRESS_KEYS[at + 1], 'shownScareIds');
  assert.equal(PROGRESS_KEYS[at + 2], 'lastSeenAt');
  assert.equal(PROGRESS_KEYS[PROGRESS_KEYS.length - 1], 'calmMode');
});

test('v8: defaults have shownScareIds [] and lastSeenAt null, every other default unchanged', () => {
  assertExact(defaultProgress(), DEFAULTS);
  assertExact(defaultProgress(true), { ...DEFAULTS, calmMode: true });
  // A fresh array each call.
  assert.notEqual(defaultProgress().shownScareIds, defaultProgress().shownScareIds);
});

test('v8: serializeProgress writes keys in PROGRESS_KEYS order with shownScareIds cleaned', () => {
  const json = serializeProgress(v8Save({ shownScareIds: ['ghostCursor', 'nope', 'ghostCursor', 'lateNight'] }));
  const out = JSON.parse(json);
  assert.deepEqual(Object.keys(out), KEYS);
  assert.deepEqual(out.shownScareIds, ['ghostCursor', 'lateNight']);
  assert.equal(out.lastSeenAt, 1700000000000);
});

// ---------- SCARE_IDS and normalizeShownScareIds (R8.4) ----------

test('SCARE_IDS: exact value, order, and frozen', () => {
  assert.deepEqual([...SCARE_IDS], ['fileGlitch', 'lateNight', 'ghostCursor']);
  assert.ok(Object.isFrozen(SCARE_IDS));
  assert.throws(() => SCARE_IDS.push('tabTitle'), TypeError);
  assert.throws(() => {
    SCARE_IDS[0] = 'x';
  }, TypeError);
  assert.ok(!SCARE_IDS.includes('tabTitle'));
});

test('normalizeShownScareIds: drops unknown ids, keeps first occurrence and order', () => {
  assert.deepEqual(
    normalizeShownScareIds(['ghostCursor', 'tabTitle', 'fileGlitch', 'ghostCursor', 'FILEGLITCH', 'lateNight', 'fileGlitch']),
    ['ghostCursor', 'fileGlitch', 'lateNight'],
  );
  assert.deepEqual(normalizeShownScareIds(['lateNight', 'lateNight', 'lateNight']), ['lateNight']);
  assert.deepEqual(normalizeShownScareIds([1, null, undefined, {}, ['fileGlitch'], 'fileGlitch']), ['fileGlitch']);
  assert.deepEqual(normalizeShownScareIds([]), []);
  // The result is a new array, never SCARE_IDS itself.
  const all = normalizeShownScareIds(SCARE_IDS);
  assert.deepEqual(all, [...SCARE_IDS]);
  assert.notEqual(all, SCARE_IDS);
});

test('normalizeShownScareIds: [] for non-arrays, never throws', () => {
  for (const value of [undefined, null, 'fileGlitch', 7, true, {}, { 0: 'fileGlitch', length: 1 }, new Set(['lateNight']), () => []]) {
    assert.deepEqual(normalizeShownScareIds(value), [], String(value));
  }
  const throwing = new Proxy(['fileGlitch'], {
    get(target, key) {
      if (key === 'length') throw new Error('boom');
      return target[key];
    },
  });
  assert.deepEqual(normalizeShownScareIds(throwing), []);
});

// ---------- Invalid new fields give defaults (R8.5, R8.9) ----------

test('v8: a non-array shownScareIds or a non-string slot gives default Progress', () => {
  const holey = ['fileGlitch'];
  holey[2] = 'lateNight';
  const bad = [
    undefined,
    null,
    'fileGlitch',
    0,
    {},
    { 0: 'fileGlitch', length: 1 },
    [1],
    ['fileGlitch', 2],
    ['lateNight', null],
    holey,
  ];
  for (const shownScareIds of bad) {
    assertExact(migrateProgress(v8Save({ shownScareIds })), DEFAULTS, JSON.stringify(shownScareIds));
  }
  const missing = v8Save();
  delete missing.shownScareIds;
  assertExact(migrateProgress(missing), DEFAULTS);
  // The same through the JSON path.
  assertExact(deserializeProgress(JSON.stringify(v8Save({ shownScareIds: 'fileGlitch' }))), DEFAULTS);
  assertExact(deserializeProgress(JSON.stringify(v8Save({ shownScareIds: ['lateNight', 3] }))), DEFAULTS);
});

test('v8: lastSeenAt as a string, NaN, Infinity, or missing gives default Progress', () => {
  for (const lastSeenAt of ['1700000000000', '', NaN, Infinity, -Infinity, undefined, true, {}, [1]]) {
    assertExact(migrateProgress(v8Save({ lastSeenAt })), DEFAULTS, String(lastSeenAt));
  }
  const missing = v8Save();
  delete missing.lastSeenAt;
  assertExact(migrateProgress(missing), DEFAULTS);
  assertExact(deserializeProgress(JSON.stringify(v8Save({ lastSeenAt: '5' }))), DEFAULTS);
});

test('v8: a valid v8 save keeps lastSeenAt and cleans shownScareIds', () => {
  const save = v8Save({ shownScareIds: ['lateNight', 'tabTitle', 'lateNight', 'fileGlitch'], lastSeenAt: 0 });
  assertExact(migrateProgress(save), v8Save({ shownScareIds: ['lateNight', 'fileGlitch'], lastSeenAt: 0 }));
  assertExact(migrateProgress(v8Save({ lastSeenAt: null })), v8Save({ lastSeenAt: null }));
  assertExact(migrateProgress(v8Save({ lastSeenAt: -1.5 })), v8Save({ lastSeenAt: -1.5 }));
});

// ---------- Migration (R8.7, R8.8, R8.9) ----------

test('v8 migration: a valid v1 save', () => {
  const v1 = { version: 1, bootSeen: true, stickyDismissed: false, hintLevel: 3, tutorialComplete: true, calmMode: true };
  assertExact(migrateProgress(v1), {
    version: 8,
    bootSeen: true,
    stickyDismissed: false,
    hintLevel: 3,
    tutorialComplete: true,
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
    shownQuestIds: ['note-print'],
    shownThoughtIds: ['t-desktop'],
    shownScareIds: [],
    lastSeenAt: null,
    calmMode: true,
  });
});

test('v8 migration: a valid v5 save at Chapter_Level 2', () => {
  const v5 = {
    version: 5,
    bootSeen: true,
    stickyDismissed: true,
    hintLevel: 1,
    tutorialComplete: true,
    chapter1Complete: true,
    chapter1HintLevel: 2,
    chapter2Complete: true,
    chapter2HintLevel: 0,
    chapter3Complete: false,
    chapter3HintLevel: 1,
    chapter4Complete: false,
    chapter4HintLevel: 0,
    chapter5Complete: false,
    chapter5HintLevel: 0,
    chapter6Complete: false,
    chapter6HintLevel: 0,
    endingChosen: null,
    shownQuestIds: ['find-diary', 'bogus', 'find-diary'],
    calmMode: false,
  };
  assertExact(migrateProgress(v5), {
    version: 8,
    bootSeen: true,
    stickyDismissed: true,
    hintLevel: 1,
    tutorialComplete: true,
    chapter1Complete: true,
    chapter1HintLevel: 2,
    chapter2Complete: true,
    chapter2HintLevel: 0,
    chapter3Complete: false,
    chapter3HintLevel: 1,
    chapter4Complete: false,
    chapter4HintLevel: 0,
    chapter5Complete: false,
    chapter5HintLevel: 0,
    chapter6Complete: false,
    chapter6HintLevel: 0,
    endingChosen: null,
    shownQuestIds: ['find-diary', 'note-print', 'note-variables', 'note-slicing'],
    shownThoughtIds: ['t-desktop', 't-diary', 't-teamlink', 't-messages', 't-underneath'],
    shownScareIds: [],
    lastSeenAt: null,
    calmMode: false,
  });
});

test('v8 migration: a valid v6 save at Chapter_Level 6 keeps its cleaned thought ids', () => {
  const v6 = {
    version: 6,
    bootSeen: true,
    stickyDismissed: true,
    hintLevel: 0,
    tutorialComplete: true,
    chapter1Complete: true,
    chapter1HintLevel: 0,
    chapter2Complete: true,
    chapter2HintLevel: 1,
    chapter3Complete: true,
    chapter3HintLevel: 2,
    chapter4Complete: true,
    chapter4HintLevel: 3,
    chapter5Complete: true,
    chapter5HintLevel: 0,
    chapter6Complete: true,
    chapter6HintLevel: 1,
    endingChosen: 'B',
    shownQuestIds: [],
    shownThoughtIds: ['t-trace', 'nope', 't-trace'],
    calmMode: true,
  };
  assertExact(migrateProgress(v6), {
    version: 8,
    bootSeen: true,
    stickyDismissed: true,
    hintLevel: 0,
    tutorialComplete: true,
    chapter1Complete: true,
    chapter1HintLevel: 0,
    chapter2Complete: true,
    chapter2HintLevel: 1,
    chapter3Complete: true,
    chapter3HintLevel: 2,
    chapter4Complete: true,
    chapter4HintLevel: 3,
    chapter5Complete: true,
    chapter5HintLevel: 0,
    chapter6Complete: true,
    chapter6HintLevel: 1,
    endingChosen: 'B',
    shownQuestIds: [
      'note-print',
      'note-variables',
      'note-slicing',
      'note-lists',
      'note-loops',
      'note-if-else',
      'note-functions',
    ],
    shownThoughtIds: ['t-trace'],
    shownScareIds: [],
    lastSeenAt: null,
    calmMode: true,
  });
});

test('v8 migration: a valid v7 save gets the two new defaults and no catch-up', () => {
  const v7 = {
    version: 7,
    bootSeen: true,
    stickyDismissed: false,
    hintLevel: 2,
    tutorialComplete: true,
    chapter1Complete: true,
    chapter1HintLevel: 3,
    chapter2Complete: true,
    chapter2HintLevel: 2,
    chapter3Complete: true,
    chapter3HintLevel: 1,
    chapter4Complete: false,
    chapter4HintLevel: 0,
    chapter5Complete: false,
    chapter5HintLevel: 0,
    chapter6Complete: false,
    chapter6HintLevel: 0,
    endingChosen: null,
    shownQuestIds: ['find-diary', 'x', 'find-diary'],
    shownThoughtIds: ['t-diary', 'y', 't-diary'],
    calmMode: false,
  };
  const expected = {
    version: 8,
    bootSeen: true,
    stickyDismissed: false,
    hintLevel: 2,
    tutorialComplete: true,
    chapter1Complete: true,
    chapter1HintLevel: 3,
    chapter2Complete: true,
    chapter2HintLevel: 2,
    chapter3Complete: true,
    chapter3HintLevel: 1,
    chapter4Complete: false,
    chapter4HintLevel: 0,
    chapter5Complete: false,
    chapter5HintLevel: 0,
    chapter6Complete: false,
    chapter6HintLevel: 0,
    endingChosen: null,
    shownQuestIds: ['find-diary'],
    shownThoughtIds: ['t-diary'],
    shownScareIds: [],
    lastSeenAt: null,
    calmMode: false,
  };
  assertExact(migrateProgress(v7), expected);
  assertExact(deserializeProgress(JSON.stringify(v7)), expected);
  // Stray Fourth_Wall fields on a v7 save are not kept.
  assertExact(migrateProgress({ ...v7, shownScareIds: ['lateNight'], lastSeenAt: 123 }), expected);
});

test('v8 migration: a version 9 save gives default Progress without throwing', () => {
  assertExact(migrateProgress({ version: 9 }), DEFAULTS);
  assertExact(migrateProgress(v8Save({ version: 9 })), DEFAULTS);
  assertExact(deserializeProgress(JSON.stringify(v8Save({ version: 9 }))), DEFAULTS);
  withFakeBrowser({ raw: JSON.stringify(v8Save({ version: 9 })), reducedMotion: false }, () => {
    assertExact(loadProgress(), DEFAULTS);
  });
});

// ---------- Merge (R8.10, R8.11) ----------

test('merge lastSeenAt: maximum wins, a lower stale patch is ignored', () => {
  const stored = v8Save({ lastSeenAt: 5000 });
  assert.equal(mergeProgress(stored, { lastSeenAt: 4000 }).lastSeenAt, 5000);
  assert.equal(mergeProgress(stored, { lastSeenAt: 5000 }).lastSeenAt, 5000);
  assert.equal(mergeProgress(stored, { lastSeenAt: 9000 }).lastSeenAt, 9000);
  // The stored object is not changed.
  assert.equal(stored.lastSeenAt, 5000);
});

test('merge lastSeenAt: null, missing, or non-finite patch values keep the stored value', () => {
  const stored = v8Save({ lastSeenAt: 5000 });
  for (const lastSeenAt of [null, undefined, NaN, Infinity, -Infinity, '9000', true]) {
    assert.equal(mergeProgress(stored, { lastSeenAt }).lastSeenAt, 5000, String(lastSeenAt));
  }
  assert.equal(mergeProgress(stored, {}).lastSeenAt, 5000);
  assert.equal(mergeProgress(stored, { bootSeen: true }).lastSeenAt, 5000);
});

test('merge lastSeenAt: a stored null is replaced by any finite value', () => {
  const stored = v8Save({ lastSeenAt: null });
  assert.equal(mergeProgress(stored, { lastSeenAt: 1 }).lastSeenAt, 1);
  assert.equal(mergeProgress(stored, { lastSeenAt: 0 }).lastSeenAt, 0);
  assert.equal(mergeProgress(stored, { lastSeenAt: -10 }).lastSeenAt, -10);
  assert.equal(mergeProgress(stored, { lastSeenAt: null }).lastSeenAt, null);
  assert.equal(mergeProgress(defaultProgress(), { lastSeenAt: 1700000000000 }).lastSeenAt, 1700000000000);
});

test('merge shownScareIds: ordered union, stored order first, Scare_Ids only', () => {
  const stored = v8Save({ shownScareIds: ['lateNight'] });
  const merged = mergeProgress(stored, { shownScareIds: ['ghostCursor', 'tabTitle', 'lateNight', 'fileGlitch', 'ghostCursor'] });
  assert.deepEqual(merged.shownScareIds, ['lateNight', 'ghostCursor', 'fileGlitch']);
  // A stale empty patch never drops a stored id.
  assert.deepEqual(mergeProgress(v8Save({ shownScareIds: ['fileGlitch', 'ghostCursor'] }), { shownScareIds: [] }).shownScareIds, [
    'fileGlitch',
    'ghostCursor',
  ]);
  assert.deepEqual(stored.shownScareIds, ['lateNight']);
  // Every other field is left as stored.
  assertExact(merged, v8Save({ shownScareIds: ['lateNight', 'ghostCursor', 'fileGlitch'] }));
});

test('merge shownScareIds: a patch that is not an array of strings is ignored', () => {
  const stored = v8Save({ shownScareIds: ['fileGlitch'] });
  for (const shownScareIds of ['lateNight', null, 3, {}, ['lateNight', 2], [null], { 0: 'lateNight', length: 1 }]) {
    assert.deepEqual(mergeProgress(stored, { shownScareIds }).shownScareIds, ['fileGlitch'], JSON.stringify(shownScareIds));
  }
});

// ---------- Reset (R8.15) ----------

test('v8 reset: resetProgressObject keeps only calmMode', () => {
  const full = v8Save({ shownScareIds: [...SCARE_IDS], lastSeenAt: 1700000000000, endingChosen: 'A' });
  for (const calmMode of [true, false]) {
    assertExact(resetProgressObject({ ...full, calmMode }), { ...DEFAULTS, calmMode });
  }
});

test('v8 reset: resetProgress stores defaults with only calmMode kept', () => {
  const full = v8Save({ shownScareIds: ['lateNight', 'ghostCursor'], lastSeenAt: 42, calmMode: true });
  withFakeBrowser({ raw: JSON.stringify(full) }, (items) => {
    assertExact(resetProgress(), { ...DEFAULTS, calmMode: true });
    assertExact(JSON.parse(items.get(STORAGE_KEY)), { ...DEFAULTS, calmMode: true });
  });
});

// ---------- Import graph (R8.16) ----------

test('progress.js imports only ./quests.js and ./thoughts.js', () => {
  const src = readFileSync(fileURLToPath(new URL('../src/game/progress.js', import.meta.url)), 'utf8');
  // Blank block and line comments so prose never counts as an import.
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const specifiers = [];
  for (const m of code.matchAll(/^\s*(?:import|export)\b[^;]*?\bfrom\s*['"]([^'"]+)['"]/gm)) specifiers.push(m[1]);
  for (const m of code.matchAll(/^\s*import\s*['"]([^'"]+)['"]/gm)) specifiers.push(m[1]);
  assert.deepEqual(specifiers.sort(), ['./quests.js', './thoughts.js']);
  assert.ok(!/\bimport\s*\(/.test(code), 'no dynamic import');
  assert.ok(!/\brequire\s*\(/.test(code), 'no require');
});
