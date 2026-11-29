import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { FILES, getFileStatus, routeOpen } from "../src/game/files.js";

// Feature: hallowin-chapters-2-3, Property 2: Routing is total and matches the file status
// **Validates: Requirements 1.4, 1.5, 1.6, 1.7, 1.9**

const KINDS = ["notes", "puzzle", "contacts", "unavailable"];
const FLAGS = ["chapter1Complete", "chapter2Complete", "chapter3Complete"];
const catalogById = new Map(FILES.map((f) => [f.id, f]));

// Flag values: mostly true or false, plus values that look truthy but are not true.
const flagValueArb = fc.oneof(
  { weight: 4, arbitrary: fc.boolean() },
  { weight: 1, arbitrary: fc.constantFrom("true", 1, null, undefined, {}, []) },
  { weight: 1, arbitrary: fc.anything() },
);

// Records of the three flags, any of them may be missing.
const flagRecordArb = fc.record(
  { chapter1Complete: flagValueArb, chapter2Complete: flagValueArb, chapter3Complete: flagValueArb },
  { requiredKeys: [] },
);

// Objects whose getters throw on a chosen subset of flags.
const throwingGetterArb = fc
  .record({ values: flagRecordArb, throwOn: fc.subarray(FLAGS, { minLength: 1 }) })
  .map(({ values, throwOn }) => {
    const obj = { ...values };
    for (const key of throwOn) {
      Object.defineProperty(obj, key, {
        enumerable: true,
        get() {
          throw new Error(`read ${key}`);
        },
      });
    }
    return obj;
  });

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

// fast-check reads symbols on generated values, so the Proxy is built inside
// the property from this sentinel.
const THROW_ALL = Object.freeze({ throwAllProxy: true });
const toProgress = (value) => (value === THROW_ALL ? throwAllProxy() : value);

// Property 1 generator, written locally.
const progressArb = fc.oneof(
  fc.anything(),
  flagRecordArb,
  throwingGetterArb,
  fc.constant(THROW_ALL),
);

// Ids: arbitrary strings, catalog ids, prototype names, and non-string values.
const idArb = fc.oneof(
  { weight: 2, arbitrary: fc.string() },
  { weight: 3, arbitrary: fc.constantFrom(...catalogById.keys()) },
  { weight: 1, arbitrary: fc.constantFrom("__proto__", "constructor", "toString") },
  { weight: 1, arbitrary: fc.anything().filter((v) => typeof v !== "string") },
);

// The exact Route the kind rules of Property 2 give for a catalog file.
function expectedCatalogRoute(file, status) {
  if (status === "locked") return { kind: "puzzle", puzzleId: file.puzzleId, fileId: file.id };
  if (status === "unlocked") return { kind: file.id === "contacts.zip" ? "contacts" : "notes", fileId: file.id };
  return { kind: "unavailable", fileId: file.id };
}

test("Property 2: routeOpen is total and matches getFileStatus", () => {
  fc.assert(
    fc.property(idArb, progressArb, (id, progressValue) => {
      const progress = toProgress(progressValue);
      let route;
      assert.doesNotThrow(() => {
        route = routeOpen(id, progress);
      });
      assert.ok(route && typeof route === "object");
      assert.ok(KINDS.includes(route.kind), `unexpected kind ${String(route.kind)}`);

      const file = typeof id === "string" ? catalogById.get(id) : undefined;
      if (!file) {
        // Outside the catalog: exactly { kind: "unavailable", fileId: id }.
        assert.deepEqual(Object.keys(route), ["kind", "fileId"]);
        assert.equal(route.kind, "unavailable");
        assert.equal(route.fileId, id);
        return;
      }

      const status = getFileStatus(id, progress);
      assert.deepEqual(route, expectedCatalogRoute(file, status));
      assert.equal(route.kind === "puzzle", status === "locked");
      assert.equal(route.kind === "contacts", id === "contacts.zip" && status === "unlocked");
      assert.equal(route.kind === "notes", id !== "contacts.zip" && status === "unlocked");
      assert.equal(route.kind === "unavailable", status === "unavailable");
    }),
    { numRuns: 300 },
  );
});
