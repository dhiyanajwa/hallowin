import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import {
  STORAGE_KEY,
  defaultProgress,
  deserializeProgress,
  loadProgress,
} from '../src/game/progress.js';

// Feature: hallowin-phase1-intro, Property 10: Corrupt or missing saved data falls back to defaults
// **Validates: Requirements 11.10**

const REQUIRED = ['version', 'bootSeen', 'stickyDismissed', 'hintLevel', 'tutorialComplete', 'chapter1Complete', 'chapter1HintLevel', 'calmMode'];

const isValidJson = (s) => {
  try {
    JSON.parse(s);
    return true;
  } catch {
    return false;
  }
};

const invalidJsonArb = fc.string().filter((s) => !isValidJson(s));

const validObjectArb = fc.record({
  version: fc.constant(2),
  bootSeen: fc.boolean(),
  stickyDismissed: fc.boolean(),
  hintLevel: fc.integer({ min: 0, max: 3 }),
  tutorialComplete: fc.boolean(),
  chapter1Complete: fc.boolean(),
  chapter1HintLevel: fc.integer({ min: 0, max: 3 }),
  calmMode: fc.boolean(),
});

// Valid progress with at least one required field removed.
const missingFieldArb = fc
  .tuple(validObjectArb, fc.subarray(REQUIRED, { minLength: 1 }))
  .map(([obj, drop]) => {
    const copy = { ...obj };
    for (const k of drop) delete copy[k];
    return JSON.stringify(copy);
  });

// Valid JSON that is not an object with the required fields.
const wrongShapeArb = fc.oneof(
  fc.constant('null'),
  fc.constant('[]'),
  fc.integer().map(String),
  fc.string().map((s) => JSON.stringify(s)),
  fc.boolean().map(String),
);

const withStorage = (storage, fn) => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true, writable: true });
  try {
    return fn();
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  }
};

const runs = { numRuns: 100 };

test('deserializeProgress returns defaults for non-JSON strings', () => {
  fc.assert(
    fc.property(invalidJsonArb, (s) => {
      assert.deepEqual(deserializeProgress(s), defaultProgress());
    }),
    runs,
  );
});

test('deserializeProgress returns defaults when a required field is missing', () => {
  fc.assert(
    fc.property(missingFieldArb, (s) => {
      assert.deepEqual(deserializeProgress(s), defaultProgress());
    }),
    runs,
  );
});

test('deserializeProgress returns defaults for JSON of the wrong shape', () => {
  fc.assert(
    fc.property(wrongShapeArb, (s) => {
      assert.deepEqual(deserializeProgress(s), defaultProgress());
    }),
    runs,
  );
});

test('loadProgress returns defaults and never throws for corrupt stored data', () => {
  fc.assert(
    fc.property(fc.oneof(invalidJsonArb, missingFieldArb, wrongShapeArb), (raw) => {
      const storage = { getItem: (k) => (k === STORAGE_KEY ? raw : null), setItem() {}, removeItem() {} };
      const result = withStorage(storage, () => loadProgress());
      assert.deepEqual(result, defaultProgress());
    }),
    runs,
  );
});

test('loadProgress returns defaults when nothing is stored', () => {
  const storage = { getItem: () => null, setItem() {}, removeItem() {} };
  assert.deepEqual(withStorage(storage, () => loadProgress()), defaultProgress());
});

test('loadProgress returns defaults when storage access throws', () => {
  const storage = {
    getItem() {
      throw new Error('blocked');
    },
    setItem() {},
    removeItem() {},
  };
  assert.deepEqual(withStorage(storage, () => loadProgress()), defaultProgress());
});
