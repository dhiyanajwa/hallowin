import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { computeDefaultCalmMode, loadProgress } from '../src/game/progress.js';

// Feature: hallowin-phase1-intro, Property 11: Calm Mode default follows reduced-motion preference
// **Validates: Requirements 10.6**

test('Property 11: default Calm Mode equals the reduced-motion preference', () => {
  fc.assert(
    fc.property(fc.boolean(), (r) => {
      assert.equal(computeDefaultCalmMode(r), r);
    }),
    { numRuns: 100 },
  );
});

test('Property 11: loadProgress with no saved data uses the media query value', () => {
  const hadStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const hadMatchMedia = Object.getOwnPropertyDescriptor(globalThis, 'matchMedia');
  try {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: { getItem: () => null, setItem() {}, removeItem() {} },
    });
    fc.assert(
      fc.property(fc.boolean(), (r) => {
        Object.defineProperty(globalThis, 'matchMedia', {
          configurable: true,
          value: () => ({ matches: r }),
        });
        assert.equal(loadProgress().calmMode, r);
      }),
      { numRuns: 100 },
    );
  } finally {
    if (hadStorage) Object.defineProperty(globalThis, 'localStorage', hadStorage);
    else delete globalThis.localStorage;
    if (hadMatchMedia) Object.defineProperty(globalThis, 'matchMedia', hadMatchMedia);
    else delete globalThis.matchMedia;
  }
});
