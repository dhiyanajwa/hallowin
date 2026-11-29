import { test } from "node:test";
import assert from "node:assert/strict";
import { FILES, getFileStatus, routeOpen, listFiles } from "../src/game/files.js";

const before = { chapter1Complete: false };
const after = { chapter1Complete: true };

test("catalog has the four files with id equal to name", () => {
  assert.deepEqual(FILES.map((f) => f.id).sort(), ["contacts.zip", "messages.db", "mira_diary.txt", "note.txt"]);
  for (const f of FILES) assert.equal(f.id, f.name);
});

test("mira_diary.txt is locked before and unlocked after chapter 1", () => {
  assert.equal(getFileStatus("mira_diary.txt", before), "locked");
  assert.equal(getFileStatus("mira_diary.txt", after), "unlocked");
  assert.deepEqual(routeOpen("mira_diary.txt", before), { kind: "puzzle", puzzleId: "chapter1", fileId: "mira_diary.txt" });
  assert.deepEqual(routeOpen("mira_diary.txt", after), { kind: "notes", fileId: "mira_diary.txt" });
});

test("note.txt is always unlocked", () => {
  assert.equal(getFileStatus("note.txt", before), "unlocked");
  assert.equal(getFileStatus("note.txt", after), "unlocked");
  assert.equal(getFileStatus("note.txt", null), "unlocked");
  assert.equal(routeOpen("note.txt", null).kind, "notes");
});

test("later-phase files are unavailable", () => {
  assert.equal(getFileStatus("messages.db", after), "locked");
  assert.deepEqual(routeOpen("messages.db", after), { kind: "puzzle", puzzleId: "chapter2", fileId: "messages.db" });
  assert.equal(getFileStatus("contacts.zip", after), "unavailable");
  assert.deepEqual(routeOpen("contacts.zip", after), { kind: "unavailable", fileId: "contacts.zip" });
});

test("unknown and non-string ids are unavailable", () => {
  for (const id of ["nope.txt", "__proto__", "constructor", "", 42, null, undefined, {}]) {
    assert.equal(getFileStatus(id, after), "unavailable");
    assert.equal(routeOpen(id, after).kind, "unavailable");
  }
});

test("null or non-object progress is treated as default", () => {
  for (const p of [null, undefined, 5, "x", true]) {
    assert.equal(getFileStatus("mira_diary.txt", p), "locked");
    assert.equal(routeOpen("mira_diary.txt", p).kind, "puzzle");
  }
});

test("listFiles adds status to each file", () => {
  const list = listFiles(after);
  assert.equal(list.length, FILES.length);
  assert.equal(list.find((f) => f.id === "mira_diary.txt").status, "unlocked");
  assert.equal(list.find((f) => f.id === "messages.db").status, "locked");
});
