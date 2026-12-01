import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PROGRESS_VERSION,
  PROGRESS_KEYS,
  defaultProgress,
  deserializeProgress,
  migrateProgress,
  resetProgressObject,
  serializeProgress,
} from '../src/game/progress.js';
import { shouldRestoreMira } from '../src/game/teamRestore.js';

// The R10.2 key order.
const EXPECTED_KEYS = [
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

// deepEqual ignores key order, so also check the keys in order.
function assertExact(actual, expected) {
  assert.deepEqual(actual, expected);
  assert.deepEqual(Object.keys(actual), Object.keys(expected));
}

// A full v6 object with non-default values in every v4 field.
function fullV4(calmMode) {
  return {
    version: 6,
    bootSeen: true,
    stickyDismissed: true,
    hintLevel: 3,
    tutorialComplete: true,
    chapter1Complete: true,
    chapter1HintLevel: 2,
    chapter2Complete: true,
    chapter2HintLevel: 1,
    chapter3Complete: true,
    chapter3HintLevel: 3,
    chapter4Complete: false,
    chapter4HintLevel: 0,
    chapter5Complete: false,
    chapter5HintLevel: 0,
    chapter6Complete: false,
    chapter6HintLevel: 0,
    endingChosen: null,
    shownQuestIds: ['learn-print', 'find-diary'],
    shownThoughtIds: ['t-desktop', 't-diary', 't-teamlink'],
    calmMode,
  };
}

test('PROGRESS_VERSION is 8', () => {
  assert.equal(PROGRESS_VERSION, 8);
});

test('defaultProgress is the exact v8 default object', () => {
  assertExact(defaultProgress(), {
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
  });
  assert.equal(defaultProgress(true).calmMode, true);
});

test('PROGRESS_KEYS has the exact R10.2 order', () => {
  assert.deepEqual([...PROGRESS_KEYS], EXPECTED_KEYS);
  assert.deepEqual(Object.keys(JSON.parse(serializeProgress(defaultProgress()))), EXPECTED_KEYS);
});

test('valid v1 save migrates to an exact v8 object', () => {
  const v1 = { version: 1, bootSeen: true, stickyDismissed: true, hintLevel: 2, tutorialComplete: true, calmMode: true };
  assertExact(migrateProgress(v1), {
    version: 8,
    bootSeen: true,
    stickyDismissed: true,
    hintLevel: 2,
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
    // Note_Catch_Up_Ids: tutorialComplete is true, Chapter_Level 0.
    shownQuestIds: ['note-print'],
    // Catch_Up_Ids: tutorialComplete is true, Chapter_Level 0.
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
    stickyDismissed: false,
    hintLevel: 1,
    tutorialComplete: true,
    chapter1Complete: true,
    chapter1HintLevel: 3,
    calmMode: false,
  };
  assertExact(migrateProgress(v2), {
    version: 8,
    bootSeen: true,
    stickyDismissed: false,
    hintLevel: 1,
    tutorialComplete: true,
    chapter1Complete: true,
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
    // Note_Catch_Up_Ids: tutorialComplete is true, Chapter_Level 1.
    shownQuestIds: ['note-print', 'note-variables'],
    // Catch_Up_Ids: Chapter_Level 1.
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
    stickyDismissed: true,
    hintLevel: 0,
    tutorialComplete: true,
    chapter1Complete: true,
    chapter1HintLevel: 1,
    // Unknown id and duplicate are dropped; order is kept.
    shownQuestIds: ['find-diary', 'not-a-quest', 'learn-print', 'find-diary'],
    calmMode: true,
  };
  assertExact(migrateProgress(v3), {
    version: 8,
    bootSeen: true,
    stickyDismissed: true,
    hintLevel: 0,
    tutorialComplete: true,
    chapter1Complete: true,
    chapter1HintLevel: 1,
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
    // Cleaned stored ids, then the Note_Catch_Up_Ids for Chapter_Level 1.
    shownQuestIds: ['find-diary', 'learn-print', 'note-print', 'note-variables'],
    // Catch_Up_Ids: Chapter_Level 1.
    shownThoughtIds: ['t-desktop', 't-diary', 't-teamlink'],
    shownScareIds: [],
    lastSeenAt: null,
    calmMode: true,
  });
});

test('version 8 gives defaults', () => {
  assertExact(migrateProgress({ version: 8 }), defaultProgress());
  assertExact(migrateProgress({ ...fullV4(true), version: 8 }), defaultProgress());
  assertExact(deserializeProgress('{"version":8}'), defaultProgress());
});

test('resetProgressObject of a full v6 object keeps only calmMode', () => {
  assertExact(resetProgressObject(fullV4(true)), defaultProgress(true));
  assertExact(resetProgressObject(fullV4(false)), defaultProgress(false));
});

test('shouldRestoreMira follows Ending_A for serialized v6 saves', () => {
  const endingA = { ...fullV4(false), endingChosen: 'A' };
  assert.equal(shouldRestoreMira(serializeProgress(endingA)), true);
  const endingB = { ...endingA, endingChosen: 'B' };
  assert.equal(shouldRestoreMira(serializeProgress(endingB)), false);
  const noEnding = { ...endingA, endingChosen: null };
  assert.equal(shouldRestoreMira(serializeProgress(noEnding)), false);
});
