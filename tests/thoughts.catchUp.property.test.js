import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { catchUpIds } from "../src/game/thoughts.js";
import { normalizeShownThoughtIds } from "../src/game/progress.js";

// Feature: hallowin-inner-thoughts, Property 8: Catch-up ids follow the table, and id cleaning is total
// **Validates: Requirements 7.3, 8.1, 8.2, 8.3, 8.4, 8.9**

const RUNS = { numRuns: 200 };

// Independent copy of the R8.1 table, in Thought_Catalog order.
// `level` is the Chapter_Level that catches the Thought up.
const TABLE = [
  { id: "t-desktop", level: 1, orTutorial: true },
  { id: "t-diary", level: 1 },
  { id: "t-teamlink", level: 1 },
  { id: "t-messages", level: 2 },
  { id: "t-underneath", level: 2 },
  { id: "t-contacts", level: 3 },
  { id: "t-checkaddress", level: 3 },
  { id: "t-private", level: 4 },
  { id: "t-lookdeeper", level: 4 },
  { id: "t-doorlog", level: 5 },
  { id: "t-trace", level: 6 },
  { id: "t-choice", level: 6 },
];
const TABLE_IDS = TABLE.map((row) => row.id);

const CHAPTER_KEYS = [1, 2, 3, 4, 5, 6].map((n) => `chapter${n}Complete`);
const HINT_KEYS = ["hintLevel", ...[1, 2, 3, 4, 5, 6].map((n) => `chapter${n}HintLevel`)];
const IGNORED_KEYS = ["endingChosen", "shownQuestIds", "shownThoughtIds", ...HINT_KEYS, "bootSeen", "stickyDismissed", "calmMode"];

// Oracle: ids of every table row that holds for this level and tutorial flag.
function tableIds(level, tutorial) {
  return TABLE.filter((row) => level >= row.level || (row.orTutorial === true && tutorial)).map((row) => row.id);
}

// Oracle reading a plain value (no getters): chain of exactly-true flags.
function oracleFromValue(value) {
  if (value === null || typeof value !== "object") return [];
  let level = 0;
  while (level < 6 && value[CHAPTER_KEYS[level]] === true) level += 1;
  return tableIds(level, value.tutorialComplete === true);
}

// A getter that always throws.
function thrower() {
  throw new Error("boom");
}

// Proxy whose every trap throws.
function throwAllProxy(target) {
  const trap = () => {
    throw new Error("trap");
  };
  const handler = {};
  for (const name of [
    "get", "set", "has", "ownKeys", "getOwnPropertyDescriptor", "defineProperty",
    "deleteProperty", "getPrototypeOf", "setPrototypeOf", "isExtensible",
    "preventExtensions", "apply", "construct",
  ]) handler[name] = trap;
  return new Proxy(target, handler);
}

// Plan for one field: absent, exactly true, any other value, an inherited true,
// or a throwing getter (own or inherited).
const fieldPlan = fc.oneof(
  { arbitrary: fc.constant({ kind: "absent" }), weight: 2 },
  { arbitrary: fc.constant({ kind: "true" }), weight: 5 },
  { arbitrary: fc.anything().map((value) => ({ kind: "value", value })), weight: 2 },
  { arbitrary: fc.constantFrom(false, "true", 1, null, undefined, [true], { valueOf: () => true }).map((value) => ({ kind: "value", value })), weight: 2 },
  { arbitrary: fc.constant({ kind: "inheritedTrue" }), weight: 1 },
  { arbitrary: fc.constant({ kind: "throw" }), weight: 1 },
  { arbitrary: fc.constant({ kind: "inheritedThrow" }), weight: 1 },
);

// Plans for tutorialComplete and the six chapter flags.
const recordPlan = fc.record({
  tutorial: fieldPlan,
  chapters: fc.array(fieldPlan, { minLength: 6, maxLength: 6 }),
});

// Out-of-order plans: flags true from chapter 1 to `gap - 1`, flag `gap` not
// true, and at least one later flag true.
const outOfOrderPlan = fc
  .record({
    gap: fc.integer({ min: 1, max: 5 }),
    broken: fc.constantFrom({ kind: "absent" }, { kind: "value", value: false }, { kind: "value", value: "true" }, { kind: "value", value: 1 }, { kind: "throw" }),
    later: fc.array(fc.boolean(), { minLength: 5, maxLength: 5 }),
    tutorial: fieldPlan,
  })
  .map(({ gap, broken, later, tutorial }) => {
    const chapters = [];
    for (let i = 1; i <= 6; i += 1) {
      if (i < gap) chapters.push({ kind: "true" });
      else if (i === gap) chapters.push(broken);
      else chapters.push(later[i - 1] ? { kind: "true" } : { kind: "absent" });
    }
    chapters[5] = { kind: "true" }; // chapter 6 set although an earlier one is not
    return { tutorial, chapters };
  });

// Applies one field plan to `own` (or its prototype `proto`).
// defineProperty is used throughout, so a later plan for the same key
// replaces an earlier getter instead of failing on a setter-less accessor.
function applyField(own, proto, key, plan) {
  const data = (value) => ({ value, enumerable: true, configurable: true, writable: true });
  const getter = { get: thrower, enumerable: true, configurable: true };
  if (plan.kind === "absent") return;
  if (plan.kind === "true") Object.defineProperty(own, key, data(true));
  else if (plan.kind === "value") Object.defineProperty(own, key, data(plan.value));
  else if (plan.kind === "throw") Object.defineProperty(own, key, getter);
  else {
    // Inherited plans: the own slot is cleared so the prototype value shows.
    delete own[key];
    Object.defineProperty(proto, key, plan.kind === "inheritedTrue" ? data(true) : getter);
  }
}

// Builds a fresh progress-like object from a plan, plus optional extra own fields.
function buildRecord(plan, extra) {
  const proto = {};
  const own = Object.create(proto);
  applyField(own, proto, "tutorialComplete", plan.tutorial);
  plan.chapters.forEach((p, i) => applyField(own, proto, CHAPTER_KEYS[i], p));
  if (extra) {
    for (const [key, p] of extra) applyField(own, proto, key, p);
  }
  return own;
}

// True when a planned read returns exactly true (a throw is not true).
const readsTrue = (plan) => plan.kind === "true" || plan.kind === "inheritedTrue" || (plan.kind === "value" && plan.value === true);

// Oracle from the plan itself: the chain stops at the first non-true or throwing flag.
function oracleFromPlan(plan) {
  let level = 0;
  while (level < 6 && readsTrue(plan.chapters[level])) level += 1;
  return tableIds(level, readsTrue(plan.tutorial));
}

// Calls catchUpIds and checks it returns an array without throwing.
function callCatchUp(value) {
  let result;
  assert.doesNotThrow(() => {
    result = catchUpIds(value);
  });
  assert.ok(Array.isArray(result), "catchUpIds must return an array");
  return result;
}

test("Property 8: catchUpIds of any value matches the table oracle", () => {
  fc.assert(
    fc.property(fc.anything(), (value) => {
      assert.deepEqual(callCatchUp(value), oracleFromValue(value));
    }),
    RUNS,
  );
});

test("Property 8: catchUpIds of planned records (getters, inherited, out of order) matches the table oracle", () => {
  fc.assert(
    fc.property(fc.oneof(recordPlan, outOfOrderPlan), (plan) => {
      assert.deepEqual(callCatchUp(buildRecord(plan)), oracleFromPlan(plan));
    }),
    RUNS,
  );
});

test("Property 8: out-of-order flags catch up nothing past the gap", () => {
  fc.assert(
    fc.property(outOfOrderPlan, (plan) => {
      const gap = plan.chapters.findIndex((p) => !readsTrue(p)) + 1;
      const result = callCatchUp(buildRecord(plan));
      for (const row of TABLE) {
        if (row.level >= gap && !(row.orTutorial && readsTrue(plan.tutorial))) {
          assert.ok(!result.includes(row.id), `${row.id} must not catch up with a gap at chapter ${gap}`);
        }
      }
    }),
    RUNS,
  );
});

test("Property 8: catchUpIds of a throw-all Proxy is []", () => {
  const target = fc.oneof(
    fc.constant(null).map(() => ({})),
    fc.constant(null).map(() => []),
    fc.constant(null).map(() => ({ tutorialComplete: true, chapter1Complete: true, chapter2Complete: true })),
    fc.constant(null).map(() => function target() {}),
  );
  fc.assert(
    fc.property(target, (t) => {
      assert.deepEqual(callCatchUp(throwAllProxy(t)), []);
    }),
    RUNS,
  );
});

test("Property 8: ignored fields never change catchUpIds", () => {
  const ignoredExtras = fc.array(fc.tuple(fc.constantFrom(...IGNORED_KEYS), fieldPlan), { maxLength: 12 });
  fc.assert(
    fc.property(fc.oneof(recordPlan, outOfOrderPlan), ignoredExtras, ignoredExtras, (plan, extraA, extraB) => {
      const base = callCatchUp(buildRecord(plan));
      // Last plan per key wins; duplicate keys just redefine the field.
      assert.deepEqual(callCatchUp(buildRecord(plan, extraA)), base);
      assert.deepEqual(callCatchUp(buildRecord(plan, extraB)), base);
    }),
    RUNS,
  );
});

// Oracle for id cleaning on a plain array: catalog strings, first occurrence, in order.
function oracleClean(list) {
  const out = [];
  for (let i = 0; i < list.length; i += 1) {
    const id = list[i];
    if (typeof id === "string" && TABLE_IDS.includes(id) && !out.includes(id)) out.push(id);
  }
  return out;
}

// Calls normalizeShownThoughtIds and checks totality plus the id rules.
function callClean(value) {
  let result;
  assert.doesNotThrow(() => {
    result = normalizeShownThoughtIds(value);
  });
  assert.ok(Array.isArray(result), "normalizeShownThoughtIds must return an array");
  for (const id of result) assert.ok(TABLE_IDS.includes(id), `${String(id)} is not a catalog id`);
  assert.equal(new Set(result).size, result.length, "ids must be unique");
  return result;
}

// Slot values: catalog ids, near misses, inherited names, and other values.
const slotValue = fc.oneof(
  { arbitrary: fc.constantFrom(...TABLE_IDS), weight: 5 },
  { arbitrary: fc.constantFrom("t-desktop ", "T-DESKTOP", "t-", "", "constructor", "__proto__", "toString", "q-desktop"), weight: 2 },
  { arbitrary: fc.string(), weight: 1 },
  { arbitrary: fc.anything(), weight: 1 },
);

test("Property 8: normalizeShownThoughtIds keeps catalog ids once, in first-occurrence order", () => {
  const sparse = fc.record({
    slots: fc.array(slotValue, { maxLength: 30 }),
    holes: fc.array(fc.nat(29), { maxLength: 5 }),
  }).map(({ slots, holes }) => {
    const list = slots.slice();
    for (const h of holes) if (h < list.length) delete list[h];
    return list;
  });
  fc.assert(
    fc.property(sparse, (list) => {
      assert.deepEqual(callClean(list), oracleClean(list));
    }),
    RUNS,
  );
});

test("Property 8: normalizeShownThoughtIds returns [] for every non-array", () => {
  const nonArray = fc.oneof(
    fc.anything().filter((v) => !Array.isArray(v)),
    fc.constantFrom(...TABLE_IDS),
    fc.array(fc.constantFrom(...TABLE_IDS)).map((ids) => ({ ...ids, length: ids.length })),
    fc.array(fc.constantFrom(...TABLE_IDS)).map((ids) => new Set(ids)),
    fc.constant("THROW_ALL_PROXY"),
  );
  fc.assert(
    fc.property(nonArray, (planned) => {
      // The Proxy is built here, because fast-check inspects generated values.
      const value = planned === "THROW_ALL_PROXY" ? throwAllProxy({}) : planned;
      assert.deepEqual(callClean(value), []);
    }),
    RUNS,
  );
});

test("Property 8: normalizeShownThoughtIds is total for arrays with throwing reads", () => {
  const plan = fc.record({
    ids: fc.array(fc.constantFrom(...TABLE_IDS), { maxLength: 12 }),
    throwAt: fc.nat(12),
    mode: fc.constantFrom("getter", "proxy", "length"),
  });
  fc.assert(
    fc.property(plan, ({ ids, throwAt, mode }) => {
      const list = ids.slice();
      if (mode === "getter") Object.defineProperty(list, Math.min(throwAt, list.length), { get: thrower, configurable: true });
      const value = mode === "proxy" ? throwAllProxy(list) : mode === "length"
        ? new Proxy(list, { get: (t, k) => (k === "length" ? thrower() : t[k]) })
        : list;
      callClean(value);
    }),
    RUNS,
  );
});
