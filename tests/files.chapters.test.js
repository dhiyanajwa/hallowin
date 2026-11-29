import { test } from "node:test";
import assert from "node:assert/strict";
import { FILES, getFileStatus, routeOpen, prerequisiteLine } from "../src/game/files.js";

// R1.3 table: one column per chain level (0 = Chapter_1_Complete false ... 3 = Chapter_3_Complete).
const STATUS_TABLE = {
  "note.txt": ["unlocked", "unlocked", "unlocked", "unlocked"],
  "mira_diary.txt": ["locked", "unlocked", "unlocked", "unlocked"],
  "messages.db": ["unavailable", "locked", "unlocked", "unlocked"],
  "contacts.zip": ["unavailable", "unavailable", "locked", "unlocked"],
};

// Expected Route for each file and status (R1.4 to R1.7).
const ROUTES = {
  "note.txt": { unlocked: { kind: "notes", fileId: "note.txt" } },
  "mira_diary.txt": {
    locked: { kind: "puzzle", puzzleId: "chapter1", fileId: "mira_diary.txt" },
    unlocked: { kind: "notes", fileId: "mira_diary.txt" },
  },
  "messages.db": {
    unavailable: { kind: "unavailable", fileId: "messages.db" },
    locked: { kind: "puzzle", puzzleId: "chapter2", fileId: "messages.db" },
    unlocked: { kind: "notes", fileId: "messages.db" },
  },
  "contacts.zip": {
    unavailable: { kind: "unavailable", fileId: "contacts.zip" },
    locked: { kind: "puzzle", puzzleId: "chapter3", fileId: "contacts.zip" },
    unlocked: { kind: "contacts", fileId: "contacts.zip" },
  },
};

// Chain level written from the Glossary: a later flag counts only after every earlier one.
function modelLevel(c1, c2, c3) {
  if (!c1) return 0;
  if (!c2) return 1;
  return c3 ? 3 : 2;
}

const COMBOS = [];
for (const c1 of [false, true]) {
  for (const c2 of [false, true]) {
    for (const c3 of [false, true]) COMBOS.push([c1, c2, c3]);
  }
}

test("all eight chapter flag combinations give the R1.3 status and Route for every file", () => {
  assert.equal(COMBOS.length, 8);
  for (const [c1, c2, c3] of COMBOS) {
    const progress = { chapter1Complete: c1, chapter2Complete: c2, chapter3Complete: c3 };
    const level = modelLevel(c1, c2, c3);
    for (const id of Object.keys(STATUS_TABLE)) {
      const status = STATUS_TABLE[id][level];
      const label = `${id} with ${JSON.stringify(progress)}`;
      assert.equal(getFileStatus(id, progress), status, label);
      assert.deepEqual(routeOpen(id, progress), ROUTES[id][status], label);
    }
  }
});

test("later flags without earlier ones never unlock or offer the later file", () => {
  const progress = { chapter1Complete: false, chapter2Complete: true, chapter3Complete: true };
  assert.equal(getFileStatus("messages.db", progress), "unavailable");
  assert.equal(getFileStatus("contacts.zip", progress), "unavailable");
  const skipTwo = { chapter1Complete: true, chapter2Complete: false, chapter3Complete: true };
  assert.equal(getFileStatus("contacts.zip", skipTwo), "unavailable");
  assert.deepEqual(routeOpen("contacts.zip", skipTwo), { kind: "unavailable", fileId: "contacts.zip" });
});

test("catalog has the new puzzleId, chapter, and opens fields with unchanged ids, names, and kinds", () => {
  const picked = FILES.map(({ id, name, kind, puzzleId, chapter, opens }) => ({ id, name, kind, puzzleId, chapter, opens }));
  assert.deepEqual(picked, [
    { id: "mira_diary.txt", name: "mira_diary.txt", kind: "text", puzzleId: "chapter1", chapter: 1, opens: "notes" },
    { id: "messages.db", name: "messages.db", kind: "db", puzzleId: "chapter2", chapter: 2, opens: "notes" },
    { id: "contacts.zip", name: "contacts.zip", kind: "zip", puzzleId: "chapter3", chapter: 3, opens: "contacts" },
    { id: "note.txt", name: "note.txt", kind: "text", puzzleId: null, chapter: null, opens: "notes" },
  ]);
  assert.ok(Object.isFrozen(FILES));
  for (const f of FILES) assert.ok(Object.isFrozen(f), f.id);
});

test("prerequisiteLine names the file to solve first, and null for every other value", () => {
  assert.equal(prerequisiteLine("messages.db"), "Solve mira_diary.txt first.");
  assert.equal(prerequisiteLine("contacts.zip"), "Solve messages.db first.");
  for (const value of ["mira_diary.txt", "note.txt", "__proto__", "", 42, null, undefined, {}]) {
    assert.equal(prerequisiteLine(value), null, String(value));
  }
});
