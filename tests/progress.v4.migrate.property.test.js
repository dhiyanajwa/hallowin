import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import {
  PROGRESS_KEYS,
  defaultProgress,
  deserializeProgress,
  migrateProgress,
} from '../src/game/progress.js';
import { QUEST_IDS } from '../src/game/quests.js';
import { THOUGHT_IDS } from '../src/game/thoughts.js';

// Feature: hallowin-chapters-2-3, Property 8: Migration is total and returns valid version 4 progress
// **Validates: Requirements 10.7, 10.8**

const RUNS = { numRuns: 200 };

const isBool = (v) => typeof v === 'boolean';
const isHint = (v) => Number.isInteger(v) && v >= 0 && v <= 3;
const isStrArr = (v) => Array.isArray(v) && Array.from(v).every((x) => typeof x === 'string');
const isEnding = (v) => v === 'A' || v === 'B' || v === null;

// Required fields per save version (independent oracle, not the module's helpers).
const V1 = { bootSeen: isBool, stickyDismissed: isBool, hintLevel: isHint, tutorialComplete: isBool, calmMode: isBool };
const V2 = { ...V1, chapter1Complete: isBool, chapter1HintLevel: isHint };
const V3 = { ...V2, shownQuestIds: isStrArr };
const V4 = { ...V3, chapter2Complete: isBool, chapter2HintLevel: isHint, chapter3Complete: isBool, chapter3HintLevel: isHint };
const V5 = {
  ...V4,
  chapter4Complete: isBool,
  chapter4HintLevel: isHint,
  chapter5Complete: isBool,
  chapter5HintLevel: isHint,
  chapter6Complete: isBool,
  chapter6HintLevel: isHint,
  endingChosen: isEnding,
};
const V6 = { ...V5, shownThoughtIds: isStrArr };
const V7 = { ...V6 };
const REQUIRED = new Map([[1, V1], [2, V2], [3, V3], [4, V4], [5, V5], [6, V6], [7, V7]]);
const ID_LISTS = new Map([['shownQuestIds', QUEST_IDS], ['shownThoughtIds', THOUGHT_IDS]]);

// True when `v` is a valid v1, v2, v3, v4, v5, v6, or v7 save.
function isValidSave(v) {
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return false;
  const checks = REQUIRED.get(v.version);
  return !!checks && Object.entries(checks).every(([k, ok]) => ok(v[k]));
}

// Asserts `p` is valid v8 progress with keys exactly PROGRESS_KEYS, in order.
function assertValidV7(p) {
  assert.deepEqual(Object.keys(p), [...PROGRESS_KEYS]);
  assert.equal(p.version, 8);
  for (const [k, ok] of Object.entries(V7)) {
    if (!ID_LISTS.has(k)) assert.ok(ok(p[k]), `bad ${k}: ${String(p[k])}`);
  }
  // Both id lists hold only catalog ids, each once.
  for (const [k, catalog] of ID_LISTS) {
    assert.ok(Array.isArray(p[k]), `bad ${k}`);
    assert.ok(p[k].every((id) => catalog.includes(id)), `unknown id in ${k}`);
    assert.equal(new Set(p[k]).size, p[k].length, `duplicate id in ${k}`);
  }
}

// Checks one input against the property: valid v8 always, defaults when not a valid save.
function checkMigrate(input) {
  let out;
  assert.doesNotThrow(() => {
    out = migrateProgress(input);
  });
  assertValidV7(out);
  if (!isValidSave(input)) assert.deepStrictEqual(out, defaultProgress());
}

// Same check for strings through deserializeProgress.
function checkDeserialize(str) {
  let out;
  assert.doesNotThrow(() => {
    out = deserializeProgress(str);
  });
  assertValidV7(out);
  let parsed;
  let parsedOk = true;
  try {
    parsed = JSON.parse(str);
  } catch {
    parsedOk = false;
  }
  if (!parsedOk || !isValidSave(parsed)) assert.deepStrictEqual(out, defaultProgress());
}

// --- Generators ---------------------------------------------------------

const hint = fc.integer({ min: 0, max: 3 });
const ids = fc.array(fc.oneof(fc.constantFrom(...QUEST_IDS), fc.string()), { maxLength: 8 });
const v1Fields = fc.record({
  bootSeen: fc.boolean(),
  stickyDismissed: fc.boolean(),
  hintLevel: hint,
  tutorialComplete: fc.boolean(),
  calmMode: fc.boolean(),
});
const v1 = v1Fields.map((f) => ({ version: 1, ...f }));
const v2 = fc
  .tuple(v1Fields, fc.boolean(), hint)
  .map(([f, c1, h1]) => ({ version: 2, ...f, chapter1Complete: c1, chapter1HintLevel: h1 }));
const v3 = fc
  .tuple(v2, ids)
  .map(([s, list]) => ({ ...s, version: 3, shownQuestIds: list }));
const v4 = fc.tuple(v3, fc.boolean(), hint, fc.boolean(), hint).map(([s, c2, h2, c3, h3]) => ({
  ...s,
  version: 4,
  chapter2Complete: c2,
  chapter2HintLevel: h2,
  chapter3Complete: c3,
  chapter3HintLevel: h3,
}));
const v5 = fc
  .tuple(v4, fc.boolean(), hint, fc.boolean(), hint, fc.boolean(), hint, fc.constantFrom('A', 'B', null))
  .map(([s, c4, h4, c5, h5, c6, h6, ending]) => ({
    ...s,
    version: 5,
    chapter4Complete: c4,
    chapter4HintLevel: h4,
    chapter5Complete: c5,
    chapter5HintLevel: h5,
    chapter6Complete: c6,
    chapter6HintLevel: h6,
    endingChosen: ending,
  }));
// Thought catalog ids mixed with unknown strings and repeats.
const thoughtIds = fc.array(fc.oneof(fc.constantFrom(...THOUGHT_IDS), fc.string()), { maxLength: 8 });
const v6 = fc
  .tuple(v5, thoughtIds)
  .map(([s, list]) => ({ ...s, version: 6, shownThoughtIds: list }));

// Unknown extra keys placed before the save fields (they must be dropped).
const extras = fc.dictionary(
  fc.string().filter((k) => !PROGRESS_KEYS.includes(k) && k !== '__proto__'),
  fc.jsonValue(),
  { maxKeys: 3 },
);
const validSave = fc
  .tuple(fc.oneof(v1, v2, v3, v4, v5, v6), extras)
  .map(([save, extra]) => Object.assign({}, extra, save));

const BOOL_KEYS = Object.keys(V6).filter((k) => V6[k] === isBool);
const HINT_KEYS = Object.keys(V6).filter((k) => V6[k] === isHint);

// Values of the wrong type for each kind of field.
const notBool = fc.oneof(fc.string(), fc.double(), fc.constant(null), fc.array(fc.boolean()), fc.object());
const notNumber = fc.oneof(fc.string(), fc.boolean(), fc.constant(null), fc.array(hint), fc.object());
const notArray = fc.oneof(fc.string(), fc.double(), fc.boolean(), fc.constant(null), fc.object());
const notEnding = fc.oneof(
  fc.string().filter((s) => s !== 'A' && s !== 'B'),
  fc.double(),
  fc.boolean(),
  fc.array(fc.constantFrom('A', 'B')),
  fc.object(),
);
const badHint = fc.oneof(
  fc.integer({ min: 4 }),
  fc.integer({ max: -1 }),
  fc.double({ min: 0.01, max: 2.99 }).filter((n) => !Number.isInteger(n)),
  fc.constantFrom(NaN, Infinity, -Infinity),
);
const badVersion = fc.oneof(
  fc.integer({ min: 8 }),
  fc.integer({ max: 0 }),
  fc.double({ min: 1.01, max: 3.99 }).filter((n) => !Number.isInteger(n)),
  fc.constantFrom(NaN, Infinity),
);
const badIds = fc.oneof(
  fc.tuple(ids, fc.oneof(fc.integer(), fc.constant(null), fc.boolean())).map(([l, x]) => [...l, x]),
  fc.integer({ min: 1, max: 5 }).map((n) => new Array(n)),
);

// A valid v6 save with one field removed, retyped, or set out of range.
const brokenV6 = fc
  .tuple(v6, fc.constantFrom('version', ...Object.keys(V6)), fc.constantFrom('remove', 'retype', 'range'))
  .chain(([save, key, how]) => {
    if (how === 'remove') return fc.constant({ save, key, remove: true });
    let bad;
    if (key === 'version') bad = how === 'retype' ? notNumber : badVersion;
    else if (ID_LISTS.has(key)) bad = how === 'retype' ? notArray : badIds;
    else if (BOOL_KEYS.includes(key)) bad = notBool;
    else if (HINT_KEYS.includes(key)) bad = how === 'retype' ? notNumber : badHint;
    else if (key === 'endingChosen') bad = notEnding;
    return bad.map((value) => ({ save, key, value }));
  })
  .map(({ save, key, remove, value }) => {
    const copy = { ...save };
    if (remove) delete copy[key];
    else copy[key] = value;
    return copy;
  });

// Valid v6 fields with version 8 or higher.
const futureVersion = fc
  .tuple(v6, fc.oneof(fc.integer({ min: 8 }), fc.constant(Number.MAX_SAFE_INTEGER)))
  .map(([save, version]) => ({ ...save, version }));

// Plain descriptor for a throwing-getter object; built inside the property.
const throwingDescriptor = fc
  .oneof(v1, v2, v3, v4, v5, v6)
  .chain((save) =>
    fc.record({
      save: fc.constant(save),
      key: fc.constantFrom('version', ...Object.keys(REQUIRED.get(save.version))),
      proxy: fc.boolean(),
    }),
  );

// Turns a descriptor into an object whose read of a required field throws.
function buildThrowing({ save, key, proxy }) {
  if (proxy) {
    const boom = () => {
      throw new Error('trap');
    };
    return new Proxy({ ...save }, { get: boom, has: boom, ownKeys: boom, getOwnPropertyDescriptor: boom });
  }
  const obj = { ...save };
  Object.defineProperty(obj, key, {
    enumerable: true,
    get() {
      throw new Error(`getter ${key}`);
    },
  });
  return obj;
}

// --- Properties ---------------------------------------------------------

test('Property 8: fc.anything() migrates to valid v8, defaults when not a valid save', () => {
  fc.assert(
    fc.property(fc.anything(), (v) => {
      checkMigrate(v);
      let s;
      try {
        s = JSON.stringify(v);
      } catch {
        s = undefined; // BigInt and similar values cannot be stringified
      }
      if (typeof s === 'string') checkDeserialize(s);
    }),
    RUNS,
  );
});

test('Property 8: arbitrary JSON and non-JSON strings deserialize to valid v8', () => {
  fc.assert(
    fc.property(fc.oneof(fc.json(), fc.string(), validSave.map((s) => JSON.stringify(s))), (s) => {
      checkDeserialize(s);
    }),
    RUNS,
  );
});

test('Property 8: valid v1 to v6 saves migrate to valid v8 with only known keys', () => {
  fc.assert(
    fc.property(validSave, (save) => {
      assert.ok(isValidSave(save));
      checkMigrate(save);
      checkDeserialize(JSON.stringify(save));
    }),
    RUNS,
  );
});

test('Property 8: v6 with one field removed, retyped, or out of range gives defaults', () => {
  fc.assert(
    fc.property(brokenV6, (save) => {
      assert.ok(!isValidSave(save));
      checkMigrate(save);
      const s = JSON.stringify(save);
      if (typeof s === 'string') checkDeserialize(s);
    }),
    RUNS,
  );
});

test('Property 8: version 8 or higher gives defaults', () => {
  fc.assert(
    fc.property(futureVersion, (save) => {
      checkMigrate(save);
      assert.deepStrictEqual(migrateProgress(save), defaultProgress());
      assert.deepStrictEqual(deserializeProgress(JSON.stringify(save)), defaultProgress());
    }),
    RUNS,
  );
});

test('Property 8: objects with throwing getters give defaults without throwing', () => {
  fc.assert(
    fc.property(throwingDescriptor, (desc) => {
      const obj = buildThrowing(desc);
      let out;
      assert.doesNotThrow(() => {
        out = migrateProgress(obj);
      });
      assertValidV7(out);
      assert.deepStrictEqual(out, defaultProgress());
    }),
    RUNS,
  );
});
