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

// Feature: hallowin-chapters-4-6-ending, Property 2: Migration never throws and gives valid version 5 Progress
// **Validates: Requirements 16.2, 16.6, 16.7**

const RUNS = { numRuns: 200 };

// --- Independent validity oracle (written from Requirement 16, not the module) ---

// Expected key order of version 5 Progress (Requirement 16.2), typed out by hand.
const V5_ORDER = [
  'version', 'bootSeen', 'stickyDismissed', 'hintLevel', 'tutorialComplete',
  'chapter1Complete', 'chapter1HintLevel', 'chapter2Complete', 'chapter2HintLevel',
  'chapter3Complete', 'chapter3HintLevel', 'chapter4Complete', 'chapter4HintLevel',
  'chapter5Complete', 'chapter5HintLevel', 'chapter6Complete', 'chapter6HintLevel',
  'endingChosen', 'shownQuestIds', 'calmMode',
];

// Field kind per key.
const KIND = {
  bootSeen: 'bool', stickyDismissed: 'bool', hintLevel: 'hint', tutorialComplete: 'bool', calmMode: 'bool',
  chapter1Complete: 'bool', chapter1HintLevel: 'hint', shownQuestIds: 'ids',
  chapter2Complete: 'bool', chapter2HintLevel: 'hint', chapter3Complete: 'bool', chapter3HintLevel: 'hint',
  chapter4Complete: 'bool', chapter4HintLevel: 'hint', chapter5Complete: 'bool', chapter5HintLevel: 'hint',
  chapter6Complete: 'bool', chapter6HintLevel: 'hint', endingChosen: 'ending',
};

// Fields each save version adds on top of the previous one.
const ADDED = {
  1: ['bootSeen', 'stickyDismissed', 'hintLevel', 'tutorialComplete', 'calmMode'],
  2: ['chapter1Complete', 'chapter1HintLevel'],
  3: ['shownQuestIds'],
  4: ['chapter2Complete', 'chapter2HintLevel', 'chapter3Complete', 'chapter3HintLevel'],
  5: [
    'chapter4Complete', 'chapter4HintLevel', 'chapter5Complete', 'chapter5HintLevel',
    'chapter6Complete', 'chapter6HintLevel', 'endingChosen',
  ],
};

// Required fields for save version n (1 to 5).
function requiredFor(n) {
  const out = [];
  for (let v = 1; v <= n; v += 1) out.push(...ADDED[v]);
  return out;
}

// True when `v` is a value of the given field kind (in a saved object).
function kindOk(kind, v) {
  if (kind === 'bool') return v === true || v === false;
  if (kind === 'hint') return v === 0 || v === 1 || v === 2 || v === 3;
  if (kind === 'ending') return v === 'A' || v === 'B' || v === null;
  // ids: a real array whose every slot (holes too) is a string.
  if (!Array.isArray(v)) return false;
  for (let i = 0; i < v.length; i += 1) if (typeof v[i] !== 'string') return false;
  return true;
}

// True when `v` is a valid version 1 to 5 save. Any throw means "not valid".
function isValidSave(v) {
  try {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) return false;
    const ver = v.version;
    if (ver !== 1 && ver !== 2 && ver !== 3 && ver !== 4 && ver !== 5) return false;
    return requiredFor(ver).every((k) => kindOk(KIND[k], v[k]));
  } catch {
    return false;
  }
}

// Asserts `p` is valid version 5 Progress with keys exactly PROGRESS_KEYS, in order.
function assertValidV5(p) {
  assert.deepEqual([...PROGRESS_KEYS], V5_ORDER);
  assert.deepEqual(Object.keys(p), V5_ORDER);
  assert.equal(p.version, 5);
  for (const key of V5_ORDER.slice(1)) {
    if (key === 'shownQuestIds') continue;
    assert.ok(kindOk(KIND[key], p[key]), `bad ${key}: ${String(p[key])}`);
  }
  const ids = p.shownQuestIds;
  assert.ok(Array.isArray(ids));
  assert.ok(ids.every((id) => QUEST_IDS.includes(id)), 'unknown quest id kept');
  assert.equal(new Set(ids).size, ids.length, 'duplicate quest id kept');
}

// migrateProgress never throws, gives valid v5, and gives defaults for non-saves.
function checkMigrate(input) {
  let out;
  assert.doesNotThrow(() => {
    out = migrateProgress(input);
  });
  assertValidV5(out);
  if (!isValidSave(input)) assert.deepStrictEqual(out, defaultProgress());
}

// deserializeProgress never throws, gives valid v5, and gives defaults for non-saves.
function checkDeserialize(str) {
  let out;
  assert.doesNotThrow(() => {
    out = deserializeProgress(str);
  });
  assertValidV5(out);
  let parsed;
  let ok = true;
  try {
    parsed = JSON.parse(str);
  } catch {
    ok = false;
  }
  if (!ok || !isValidSave(parsed)) assert.deepStrictEqual(out, defaultProgress());
}

// Checks a value directly and, when it stringifies, as a JSON string.
function checkBoth(v) {
  checkMigrate(v);
  let s;
  try {
    s = JSON.stringify(v);
  } catch {
    s = undefined; // BigInt, cycles, or throwing getters
  }
  if (typeof s === 'string') checkDeserialize(s);
}

// --- Generators ---------------------------------------------------------

const hint = fc.constantFrom(0, 1, 2, 3);
const ending = fc.constantFrom('A', 'B', null);
const ids = fc.array(fc.oneof(fc.constantFrom(...QUEST_IDS), fc.string()), { maxLength: 8 });
const VALUE_GEN = { bool: fc.boolean(), hint, ending, ids };

// A valid save of version n: every required field holds a valid value.
function saveOf(n) {
  const fields = {};
  for (const k of requiredFor(n)) fields[k] = VALUE_GEN[KIND[k]];
  return fc.record(fields).map((f) => ({ version: n, ...f }));
}
const v5 = saveOf(5);
const anyVersionSave = fc.oneof(saveOf(1), saveOf(2), saveOf(3), saveOf(4), v5);

// Unknown extra keys (they must be dropped).
const extras = fc.dictionary(
  fc.string().filter((k) => !V5_ORDER.includes(k) && k !== '__proto__'),
  fc.jsonValue(),
  { maxKeys: 3 },
);
const validSave = fc.tuple(anyVersionSave, extras).map(([s, e]) => ({ ...e, ...s }));

// Wrong values per kind: wrong type ('retype') or right type, out of range ('range').
const WRONG = {
  bool: {
    retype: fc.oneof(fc.string(), fc.integer(), fc.constant(null), fc.constantFrom(0, 1, 'true')),
    range: fc.oneof(fc.constant(undefined), fc.array(fc.boolean(), { maxLength: 2 })),
  },
  hint: {
    retype: fc.oneof(fc.string(), fc.boolean(), fc.constant(null), fc.constantFrom('1', [2])),
    range: fc.oneof(
      fc.integer({ min: 4 }),
      fc.integer({ max: -1 }),
      fc.constantFrom(0.5, 1.5, 2.25, NaN, Infinity, -Infinity),
    ),
  },
  ending: {
    retype: fc.oneof(fc.integer(), fc.boolean(), fc.constant(undefined), fc.constantFrom(['A'], { v: 'B' })),
    range: fc.oneof(
      fc.constantFrom('a', 'b', 'C', '', ' A', 'AB', 0, false),
      fc.string().filter((s) => s !== 'A' && s !== 'B'),
    ),
  },
  ids: {
    retype: fc.oneof(fc.string(), fc.integer(), fc.constant(null), fc.object()),
    range: fc.oneof(
      fc.tuple(ids, fc.oneof(fc.integer(), fc.constant(null), fc.boolean())).map(([l, x]) => [...l, x]),
      fc.integer({ min: 1, max: 4 }).map((n) => new Array(n)),
    ),
  },
  version: {
    retype: fc.oneof(fc.constantFrom('5', '4', null, true), fc.constant([5])),
    range: fc.oneof(fc.integer({ max: 0 }), fc.constantFrom(1.5, 4.5, 5.0001, NaN, Infinity)),
  },
};

// A valid v5 save with exactly one field removed, retyped, or out of range.
const brokenV5 = fc
  .tuple(v5, fc.constantFrom(...V5_ORDER), fc.constantFrom('remove', 'retype', 'range'))
  .chain(([save, key, how]) => {
    if (how === 'remove') return fc.constant({ save, key, remove: true });
    const kind = key === 'version' ? 'version' : KIND[key];
    return WRONG[kind][how].map((value) => ({ save, key, value }));
  })
  .map(({ save, key, remove, value }) => {
    const copy = { ...save };
    if (remove) delete copy[key];
    else copy[key] = value;
    return copy;
  });

// The ending values called out in the task, each placed in an otherwise valid v5 save.
const namedBadEnding = fc
  .tuple(v5, fc.constantFrom('a', 'C', '', 0, false))
  .map(([save, value]) => ({ ...save, endingChosen: value }));

// Valid v5 fields with version 6 or higher.
const futureSave = fc
  .tuple(v5, fc.oneof(fc.integer({ min: 6 }), fc.constantFrom(6, 7, 100, Number.MAX_SAFE_INTEGER)))
  .map(([save, version]) => ({ ...save, version }));

// Descriptor for a valid save where reading one required key (or anything, via Proxy) throws.
const throwingDesc = anyVersionSave.chain((save) =>
  fc.record({
    save: fc.constant(save),
    key: fc.constantFrom('version', ...requiredFor(save.version)),
    proxy: fc.boolean(),
  }),
);

// Builds the throwing object inside the property (fast-check cannot print it safely).
function buildThrowing({ save, key, proxy }) {
  if (proxy) {
    const boom = () => {
      throw new Error('proxy trap');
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

test('Property 2: fc.anything() migrates to valid v5, defaults when not a valid save', () => {
  fc.assert(fc.property(fc.anything(), checkBoth), RUNS);
});

test('Property 2: arbitrary JSON and non-JSON strings deserialize to valid v5', () => {
  const str = fc.oneof(
    fc.json(),
    fc.string(),
    validSave.map((s) => JSON.stringify(s)),
    brokenV5.map((s) => JSON.stringify(s) ?? ''),
  );
  fc.assert(fc.property(str, checkDeserialize), RUNS);
});

test('Property 2: valid v1 to v5 saves migrate to valid v5 with only known keys', () => {
  fc.assert(
    fc.property(validSave, (save) => {
      assert.ok(isValidSave(save));
      checkBoth(save);
    }),
    RUNS,
  );
});

test('Property 2: v5 with one field removed, retyped, or out of range gives defaults', () => {
  fc.assert(
    fc.property(brokenV5, (save) => {
      assert.ok(!isValidSave(save));
      checkBoth(save);
      assert.deepStrictEqual(migrateProgress(save), defaultProgress());
    }),
    RUNS,
  );
});

test('Property 2: endingChosen "a", "C", "", 0, false gives defaults', () => {
  fc.assert(
    fc.property(namedBadEnding, (save) => {
      assert.ok(!isValidSave(save));
      checkBoth(save);
      assert.deepStrictEqual(migrateProgress(save), defaultProgress());
      assert.deepStrictEqual(deserializeProgress(JSON.stringify(save)), defaultProgress());
    }),
    RUNS,
  );
});

test('Property 2: version 6 or higher gives defaults', () => {
  fc.assert(
    fc.property(futureSave, (save) => {
      assert.ok(!isValidSave(save));
      checkBoth(save);
      assert.deepStrictEqual(migrateProgress(save), defaultProgress());
      assert.deepStrictEqual(deserializeProgress(JSON.stringify(save)), defaultProgress());
    }),
    RUNS,
  );
});

test('Property 2: objects with throwing getters give defaults without throwing', () => {
  fc.assert(
    fc.property(throwingDesc, (desc) => {
      const obj = buildThrowing(desc);
      let out;
      assert.doesNotThrow(() => {
        out = migrateProgress(obj);
      });
      assertValidV5(out);
      assert.deepStrictEqual(out, defaultProgress());
    }),
    RUNS,
  );
});
