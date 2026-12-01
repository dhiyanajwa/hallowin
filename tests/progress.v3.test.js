import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PROGRESS_VERSION,
  defaultProgress,
  deserializeProgress,
  migrateProgress,
  mergeProgress,
  updateProgress,
} from '../src/game/progress.js';

// A valid version 8 save with non-default values in every field.
const v7Save = Object.freeze({
  version: 8,
  bootSeen: true,
  stickyDismissed: false,
  hintLevel: 2,
  tutorialComplete: true,
  chapter1Complete: false,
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
  shownQuestIds: ['find-diary'],
  shownThoughtIds: ['t-desktop'],
  shownScareIds: ['lateNight'],
  lastSeenAt: 1700000000000,
  calmMode: true,
});

// Fresh copy so tests never share arrays.
function stored() {
  return {
    ...v7Save,
    shownQuestIds: [...v7Save.shownQuestIds],
    shownThoughtIds: [...v7Save.shownThoughtIds],
    shownScareIds: [...v7Save.shownScareIds],
  };
}

test('PROGRESS_VERSION is 8 and default shownQuestIds is empty', () => {
  assert.equal(PROGRESS_VERSION, 8);
  assert.equal(defaultProgress().version, 8);
  assert.deepEqual(defaultProgress().shownQuestIds, []);
});

test('valid v8 save loads as is', () => {
  assert.deepEqual(migrateProgress(stored()), stored());
});

test('v8 save with non-array shownQuestIds gives defaults', () => {
  for (const bad of ['find-diary', null, 5, { 0: 'find-diary' }, true]) {
    const save = { ...stored(), shownQuestIds: bad };
    assert.deepEqual(migrateProgress(save), defaultProgress(), `shownQuestIds: ${JSON.stringify(bad)}`);
    assert.deepEqual(deserializeProgress(JSON.stringify(save)), defaultProgress());
  }
});

test('v8 save with missing shownQuestIds gives defaults', () => {
  const { shownQuestIds, ...save } = stored();
  assert.deepEqual(migrateProgress(save), defaultProgress());
});

test('v8 save with non-string shownQuestIds entries gives defaults', () => {
  for (const bad of [['find-diary', 5], [null], [['find-diary']], [{}]]) {
    const save = { ...stored(), shownQuestIds: bad };
    assert.deepEqual(migrateProgress(save), defaultProgress(), `shownQuestIds: ${JSON.stringify(bad)}`);
  }
});

test('version 9 gives defaults', () => {
  assert.deepEqual(migrateProgress({ version: 9 }), defaultProgress());
  assert.deepEqual(migrateProgress({ ...stored(), version: 9 }), defaultProgress());
  assert.deepEqual(deserializeProgress('{"version":9}'), defaultProgress());
});

test('mergeProgress: stale tutorialComplete false in a Desktop patch keeps stored true', () => {
  const result = mergeProgress(stored(), { chapter1Complete: true, tutorialComplete: false });
  assert.equal(result.tutorialComplete, true);
  assert.equal(result.chapter1Complete, true);
});

test('mergeProgress: Desktop-owned patch keeps a changed stored calmMode', () => {
  // Stored calmMode was changed to true after the Desktop loaded its copy.
  // The Desktop patch carries only its owned fields.
  const result = mergeProgress(stored(), { chapter1Complete: true, chapter1HintLevel: 2 });
  assert.equal(result.calmMode, true);
  assert.deepEqual(result, { ...stored(), chapter1Complete: true, chapter1HintLevel: 2 });
});

test('mergeProgress: stale lower hint level does not revert', () => {
  const result = mergeProgress(stored(), { chapter1HintLevel: 0, hintLevel: 0 });
  assert.equal(result.chapter1HintLevel, 1);
  assert.equal(result.hintLevel, 2);
});

test('mergeProgress: unknown keys and wrong types change nothing', () => {
  const patch = {
    extra: 1,
    version: 99,
    bootSeen: 'no',
    stickyDismissed: 'yes',
    hintLevel: '3',
    tutorialComplete: null,
    chapter1Complete: 'true',
    chapter1HintLevel: [3],
    shownQuestIds: 'learn-print',
    calmMode: 'false',
  };
  const result = mergeProgress(stored(), patch);
  assert.deepEqual(result, stored());
  assert.equal('extra' in result, false);
});

test('mergeProgress: hint levels outside 0..3 or non-integer change nothing', () => {
  for (const bad of [-1, 4, 7, 1.5]) {
    assert.deepEqual(mergeProgress(stored(), { hintLevel: bad }), stored(), `hintLevel ${bad}`);
    assert.deepEqual(mergeProgress(stored(), { chapter1HintLevel: bad }), stored(), `chapter1HintLevel ${bad}`);
  }
  // In-range values still merge with max (stored: hintLevel 2, chapter1HintLevel 1).
  const result = mergeProgress(stored(), { hintLevel: 3, chapter1HintLevel: 2 });
  assert.equal(result.hintLevel, 3);
  assert.equal(result.chapter1HintLevel, 2);
});

test('updateProgress with a throwing save returns the merged object', () => {
  let saved = null;
  const load = () => stored();
  const save = (p) => {
    saved = p;
    throw new Error('quota exceeded');
  };
  let result;
  assert.doesNotThrow(() => {
    result = updateProgress({ chapter1Complete: true }, { load, save });
  });
  const expected = { ...stored(), chapter1Complete: true };
  assert.deepEqual(result, expected);
  assert.deepEqual(saved, expected);
});

test('updateProgress merges onto the latest stored progress', () => {
  let store = stored();
  const load = () => store;
  const save = (p) => { store = p; };
  updateProgress({ shownQuestIds: ['learn-print'] }, { load, save });
  assert.deepEqual(store.shownQuestIds, ['find-diary', 'learn-print']);
  assert.equal(store.tutorialComplete, true);
  assert.equal(store.calmMode, true);
});
