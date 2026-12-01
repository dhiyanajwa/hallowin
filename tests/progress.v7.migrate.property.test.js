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
import { SCARE_IDS } from '../src/game/progress.js';
import { createQuestState, reduce } from '../src/game/questEngine.js';
import { runTimeline } from './questSim.js';

// Feature: hallowin-python-notes, Property 5: Migration keeps every field and catches up note quests without flooding
// **Validates: Requirements 10.4, 10.5, 10.6, 10.8, 12.3e, 12.3f**

const RUNS = { numRuns: 200 };

// --- Independent oracle (written from Requirements 2.1, 9.1 and 10, not the module) ---

// Key order of version 8 Progress (R10.1), typed out by hand.
const V7_ORDER = [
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

// Fields each save version adds on top of the previous one (v7 adds none, R10.2).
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
  // v8: shown scare ids and lastSeenAt (hallowin-fourth-wall R8.5).
  8: ['shownScareIds', 'lastSeenAt'],
};

// Required fields for save version n (1 to 8).
function requiredFor(n) {
  const out = [];
  for (let v = 1; v <= n; v += 1) out.push(...ADDED[v]);
  return out;
}

// Fresh-game values, typed out by hand (R10.1).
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
  if (kind === 'seenAt') return v === null || Number.isFinite(v);
  // ids: a real array whose every slot (holes too) is a string.
  if (!Array.isArray(v)) return false;
  for (let i = 0; i < v.length; i += 1) if (typeof v[i] !== 'string') return false;
  return true;
}

// Version of a valid version 1 to 8 save, or 0 when `v` is not one. Any throw means 0.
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

// Independent copy of the inner-thoughts R8.1 table (not catchUpIds): each Thought
// with the lowest Chapter_Level that catches it up, in catalog order.
// `t-desktop` also holds when tutorialComplete is exactly true.
const THOUGHT_TABLE = [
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

// Thought Catch_Up_Ids of migrated fields (R10.5).
function oracleThoughtCatchUp(p) {
  const level = oracleLevel(p);
  return THOUGHT_TABLE.filter(
    ([id, min]) => level >= min || (id === 't-desktop' && p.tutorialComplete === true),
  ).map(([id]) => id);
}

// Independent copy of the Requirement 2.1 table joined with Requirement 9.1:
// each Note_Quest id with the lowest Chapter_Level that unlocks its Note.
// Tutorial_Done (tutorialComplete exactly true) is always needed.
const NOTE_TABLE = [
  ['note-print', 0],
  ['note-variables', 1],
  ['note-slicing', 2],
  ['note-lists', 3],
  ['note-loops', 4],
  ['note-if-else', 5],
  ['note-functions', 6],
];
const NOTE_IDS = NOTE_TABLE.map(([id]) => id);

// Note_Catch_Up_Ids of migrated fields, in Quest_Catalog order.
function oracleNoteCatchUp(p) {
  if (p.tutorialComplete !== true) return [];
  const level = oracleLevel(p);
  return NOTE_TABLE.filter(([, min]) => level >= min).map(([id]) => id);
}

// Expected migration result for any input.
// Valid v1 to v5: own fields kept, missing fields default, quest ids cleaned,
// shownThoughtIds = thought Catch_Up_Ids (R10.5). Valid v6: every field kept,
// both lists cleaned (R10.6). Both: version 8, then the missing Note_Catch_Up_Ids
// appended (R10.4). Valid v7: cleaned copy, no catch-up (R10.3), empty
// shownScareIds and null lastSeenAt. Valid v8: cleaned copy of all three lists,
// lastSeenAt kept, no catch-up. Else: defaults.
function expectedFor(input) {
  const ver = validVersion(input);
  if (ver === 0) return { ...DEFAULTS, shownQuestIds: [], shownThoughtIds: [] };
  const own = new Set(requiredFor(ver));
  const out = {};
  for (const key of V7_ORDER) out[key] = own.has(key) ? input[key] : DEFAULTS[key];
  out.version = 8;
  out.shownQuestIds = own.has('shownQuestIds') ? cleanIds(input.shownQuestIds, QUEST_IDS) : [];
  out.shownThoughtIds = ver >= 6 ? cleanIds(input.shownThoughtIds, THOUGHT_IDS) : oracleThoughtCatchUp(out);
  out.shownScareIds = ver >= 8 ? cleanIds(input.shownScareIds, SCARE_IDS) : [];
  if (ver >= 7) return out;
  for (const id of oracleNoteCatchUp(out)) {
    if (!out.shownQuestIds.includes(id)) out.shownQuestIds.push(id);
  }
  return out;
}

// Asserts the result has keys exactly PROGRESS_KEYS in R10.1 order and the expected values.
function assertResult(out, expected) {
  assert.deepEqual([...PROGRESS_KEYS], V7_ORDER);
  assert.deepEqual(Object.keys(out), V7_ORDER);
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
    expected = defaultProgress();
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
// Chapter flags and tutorialComplete lean toward true so the note catch-up is common.
const leanTrue = fc.oneof(fc.constant(true), fc.boolean());
// Stored quest lists with catalog ids (Note_Quest ids included), repeats, and unknown strings.
const questIds = fc.array(
  fc.oneof(fc.constantFrom(...QUEST_IDS), fc.constantFrom(...NOTE_IDS), fc.string()),
  { maxLength: 10 },
);
// Stored thought lists with catalog ids, repeats, quest ids, and unknown strings.
const thoughtIds = fc.array(
  fc.oneof(fc.constantFrom(...THOUGHT_IDS), fc.constantFrom(...QUEST_IDS), fc.string()),
  { maxLength: 15 },
);

// Valid value generator per key.
function genFor(key) {
  if (/^chapter\dComplete$/.test(key) || key === 'tutorialComplete') return leanTrue;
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
const olderSave = fc.oneof(saveOf(1), saveOf(2), saveOf(3), saveOf(4), saveOf(5), saveOf(6));
const v7 = saveOf(7);
const anyVersionSave = fc.oneof(olderSave, v7);

// Unknown extra keys (they must be dropped).
const extras = fc.dictionary(
  fc.string().filter((k) => !V7_ORDER.includes(k) && k !== '__proto__'),
  fc.jsonValue(),
  { maxKeys: 3 },
);

// Stray later-version fields on an older save (ignored by its version's rule,
// so a stray chapter flag or id list never changes either catch-up).
const strays = (n) => {
  const fields = {};
  for (const k of V7_ORDER.slice(1)) {
    if (!requiredFor(n).includes(k)) fields[k] = fc.oneof(genFor(k), fc.jsonValue());
  }
  return fc.record(fields, { requiredKeys: [] });
};

// Valid version 1 to 6 saves with extras and strays.
const validOlder = olderSave
  .chain((s) => fc.tuple(fc.constant(s), extras, strays(s.version)))
  .map(([s, e, st]) => ({ ...e, ...st, ...s }));
// Valid version 7 saves with extras.
const validV7 = fc.tuple(v7, extras).map(([s, e]) => ({ ...e, ...s }));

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
    retype: fc.oneof(fc.constantFrom('7', '6', '1', null, true), fc.constant([7])),
    range: fc.oneof(fc.integer({ max: 0 }), fc.constantFrom(1.5, 4.5, 6.5, 7.0001, NaN, Infinity)),
  },
};

// A valid version 1 to 7 save with exactly one required field removed, retyped, or out of range.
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

// Valid version 7 fields with version 8 or higher (R10.7).
const futureSave = fc
  .tuple(v7, fc.oneof(fc.integer({ min: 8 }), fc.constantFrom(8, 9, 100, Number.MAX_SAFE_INTEGER)))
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

// Note_Quest ids in a list, in list order.
const notesIn = (list) => list.filter((id) => NOTE_IDS.includes(id));

// --- Properties: migration ---------------------------------------------

test('Property 5: valid v1 to v6 saves keep every field and get the note catch-up', () => {
  fc.assert(
    fc.property(validOlder, (save) => {
      assert.ok(validVersion(save) >= 1 && validVersion(save) <= 6);
      const out = checkBoth(save);
      // Shown_Quest_Ids: the cleaned stored ids, then the missing Note_Catch_Up_Ids.
      const stored = save.version >= 3 ? cleanIds(save.shownQuestIds, QUEST_IDS) : [];
      const missing = oracleNoteCatchUp(out).filter((id) => !stored.includes(id));
      assert.deepStrictEqual(out.shownQuestIds, [...stored, ...missing]);
      // shownThoughtIds by R10.5 (v1 to v5) and R10.6 (v6).
      const thoughts =
        save.version === 6 ? cleanIds(save.shownThoughtIds, THOUGHT_IDS) : oracleThoughtCatchUp(out);
      assert.deepStrictEqual(out.shownThoughtIds, thoughts);
      // The result is a valid version 8 save: migrating it again changes nothing.
      assert.equal(validVersion(out), 8);
      assert.deepStrictEqual(migrateProgress(out), out);
    }),
    RUNS,
  );
});

test('Property 5: valid v7 saves get a cleaned copy and no catch-up ids', () => {
  fc.assert(
    fc.property(validV7, (save) => {
      assert.equal(validVersion(save), 7);
      const out = checkBoth(save);
      assert.deepStrictEqual(out.shownQuestIds, cleanIds(save.shownQuestIds, QUEST_IDS));
      assert.deepStrictEqual(out.shownThoughtIds, cleanIds(save.shownThoughtIds, THOUGHT_IDS));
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

test('Property 5: version 8 or higher gives defaults', () => {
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
      assert.deepEqual(Object.keys(out), V7_ORDER);
      assert.deepStrictEqual(out, defaultProgress());
    }),
    RUNS,
  );
});

// --- Properties: no flood ------------------------------------------------

const DESKTOP_SHOWN = Object.freeze({ type: 'desktopShown' });

test('Property 5: a migrated v1 to v6 save queues no Note_Quest on the Desktop_Shown_Event', () => {
  fc.assert(
    fc.property(validOlder, (save) => {
      const migrated = migrateProgress(save);
      const ctx = { now: 0, progress: migrated, typing: false };

      // Fresh engine state from the migrated Shown_Quest_Ids only (R3.5 of the quest spec).
      const state = createQuestState({ shownIds: migrated.shownQuestIds, now: 0 });
      const after = reduce(state, DESKTOP_SHOWN, ctx);
      assert.deepStrictEqual(notesIn(after.queue), []);

      // Same through the notifier loop: nothing note-related is ever queued or shown.
      const run = runTimeline([{ event: DESKTOP_SHOWN }, { dt: 30_000 }], { progress: migrated });
      assert.deepStrictEqual(notesIn(run.enqueues.map((e) => e.id)), []);
      assert.deepStrictEqual(notesIn(run.log.filter((e) => e.type === 'show').map((e) => e.id)), []);

      // Without the catch-up, the same Desktop_Shown_Event would queue exactly the
      // missing Note_Catch_Up_Ids, so the check above is not vacuous.
      const stored = save.version >= 3 ? cleanIds(save.shownQuestIds, QUEST_IDS) : [];
      const bare = reduce(createQuestState({ shownIds: stored, now: 0 }), DESKTOP_SHOWN, ctx);
      const missing = oracleNoteCatchUp(migrated).filter((id) => !stored.includes(id));
      assert.deepStrictEqual([...notesIn(bare.queue)].sort(), [...missing].sort());
    }),
    RUNS,
  );
});
