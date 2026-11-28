import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import {
  validateQuestDefinition,
  QUEST_CATALOG,
  QUEST_KINDS,
  RELEVANCE,
} from "../src/game/quests.js";

// Feature: hallowin-phase3-quest-notifications, Property 10: For any value (fc.anything(), plus valid definitions with one field removed, retyped or given HTML or a link), validateQuestDefinition returns an array without throwing. The array is empty for every generated valid definition and non-empty for every mutated one.
// **Validates: Requirements 1.2, 1.3, 1.6, 12.2**

const BANNED = ["<", ">", "http://", "https://", "www."];

// Runs the validator and checks it returned an array of strings.
function validate(value) {
  const out = validateQuestDefinition(value);
  assert.ok(Array.isArray(out), "result must be an array");
  for (const p of out) assert.equal(typeof p, "string");
  return out;
}

// Non-empty plain text: no HTML brackets and no links.
const plainText = fc
  .string({ minLength: 1, maxLength: 40 })
  .filter((s) => !BANNED.some((b) => s.toLowerCase().includes(b)));

const anyString = fc.string({ maxLength: 20 });

const triggerArb = fc.oneof(
  fc.constant({ type: "desktopShown" }),
  anyString.map((appId) => ({ type: "appOpened", appId })),
  fc.constant({ type: "diaryOpenedAfterSolve" }),
  anyString.map((afterId) => ({ type: "afterNotification", afterId })),
  fc.constant({ type: "idle" })
);

const actionArb = fc.oneof(
  anyString.map((appId) => ({ type: "openApp", appId })),
  anyString.map((fileId) => ({ type: "openFile", fileId }))
);

// Any valid Quest_Definition. questId appears only on reminders.
const validDefArb = fc
  .record(
    {
      id: plainText,
      kind: fc.constantFrom(...QUEST_KINDS),
      title: plainText,
      text: plainText,
      trigger: triggerArb,
      action: actionArb,
      relevance: fc.constantFrom(...Object.keys(RELEVANCE)),
      questId: anyString,
    },
    { requiredKeys: ["id", "kind", "title", "text", "trigger"] }
  )
  .map((def) => {
    const out = { ...def };
    if (out.kind === "reminder") {
      if (out.questId === undefined) out.questId = "find-diary";
    } else {
      delete out.questId;
    }
    return out;
  });

// Valid definitions: generated ones plus copies of the real catalog entries.
const validOrCatalogArb = fc.oneof(
  validDefArb,
  fc.constantFrom(...QUEST_CATALOG).map((def) => ({ ...def }))
);

// Wrong-typed values that are never a plain object and never undefined.
const wrongType = fc.oneof(
  fc.integer(),
  fc.double(),
  fc.boolean(),
  fc.constant(null),
  fc.array(fc.integer(), { maxLength: 3 })
);

const nonKindString = fc.string({ maxLength: 10 }).filter((s) => !QUEST_KINDS.includes(s));
const unknownRelevance = fc
  .string({ maxLength: 10 })
  .filter((s) => !Object.prototype.hasOwnProperty.call(RELEVANCE, s));

// Puts one banned fragment (HTML or a link) somewhere inside a string.
const injectArb = fc.record({
  fragment: fc.constantFrom(
    "<b>",
    "<img src=x>",
    "</p>",
    ">",
    "http://example.test",
    "https://example.test",
    "HTTPS://EXAMPLE.TEST",
    "www.example.test"
  ),
  at: fc.nat(),
});

function inject(s, { fragment, at }) {
  const i = at % (s.length + 1);
  return s.slice(0, i) + fragment + s.slice(i);
}

// One mutation of a valid definition that must make it invalid.
const mutationArb = fc.oneof(
  // Removed required field.
  fc.record({
    op: fc.constant("remove"),
    key: fc.constantFrom("id", "kind", "title", "text", "trigger"),
  }),
  // Required string field retyped or empty.
  fc.record({
    op: fc.constant("retype"),
    key: fc.constantFrom("id", "title", "text"),
    value: fc.oneof(wrongType, fc.constant("")),
  }),
  fc.record({ op: fc.constant("retype"), key: fc.constant("kind"), value: fc.oneof(wrongType, nonKindString) }),
  fc.record({ op: fc.constant("retype"), key: fc.constant("trigger"), value: wrongType }),
  fc.record({ op: fc.constant("retype"), key: fc.constant("action"), value: wrongType }),
  fc.record({ op: fc.constant("retype"), key: fc.constant("relevance"), value: fc.oneof(wrongType, unknownRelevance) }),
  // Bad trigger or action shape.
  fc.record({ op: fc.constant("badTriggerType"), value: fc.oneof(wrongType, fc.constant("scare")) }),
  fc.record({ op: fc.constant("badActionType"), value: fc.oneof(wrongType, fc.constant("openUrl")) }),
  // questId on the wrong kind, or missing/retyped on a reminder.
  fc.record({ op: fc.constant("questIdOnNonReminder"), value: anyString }),
  fc.record({ op: fc.constant("reminderQuestId"), value: fc.oneof(wrongType, fc.constant(undefined)) }),
  // HTML or a link in title or text.
  fc.record({ op: fc.constant("inject"), key: fc.constantFrom("title", "text"), inj: injectArb })
);

// Applies a mutation to a copy of def.
function mutate(def, m) {
  const out = { ...def };
  switch (m.op) {
    case "remove":
      delete out[m.key];
      break;
    case "retype":
      out[m.key] = m.value;
      break;
    case "badTriggerType":
      out.trigger = { ...out.trigger, type: m.value };
      break;
    case "badActionType":
      out.action = { type: m.value, appId: "explorer", fileId: "mira_diary.txt" };
      break;
    case "questIdOnNonReminder":
      out.kind = "quest";
      out.questId = m.value;
      break;
    case "reminderQuestId":
      out.kind = "reminder";
      if (m.value === undefined) delete out.questId;
      else out.questId = m.value;
      break;
    case "inject":
      out[m.key] = inject(out[m.key], m.inj);
      break;
  }
  return out;
}

// Fields that can be replaced by a throwing getter.
const GETTER_FIELDS = ["id", "kind", "title", "text", "trigger", "action", "relevance", "questId"];

// A copy of def where one field (or trigger.type) is a getter that throws.
function withThrowingGetter(def, key) {
  const out = { ...def };
  const boom = () => {
    throw new Error("boom");
  };
  if (key === "trigger.type") {
    const trigger = {};
    Object.defineProperty(trigger, "type", { get: boom, enumerable: true });
    out.trigger = trigger;
  } else {
    delete out[key];
    Object.defineProperty(out, key, { get: boom, enumerable: true, configurable: true });
  }
  return out;
}

test("Property 10: never throws and always returns an array for any value", () => {
  fc.assert(
    fc.property(fc.anything({ withObjectString: true, withNullPrototype: true }), (value) => {
      validate(value);
    }),
    { numRuns: 300 }
  );
});

test("Property 10: every generated valid definition has no problems", () => {
  fc.assert(
    fc.property(validOrCatalogArb, (def) => {
      assert.deepEqual(validate(def), []);
    }),
    { numRuns: 300 }
  );
});

test("Property 10: one removed, retyped, or HTML/link field yields at least one problem", () => {
  fc.assert(
    fc.property(validOrCatalogArb, mutationArb, (def, m) => {
      const problems = validate(mutate(def, m));
      assert.ok(problems.length > 0, `expected a problem for ${JSON.stringify(m)}`);
    }),
    { numRuns: 500 }
  );
});

test("Property 10: a throwing getter yields a problem without throwing", () => {
  fc.assert(
    fc.property(validOrCatalogArb, fc.constantFrom(...GETTER_FIELDS, "trigger.type"), (def, key) => {
      const problems = validate(withThrowingGetter(def, key));
      assert.ok(problems.length > 0, `expected a problem for a throwing ${key}`);
    }),
    { numRuns: 200 }
  );
});

test("Property 10: hostile proxies never make the validator throw", () => {
  const throwAll = new Proxy(
    {},
    {
      get() { throw new Error("boom"); },
      getPrototypeOf() { throw new Error("boom"); },
      has() { throw new Error("boom"); },
      ownKeys() { throw new Error("boom"); },
      getOwnPropertyDescriptor() { throw new Error("boom"); },
    }
  );
  assert.ok(validate(throwAll).length > 0);
  const { proxy, revoke } = Proxy.revocable({}, {});
  revoke();
  assert.ok(validate(proxy).length > 0);
});
