import { test } from "node:test";
import assert from "node:assert/strict";
import { mountDesktop } from "../src/os/desktop.js";
import { defaultProgress } from "../src/game/progress.js";
import { applyCalmMode } from "../src/os/controls.js";
import { makeDoc } from "./fakeDom.js";

function fixture() {
  const doc = makeDoc();
  const live = doc.createElement("div");
  doc.getElementById = () => live;
  globalThis.document = doc;
  const root = doc.createElement("div");
  const runnerCalls = [];
  const runner = new Proxy({}, { get: (_, name) => (...args) => runnerCalls.push(String(name)) });
  const notesCalls = [];
  const desktop = mountDesktop(root, {
    doc,
    progress: defaultProgress(),
    runner,
    saveProgress: () => {},
    screen: () => ({ width: 1280, height: 720 }),
    renderers: {
      notes: (_el, ctx) => notesCalls.push(ctx),
    },
  });
  return { doc, desktop, runnerCalls, notesCalls };
}

const withDesktop = (fn) => () => {
  const f = fixture();
  try {
    fn(f);
  } finally {
    f.desktop.destroy();
    applyCalmMode(false);
  }
};

const dialogs = (f) => f.desktop.dialogLayer.querySelectorAll(".unlock-dialog");
const dialogTitle = (f) => f.desktop.dialogLayer.querySelector(".unlock-dialog__title").textContent;
const dialogMessage = (f) => f.desktop.dialogLayer.querySelector(".unlock-dialog__message").textContent;

test(
  "opening note.txt opens a Notes window with the note lines",
  withDesktop((f) => {
    const route = f.desktop.openFile("note.txt");
    assert.deepEqual(route, { kind: "notes", fileId: "note.txt" });
    assert.deepEqual(Object.keys(f.desktop.wm.getState().windows), ["file:note.txt"]);
    assert.equal(f.desktop.wm.getState().windows["file:note.txt"].title, "note.txt");
    assert.equal(f.notesCalls.length, 1);
    assert.equal(f.notesCalls[0].handwriting, true);
    assert.ok(f.notesCalls[0].lines.length > 0);
    assert.equal(dialogs(f).length, 0);
  })
);

test(
  "messages.db shows the Not available yet dialog and never touches the runner",
  withDesktop((f) => {
    const route = f.desktop.openFile("messages.db");
    assert.equal(route.kind, "unavailable");
    assert.equal(dialogs(f).length, 1);
    assert.equal(dialogTitle(f), "Not available yet");
    assert.match(dialogMessage(f), /messages\.db/);
    assert.deepEqual(f.runnerCalls, []);
    assert.deepEqual(Object.keys(f.desktop.wm.getState().windows), []);
  })
);

test(
  "an unknown file id shows the same dialog",
  withDesktop((f) => {
    const route = f.desktop.openFile("nope.bin");
    assert.equal(route.kind, "unavailable");
    assert.equal(dialogs(f).length, 1);
    assert.equal(dialogTitle(f), "Not available yet");
    assert.deepEqual(f.runnerCalls, []);
  })
);

test(
  "a second open of the same file focuses the existing window",
  withDesktop((f) => {
    f.desktop.openFile("note.txt");
    f.desktop.openApp("explorer");
    assert.equal(f.desktop.wm.getState().focusedId, "app:explorer");
    f.desktop.openFile("note.txt");
    const s = f.desktop.wm.getState();
    assert.deepEqual(Object.keys(s.windows).sort(), ["app:explorer", "file:note.txt"]);
    assert.equal(s.focusedId, "file:note.txt");
    assert.equal(f.notesCalls.length, 1);
  })
);
