import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { listNotes, PYTHON_NOTES } from "../src/game/pythonNotesCatalog.js";

// Feature: hallowin-python-notes, Property 2: Unlocked notes form a prefix of the catalog order
// **Validates: Requirements 2.4**

const TUTORIAL = "tutorialComplete";
const CHAPTER_FLAGS = [
  "chapter1Complete", "chapter2Complete", "chapter3Complete",
  "chapter4Complete", "chapter5Complete", "chapter6Complete",
];
const ALL_KEYS = [TUTORIAL, ...CHAPTER_FLAGS];

// --- Progress generators (same input families as Property 1) ---

// Any value for a flag, with `true` weighted in so later notes unlock too.
const flagValueArb = fc.oneof(
  { weight: 3, arbitrary: fc.constant(true) },
  { weight: 1, arbitrary: fc.constantFrom(false, "true", 1, 0, null, undefined) },
  { weight: 2, arbitrary: fc.anything() },
);

// Extra fields that the rule must ignore.
const extrasArb = fc.dictionary(fc.string(), fc.anything(), { maxKeys: 4 });

// Records with arbitrary tutorialComplete and chapter flags, any of them missing.
const flagsRecordArb = fc.record(
  Object.fromEntries(ALL_KEYS.map((key) => [key, flagValueArb])),
  { requiredKeys: [] },
);
const recordArb = fc
  .tuple(extrasArb, flagsRecordArb)
  .map(([extras, flags]) => ({ ...extras, ...flags }));

// Records that reach every unlock count 0 to 7: tutorial done, the first k
// flags true, flag k not true, later flags arbitrary.
const chainArb = fc
  .tuple(
    fc.integer({ min: 0, max: 6 }),
    fc.constantFrom(false, "true", 1, null, undefined),
    fc.array(flagValueArb, { minLength: 6, maxLength: 6 }),
    extrasArb,
  )
  .map(([k, breakValue, rest, extras]) => {
    const value = { ...extras, [TUTORIAL]: true };
    CHAPTER_FLAGS.forEach((key, i) => {
      if (i < k) value[key] = true;
      else if (i === k) value[key] = breakValue;
      else value[key] = rest[i];
    });
    return value;
  });

// Each getter slot is absent, a value, or throws.
const slotArb = fc.oneof(
  fc.record({ kind: fc.constant("throw") }),
  fc.record({ kind: fc.constant("value"), value: flagValueArb }),
  fc.record({ kind: fc.constant("absent") }),
);
const gettersArb = fc
  .array(slotArb, { minLength: ALL_KEYS.length, maxLength: ALL_KEYS.length })
  .filter((slots) => slots.some((s) => s.kind === "throw"))
  .map((slots) => ({ kind: "getters", slots }));

// An object whose getters return values or throw, built inside the property.
function makeGetterObject(slots) {
  const obj = {};
  slots.forEach((slot, i) => {
    if (slot.kind === "absent") return;
    Object.defineProperty(obj, ALL_KEYS[i], {
      enumerable: true,
      get() {
        if (slot.kind === "throw") throw new Error(`boom ${ALL_KEYS[i]}`);
        return slot.value;
      },
    });
  });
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

// A Proxy over a record whose get trap throws for one chosen key.
function makeThrowOnKeyProxy(target, throwKey) {
  return new Proxy(target, {
    get(t, key, receiver) {
      if (key === throwKey) throw new Error(`trap ${String(key)}`);
      return Reflect.get(t, key, receiver);
    },
  });
}

// fast-check inspects generated values, which would trip throwing reads.
// So the generator yields descriptors, and hostile objects are built in the property.
const progressArb = fc.oneof(
  fc.anything().map((value) => ({ kind: "plain", value })),
  recordArb.map((value) => ({ kind: "plain", value })),
  chainArb.map((value) => ({ kind: "plain", value })),
  gettersArb,
  fc.constant({ kind: "throwAll" }),
  fc
    .tuple(chainArb, fc.constantFrom(...ALL_KEYS))
    .map(([target, throwKey]) => ({ kind: "throwOnKey", target, throwKey })),
);

function buildProgress(desc) {
  if (desc.kind === "getters") return makeGetterObject(desc.slots);
  if (desc.kind === "throwAll") return makeThrowAllProxy();
  if (desc.kind === "throwOnKey") return makeThrowOnKeyProxy(desc.target, desc.throwKey);
  return desc.value;
}

// True when the statuses are a run of "unlocked" followed by a run of "locked".
function isUnlockedPrefix(statuses) {
  const firstLocked = statuses.indexOf("locked");
  const cut = firstLocked === -1 ? statuses.length : firstLocked;
  return (
    statuses.slice(0, cut).every((s) => s === "unlocked") &&
    statuses.slice(cut).every((s) => s === "locked")
  );
}

test("Property 2: prefix check helper accepts and rejects the right shapes", () => {
  assert.equal(isUnlockedPrefix(["unlocked", "unlocked", "locked"]), true);
  assert.equal(isUnlockedPrefix(["locked", "locked"]), true);
  assert.equal(isUnlockedPrefix(["unlocked", "unlocked"]), true);
  assert.equal(isUnlockedPrefix(["locked", "unlocked"]), false);
  assert.equal(isUnlockedPrefix(["unlocked", "locked", "unlocked"]), false);
});

test("Property 2: unlocked notes form a prefix of the catalog order", () => {
  const countsSeen = new Set();
  const kindsSeen = new Set();
  fc.assert(
    fc.property(progressArb, (desc) => {
      const progress = buildProgress(desc);
      kindsSeen.add(desc.kind);

      let entries;
      assert.doesNotThrow(() => {
        entries = listNotes(progress);
      }, "listNotes threw");
      assert.equal(entries.length, PYTHON_NOTES.length);

      const statuses = entries.map((entry) => entry.status);
      for (const status of statuses) assert.ok(status === "unlocked" || status === "locked", `bad status ${status}`);
      assert.ok(isUnlockedPrefix(statuses), `statuses not a prefix: ${statuses.join(", ")}`);

      countsSeen.add(statuses.filter((s) => s === "unlocked").length);
    }),
    { numRuns: 300 },
  );
  // The generator must reach every unlock count and every descriptor kind.
  assert.deepEqual([...countsSeen].sort((a, b) => a - b), [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual([...kindsSeen].sort(), ["getters", "plain", "throwAll", "throwOnKey"]);
});
