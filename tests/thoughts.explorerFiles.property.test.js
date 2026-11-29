import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import {
  FILES,
  getFileStatus,
  listExplorerFiles,
  listFiles,
  listStoryFiles,
  routeOpen,
} from "../src/game/files.js";

// Feature: hallowin-inner-thoughts, Property 7: The Explorer_Files are the Story_Files plus an always-unlocked thoughts.txt
// **Validates: Requirements 6.2, 6.3**

const FLAGS = [
  "chapter1Complete", "chapter2Complete", "chapter3Complete",
  "chapter4Complete", "chapter5Complete", "chapter6Complete",
];
const EARLY_IDS = ["mira_diary.txt", "messages.db", "contacts.zip", "note.txt"];

// Flag values: mostly booleans, plus values that look truthy but are not true.
const flagValueArb = fc.oneof(
  { weight: 4, arbitrary: fc.boolean() },
  { weight: 1, arbitrary: fc.constantFrom("true", 1, null, undefined, {}, []) },
  { weight: 1, arbitrary: fc.anything() },
);

// Records of the six chapter flags plus tutorialComplete, any of them may be missing.
const flagRecordArb = fc.record(
  Object.fromEntries([...FLAGS, "tutorialComplete"].map((key) => [key, flagValueArb])),
  { requiredKeys: [] },
);

// Plans only: fast-check reads generated values, so throwing objects and the
// Proxy are built inside the property from these plans.
const planArb = fc.oneof(
  fc.record({ kind: fc.constant("any"), value: fc.anything() }),
  fc.record({ kind: fc.constant("flags"), values: flagRecordArb }),
  fc.record({ kind: fc.constant("level"), level: fc.integer({ min: 0, max: 6 }) }),
  fc.record({
    kind: fc.constant("getters"),
    values: flagRecordArb,
    throwOn: fc.subarray([...FLAGS, "tutorialComplete"], { minLength: 1 }),
  }),
  fc.constant({ kind: "proxy" }),
);

// A Proxy that throws on every operation.
function throwAllProxy() {
  const fail = () => {
    throw new Error("proxy trap");
  };
  return new Proxy({}, {
    get: fail, has: fail, ownKeys: fail, getOwnPropertyDescriptor: fail,
    getPrototypeOf: fail, set: fail, defineProperty: fail, deleteProperty: fail,
  });
}

// Builds the Progress value a plan describes.
function buildProgress(plan) {
  if (plan.kind === "any") return plan.value;
  if (plan.kind === "flags") return { ...plan.values };
  if (plan.kind === "level") {
    return Object.fromEntries(FLAGS.map((key, i) => [key, i < plan.level]));
  }
  if (plan.kind === "getters") {
    const obj = { ...plan.values };
    for (const key of plan.throwOn) {
      Object.defineProperty(obj, key, {
        enumerable: true,
        get() {
          throw new Error(`read ${key}`);
        },
      });
    }
    return obj;
  }
  return throwAllProxy();
}

test("Property 7: listExplorerFiles is listStoryFiles plus an always-unlocked thoughts.txt", () => {
  fc.assert(
    fc.property(planArb, (plan) => {
      const progress = buildProgress(plan);

      let explorer;
      assert.doesNotThrow(() => {
        explorer = listExplorerFiles(progress);
      });
      assert.ok(Array.isArray(explorer));
      assert.equal(explorer.length, 9);

      // Without thoughts.txt it is exactly the Story_Files list (ids, order, statuses).
      const withoutThoughts = explorer.filter((file) => file.id !== "thoughts.txt");
      assert.equal(withoutThoughts.length, 8);
      assert.deepEqual(withoutThoughts, listStoryFiles(progress));

      // thoughts.txt is fifth, right after note.txt, and always unlocked.
      assert.equal(explorer[3].id, "note.txt");
      const thoughts = explorer[4];
      assert.equal(thoughts.id, "thoughts.txt");
      assert.equal(thoughts.name, "thoughts.txt");
      assert.equal(thoughts.status, "unlocked");
      assert.equal(thoughts.kind, "text");
      assert.equal(thoughts.puzzleId, null);
      assert.equal(thoughts.chapter, null);

      // The existing catalog functions still do not know thoughts.txt.
      assert.equal(getFileStatus("thoughts.txt", progress), "unavailable");
      assert.deepEqual(routeOpen("thoughts.txt", progress), { kind: "unavailable", fileId: "thoughts.txt" });

      // listFiles still lists the four early files only.
      const early = listFiles(progress);
      assert.deepEqual(early.map((file) => file.id), EARLY_IDS);
      assert.deepEqual(early.map((file) => file.id), FILES.map((file) => file.id));
    }),
    { numRuns: 300 },
  );
});
