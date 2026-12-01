import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import {
  PROGRESS_KEYS,
  SCARE_IDS,
  defaultProgress,
  deserializeProgress,
  migrateProgress,
} from '../src/game/progress.js';
import { QUEST_IDS } from '../src/game/quests.js';
import { THOUGHT_IDS } from '../src/game/thoughts.js';

// Feature: hallowin-fourth-wall, Property 5: Migration never throws and keeps every field
// **Validates: Requirements 8.5, 8.6, 8.7, 8.8, 8.9**

const RUNS = { numRuns: 200 };

// --- Independent oracle (written from Requirement 8, not the module) ---

// Key order of version 8 Progress (R8.2), typed out by hand.
const V8_ORDER = [
  'version', 'bootSeen', 'stickyDismissed', 'hintLevel', 'tutorialComplete',
  'chapter1Complete', 'chapter1HintLevel', 'chapter2Complete', 'chapter2HintLevel',
  'chapter3Complete', 'chapter3HintLevel', 'chapter4Complete', 'chapter4HintLevel',
  'chapter5Complete', 'chapter5HintLevel', 'chapter6Complete', 'chapter6HintLevel',
  'endingChosen', 'shownQuestIds', 'shownThoughtIds', 'shownScareIds', 'lastSeenAt', 'calmMode',
];

// The Scare_Id list from R8.4, typed out by hand.
const SCARES = ['fileGlitch', 'lateNight', 'ghostCursor'];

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
  7: [],
  8: ['shownScareIds', 'lastSeenAt'], // R8.5
};

// Required fields for save version n (1 to 8).
function requiredFor(n) {
  const out = [];
  for (let v = 1; v <= n; v += 1) out.push(...ADDED[v]);
  return out;
}

// Fresh-game values, typed out by hand (R8.3).
const DEFAULTS = {
  version: 8, bootSeen: false, stickyDismissed: false, hintLevel: 0, tutorialComplete: false,
  chapter1Complete: false, chapter1HintLevel: 0, chapter2Complete: false, chapter2HintLevel: 0,
  chapter3Complete: false, chapter3HintLevel: 0, chapter4Complete: false, chapter4HintLevel: 0,
  chapter5Complete: false, chapter5HintLevel: 0, chapter6Complete: false, chapter6HintLevel: 0,
  endingChosen: null, shownQuestIds: [], shownThoughtIds: [], shownScareIds: [], lastSeenAt: null,
  calmMode: false,
};
const freshDefaults = () => ({ ...DEFAULTS, shownQuestIds: [], shownThoughtIds: [], shownScareIds: [] });

// True when `v` is a valid saved value of the given field kind.
function kindOk(kind, v) {
  if (kind === 'bool') return v === true || v === false;
  if (kind === 'hint') return v === 0 || v === 1 || v === 2 || v === 3;
  if (kind === 'ending') return v === 'A' || v === 'B' || v === null;
  if (kind === 'seenAt') return v === null || (typeof v === 'number' && Number.isFinite(v));
  // ids: a real array whose every slot (holes too) is a string.
  if (!Array.isArray(v)) return false;
  for (let i = 0; i < v.length; i += 1) if (typeof v[i] !== 'string') return false;
  return true;
}

// Version of a valid version 1 to 8 save, or 0 when `v` is not one (R8.9). Any throw means 0.
function validVersion(v) {
  try {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) return 0;
    const ver = v.version;
    if (![1, 2, 3, 4, 5, 6, 7, 8].includes(ver)) return 0;
    return requiredFor(ver).every((k) => kindOk(KIND[k], v[k])) ? ver : 0;
  } catch {
    return 0;
  }
}

// Catalog ids only, first occurrence, stored order.
function cleanIds(list, catalog) {
  const out = [];
  for (const id of list) if (catalog.includes(id) && !out.includes(id)) out.push(id);
  return out;
}

// Chapter_Level chain rule: the largest N with chapter1..N all exactly true.
function oracleLevel(p) {
  let level = 0;
  while (level < 6 && p[`chapter${level + 1}Complete`] === true) level += 1;
  return level;
}

// Each Thought with the lowest Chapter_Level that catches it up (inner-thoughts R8.1).
// `t-desktop` also holds when tutorialComplete is exactly true.
const THOUGHT_TABLE = [
  ['t-desktop', 1], ['t-diary', 1], ['t-teamlink', 1], ['t-messages', 2], ['t-underneath', 2],
  ['t-contacts', 3], ['t-checkaddress', 3], ['t-private', 4], ['t-lookdeeper', 4],
  ['t-doorlog', 5], ['t-trace', 6], ['t-choice', 6],
];
function oracleThoughtCatchUp(p) {
  const level = oracleLevel(p);
  return THOUGHT_TABLE.filter(
    ([id, min]) => level >= min || (id === 't-desktop' && p.tutorialComplete === true),
  ).map(([id]) => id);
}

// Each Note_Quest id with the lowest Chapter_Level that unlocks its Note
// (python-notes R2.1, R9.1). tutorialComplete exactly true is always needed.
const NOTE_TABLE = [
  ['note-print', 0], ['note-variables', 1], ['note-slicing', 2], ['note-lists', 3],
  ['note-loops', 4], ['note-if-else', 5], ['note-functions', 6],
];
const NOTE_IDS = NOTE_TABLE.map(([id]) => id);
function oracleNoteCatchUp(p) {
  if (p.tutorialComplete !== true) return [];
  const level = oracleLevel(p);
  return NOTE_TABLE.filter(([, min]) => level >= min).map(([id]) => id);
}

// Expected migration result for any input.
// v1 to v5: own fields kept, missing fields default, thought catch-up, note catch-up (R8.8).
// v6: thought ids cleaned, note catch-up (R8.8). v7: cleaned copy, no catch-up (R8.7).
// All of v1 to v7: shownScareIds [] and lastSeenAt null, whatever stray value the save holds.
// v8: cleaned copy of all three lists, lastSeenAt kept, no catch-up (R8.6). Else: defaults (R8.9).
function expectedFor(input) {
  const ver = validVersion(input);
  if (ver === 0) return freshDefaults();
  const own = new Set(requiredFor(ver));
  const out = {};
  for (const key of V8_ORDER) out[key] = own.has(key) ? input[key] : DEFAULTS[key];
  out.version = 8;
  out.shownQuestIds = own.has('shownQuestIds') ? cleanIds(input.shownQuestIds, QUEST_IDS) : [];
  out.shownThoughtIds = ver >= 6 ? cleanIds(input.shownThoughtIds, THOUGHT_IDS) : oracleThoughtCatchUp(out);
  out.shownScareIds = ver === 8 ? cleanIds(input.shownScareIds, SCARES) : [];
  out.lastSeenAt = ver === 8 ? input.lastSeenAt : null;
  if (ver >= 7) return out;
  for (const id of oracleNoteCatchUp(out)) {
    if (!out.shownQuestIds.includes(id)) out.shownQuestIds.push(id);
  }
  return out;
}

// Asserts keys are exactly PROGRESS_KEYS in R8.2 order and the values match.
function assertResult(out, expected) {
  assert.deepEqual(Object.keys(out), V8_ORDER);
  assert.deepStrictEqual(out, expected);
}

// migrateProgress never throws and gives the oracle result.
function checkMigrate(input) {
  let out;
  assert.doesNotThrow(() => {
    out = migrateProgress(input);
  });
  assertResult(out, expectedFor(input));
  return out;
}

// deserializeProgress never throws and gives the oracle result of the parsed value.
function checkDeserialize(str) {
  let out;
  assert.doesNotThrow(() => {
    out = deserializeProgress(str);
  });
  let expected;
  try {
    expected = expectedFor(JSON.parse(str));
  } catch {
    expected = freshDefaults();
  }
  assertResult(out, expected);
}

// Checks a value directly and, when it stringifies, as a JSON string.
function checkBoth(v) {
  const out = checkMigrate(v);
  let s;
  try {
    s = JSON.stringify(v);
  } catch {
    s = undefined; // BigInt, cycles, or throwing getters
  }
  if (typeof s === 'string') checkDeserialize(s);
  return out;
}

// --- Generators ---------------------------------------------------------

const hint = fc.constantFrom(0, 1, 2, 3);
const ending = fc.constantFrom('A', 'B', null);
// Chapter flags and tutorialComplete lean toward true so the catch-ups are common.
const leanTrue = fc.oneof(fc.constant(true), fc.boolean());
const questIds = fc.array(
  fc.oneof(fc.constantFrom(...QUEST_IDS), fc.constantFrom(...NOTE_IDS), fc.string()),
  { maxLength: 10 },
);
const thoughtIds = fc.array(
  fc.oneof(fc.constantFrom(...THOUGHT_IDS), fc.constantFrom(...QUEST_IDS), fc.string()),
  { maxLength: 15 },
);
// Stored scare lists with Scare_Ids, repeats, other catalog ids, near misses, and unknown strings.
const scareIds = fc.array(
  fc.oneof(
    fc.constantFrom(...SCARES),
    fc.constantFrom(...THOUGHT_IDS, ...QUEST_IDS),
    fc.constantFrom('FileGlitch', 'latenight', 'ghost-cursor', ''),
    fc.string(),
  ),
  { maxLength: 8 },
);
// Valid lastSeenAt: null or any finite number (ms timestamps, negatives, fractions, -0).
const seenAt = fc.oneof(
  fc.constant(null),
  fc.integer({ min: 0, max: 4_102_444_800_000 }),
  fc.double({ noNaN: true, noDefaultInfinity: true }),
);

// Valid value generator per key.
function genFor(key) {
  if (/^chapter\dComplete$/.test(key) || key === 'tutorialComplete') return leanTrue;
  if (key === 'shownQuestIds') return questIds;
  if (key === 'shownThoughtIds') return thoughtIds;
  if (key === 'shownScareIds') return scareIds;
  if (key === 'lastSeenAt') return seenAt;
  const kind = KIND[key];
  if (kind === 'bool') return fc.boolean();
  if (kind === 'hint') return hint;
  return ending;
}

// A valid save of version n: every required field holds a valid value.
function saveOf(n) {
  const fields = {};
  for (const k of requiredFor(n)) fields[k] = genFor(k);
  return fc.record(fields).map((f) => ({ version: n, ...f }));
}
const olderSave = fc.oneof(saveOf(1), saveOf(2), saveOf(3), saveOf(4), saveOf(5), saveOf(6));
const v7 = saveOf(7);
const v8 = saveOf(8);
const anyVersionSave = fc.oneof(olderSave, v7, v8);

// Unknown extra keys (they must be dropped).
const extras = fc.dictionary(
  fc.string().filter((k) => !V8_ORDER.includes(k) && k !== '__proto__'),
  fc.jsonValue(),
  { maxKeys: 3 },
);

// Stray later-version fields on an older save (ignored by its version's rule).
// For v1 to v7 this includes stray shownScareIds and lastSeenAt values.
const strays = (n) => {
  const fields = {};
  for (const k of V8_ORDER.slice(1)) {
    if (!requiredFor(n).includes(k)) fields[k] = fc.oneof(genFor(k), fc.jsonValue());
  }
  return fc.record(fields, { requiredKeys: [] });
};

// A valid save of the given generator with extras and strays.
const withNoise = (gen) =>
  gen
    .chain((s) => fc.tuple(fc.constant(s), extras, strays(s.version)))
    .map(([s, e, st]) => ({ ...e, ...st, ...s }));
const validOlder = withNoise(olderSave);
const validV7 = withNoise(v7);
const validV8 = withNoise(v8);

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
      fc.tuple(scareIds, fc.oneof(fc.integer(), fc.constant(null), fc.boolean())).map(([l, x]) => [...l, x]),
      fc.integer({ min: 1, max: 4 }).map((n) => new Array(n)),
    ),
  },
  seenAt: {
    retype: fc.oneof(
      fc.string(),
      fc.boolean(),
      fc.constant(undefined),
      fc.constantFrom('1700000000000', [0], { t: 1 }),
    ),
    range: fc.constantFrom(NaN, Infinity, -Infinity),
  },
  version: {
    retype: fc.oneof(fc.constantFrom('8', '7', '1', null, true), fc.constant([8])),
    range: fc.oneof(fc.integer({ max: 0 }), fc.constantFrom(1.5, 6.5, 7.5, 8.0001, NaN, Infinity)),
  },
};

// A valid version 1 to 8 save with exactly one required field removed, retyped, or out of range.
const brokenSave = anyVersionSave
  .chain((save) =>
    fc.tuple(
      fc.constant(save),
      fc.constantFrom('version', ...requiredFor(save.version)),
      fc.constantFrom('remove', 'retype', 'range'),
    ),
  )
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

// Valid version 8 fields with version 9 or higher (R8.9).
const futureSave = fc
  .tuple(v8, fc.oneof(fc.integer({ min: 9 }), fc.constantFrom(9, 10, 100, Number.MAX_SAFE_INTEGER)))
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

test('Property 5: the oracle key order and Scare_Ids match the module', () => {
  assert.deepEqual([...PROGRESS_KEYS], V8_ORDER);
  assert.deepEqual([...SCARE_IDS], SCARES);
  assert.deepStrictEqual(defaultProgress(), freshDefaults());
});

test('Property 5: valid v8 saves keep every field with all three id lists cleaned', () => {
  fc.assert(
    fc.property(validV8, (save) => {
      assert.equal(validVersion(save), 8);
      const out = checkBoth(save);
      assert.deepStrictEqual(out.shownQuestIds, cleanIds(save.shownQuestIds, QUEST_IDS));
      assert.deepStrictEqual(out.shownThoughtIds, cleanIds(save.shownThoughtIds, THOUGHT_IDS));
      assert.deepStrictEqual(out.shownScareIds, cleanIds(save.shownScareIds, SCARES));
      assert.ok(Object.is(out.lastSeenAt, save.lastSeenAt));
      // A fresh copy: migrating it again changes nothing.
      assert.deepStrictEqual(migrateProgress(out), out);
    }),
    RUNS,
  );
});

test('Property 5: valid v7 saves keep every field and get [] and null for the new fields', () => {
  fc.assert(
    fc.property(validV7, (save) => {
      assert.equal(validVersion(save), 7);
      const out = checkBoth(save);
      assert.deepStrictEqual(out.shownQuestIds, cleanIds(save.shownQuestIds, QUEST_IDS));
      assert.deepStrictEqual(out.shownThoughtIds, cleanIds(save.shownThoughtIds, THOUGHT_IDS));
      assert.deepStrictEqual(out.shownScareIds, []);
      assert.equal(out.lastSeenAt, null);
      assert.equal(validVersion(out), 8);
    }),
    RUNS,
  );
});

test('Property 5: valid v1 to v6 saves migrate as before, with [] and null added', () => {
  fc.assert(
    fc.property(validOlder, (save) => {
      const ver = validVersion(save);
      assert.ok(ver >= 1 && ver <= 6);
      const out = checkBoth(save);
      assert.deepStrictEqual(out.shownScareIds, []);
      assert.equal(out.lastSeenAt, null);
      // The result is a valid version 8 save: migrating it again changes nothing.
      assert.equal(validVersion(out), 8);
      assert.deepStrictEqual(migrateProgress(out), out);
    }),
    RUNS,
  );
});

test('Property 5: fc.anything() never throws and gives the oracle result', () => {
  fc.assert(
    fc.property(fc.anything(), (v) => {
      checkBoth(v);
    }),
    RUNS,
  );
});

test('Property 5: any string given to deserializeProgress never throws', () => {
  fc.assert(
    fc.property(fc.oneof(fc.string(), fc.json(), anyVersionSave.map((s) => JSON.stringify(s))), (s) => {
      checkDeserialize(s);
    }),
    RUNS,
  );
});

test('Property 5: a save with one required field removed, retyped, or out of range gives defaults', () => {
  fc.assert(
    fc.property(brokenSave, (save) => {
      assert.equal(validVersion(save), 0);
      checkBoth(save);
      assert.deepStrictEqual(migrateProgress(save), defaultProgress());
    }),
    RUNS,
  );
});

test('Property 5: version 9 or higher gives defaults', () => {
  fc.assert(
    fc.property(futureSave, (save) => {
      assert.equal(validVersion(save), 0);
      checkBoth(save);
      assert.deepStrictEqual(migrateProgress(save), defaultProgress());
      assert.deepStrictEqual(deserializeProgress(JSON.stringify(save)), defaultProgress());
    }),
    RUNS,
  );
});

test('Property 5: objects with throwing getters or Proxy traps give defaults without throwing', () => {
  fc.assert(
    fc.property(throwingDesc, (desc) => {
      const obj = buildThrowing(desc);
      let out;
      assert.doesNotThrow(() => {
        out = migrateProgress(obj);
      });
      assert.deepEqual(Object.keys(out), V8_ORDER);
      assert.deepStrictEqual(out, defaultProgress());
    }),
    RUNS,
  );
});
