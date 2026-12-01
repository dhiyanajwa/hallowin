import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PROGRESS_VERSION,
  PROGRESS_KEYS,
  defaultProgress,
  deserializeProgress,
  mergeProgress,
  migrateProgress,
  resetProgressObject,
  serializeProgress,
} from '../src/game/progress.js';

// deepEqual ignores key order, so also check the keys in order.
function assertExact(actual, expected) {
  assert.deepEqual(actual, expected);
  assert.deepEqual(Object.keys(actual), Object.keys(expected));
}

// The exact v8 default object (R16.1), written literally.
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

// A full v8 object with non-default values in every field except calmMode.
function fullV6(calmMode) {
  return {
    version: 8,
    bootSeen: true,
    stickyDismissed: true,
    hintLevel: 2,
    tutorialComplete: true,
    chapter1Complete: true,
    chapter1HintLevel: 1,
    chapter2Complete: true,
    chapter2HintLevel: 3,
    chapter3Complete: true,
    chapter3HintLevel: 2,
    chapter4Complete: true,
    chapter4HintLevel: 1,
    chapter5Complete: true,
    chapter5HintLevel: 2,
    chapter6Complete: true,
    chapter6HintLevel: 3,
    endingChosen: 'A',
    shownQuestIds: ['learn-print', 'find-diary'],
    shownThoughtIds: ['t-desktop', 't-diary'],
    shownScareIds: ['fileGlitch'],
    lastSeenAt: 1700000000000,
    calmMode,
  };
}

test('PROGRESS_VERSION is 8', () => {
  assert.equal(PROGRESS_VERSION, 8);
});

test('defaultProgress is the exact v8 default object', () => {
  assertExact(defaultProgress(), DEFAULTS);
});

test('PROGRESS_KEYS has the exact R16.2 order', () => {
  assert.deepEqual(
    [...PROGRESS_KEYS],
    [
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
    ],
  );
});

test('valid v1 save migrates to an exact v8 object', () => {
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

test('valid v2 save migrates to an exact v8 object', () => {
  const v2 = {
    version: 2,
    bootSeen: true,
    stickyDismissed: true,
    hintLevel: 1,
    tutorialComplete: true,
    chapter1Complete: true,
    chapter1HintLevel: 2,
    calmMode: false,
  };
  assertExact(migrateProgress(v2), {
    version: 8,
    bootSeen: true,
    stickyDismissed: true,
    hintLevel: 1,
    tutorialComplete: true,
    chapter1Complete: true,
    chapter1HintLevel: 2,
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
    shownQuestIds: ['note-print', 'note-variables'],
    shownThoughtIds: ['t-desktop', 't-diary', 't-teamlink'],
    shownScareIds: [],
    lastSeenAt: null,
    calmMode: false,
  });
});

test('valid v3 save migrates to an exact v8 object with cleaned shownQuestIds', () => {
  const v3 = {
    version: 3,
    bootSeen: true,
    stickyDismissed: false,
    hintLevel: 0,
    tutorialComplete: true,
    chapter1Complete: false,
    chapter1HintLevel: 3,
    // Unknown id and duplicate are dropped; order is kept.
    shownQuestIds: ['find-diary', 'not-a-quest', 'learn-print', 'find-diary'],
    calmMode: true,
  };
  assertExact(migrateProgress(v3), {
    version: 8,
    bootSeen: true,
    stickyDismissed: false,
    hintLevel: 0,
    tutorialComplete: true,
    chapter1Complete: false,
    chapter1HintLevel: 3,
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
    shownQuestIds: ['find-diary', 'learn-print', 'note-print'],
    shownThoughtIds: ['t-desktop'],
    shownScareIds: [],
    lastSeenAt: null,
    calmMode: true,
  });
});

test('valid v4 save migrates to an exact v8 object', () => {
  const v4 = {
    version: 4,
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
    shownQuestIds: ['learn-print', 'learn-print', 'bogus', 'find-diary'],
    calmMode: false,
  };
  assertExact(migrateProgress(v4), {
    version: 8,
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
    shownQuestIds: ['learn-print', 'find-diary', 'note-print', 'note-variables', 'note-slicing'],
    shownThoughtIds: ['t-desktop', 't-diary', 't-teamlink', 't-messages', 't-underneath'],
    shownScareIds: [],
    lastSeenAt: null,
    calmMode: false,
  });
});

test('version 8 gives defaults', () => {
  assertExact(deserializeProgress('{"version":8}'), DEFAULTS);
  assertExact(migrateProgress({ version: 8 }), DEFAULTS);
});

test('v8 save with endingChosen "C" gives defaults', () => {
  assertExact(migrateProgress({ ...fullV6(true), endingChosen: 'C' }), DEFAULTS);
  assertExact(deserializeProgress(JSON.stringify({ ...fullV6(true), endingChosen: 'C' })), DEFAULTS);
});

test('mergeProgress: null + "B" gives "B"', () => {
  assert.equal(mergeProgress(defaultProgress(), { endingChosen: 'B' }).endingChosen, 'B');
});

test('mergeProgress: "B" + "A" gives "A"', () => {
  const stored = { ...defaultProgress(), endingChosen: 'B' };
  assert.equal(mergeProgress(stored, { endingChosen: 'A' }).endingChosen, 'A');
});

test('mergeProgress: "A" + "B" keeps "A"', () => {
  const stored = { ...defaultProgress(), endingChosen: 'A' };
  assert.equal(mergeProgress(stored, { endingChosen: 'B' }).endingChosen, 'A');
  assert.equal(mergeProgress(stored, { endingChosen: null }).endingChosen, 'A');
});

test('mergeProgress ignores invalid endingChosen values', () => {
  const invalid = ['C', 'a', '', 1, true, undefined, {}, ['A']];
  for (const value of invalid) {
    assert.equal(mergeProgress(defaultProgress(), { endingChosen: value }).endingChosen, null);
    const stored = { ...defaultProgress(), endingChosen: 'B' };
    assert.equal(mergeProgress(stored, { endingChosen: value }).endingChosen, 'B');
  }
});

test('mergeProgress: new flags use OR and new hint levels use the maximum', () => {
  const stored = { ...defaultProgress(), chapter4Complete: true, chapter5HintLevel: 2 };
  const merged = mergeProgress(stored, {
    chapter4Complete: false,
    chapter5HintLevel: 1,
    chapter6Complete: true,
    chapter6HintLevel: 4, // outside 0..3, ignored
  });
  assert.equal(merged.chapter4Complete, true);
  assert.equal(merged.chapter5HintLevel, 2);
  assert.equal(merged.chapter6Complete, true);
  assert.equal(merged.chapter6HintLevel, 0);
});

test('resetProgressObject of a full v8 object keeps only calmMode', () => {
  assertExact(resetProgressObject(fullV6(true)), { ...DEFAULTS, calmMode: true });
  assertExact(resetProgressObject(fullV6(false)), DEFAULTS);
});

test('a serialized save contains only PROGRESS_KEYS', () => {
  // Runtime-only state (R16.13) must never reach the save.
  const withExtras = {
    ...fullV6(false),
    countdownRemaining: 42,
    typing: true,
    endingScreenOpen: true,
  };
  const saved = JSON.parse(serializeProgress(withExtras));
  assert.deepEqual(Object.keys(saved), [...PROGRESS_KEYS]);
  assertExact(saved, fullV6(false));
});
