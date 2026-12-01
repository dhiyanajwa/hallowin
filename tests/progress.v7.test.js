// Version 7 Progress unit tests: the note catch-up, isCurrentProgress, Reset,
// and the Team_Page restore decision (hallowin-python-notes R10, R12.2l).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PROGRESS_VERSION,
  PROGRESS_KEYS,
  STORAGE_KEY,
  defaultProgress,
  deserializeProgress,
  isCurrentProgress,
  loadProgress,
  migrateProgress,
  resetProgress,
  resetProgressObject,
  serializeProgress,
} from '../src/game/progress.js';
import { NOTE_QUEST_IDS } from '../src/game/quests.js';
import { PYTHON_NOTES, listNotes, noteStatus } from '../src/game/pythonNotesCatalog.js';
import { shouldRestoreMira } from '../src/game/teamRestore.js';

// ---------- Helpers ----------

// deepEqual ignores key order, so also check the keys in order.
function assertExact(actual, expected) {
  assert.deepEqual(actual, expected);
  assert.deepEqual(Object.keys(actual), Object.keys(expected));
}

// The key order before this feature (R10.1), written literally.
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

// The version 6 defaults with `version` changed to 8 and the two new fields, written literally.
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

// A full save at `version` (6, 7, or 8) with Tutorial_Done and Chapters 1 and 2 done.
function fullSave(version, overrides = {}) {
  return {
    version,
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
    shownQuestIds: ['find-diary'],
    shownThoughtIds: ['t-desktop'],
    shownScareIds: [],
    lastSeenAt: null,
    calmMode: false,
    ...overrides,
  };
}

const ALL_CHAPTERS = {
  chapter1Complete: true,
  chapter2Complete: true,
  chapter3Complete: true,
  chapter4Complete: true,
  chapter5Complete: true,
  chapter6Complete: true,
};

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

// ---------- Version, keys, defaults (R10.1) ----------

test('v8: PROGRESS_VERSION is 8', () => {
  assert.equal(PROGRESS_VERSION, 8);
});

test('v7: PROGRESS_KEYS keeps its order', () => {
  assert.deepEqual([...PROGRESS_KEYS], KEYS);
  assert.ok(Object.isFrozen(PROGRESS_KEYS));
});

test('v7: every default is unchanged apart from version', () => {
  assertExact(defaultProgress(), DEFAULTS);
  assertExact(defaultProgress(true), { ...DEFAULTS, calmMode: true });
});

// ---------- Note catch-up on migration (R10.4) ----------

test('v7 catch-up: a v1 save with Tutorial_Done gets note-print', () => {
  const v1 = { version: 1, bootSeen: true, stickyDismissed: true, hintLevel: 1, tutorialComplete: true, calmMode: true };
  assertExact(migrateProgress(v1), {
    ...DEFAULTS,
    bootSeen: true,
    stickyDismissed: true,
    hintLevel: 1,
    tutorialComplete: true,
    shownQuestIds: ['note-print'],
    shownThoughtIds: ['t-desktop'],
    calmMode: true,
  });
});

test('v7 catch-up: a v3 save at Chapter_Level 1 keeps its cleaned ids, then adds two notes', () => {
  const v3 = {
    version: 3,
    bootSeen: true,
    stickyDismissed: false,
    hintLevel: 3,
    tutorialComplete: true,
    chapter1Complete: true,
    chapter1HintLevel: 2,
    shownQuestIds: ['find-diary', 'learn-print', 'bogus', 'find-diary'],
    calmMode: false,
  };
  assertExact(migrateProgress(v3), {
    ...DEFAULTS,
    bootSeen: true,
    hintLevel: 3,
    tutorialComplete: true,
    chapter1Complete: true,
    chapter1HintLevel: 2,
    shownQuestIds: ['find-diary', 'learn-print', 'note-print', 'note-variables'],
    shownThoughtIds: ['t-desktop', 't-diary', 't-teamlink'],
  });
});

test('v7 catch-up: a v5 save at Chapter_Level 5 appends only the missing notes, in catalog order', () => {
  const v5 = {
    ...fullSave(5, { ...ALL_CHAPTERS, chapter6Complete: false, chapter5HintLevel: 1 }),
    shownQuestIds: ['note-variables', 'find-diary', 'door-log'],
  };
  delete v5.shownThoughtIds;
  const result = migrateProgress(v5);
  assertExact(result, {
    ...fullSave(8, { ...ALL_CHAPTERS, chapter6Complete: false, chapter5HintLevel: 1 }),
    shownQuestIds: [
      'note-variables',
      'find-diary',
      'door-log',
      'note-print',
      'note-slicing',
      'note-lists',
      'note-loops',
      'note-if-else',
    ],
    shownThoughtIds: [
      't-desktop',
      't-diary',
      't-teamlink',
      't-messages',
      't-underneath',
      't-contacts',
      't-checkaddress',
      't-private',
      't-lookdeeper',
      't-doorlog',
    ],
  });
});

test('v7 catch-up: a v6 save at Chapter_Level 6 gets all seven notes and keeps its thought ids', () => {
  const v6 = fullSave(6, {
    ...ALL_CHAPTERS,
    endingChosen: 'A',
    shownQuestIds: ['find-diary', 'send-evidence', 'nope'],
    shownThoughtIds: ['t-trace', 't-desktop', 't-trace', 'x'],
  });
  assertExact(migrateProgress(v6), {
    ...fullSave(8, { ...ALL_CHAPTERS, endingChosen: 'A' }),
    shownQuestIds: [
      'find-diary',
      'send-evidence',
      'note-print',
      'note-variables',
      'note-slicing',
      'note-lists',
      'note-loops',
      'note-if-else',
      'note-functions',
    ],
    shownThoughtIds: ['t-trace', 't-desktop'],
  });
});

test('v7 catch-up: a v6 save without Tutorial_Done gets no note ids', () => {
  const v6 = fullSave(6, { tutorialComplete: false, shownQuestIds: ['find-diary', 'learn-print'] });
  const result = migrateProgress(v6);
  assertExact(result, fullSave(8, { tutorialComplete: false, shownQuestIds: ['find-diary', 'learn-print'] }));
  // The same through the JSON path.
  assertExact(deserializeProgress(JSON.stringify(v6)), result);
});

test('v7 catch-up: chapter flags out of order count only the in-order prefix', () => {
  // Chapter 1 not done: Chapter_Level 0, so only note-print.
  const gap1 = fullSave(6, { chapter1Complete: false, chapter2Complete: true, chapter3Complete: true, shownQuestIds: [] });
  assert.deepEqual(migrateProgress(gap1).shownQuestIds, ['note-print']);
  // Chapter 2 not done but 3 to 6 done: Chapter_Level 1.
  const gap2 = fullSave(6, { ...ALL_CHAPTERS, chapter2Complete: false, shownQuestIds: ['learn-print'] });
  assert.deepEqual(migrateProgress(gap2).shownQuestIds, ['learn-print', 'note-print', 'note-variables']);
  // Every other field is kept as stored.
  assertExact(migrateProgress(gap2), {
    ...fullSave(8, { ...ALL_CHAPTERS, chapter2Complete: false }),
    shownQuestIds: ['learn-print', 'note-print', 'note-variables'],
  });
});

// ---------- Current saves and unknown versions (R10.2, R10.3, R10.7) ----------

test('v8: a valid v8 save is returned cleaned, with no catch-up', () => {
  const v7 = fullSave(8, {
    ...ALL_CHAPTERS,
    shownQuestIds: ['find-diary', 'unknown', 'find-diary', 'note-lists'],
    shownThoughtIds: ['t-diary', 't-diary', 'bad'],
  });
  const expected = fullSave(8, { ...ALL_CHAPTERS, shownQuestIds: ['find-diary', 'note-lists'], shownThoughtIds: ['t-diary'] });
  assertExact(migrateProgress(v7), expected);
  assertExact(deserializeProgress(JSON.stringify(v7)), expected);
  // An empty list stays empty although every note is unlocked.
  assert.deepEqual(migrateProgress(fullSave(8, { ...ALL_CHAPTERS, shownQuestIds: [] })).shownQuestIds, []);
});

test('v7: a v7 save that breaks a v6 field rule gives defaults', () => {
  assertExact(migrateProgress(fullSave(7, { shownThoughtIds: 't-desktop' })), DEFAULTS);
  assertExact(migrateProgress(fullSave(7, { chapter4HintLevel: 4 })), DEFAULTS);
  assertExact(migrateProgress(fullSave(7, { endingChosen: 'C' })), DEFAULTS);
});

test('v8: a version 9 save gives defaults', () => {
  assertExact(migrateProgress({ version: 9 }), DEFAULTS);
  assertExact(migrateProgress(fullSave(9, ALL_CHAPTERS)), DEFAULTS);
  assertExact(deserializeProgress(JSON.stringify(fullSave(9))), DEFAULTS);
});

test('v8: loadProgress gives the reduced-motion Calm_Mode default for a version 9 save', () => {
  const raw = JSON.stringify(fullSave(9));
  withFakeBrowser({ raw, reducedMotion: true }, () => {
    assertExact(loadProgress(), { ...DEFAULTS, calmMode: true });
  });
  withFakeBrowser({ raw, reducedMotion: false }, () => {
    assertExact(loadProgress(), DEFAULTS);
  });
});

test('v7: a save holds only PROGRESS_KEYS, no Scratchpad code, run result, or window state', () => {
  const progress = { ...fullSave(7), scratchpadCode: 'print(1)', runResult: { stdout: '1\n' }, windows: [{ id: 'note' }] };
  const saved = JSON.parse(serializeProgress(progress));
  assert.deepEqual(Object.keys(saved), KEYS);
  assertExact(saved, fullSave(7));
});

// ---------- Reset (R10.11) ----------

test('v7 reset: keeps only calmMode, locks every note, and clears every note quest id', () => {
  const full = fullSave(7, { ...ALL_CHAPTERS, endingChosen: 'A', shownQuestIds: ['find-diary', ...NOTE_QUEST_IDS] });
  // Before the reset every note is unlocked.
  assert.ok(PYTHON_NOTES.every((note) => noteStatus(note, full) === 'unlocked'));

  for (const calmMode of [true, false]) {
    const fresh = resetProgressObject({ ...full, calmMode });
    assertExact(fresh, { ...DEFAULTS, calmMode });
    assert.deepEqual(
      listNotes(fresh).map((entry) => entry.status),
      PYTHON_NOTES.map(() => 'locked'),
    );
    for (const id of NOTE_QUEST_IDS) assert.ok(!fresh.shownQuestIds.includes(id), `${id} left shownQuestIds`);
  }
});

test('v7 reset: resetProgress stores defaults with only calmMode kept', () => {
  const full = fullSave(7, { ...ALL_CHAPTERS, calmMode: true, shownQuestIds: [...NOTE_QUEST_IDS] });
  withFakeBrowser({ raw: JSON.stringify(full) }, (items) => {
    const fresh = resetProgress();
    assertExact(fresh, { ...DEFAULTS, calmMode: true });
    const stored = JSON.parse(items.get(STORAGE_KEY));
    assertExact(stored, { ...DEFAULTS, calmMode: true });
    assert.ok(listNotes(stored).every((entry) => entry.status === 'locked'));
  });
});

// ---------- isCurrentProgress ----------

test('isCurrentProgress: true for default Progress and a valid v8 save', () => {
  assert.equal(isCurrentProgress(defaultProgress()), true);
  assert.equal(isCurrentProgress(defaultProgress(true)), true);
  assert.equal(isCurrentProgress(fullSave(8, ALL_CHAPTERS)), true);
});

test('isCurrentProgress: false for a v6 object and an invalid v7 object', () => {
  assert.equal(isCurrentProgress(fullSave(6)), false);
  assert.equal(isCurrentProgress({ ...defaultProgress(), version: 6 }), false);
  assert.equal(isCurrentProgress(fullSave(7, { tutorialComplete: 'yes' })), false);
  assert.equal(isCurrentProgress({ version: 7 }), false);
});

test('isCurrentProgress: false for non-objects', () => {
  for (const value of [undefined, null, 7, '7', true, Symbol('p'), 1n, [], [defaultProgress()], () => defaultProgress()]) {
    assert.equal(isCurrentProgress(value), false, String(typeof value));
  }
});

test('isCurrentProgress: false, without throwing, for an object with a throwing getter', () => {
  for (const key of ['version', 'tutorialComplete', 'shownThoughtIds']) {
    const value = fullSave(7);
    Object.defineProperty(value, key, {
      get() {
        throw new Error('boom');
      },
      enumerable: true,
    });
    assert.equal(isCurrentProgress(value), false, key);
  }
});

// ---------- Team_Page restore decision (R10.14) ----------

test('teamRestore: a v7 save gives the same decision as the matching v6 save', () => {
  const cases = [
    ['A', true],
    ['B', false],
    [null, false],
  ];
  for (const [endingChosen, expected] of cases) {
    const fields = { ...ALL_CHAPTERS, endingChosen };
    const v6 = JSON.stringify(fullSave(6, fields));
    const v7 = JSON.stringify(fullSave(7, fields));
    assert.equal(shouldRestoreMira(v6), expected, `v6 ${endingChosen}`);
    assert.equal(shouldRestoreMira(v7), expected, `v7 ${endingChosen}`);
  }
  // A version 9 save is unknown and never restores.
  assert.equal(shouldRestoreMira(JSON.stringify(fullSave(9, { ...ALL_CHAPTERS, endingChosen: 'A' }))), false);
});
