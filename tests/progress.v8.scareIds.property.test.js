import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { normalizeShownScareIds, SCARE_IDS } from '../src/game/progress.js';

// Reference model: first occurrence of each Scare_Id, original order.
function expectedScareIds(list) {
  const out = [];
  for (const id of list) {
    if (typeof id === 'string' && SCARE_IDS.includes(id) && !out.includes(id)) out.push(id);
  }
  return out;
}

// Unknown entries: random text, near misses of real ids, and non-strings.
const unknownEntryArb = fc.oneof(
  fc.string(),
  fc.constantFrom('__proto__', 'constructor', 'toString', '', 'tabTitle'),
  fc.constantFrom(...SCARE_IDS).map((id) => id.toUpperCase()),
  fc.constantFrom(...SCARE_IDS).map((id) => ` ${id}`),
  fc.constantFrom(...SCARE_IDS).map((id) => `${id}-x`),
  fc.constantFrom(...SCARE_IDS).map((id) => [id]),
  fc.oneof(fc.integer(), fc.boolean(), fc.constant(null), fc.constant(undefined), fc.object())
);

// Scare_Ids weighted up so duplicates are common.
const entryArb = fc.oneof(
  { weight: 3, arbitrary: fc.constantFrom(...SCARE_IDS) },
  { weight: 2, arbitrary: unknownEntryArb }
);

const scareListArb = fc.array(entryArb, { maxLength: 20 });

// Any non-array value.
const nonArrayArb = fc.anything().filter((v) => !Array.isArray(v));

// Feature: hallowin-fourth-wall, Property 8: Scare_Id cleaning keeps only known ids, in first-seen order
// **Validates: Requirements 8.4**
test('Property 8: normalizeShownScareIds keeps first Scare_Id occurrences in order', () => {
  fc.assert(
    fc.property(scareListArb, (list) => {
      const copy = [...list];
      const out = normalizeShownScareIds(list);
      assert.deepEqual(out, expectedScareIds(list));
      assert.ok(out.every((id) => SCARE_IDS.includes(id)), 'only known Scare_Ids');
      assert.equal(new Set(out).size, out.length, 'no duplicates');
      assert.deepEqual(list, copy, 'input array is not mutated');
    }),
    { numRuns: 200 }
  );
});

// Feature: hallowin-fourth-wall, Property 8: Scare_Id cleaning keeps only known ids, in first-seen order
// **Validates: Requirements 8.4**
test('Property 8: normalizeShownScareIds returns [] for any non-array value', () => {
  fc.assert(
    fc.property(nonArrayArb, (value) => {
      assert.deepEqual(normalizeShownScareIds(value), []);
    }),
    { numRuns: 200 }
  );
});

// Feature: hallowin-fourth-wall, Property 8: Scare_Id cleaning keeps only known ids, in first-seen order
// **Validates: Requirements 8.4**
test('Property 8: normalizeShownScareIds never throws, even on hostile arrays', () => {
  fc.assert(
    fc.property(scareListArb, fc.nat(20), (list, badIndex) => {
      // Array proxy whose element read at badIndex throws.
      const hostile = new Proxy([...list, 'fileGlitch'], {
        get(target, key, receiver) {
          if (key === String(badIndex)) throw new Error('boom');
          return Reflect.get(target, key, receiver);
        },
      });
      let out;
      assert.doesNotThrow(() => {
        out = normalizeShownScareIds(hostile);
      });
      assert.ok(Array.isArray(out));
      assert.ok(out.every((id) => SCARE_IDS.includes(id)), 'only known Scare_Ids');
    }),
    { numRuns: 200 }
  );
});
