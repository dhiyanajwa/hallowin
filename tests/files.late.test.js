import { test } from "node:test";
import assert from "node:assert/strict";
import {
  LATE_FILES,
  getFileStatus,
  routeOpen,
  listFiles,
  listStoryFiles,
  prerequisiteLine,
} from "../src/game/files.js";

const FLAGS = [
  "chapter1Complete", "chapter2Complete", "chapter3Complete",
  "chapter4Complete", "chapter5Complete", "chapter6Complete",
];

// R1.5 table: one column per Chapter_Level 0 to 6.
const STATUS_TABLE = {
  "note.txt": ["unlocked", "unlocked", "unlocked", "unlocked", "unlocked", "unlocked", "unlocked"],
  "mira_diary.txt": ["locked", "unlocked", "unlocked", "unlocked", "unlocked", "unlocked", "unlocked"],
  "messages.db": ["unavailable", "locked", "unlocked", "unlocked", "unlocked", "unlocked", "unlocked"],
  "contacts.zip": ["unavailable", "unavailable", "locked", "unlocked", "unlocked", "unlocked", "unlocked"],
  "Private/": ["unavailable", "unavailable", "unavailable", "locked", "unlocked", "unlocked", "unlocked"],
  "door_log.csv": ["unavailable", "unavailable", "unavailable", "unavailable", "locked", "unlocked", "unlocked"],
  "trace.exe": ["unavailable", "unavailable", "unavailable", "unavailable", "unavailable", "locked", "unlocked"],
  "send_evidence.exe": ["unavailable", "unavailable", "unavailable", "unavailable", "unavailable", "unavailable", "unlocked"],
};

const STORY_IDS = [
  "mira_diary.txt", "messages.db", "contacts.zip", "note.txt",
  "Private/", "door_log.csv", "trace.exe", "send_evidence.exe",
];

// Expected Route for each Late_File and status (R1.7 to R1.10).
const LATE_ROUTES = {
  "Private/": {
    unavailable: { kind: "unavailable", fileId: "Private/" },
    locked: { kind: "puzzle", puzzleId: "chapter4", fileId: "Private/" },
    unlocked: { kind: "notes", fileId: "Private/" },
  },
  "door_log.csv": {
    unavailable: { kind: "unavailable", fileId: "door_log.csv" },
    locked: { kind: "puzzle", puzzleId: "chapter5", fileId: "door_log.csv" },
    unlocked: { kind: "notes", fileId: "door_log.csv" },
  },
  "trace.exe": {
    unavailable: { kind: "unavailable", fileId: "trace.exe" },
    locked: { kind: "puzzle", puzzleId: "chapter6", fileId: "trace.exe" },
    unlocked: { kind: "notes", fileId: "trace.exe" },
  },
  "send_evidence.exe": {
    unavailable: { kind: "unavailable", fileId: "send_evidence.exe" },
    unlocked: { kind: "ending", fileId: "send_evidence.exe" },
  },
};

// Minimal Progress for a Chapter_Level: the first `level` flags true, the rest false.
function progressAt(level) {
  const progress = {};
  FLAGS.forEach((key, i) => { progress[key] = i < level; });
  return progress;
}

test("every Story_File has the R1.5 status at every Chapter_Level 0 to 6", () => {
  for (let level = 0; level <= 6; level += 1) {
    const progress = progressAt(level);
    for (const id of STORY_IDS) {
      assert.equal(getFileStatus(id, progress), STATUS_TABLE[id][level], `${id} at level ${level}`);
    }
  }
});

test("every Late_File routes by its status at every Chapter_Level", () => {
  for (let level = 0; level <= 6; level += 1) {
    const progress = progressAt(level);
    for (const id of Object.keys(LATE_ROUTES)) {
      const status = STATUS_TABLE[id][level];
      assert.deepEqual(routeOpen(id, progress), LATE_ROUTES[id][status], `${id} at level ${level}`);
    }
  }
});

test("send_evidence.exe is never locked and opens the ending at level 6", () => {
  for (let level = 0; level <= 6; level += 1) {
    assert.notEqual(getFileStatus("send_evidence.exe", progressAt(level)), "locked", `level ${level}`);
  }
  assert.deepEqual(routeOpen("send_evidence.exe", progressAt(6)), { kind: "ending", fileId: "send_evidence.exe" });
});

test("later flags without earlier ones never unlock or offer the later file", () => {
  const skipFour = { ...progressAt(3), chapter5Complete: true };
  assert.equal(getFileStatus("door_log.csv", skipFour), "unavailable");
  assert.equal(getFileStatus("trace.exe", skipFour), "unavailable");
  assert.deepEqual(routeOpen("door_log.csv", skipFour), { kind: "unavailable", fileId: "door_log.csv" });

  const skipFive = { ...progressAt(4), chapter6Complete: true };
  assert.equal(getFileStatus("trace.exe", skipFive), "unavailable");
  assert.equal(getFileStatus("send_evidence.exe", skipFive), "unavailable");

  const lateOnly = { chapter4Complete: true, chapter5Complete: true, chapter6Complete: true };
  for (const id of Object.keys(LATE_ROUTES)) {
    assert.equal(getFileStatus(id, lateOnly), "unavailable", id);
    assert.deepEqual(routeOpen(id, lateOnly), LATE_ROUTES[id].unavailable, id);
  }

  const gapAtTwo = { ...progressAt(6), chapter2Complete: false };
  assert.equal(getFileStatus("contacts.zip", gapAtTwo), "unavailable");
  assert.equal(getFileStatus("send_evidence.exe", gapAtTwo), "unavailable");
});

test("LATE_FILES has the R1.2 fields and is frozen", () => {
  const picked = LATE_FILES.map(({ id, name, kind, puzzleId, chapter, opens }) => ({ id, name, kind, puzzleId, chapter, opens }));
  assert.deepEqual(picked, [
    { id: "Private/", name: "Private/", kind: "folder", puzzleId: "chapter4", chapter: 4, opens: "notes" },
    { id: "door_log.csv", name: "door_log.csv", kind: "csv", puzzleId: "chapter5", chapter: 5, opens: "notes" },
    { id: "trace.exe", name: "trace.exe", kind: "exe", puzzleId: "chapter6", chapter: 6, opens: "notes" },
    { id: "send_evidence.exe", name: "send_evidence.exe", kind: "exe", puzzleId: null, chapter: 6, opens: "ending" },
  ]);
  assert.ok(Object.isFrozen(LATE_FILES));
  for (const f of LATE_FILES) assert.ok(Object.isFrozen(f), f.id);
});

test("listFiles still returns the four Early_Files", () => {
  for (let level = 0; level <= 6; level += 1) {
    const listed = listFiles(progressAt(level));
    assert.deepEqual(listed.map((f) => f.id), STORY_IDS.slice(0, 4), `level ${level}`);
    for (const f of listed) assert.equal(f.status, STATUS_TABLE[f.id][level], `${f.id} at level ${level}`);
  }
});

test("listStoryFiles returns the eight Story_Files in order with their statuses", () => {
  for (let level = 0; level <= 6; level += 1) {
    const listed = listStoryFiles(progressAt(level));
    assert.deepEqual(listed.map((f) => f.id), STORY_IDS, `level ${level}`);
    for (const f of listed) assert.equal(f.status, STATUS_TABLE[f.id][level], `${f.id} at level ${level}`);
  }
});

test("prerequisiteLine names the file to solve first, and null for every other value", () => {
  assert.equal(prerequisiteLine("Private/"), "Solve contacts.zip first.");
  assert.equal(prerequisiteLine("door_log.csv"), "Solve Private/ first.");
  assert.equal(prerequisiteLine("trace.exe"), "Solve door_log.csv first.");
  assert.equal(prerequisiteLine("send_evidence.exe"), "Solve trace.exe first.");
  assert.equal(prerequisiteLine("messages.db"), "Solve mira_diary.txt first.");
  assert.equal(prerequisiteLine("contacts.zip"), "Solve messages.db first.");
  for (const value of ["mira_diary.txt", "note.txt", "__proto__", "", 42, null, undefined, {}]) {
    assert.equal(prerequisiteLine(value), null, String(value));
  }
});
