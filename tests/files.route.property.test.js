import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { FILES, routeOpen } from "../src/game/files.js";

// Feature: hallowin-phase2-desktop, Property 31: File routing is total
// **Validates: Requirements 7.8, 7.10**

const KINDS = ["notes", "puzzle", "unavailable", "contacts"];
const catalogIds = new Set(FILES.map((f) => f.id));

const idArb = fc.oneof(
  fc.string(),
  fc.constantFrom(...catalogIds, "__proto__", "constructor", "toString", "hasOwnProperty"),
);
const progressArb = fc.oneof(
  fc.anything(),
  fc.record({ chapter1Complete: fc.anything() }),
  fc.constantFrom(null, undefined),
);

test("Property 31: routeOpen is total and unavailable for ids outside the catalog", () => {
  fc.assert(
    fc.property(idArb, progressArb, (id, progress) => {
      const route = routeOpen(id, progress);
      assert.ok(KINDS.includes(route.kind));
      if (!catalogIds.has(id)) assert.equal(route.kind, "unavailable");
    }),
    { numRuns: 200 },
  );
});

test("Property 31: non-string ids are unavailable", () => {
  fc.assert(
    fc.property(fc.anything().filter((v) => typeof v !== "string"), progressArb, (id, progress) => {
      assert.equal(routeOpen(id, progress).kind, "unavailable");
    }),
    { numRuns: 100 },
  );
});
