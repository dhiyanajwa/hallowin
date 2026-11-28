import { test } from "node:test";
import assert from "node:assert/strict";
import { createStartMenu, PINNED_APPS } from "../src/os/startMenu.js";
import { makeDoc, keyEvent } from "./fakeDom.js";

function fixture(opts = {}) {
  const doc = makeDoc();
  globalThis.document = doc; // shared controls use the global document
  const parent = doc.createElement("div");
  const startButton = doc.createElement("button");
  parent.append(startButton);
  const calls = { apps: [], files: [] };
  const menu = createStartMenu({
    parent,
    startButton,
    doc,
    onOpenApp: (id) => calls.apps.push(id),
    onOpenFile: (id) => calls.files.push(id),
    ...opts,
  });
  return { doc, parent, startButton, menu, calls };
}

test("Start_Button click toggles the menu and aria-expanded", () => {
  const f = fixture();
  assert.equal(f.menu.isOpen(), false);
  assert.equal(f.menu.element.hidden, true);
  f.startButton.dispatch("click");
  assert.equal(f.menu.isOpen(), true);
  assert.equal(f.menu.element.hidden, false);
  assert.equal(f.startButton.getAttribute("aria-expanded"), "true");
  f.startButton.dispatch("click");
  assert.equal(f.menu.isOpen(), false);
  assert.equal(f.startButton.getAttribute("aria-expanded"), "false");
  f.menu.destroy();
});

test("Escape closes the menu and returns focus to the Start_Button", () => {
  const f = fixture();
  f.menu.open();
  assert.notEqual(f.doc.activeElement, f.startButton);
  const e = f.doc.dispatch("keydown", keyEvent("Escape"));
  assert.equal(e.defaultPrevented, true);
  assert.equal(f.menu.isOpen(), false);
  assert.equal(f.doc.activeElement, f.startButton);
  assert.equal(f.doc.listenerCount("keydown"), 0);
  assert.equal(f.doc.listenerCount("pointerdown"), 0);
  f.menu.destroy();
});

test("pointerdown outside closes; inside and on the Start_Button do not", () => {
  const f = fixture();
  const outside = f.doc.createElement("div");
  f.menu.open();
  f.doc.dispatch("pointerdown", { target: f.menu.element.querySelector("button") });
  assert.equal(f.menu.isOpen(), true);
  f.doc.dispatch("pointerdown", { target: f.startButton });
  assert.equal(f.menu.isOpen(), true);
  f.doc.dispatch("pointerdown", { target: outside });
  assert.equal(f.menu.isOpen(), false);
  f.menu.destroy();
});

test("Pinned_App click closes the menu, then calls onOpenApp", () => {
  const f = fixture();
  f.menu.open();
  const notes = f.menu.element.querySelector('[data-app-id="notes"]');
  assert.ok(notes);
  notes.dispatch("click");
  assert.deepEqual(f.calls.apps, ["notes"]);
  assert.equal(f.menu.isOpen(), false);
  assert.equal(f.menu.element.querySelectorAll(".start-menu__app").length, PINNED_APPS.length);
  f.menu.destroy();
});

test("Recommended list always shows four entries with status text", () => {
  const f = fixture({ files: [{ id: "note.txt", name: "note.txt", status: "unlocked" }] });
  const items = f.menu.element.querySelectorAll(".start-menu__file");
  assert.equal(items.length, 4);
  const statuses = items.map((i) => i.dataset.status);
  assert.deepEqual(statuses, ["unlocked", "unavailable", "unavailable", "unavailable"]);
  items[0].dispatch("click");
  assert.deepEqual(f.calls.files, ["note.txt"]);
  f.menu.destroy();
});
