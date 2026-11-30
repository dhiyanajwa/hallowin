import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { getNote, noteStatus } from "../src/game/pythonNotesCatalog.js";
import { RELEVANCE, NOTE_QUEST_IDS, getQuest } from "../src/game/quests.js";

// Feature: hallowin-python-notes, Property 3: Note_Relevance equals the Note_Unlock_Rule
// **Validates: Requirements 9.2, 12.3d**

const TUTORIAL = "tutorialComplete";
const CHAPTER_FLAGS = [
  "chapter1Complete", "chapter2Complete", "chapter3Complete",
  "chapter4Complete", "chapter5Complete", "chapter6Complete",
];
const RULE_KEYS = [TUTORIAL, ...CHAPTER_FLAGS];

// The Note_Quests under test, looked up once by id.
const NOTE_QUESTS = NOTE_QUEST_IDS.map((id) => getQuest(id));

// Any value for a rule field, with `true` weighted in.
const flagValueArb = fc.oneof(
  { weight: 3, arbitrary: fc.constant(true) },
  { weight: 1, arbitrary: fc.constantFrom(false, "true", 1, 0, null, undefined, "yes") },
  { weight: 2, arbitrary: fc.anything() },
);
// A value that is never exactly true, used to stop a chain.
const notTrueArb = fc.anything().filter((v) => v !== true);

// Other progress fields both sides must ignore, with any values.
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
// Extra fields may also throw; neither side may read them.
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

// fast-check inspects generated values, which would trip throwing reads, so the
// generator yields descriptors and the throwing objects are built in the property.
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

test("Property 3: every Note_Quest names a Note_Relevance and a Note", () => {
  assert.equal(NOTE_QUESTS.length, 7);
  for (const quest of NOTE_QUESTS) {
    assert.ok(quest, "Note_Quest id missing from the Quest_Catalog");
    assert.equal(quest.action.type, "openFile", quest.id);
    assert.equal(typeof RELEVANCE[quest.relevance], "function", quest.id);
    assert.ok(getNote(quest.action.fileId), `${quest.id} names no Note`);
  }
});

test("Property 3: each Note_Relevance equals noteStatus of its Note and never throws", () => {
  const seen = new Set();
  fc.assert(
    fc.property(progressArb, (desc) => {
      const progress = buildProgress(desc);
      for (const quest of NOTE_QUESTS) {
        const note = getNote(quest.action.fileId);
        let relevant;
        let status;
        assert.doesNotThrow(() => {
          relevant = RELEVANCE[quest.relevance](progress);
        }, quest.id);
        assert.doesNotThrow(() => {
          status = noteStatus(note, progress);
        }, quest.id);
        assert.equal(typeof relevant, "boolean", `${quest.id} returned ${typeof relevant}`);
        assert.equal(relevant, status === "unlocked", `${quest.id} disagrees with ${note.fileName}`);
        seen.add(`${quest.id}:${relevant}`);
      }
    }),
    { numRuns: 500 },
  );
  // The generator must reach both outcomes for every Note_Quest.
  for (const quest of NOTE_QUESTS) {
    assert.ok(seen.has(`${quest.id}:true`), `${quest.id} never relevant`);
    assert.ok(seen.has(`${quest.id}:false`), `${quest.id} never irrelevant`);
  }
});
