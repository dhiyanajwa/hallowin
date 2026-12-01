import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultProgress, deserializeProgress, migrateProgress } from '../src/game/progress.js';

const v1Save = {
  version: 1,
  bootSeen: true,
  stickyDismissed: true,
  hintLevel: 2,
  tutorialComplete: true,
  calmMode: true,
};

test('real Phase 1 save migrates to v8 and keeps its values', () => {
  const result = deserializeProgress(JSON.stringify(v1Save));
  assert.deepEqual(result, {
    ...v1Save,
    version: 8,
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
  });
  assert.equal(result.tutorialComplete, true);
});

test('invalid inputs give defaults', () => {
  for (const bad of [null, [], 5, 'x', undefined, { ...v1Save, version: 7 }]) {
    assert.deepEqual(migrateProgress(bad), defaultProgress());
  }
});

test('version 1 with a bad field gives defaults', () => {
  assert.deepEqual(migrateProgress({ ...v1Save, hintLevel: 7 }), defaultProgress());
  assert.deepEqual(migrateProgress({ ...v1Save, bootSeen: 'yes' }), defaultProgress());
});

test('valid v2 keeps only known fields', () => {
  const v2 = { ...v1Save, version: 2, chapter1Complete: true, chapter1HintLevel: 3 };
  assert.deepEqual(migrateProgress({ ...v2, extra: 1 }), {
    ...v2,
    version: 8,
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
  });
});
