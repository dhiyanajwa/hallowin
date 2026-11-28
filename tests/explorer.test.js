import { test } from "node:test";
import assert from "node:assert/strict";
import { renderExplorer } from "../src/apps/explorer.js";
import { listFiles } from "../src/game/files.js";
import { defaultProgress } from "../src/game/progress.js";
import { makeDoc, keyEvent } from "./fakeDom.js";

function fixture(progress = defaultProgress()) {
  const doc = makeDoc();
  const host = doc.createElement("div");
  const opened = [];
  const announced = [];
  const view = renderExplorer(host, {
    files: listFiles(progress),
    onOpen: (f) => opened.push(f.id),
    announce: (t) => announced.push(t),
    doc,
  });
  const rows = () => host.querySelectorAll(".explorer__item");
  return { doc, host, view, opened, announced, rows };
}

test("lists four items with a padlock on exactly three", () => {
  const f = fixture();
  const rows = f.rows();
  assert.equal(rows.length, 4);
  const padlocked = rows
    .filter((r) => r.querySelector(".explorer__icon").textContent === "\u{1F512}")
    .map((r) => r.dataset.fileId)
    .sort();
  assert.deepEqual(padlocked, ["contacts.zip", "messages.db", "mira_diary.txt"]);
});

test("status text per row", () => {
  const f = fixture();
  const status = Object.fromEntries(
    f.rows().map((r) => [r.dataset.fileId, r.querySelector(".explorer__status").textContent])
  );
  assert.deepEqual(status, {
    "mira_diary.txt": "locked",
    "messages.db": "not available yet",
    "contacts.zip": "not available yet",
    "note.txt": "unlocked",
  });
});

test("Enter on a row opens that file and announces it", () => {
  const f = fixture();
  const row = f.rows()[3];
  row.focus();
  const e = row.dispatch("keydown", keyEvent("Enter"));
  assert.equal(e.defaultPrevented, true);
  assert.deepEqual(f.opened, ["note.txt"]);
  assert.deepEqual(f.announced, ["Opening note.txt"]);
  assert.equal(row.getAttribute("aria-selected"), "true");
});

test("update after unlock removes the padlock from the diary", () => {
  const f = fixture();
  const diary = () => f.rows().find((r) => r.dataset.fileId === "mira_diary.txt");
  assert.equal(diary().querySelector(".explorer__icon").textContent, "\u{1F512}");
  f.view.update(listFiles({ ...defaultProgress(), chapter1Complete: true }));
  assert.equal(f.rows().length, 4);
  assert.notEqual(diary().querySelector(".explorer__icon").textContent, "\u{1F512}");
  assert.equal(diary().querySelector(".explorer__status").textContent, "unlocked");
});
