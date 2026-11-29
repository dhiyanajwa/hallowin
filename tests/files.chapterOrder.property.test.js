import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { FILES, getFileStatus, listFiles } from "../src/game/files.js";

// Feature: hallowin-chapters-2-3, Property 1: A later chapter file is never opened or offered before the earlier chapter
// **Validates: Requirements 1.3, 1.8, 1.9**

const FLAGS = ["chapter1Complete", "chapter2Complete", "chapter3Complete"];

// R1.3 table, indexed by the model level (0 to 3).
const STATUS_TABLE = {
  "note.txt": ["unlocked", "unlocked", "unlocked", "unlocked"],
  "mira_diary.txt": ["locked", "unlocked", "unlocked", "unlocked"],
  "messages.db": ["unavailable", "locked", "unlocked", "unlocked"],
  "contacts.zip": ["unavailable", "unavailable", "locked", "unlocked"],
};

// Reads one flag as "exactly true"; a throwing read counts as false.
function readTrue(progress, key) {
  try {
    return progress[key] === true;
  } catch {
    return false;
  }
}

// Model chain written from R1.8 and R1.9. A non-object is "nothing complete".
// Short-circuit: once a flag is false (or threw), every later flag is false.
function modelLevel(progress) {
  if (progress === null || typeof progress !== "object") return 0;
  const c1 = readTrue(progress, "chapter1Complete");
  const c2 = c1 && readTrue(progress, "chapter2Complete");
  const c3 = c2 && readTrue(progress, "chapter3Complete");
  return Number(c1) + Number(c2) + Number(c3);
}

// Any value for a flag, with `true` weighted in so higher levels are reached.
const flagValueArb = fc.oneof(
  { weight: 3, arbitrary: fc.constant(true) },
  { weight: 1, arbitrary: fc.constantFrom(false, "true", 1, 0, null, undefined) },
  { weight: 2, arbitrary: fc.anything() },
);

// Records of arbitrary values for the three flags, any of them missing.
const recordArb = fc.record(
  { chapter1Complete: flagValueArb, chapter2Complete: flagValueArb, chapter3Complete: flagValueArb },
  { requiredKeys: [] },
);

// Objects whose flags are getters: each flag is absent, a value, or throws.
const flagSlotArb = fc.oneof(
  fc.record({ kind: fc.constant("throw") }),
  fc.record({ kind: fc.constant("value"), value: flagValueArb }),
  fc.record({ kind: fc.constant("absent") }),
);
function makeGetterObject(slots) {
  const obj = {};
  slots.forEach((slot, i) => {
    if (slot.kind === "absent") return;
    Object.defineProperty(obj, FLAGS[i], {
      enumerable: true,
      get() {
        if (slot.kind === "throw") throw new Error(`boom ${FLAGS[i]}`);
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
// fast-check inspects generated values (clone symbol, printing), which would
// trip the throwing reads. So the generator yields descriptors, and the
// throwing objects are built inside the property.
const progressArb = fc.oneof(
  fc.anything().map((value) => ({ kind: "plain", value })),
  recordArb.map((value) => ({ kind: "plain", value })),
  fc
    .tuple(flagSlotArb, flagSlotArb, flagSlotArb)
    .filter((slots) => slots.some((s) => s.kind === "throw"))
    .map((slots) => ({ kind: "getters", slots })),
  fc.constant({ kind: "throwAll" }),
);

function buildProgress(desc) {
  if (desc.kind === "getters") return makeGetterObject(desc.slots);
  if (desc.kind === "throwAll") return makeThrowAllProxy();
  return desc.value;
}

test("Property 1: file status follows the chapter chain and never throws", () => {
  const levelsSeen = new Set();
  fc.assert(
    fc.property(progressArb, (desc) => {
      const progress = buildProgress(desc);
      const level = modelLevel(progress);
      levelsSeen.add(level);

      for (const file of FILES) {
        let status;
        assert.doesNotThrow(() => {
          status = getFileStatus(file.id, progress);
        });
        assert.equal(status, STATUS_TABLE[file.id][level], `${file.id} at level ${level}`);
      }

      let listed;
      assert.doesNotThrow(() => {
        listed = listFiles(progress);
      });
      assert.deepEqual(
        listed.map((f) => f.id),
        FILES.map((f) => f.id),
      );
      for (const entry of listed) {
        assert.equal(entry.status, STATUS_TABLE[entry.id][level], `listFiles ${entry.id} at level ${level}`);
      }

      // Chain consequences named in the design.
      const byId = Object.fromEntries(listed.map((f) => [f.id, f.status]));
      const c1 = level >= 1;
      const c2 = level >= 2;
      const c3 = level >= 3;
      if (byId["messages.db"] !== "unavailable") assert.ok(c1);
      if (byId["messages.db"] === "unlocked") assert.ok(c2);
      if (byId["contacts.zip"] !== "unavailable") assert.ok(c2);
      if (byId["contacts.zip"] === "unlocked") assert.ok(c3);
      assert.equal(byId["note.txt"], "unlocked");
    }),
    { numRuns: 300 },
  );
  // The generator must reach every model level.
  assert.deepEqual([...levelsSeen].sort(), [0, 1, 2, 3]);
});

test("Property 1: a throw-all Proxy and throwing getters count as not complete", () => {
  const proxy = makeThrowAllProxy();
  assert.equal(modelLevel(proxy), 0);
  for (const file of FILES) {
    assert.equal(getFileStatus(file.id, proxy), STATUS_TABLE[file.id][0]);
  }

  // A later flag set without the earlier one never unlocks or offers the later file.
  const skipped = { chapter2Complete: true, chapter3Complete: true };
  Object.defineProperty(skipped, "chapter1Complete", {
    get() {
      throw new Error("boom");
    },
  });
  assert.equal(getFileStatus("messages.db", skipped), "unavailable");
  assert.equal(getFileStatus("contacts.zip", skipped), "unavailable");
});
