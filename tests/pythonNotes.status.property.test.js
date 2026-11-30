import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { PYTHON_NOTES, noteStatus, listNotes } from "../src/game/pythonNotesCatalog.js";

// Feature: hallowin-python-notes, Property 1: Note status matches the unlock-rule oracle
// **Validates: Requirements 2.1, 2.2, 2.3, 2.5**

const TUTORIAL = "tutorialComplete";
const CHAPTER_FLAGS = [
  "chapter1Complete", "chapter2Complete", "chapter3Complete",
  "chapter4Complete", "chapter5Complete", "chapter6Complete",
];
const RULE_KEYS = [TUTORIAL, ...CHAPTER_FLAGS];

// R2.1 table written out by hand: the Chapter_Level each note needs,
// on top of Tutorial_Done. Keyed by file name, independent of unlockChapter.
const REQUIRED_LEVEL = {
  "01_print.txt": 0,
  "02_variables.txt": 1,
  "03_slicing.txt": 2,
  "04_lists.txt": 3,
  "05_loops.txt": 4,
  "06_if_else.txt": 5,
  "07_functions.txt": 6,
};
const CATALOG_ORDER = Object.keys(REQUIRED_LEVEL);

// Reads one field as "exactly true"; a throwing read counts as false.
function readTrue(progress, key) {
  try {
    return progress[key] === true;
  } catch {
    return false;
  }
}

// Oracle of Tutorial_Done and Chapter_Level. A non-object is nothing done.
// The chain stops at the first flag that is not true or throws.
function modelState(progress) {
  if (progress === null || typeof progress !== "object") return { done: false, level: 0 };
  const done = readTrue(progress, TUTORIAL);
  let level = 0;
  for (const key of CHAPTER_FLAGS) {
    if (!readTrue(progress, key)) break;
    level += 1;
  }
  return { done, level };
}

function oracleStatus(fileName, state) {
  return state.done && state.level >= REQUIRED_LEVEL[fileName] ? "unlocked" : "locked";
}

// Any value for a rule field, with `true` weighted in.
const flagValueArb = fc.oneof(
  { weight: 3, arbitrary: fc.constant(true) },
  { weight: 1, arbitrary: fc.constantFrom(false, "true", 1, 0, null, undefined, "yes") },
  { weight: 2, arbitrary: fc.anything() },
);
// A value that is never exactly true, used to stop a chain.
const notTrueArb = fc.anything().filter((v) => v !== true);

// Other progress fields the rule must ignore (R2.5), with any values.
const extraFieldsArb = fc.record(
  {
    version: fc.anything(),
    bootSeen: fc.anything(),
    hintLevel: fc.anything(),
    chapter1HintLevel: fc.anything(),
    chapter4HintLevel: fc.anything(),
    endingChosen: fc.anything(),
    shownQuestIds: fc.anything(),
    shownThoughtIds: fc.anything(),
    calmMode: fc.anything(),
    other: fc.anything(),
  },
  { requiredKeys: [] },
);

// Records of arbitrary rule-field values, any of them missing, plus extras.
const recordArb = fc
  .tuple(
    extraFieldsArb,
    fc.record(
      Object.fromEntries(RULE_KEYS.map((k) => [k, flagValueArb])),
      { requiredKeys: [] },
    ),
  )
  .map(([extra, rule]) => ({ ...extra, ...rule }));

// Records that reach a chosen Chapter_Level exactly, so every level is covered.
const chainArb = fc
  .tuple(
    fc.integer({ min: 0, max: 6 }),
    flagValueArb,
    notTrueArb,
    fc.array(flagValueArb, { minLength: 6, maxLength: 6 }),
    extraFieldsArb,
  )
  .map(([level, tutorial, stop, rest, extra]) => {
    const value = { ...extra, [TUTORIAL]: tutorial };
    CHAPTER_FLAGS.forEach((key, i) => {
      if (i < level) value[key] = true;
      else if (i === level) value[key] = stop;
      else value[key] = rest[i];
    });
    return value;
  });

// Getter slots: each rule field is absent, a value, or a throwing getter.
// Extra fields may also throw; the rule must never read them (R2.5).
const slotArb = fc.oneof(
  fc.record({ kind: fc.constant("throw") }),
  fc.record({ kind: fc.constant("value"), value: flagValueArb }),
  fc.record({ kind: fc.constant("absent") }),
);
const gettersArb = fc
  .record({
    slots: fc.array(slotArb, { minLength: 7, maxLength: 7 }),
    throwingExtras: fc.subarray(["endingChosen", "calmMode", "shownQuestIds", "hintLevel"]),
  })
  .filter((d) => d.slots.some((s) => s.kind === "throw") || d.throwingExtras.length > 0);

function makeGetterObject({ slots, throwingExtras }) {
  const obj = {};
  slots.forEach((slot, i) => {
    if (slot.kind === "absent") return;
    Object.defineProperty(obj, RULE_KEYS[i], {
      enumerable: true,
      get() {
        if (slot.kind === "throw") throw new Error(`boom ${RULE_KEYS[i]}`);
        return slot.value;
      },
    });
  });
  for (const key of throwingExtras) {
    Object.defineProperty(obj, key, {
      enumerable: true,
      get() {
        throw new Error(`boom ${key}`);
      },
    });
  }
  return obj;
}

// A Proxy whose every trap throws.
function makeThrowAllProxy() {
  const handler = new Proxy(
    {},
    {
      get() {
        return () => {
          throw new Error("trap");
        };
      },
    },
  );
  return new Proxy({}, handler);
}

// A Proxy over a record whose get trap throws for the chosen keys only.
const partialProxyArb = fc.record({
  target: chainArb,
  throwKeys: fc.subarray(RULE_KEYS, { minLength: 1 }),
});
function makePartialProxy({ target, throwKeys }) {
  return new Proxy(target, {
    get(t, key, receiver) {
      if (throwKeys.includes(key)) throw new Error(`trap ${String(key)}`);
      return Reflect.get(t, key, receiver);
    },
  });
}

// fast-check inspects generated values (cloning, printing), which would trip
// throwing reads, so the generator yields descriptors and the throwing objects
// are built inside the property.
const progressArb = fc.oneof(
  fc.anything().map((value) => ({ kind: "plain", value })),
  recordArb.map((value) => ({ kind: "plain", value })),
  { weight: 3, arbitrary: chainArb.map((value) => ({ kind: "plain", value })) },
  gettersArb.map((value) => ({ kind: "getters", value })),
  partialProxyArb.map((value) => ({ kind: "partialProxy", value })),
  fc.constant({ kind: "throwAll" }),
);

function buildProgress(desc) {
  if (desc.kind === "getters") return makeGetterObject(desc.value);
  if (desc.kind === "partialProxy") return makePartialProxy(desc.value);
  if (desc.kind === "throwAll") return makeThrowAllProxy();
  return desc.value;
}

test("Property 1: noteStatus and listNotes match the R2.1 oracle and never throw", () => {
  const seen = new Set();
  fc.assert(
    fc.property(progressArb, (desc) => {
      const progress = buildProgress(desc);
      const state = modelState(progress);
      seen.add(`${state.done}:${state.level}`);

      for (const note of PYTHON_NOTES) {
        let status;
        assert.doesNotThrow(() => {
          status = noteStatus(note, progress);
        });
        assert.equal(status, oracleStatus(note.fileName, state), `${note.fileName} at ${JSON.stringify(state)}`);
      }

      let listed;
      assert.doesNotThrow(() => {
        listed = listNotes(progress);
      });
      assert.equal(listed.length, 7);
      assert.deepEqual(listed.map((entry) => entry.note.fileName), CATALOG_ORDER);
      listed.forEach((entry, i) => {
        assert.equal(entry.note, PYTHON_NOTES[i]);
        assert.equal(entry.status, oracleStatus(entry.note.fileName, state), `listNotes ${entry.note.fileName}`);
      });
    }),
    { numRuns: 500 },
  );
  // The generator must reach every Chapter_Level with and without Tutorial_Done.
  for (let level = 0; level <= 6; level += 1) {
    assert.ok(seen.has(`true:${level}`), `Tutorial_Done at level ${level} not generated`);
    assert.ok(seen.has(`false:${level}`), `not Tutorial_Done at level ${level} not generated`);
  }
});

test("Property 1: hostile examples lock every note", () => {
  const proxy = makeThrowAllProxy();
  for (const entry of listNotes(proxy)) assert.equal(entry.status, "locked");

  // Every chapter done but tutorialComplete throws: all locked.
  const tutorialThrows = Object.fromEntries(CHAPTER_FLAGS.map((k) => [k, true]));
  Object.defineProperty(tutorialThrows, TUTORIAL, {
    get() {
      throw new Error("boom");
    },
  });
  for (const entry of listNotes(tutorialThrows)) assert.equal(entry.status, "locked");

  // Tutorial done, chapter 1 skipped: only 01_print.txt unlocks.
  const skipped = { tutorialComplete: true, chapter2Complete: true, chapter3Complete: true };
  assert.deepEqual(
    listNotes(skipped).map((entry) => entry.status),
    ["unlocked", "locked", "locked", "locked", "locked", "locked", "locked"],
  );
});
