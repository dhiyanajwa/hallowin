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

// Feature: hallowin-chapters-4-6-ending, Property 2: Migration never throws and gives valid version 6 Progress
// **Validates: Requirements 16.2, 16.6, 16.7**

const RUNS = { numRuns: 200 };

// --- Independent validity oracle (written from Requirement 16, not the module) ---

// Expected key order of version 6 Progress (Requirement 7.2), typed out by hand.
const V6_ORDER = [
  'version', 'bootSeen', 'stickyDismissed', 'hintLevel', 'tutorialComplete',
  'chapter1Complete', 'chapter1HintLevel', 'chapter2Complete', 'chapter2HintLevel',
  'chapter3Complete', 'chapter3HintLevel', 'chapter4Complete', 'chapter4HintLevel',
  'chapter5Complete', 'chapter5HintLevel', 'chapter6Complete', 'chapter6HintLevel',
  'endingChosen', 'shownQuestIds', 'shownThoughtIds', 'shownScareIds', 'lastSeenAt', 'calmMode',
];

// Field kind per key.
const KIND = {
  bootSeen: 'bool', stickyDismissed: 'bool', hintLevel: 'hint', tutorialComplete: 'bool', calmMode: 'bool',
  chapter1Complete: 'bool', chapter1HintLevel: 'hint', shownQuestIds: 'ids',
  chapter2Complete: 'bool', chapter2HintLevel: 'hint', chapter3Complete: 'bool', chapter3HintLevel: 'hint',
  chapter4Complete: 'bool', chapter4HintLevel: 'hint', chapter5Complete: 'bool', chapter5HintLevel: 'hint',
  chapter6Complete: 'bool', chapter6HintLevel: 'hint', endingChosen: 'ending', shownThoughtIds: 'ids',
  shownScareIds: 'ids', lastSeenAt: 'seenAt',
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
  6: ['shownThoughtIds'],
  // v7: no new fields, the same fields as v6 (hallowin-python-notes R10.2).
  7: [],
  // v8: shown scare ids and lastSeenAt (hallowin-fourth-wall R8.5).
  8: ['shownScareIds', 'lastSeenAt'],
};

// Required fields for save version n (1 to 8).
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
  if (kind === 'seenAt') return v === null || Number.isFinite(v);
  // ids: a real array whose every slot (holes too) is a string.
  if (!Array.isArray(v)) return false;
  for (let i = 0; i < v.length; i += 1) if (typeof v[i] !== 'string') return false;
  return true;
}

// True when `v` is a valid version 1 to 8 save. Any throw means "not valid".
function isValidSave(v) {
  try {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) return false;
    const ver = v.version;
    if (ver !== 1 && ver !== 2 && ver !== 3 && ver !== 4 && ver !== 5 && ver !== 6 && ver !== 7 && ver !== 8) return false;
    return requiredFor(ver).every((k) => kindOk(KIND[k], v[k]));
  } catch {
    return false;
  }
}

// Independent copy of the R8.1 catch-up table (not catchUpIds), in catalog
// order: each Thought with the lowest Chapter_Level that catches it up.
// `t-desktop` also holds when tutorialComplete is exactly true.
const CATCH_UP_TABLE = [
  ['t-desktop', 1],
  ['t-diary', 1],
  ['t-teamlink', 1],
  ['t-messages', 2],
  ['t-underneath', 2],
  ['t-contacts', 3],
  ['t-checkaddress', 3],
  ['t-private', 4],
  ['t-lookdeeper', 4],
  ['t-doorlog', 5],
  ['t-trace', 6],
  ['t-choice', 6],
];

// Expected Catch_Up_Ids of a valid version 1 to 5 save. Only the fields of
// the save's own version count; missing chapter flags read as not true.
function expectedCatchUp(save) {
  const own = new Set(requiredFor(save.version));
  const flag = (k) => own.has(k) && save[k] === true;
  let level = 0;
  while (level < 6 && flag(`chapter${level + 1}Complete`)) level += 1;
  return CATCH_UP_TABLE.filter(
    ([id, min]) => level >= min || (id === 't-desktop' && flag('tutorialComplete')),
  ).map(([id]) => id);
}

// A migrated valid version 1 to 5 save gets exactly its Catch_Up_Ids.
function checkCatchUp(input, out) {
  if (isValidSave(input) && input.version <= 5) {
    assert.deepStrictEqual(out.shownThoughtIds, expectedCatchUp(input));
  }
}

// Asserts `p` is valid version 8 Progress with keys exactly PROGRESS_KEYS, in order.
function assertValidV6(p) {
  assert.deepEqual([...PROGRESS_KEYS], V6_ORDER);
  assert.deepEqual(Object.keys(p), V6_ORDER);
  assert.equal(p.version, 8);
  for (const key of V6_ORDER.slice(1)) {
    if (key === 'shownQuestIds' || key === 'shownThoughtIds') continue;
    assert.ok(kindOk(KIND[key], p[key]), `bad ${key}: ${String(p[key])}`);
  }
  const ids = p.shownQuestIds;
  assert.ok(Array.isArray(ids));
  assert.ok(ids.every((id) => QUEST_IDS.includes(id)), 'unknown quest id kept');
  assert.equal(new Set(ids).size, ids.length, 'duplicate quest id kept');
  const thoughtIds = p.shownThoughtIds;
  assert.ok(Array.isArray(thoughtIds));
  assert.ok(thoughtIds.every((id) => THOUGHT_IDS.includes(id)), 'unknown thought id kept');
  assert.equal(new Set(thoughtIds).size, thoughtIds.length, 'duplicate thought id kept');
}

// migrateProgress never throws, gives valid v8, and gives defaults for non-saves.
function checkMigrate(input) {
  let out;
  assert.doesNotThrow(() => {
    out = migrateProgress(input);
  });
  assertValidV6(out);
  if (!isValidSave(input)) assert.deepStrictEqual(out, defaultProgress());
  checkCatchUp(input, out);
}

// deserializeProgress never throws, gives valid v8, and gives defaults for non-saves.
function checkDeserialize(str) {
  let out;
  assert.doesNotThrow(() => {
    out = deserializeProgress(str);
  });
  assertValidV6(out);
  let parsed;
  let ok = true;
  try {
    parsed = JSON.parse(str);
  } catch {
    ok = false;
  }
  if (!ok || !isValidSave(parsed)) assert.deepStrictEqual(out, defaultProgress());
  if (ok) checkCatchUp(parsed, out);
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
// Per-key generators that differ from the kind default.
const KEY_GEN = { shownThoughtIds: fc.shuffledSubarray([...THOUGHT_IDS]) };

// A valid save of version n: every required field holds a valid value.
function saveOf(n) {
  const fields = {};
  for (const k of requiredFor(n)) fields[k] = KEY_GEN[k] ?? VALUE_GEN[KIND[k]];
  return fc.record(fields).map((f) => ({ version: n, ...f }));
}
const v6 = saveOf(6);
const anyVersionSave = fc.oneof(saveOf(1), saveOf(2), saveOf(3), saveOf(4), saveOf(5), v6);

// Unknown extra keys (they must be dropped).
const extras = fc.dictionary(
  fc.string().filter((k) => !V6_ORDER.includes(k) && k !== '__proto__'),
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
    range: fc.oneof(fc.integer({ max: 0 }), fc.constantFrom(1.5, 4.5, 6.0001, NaN, Infinity)),
  },
};

// A valid v6 save with exactly one field removed, retyped, or out of range.
const brokenV6 = fc
  .tuple(v6, fc.constantFrom('version', ...requiredFor(6)), fc.constantFrom('remove', 'retype', 'range'))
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

// The ending values called out in the task, each placed in an otherwise valid v6 save.
const namedBadEnding = fc
  .tuple(v6, fc.constantFrom('a', 'C', '', 0, false))
  .map(([save, value]) => ({ ...save, endingChosen: value }));

// Valid v6 fields with version 8 or higher.
const futureSave = fc
  .tuple(v6, fc.oneof(fc.integer({ min: 8 }), fc.constantFrom(8, 100, Number.MAX_SAFE_INTEGER)))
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

test('Property 2: fc.anything() migrates to valid v8, defaults when not a valid save', () => {
  fc.assert(fc.property(fc.anything(), checkBoth), RUNS);
});

test('Property 2: arbitrary JSON and non-JSON strings deserialize to valid v8', () => {
  const str = fc.oneof(
    fc.json(),
    fc.string(),
    validSave.map((s) => JSON.stringify(s)),
    brokenV6.map((s) => JSON.stringify(s) ?? ''),
  );
  fc.assert(fc.property(str, checkDeserialize), RUNS);
});

test('Property 2: valid v1 to v6 saves migrate to valid v8 with only known keys', () => {
  fc.assert(
    fc.property(validSave, (save) => {
      assert.ok(isValidSave(save));
      checkBoth(save);
    }),
    RUNS,
  );
});

test('Property 2: v6 with one field removed, retyped, or out of range gives defaults', () => {
  fc.assert(
    fc.property(brokenV6, (save) => {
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

test('Property 2: version 8 or higher gives defaults', () => {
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
      assertValidV6(out);
      assert.deepStrictEqual(out, defaultProgress());
    }),
    RUNS,
  );
});
