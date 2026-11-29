import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { THOUGHT_CATALOG, THOUGHT_IDS, THOUGHT_TRIGGERS, validateThought } from "../src/game/thoughts.js";

// Feature: hallowin-inner-thoughts, Property 9: Thought validation is total
// **Validates: Requirements 1.7, 1.8**

const RUNS = { numRuns: 200 };
const READ_FAILED = "thought could not be read";

// Calls validateThought and checks the result is an array of strings.
function validate(value) {
  const result = validateThought(value);
  assert.ok(Array.isArray(result), "result must be an array");
  for (const message of result) assert.equal(typeof message, "string");
  return result;
}

// Plain, unfrozen copy of a catalog Thought (the catalog is JSON-safe).
const copy = (thought) => JSON.parse(JSON.stringify(thought));

const catalogThought = fc.constantFrom(...THOUGHT_CATALOG);
const triggerThought = fc.constantFrom(...THOUGHT_CATALOG.filter((t) => t.trigger !== undefined));
const followerThought = fc.constantFrom(...THOUGHT_CATALOG.filter((t) => t.after !== undefined));
const validTrigger = fc.constantFrom(...THOUGHT_CATALOG.filter((t) => t.trigger).map((t) => t.trigger));

// Primitive values, including undefined and null.
const primitive = fc.oneof(
  fc.constant(undefined), fc.constant(null), fc.boolean(), fc.integer(),
  fc.double(), fc.string(), fc.bigInt(),
);
// Anything that is not a non-empty string.
const badString = fc.oneof(fc.constant(""), fc.anything().filter((v) => typeof v !== "string"));
// Anything that is not an integer from 0 to 6.
const badLevel = fc.oneof(
  fc.integer({ max: -1 }), fc.integer({ min: 7 }),
  fc.double().filter((v) => !Number.isInteger(v)),
  fc.anything().filter((v) => typeof v !== "number"),
);
// A trigger type that is not one of THOUGHT_TRIGGERS.
const unknownType = fc.oneof(
  fc.string().filter((s) => !THOUGHT_TRIGGERS.includes(s)),
  primitive.filter((v) => typeof v !== "string"),
  fc.constantFrom("DesktopShown", "fileOpened", "toString", "__proto__"),
);
// A trigger value that is not a valid trigger object.
const badTrigger = fc.oneof(primitive, unknownType.map((type) => ({ type })));
// A thrown value: an Error or any other value.
const thrown = fc.oneof(fc.constant(new Error("boom")), fc.anything());

// Builds a copy of `thought` whose `key` is a throwing getter, from descriptors.
function withThrowingGetter(source, key, error) {
  const descriptors = Object.getOwnPropertyDescriptors(source);
  descriptors[key] = { get() { throw error; }, enumerable: true, configurable: true };
  return Object.defineProperties({}, descriptors);
}

test("Property 9: fc.anything() never throws and gives an array of strings", () => {
  fc.assert(
    fc.property(fc.anything({ withNullPrototype: true, withBoxedValues: true, withMap: true, withSet: true }), (value) => {
      validate(value);
    }),
    RUNS,
  );
});

test("Property 9: records with arbitrary Thought fields never throw", () => {
  const anyThought = fc.record(
    {
      id: fc.oneof(fc.anything(), fc.constantFrom(...THOUGHT_IDS)),
      trigger: fc.oneof(fc.anything(), validTrigger, badTrigger),
      after: fc.oneof(fc.anything(), fc.constantFrom(...THOUGHT_IDS)),
      level: fc.oneof(fc.anything(), fc.integer({ min: -2, max: 8 })),
      text: fc.anything(),
    },
    { requiredKeys: [] },
  );
  fc.assert(fc.property(anyThought, (value) => { validate(value); }), RUNS);
});

test("Property 9: every catalog Thought and every plain copy is valid", () => {
  for (const thought of THOUGHT_CATALOG) {
    assert.deepEqual(validate(thought), [], thought.id);
    assert.deepEqual(validate(copy(thought)), [], thought.id);
  }
  fc.assert(fc.property(catalogThought, (thought) => {
    assert.deepEqual(validate(thought), []);
  }), RUNS);
});

test("Property 9: a catalog Thought with one field removed is broken", () => {
  const removal = catalogThought.chain((t) => fc.tuple(fc.constant(t), fc.constantFrom(...Object.keys(t))));
  fc.assert(
    fc.property(removal, ([thought, key]) => {
      const broken = copy(thought);
      delete broken[key];
      assert.ok(validate(broken).length > 0, `${thought.id} without ${key}`);
    }),
    RUNS,
  );
});

test("Property 9: a catalog Thought with one field retyped is broken", () => {
  const badValueFor = { id: badString, text: badString, after: badString, level: badLevel, trigger: badTrigger };
  const retype = catalogThought.chain((t) =>
    fc.constantFrom(...Object.keys(t)).chain((key) =>
      fc.tuple(fc.constant(t), fc.constant(key), badValueFor[key])));
  fc.assert(
    fc.property(retype, ([thought, key, value]) => {
      const broken = { ...copy(thought), [key]: value };
      assert.ok(validate(broken).length > 0, `${thought.id} with bad ${key}`);
    }),
    RUNS,
  );
});

test("Property 9: both trigger and after, or neither, is broken", () => {
  const both = fc.oneof(
    fc.tuple(triggerThought, fc.constantFrom(...THOUGHT_IDS)).map(([t, after]) => ({ ...copy(t), after })),
    fc.tuple(followerThought, validTrigger).map(([t, trigger]) => ({ ...copy(t), trigger: copy(trigger) })),
  );
  const neither = catalogThought.map((t) => {
    const broken = copy(t);
    delete broken.trigger;
    delete broken.after;
    return broken;
  });
  fc.assert(fc.property(fc.oneof(both, neither), (broken) => {
    assert.ok(validate(broken).length > 0);
  }), RUNS);
});

test("Property 9: unknown trigger types and fileOpenedAfterSolve without fileId are broken", () => {
  // Turns any catalog Thought into a Trigger_Thought with the given trigger.
  const asTrigger = (t, trigger) => {
    const broken = copy(t);
    delete broken.after;
    broken.trigger = trigger;
    return broken;
  };
  const unknown = fc.tuple(catalogThought, unknownType, fc.option(fc.string(), { nil: undefined }))
    .map(([t, type, fileId]) => asTrigger(t, fileId === undefined ? { type } : { type, fileId }));
  const noFileId = fc.tuple(catalogThought, fc.option(badString, { nil: undefined }))
    .map(([t, fileId]) => asTrigger(t, fileId === undefined
      ? { type: "fileOpenedAfterSolve" }
      : { type: "fileOpenedAfterSolve", fileId }));
  fc.assert(fc.property(fc.oneof(unknown, noFileId), (broken) => {
    assert.ok(validate(broken).length > 0);
  }), RUNS);
});

// Builds the throwing value from a plain plan. Done inside the property so
// fast-check never reads (or prints) an object whose getters throw.
function buildThrowing(plan) {
  const { kind, thought, key, error } = plan;
  if (kind === "proxy") return new Proxy({}, { get() { throw error; }, has() { throw error; } });
  const source = copy(thought);
  if (kind === "topLevel") return withThrowingGetter(source, key, error);
  source.trigger = withThrowingGetter(source.trigger, key, error);
  return source;
}

test("Property 9: throwing getters give the could-not-be-read message", () => {
  // A top-level getter on any field the validator reads.
  const topLevel = fc.record({
    kind: fc.constant("topLevel"), thought: catalogThought,
    key: fc.constantFrom("id", "trigger", "after", "level", "text"), error: thrown,
  });
  // A getter inside the trigger object of a Trigger_Thought.
  const nested = fc.record({
    kind: fc.constant("nested"), thought: triggerThought, key: fc.constantFrom("type", "fileId"), error: thrown,
  });
  // A Proxy that throws on every read.
  const proxy = fc.record({ kind: fc.constant("proxy"), error: thrown });
  fc.assert(fc.property(fc.oneof(topLevel, nested, proxy), (plan) => {
    assert.deepEqual(validate(buildThrowing(plan)), [READ_FAILED]);
  }), RUNS);
});
