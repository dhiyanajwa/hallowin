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

// Feature: hallowin-inner-thoughts, Property 4: Migration never throws and keeps every field
// **Validates: Requirements 7.2, 7.4, 7.5, 7.6, 7.7, 8.5, 8.6**

const RUNS = { numRuns: 200 };

// --- Independent oracle (written from Requirements 7 and 8, not the module) ---

// Key order of version 6 Progress (R7.2), typed out by hand.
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
};

// Required fields for save version n (1 to 6).
function requiredFor(n) {
  const out = [];
  for (let v = 1; v <= n; v += 1) out.push(...ADDED[v]);
  return out;
}

// Fresh-game values, typed out by hand (R7.1).
const DEFAULTS = {
  version: 8, bootSeen: false, stickyDismissed: false, hintLevel: 0, tutorialComplete: false,
  chapter1Complete: false, chapter1HintLevel: 0, chapter2Complete: false, chapter2HintLevel: 0,
  chapter3Complete: false, chapter3HintLevel: 0, chapter4Complete: false, chapter4HintLevel: 0,
  chapter5Complete: false, chapter5HintLevel: 0, chapter6Complete: false, chapter6HintLevel: 0,
  endingChosen: null, shownQuestIds: [], shownThoughtIds: [], shownScareIds: [], lastSeenAt: null,
  calmMode: false,
};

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

// True when `v` is a valid version 1 to 6 save. Any throw means "not valid".
function isValidSave(v) {
  try {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) return false;
    const ver = v.version;
    if (ver !== 1 && ver !== 2 && ver !== 3 && ver !== 4 && ver !== 5 && ver !== 6) return false;
    return requiredFor(ver).every((k) => kindOk(KIND[k], v[k]));
  } catch {
    return false;
  }
}

// Catalog ids only, first occurrence, stored order (R7.3).
function cleanIds(list, catalog) {
  const out = [];
  for (const id of list) if (catalog.includes(id) && !out.includes(id)) out.push(id);
  return out;
}

// Independent copy of the R8.1 table (not catchUpIds): each Thought with the
// lowest Chapter_Level that catches it up, in catalog order.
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

// Catch_Up_Ids of migrated fields: Chapter_Level chain rule (R8.1, R8.3).
function oracleCatchUp(p) {
  let level = 0;
  while (level < 6 && p[`chapter${level + 1}Complete`] === true) level += 1;
  return CATCH_UP_TABLE.filter(
    ([id, min]) => level >= min || (id === 't-desktop' && p.tutorialComplete === true),
  ).map(([id]) => id);
}

// Independent copy of the python-notes Requirement 2.1 table: each Note_Quest id
// with the lowest Chapter_Level that unlocks its Note (Tutorial_Done is always needed).
const NOTE_TABLE = [
  ['note-print', 0],
  ['note-variables', 1],
  ['note-slicing', 2],
  ['note-lists', 3],
  ['note-loops', 4],
  ['note-if-else', 5],
  ['note-functions', 6],
];

// Note_Catch_Up_Ids of migrated fields, in catalog order.
function oracleNoteCatchUp(p) {
  if (p.tutorialComplete !== true) return [];
  let level = 0;
  while (level < 6 && p[`chapter${level + 1}Complete`] === true) level += 1;
  return NOTE_TABLE.filter(([, min]) => level >= min).map(([id]) => id);
}

// Expected migration result for any input.
// Valid v1 to v5: own fields kept, missing fields default, quest ids cleaned,
// shownThoughtIds = Catch_Up_Ids. Valid v6: every field kept, both lists cleaned.
// Then version 8, and the missing Note_Catch_Up_Ids appended to shownQuestIds.
// Anything else: defaults.
function expectedFor(input) {
  if (!isValidSave(input)) return { ...DEFAULTS, shownQuestIds: [], shownThoughtIds: [] };
  const own = new Set(requiredFor(input.version));
  const out = {};
  for (const key of V6_ORDER) out[key] = own.has(key) ? input[key] : DEFAULTS[key];
  out.version = 8;
  out.shownQuestIds = own.has('shownQuestIds') ? cleanIds(input.shownQuestIds, QUEST_IDS) : [];
  out.shownThoughtIds =
    input.version === 6 ? cleanIds(input.shownThoughtIds, THOUGHT_IDS) : oracleCatchUp(out);
  for (const id of oracleNoteCatchUp(out)) {
    if (!out.shownQuestIds.includes(id)) out.shownQuestIds.push(id);
  }
  return out;
}

// Asserts the result has keys exactly PROGRESS_KEYS in R7.2 order and the expected values.
function assertResult(out, expected) {
  assert.deepEqual([...PROGRESS_KEYS], V6_ORDER);
  assert.deepEqual(Object.keys(out), V6_ORDER);
  assert.deepStrictEqual(out, expected);
}

// migrateProgress never throws and gives the oracle result.
function checkMigrate(input) {
  let out;
  assert.doesNotThrow(() => {
    out = migrateProgress(input);
  });
  assertResult(out, expectedFor(input));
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
    expected = defaultProgress();
  }
  assertResult(out, expected);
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
// Chapter flags lean toward true so long chains (up to level 6) are common.
const chapterFlag = fc.oneof(fc.constant(true), fc.boolean());
const questIds = fc.array(fc.oneof(fc.constantFrom(...QUEST_IDS), fc.string()), { maxLength: 8 });
// Stored thought lists with catalog ids, repeats, quest ids, and unknown strings.
const thoughtIds = fc.array(
  fc.oneof(fc.constantFrom(...THOUGHT_IDS), fc.constantFrom(...QUEST_IDS), fc.string()),
  { maxLength: 15 },
);

// Valid value generator per key.
function genFor(key) {
  if (/^chapter\dComplete$/.test(key)) return chapterFlag;
  if (key === 'shownQuestIds') return questIds;
  if (key === 'shownThoughtIds') return thoughtIds;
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
const legacySave = fc.oneof(saveOf(1), saveOf(2), saveOf(3), saveOf(4), saveOf(5));
const v6 = saveOf(6);
const anyVersionSave = fc.oneof(legacySave, v6);

// Unknown extra keys (they must be dropped).
const extras = fc.dictionary(
  fc.string().filter((k) => !V6_ORDER.includes(k) && k !== '__proto__'),
  fc.jsonValue(),
  { maxKeys: 3 },
);

// Stray later-version fields on a legacy save (ignored by its version's rule,
// so a stray shownThoughtIds or chapter flag never changes the catch-up).
const strays = (n) => {
  const fields = {};
  for (const k of V6_ORDER.slice(1)) {
    if (!requiredFor(n).includes(k)) fields[k] = fc.oneof(genFor(k), fc.jsonValue());
  }
  return fc.record(fields, { requiredKeys: [] });
};

const validLegacy = legacySave
  .chain((s) => fc.tuple(fc.constant(s), extras, strays(s.version)))
  .map(([s, e, st]) => ({ ...e, ...st, ...s }));
const validV6 = fc.tuple(v6, extras).map(([s, e]) => ({ ...e, ...s }));
const validSave = fc.oneof(validLegacy, validV6);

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
      fc.tuple(questIds, fc.oneof(fc.integer(), fc.constant(null), fc.boolean())).map(([l, x]) => [...l, x]),
      fc.integer({ min: 1, max: 4 }).map((n) => new Array(n)),
    ),
  },
  version: {
    retype: fc.oneof(fc.constantFrom('6', '5', null, true), fc.constant([6])),
    range: fc.oneof(fc.integer({ max: 0 }), fc.constantFrom(1.5, 4.5, 5.5, 6.0001, NaN, Infinity)),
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

// Sparse thought list: catalog ids with at least one hole.
const sparseThoughts = fc
  .tuple(fc.array(fc.constantFrom(...THOUGHT_IDS), { maxLength: 4 }), fc.integer({ min: 1, max: 3 }))
  .map(([list, gap]) => {
    const out = [...list];
    out[list.length + gap] = 't-desktop'; // leaves `gap` holes before the last slot
    return out;
  });

// The shownThoughtIds values called out in the task, in an otherwise valid v6 save.
const namedBadThoughts = fc
  .tuple(
    v6,
    fc.oneof(
      fc.constantFrom('t-desktop', {}, null, 7),
      fc.constant([1]),
      fc.constant([null]),
      fc.constant(['t-desktop', 1]),
      fc.constant(new Array(2)),
      sparseThoughts,
    ),
  )
  .map(([save, value]) => ({ ...save, shownThoughtIds: value }));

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

test('Property 4: fc.anything() never throws and gives the oracle result', () => {
  fc.assert(fc.property(fc.anything(), checkBoth), RUNS);
});

test('Property 4: arbitrary JSON and non-JSON strings deserialize to the oracle result', () => {
  const str = fc.oneof(
    fc.json(),
    fc.string(),
    validSave.map((s) => JSON.stringify(s)),
    brokenV6.map((s) => JSON.stringify(s) ?? ''),
    namedBadThoughts.map((s) => JSON.stringify(s)),
    futureSave.map((s) => JSON.stringify(s)),
  );
  fc.assert(fc.property(str, checkDeserialize), RUNS);
});

test('Property 4: valid v1 to v5 saves keep the v5 migration values and get the R8.1 catch-up', () => {
  fc.assert(
    fc.property(validLegacy, (save) => {
      assert.ok(isValidSave(save) && save.version <= 5);
      checkBoth(save);
      const out = migrateProgress(save);
      assert.deepStrictEqual(out.shownThoughtIds, oracleCatchUp(out));
    }),
    RUNS,
  );
});

test('Property 4: valid v6 saves keep their cleaned thought list with no catch-up', () => {
  fc.assert(
    fc.property(validV6, (save) => {
      assert.ok(isValidSave(save) && save.version === 6);
      checkBoth(save);
      assert.deepStrictEqual(
        migrateProgress(save).shownThoughtIds,
        cleanIds(save.shownThoughtIds, THOUGHT_IDS),
      );
    }),
    RUNS,
  );
});

test('Property 4: v6 with one field removed, retyped, or out of range gives defaults', () => {
  fc.assert(
    fc.property(brokenV6, (save) => {
      assert.ok(!isValidSave(save));
      checkBoth(save);
      assert.deepStrictEqual(migrateProgress(save), defaultProgress());
    }),
    RUNS,
  );
});

test('Property 4: shownThoughtIds "t-desktop", [1], [null], sparse, {} gives defaults', () => {
  fc.assert(
    fc.property(namedBadThoughts, (save) => {
      assert.ok(!isValidSave(save));
      checkBoth(save);
      assert.deepStrictEqual(migrateProgress(save), defaultProgress());
      assert.deepStrictEqual(deserializeProgress(JSON.stringify(save)), defaultProgress());
    }),
    RUNS,
  );
});

test('Property 4: version 8 or higher gives defaults', () => {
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

test('Property 4: objects with throwing getters give defaults without throwing', () => {
  fc.assert(
    fc.property(throwingDesc, (desc) => {
      const obj = buildThrowing(desc);
      let out;
      assert.doesNotThrow(() => {
        out = migrateProgress(obj);
      });
      assert.deepEqual(Object.keys(out), V6_ORDER);
      assert.deepStrictEqual(out, defaultProgress());
    }),
    RUNS,
  );
});
