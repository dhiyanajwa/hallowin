// Taskbar System_Tray Fullscreen_Button: order, release on destroy, and no
// effect on open menus, windows or dialogs when full screen changes.
// Requirements 1.3, 1.5, 6.2, 7.2, 8.7.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { createTaskbar } from "../src/os/taskbar.js";
import { createStartMenu } from "../src/os/startMenu.js";
import { createWindowManager } from "../src/os/windowManager.js";
import { makeFullscreenDoc } from "./fakeFullscreen.js";

const savedDocument = globalThis.document;
afterEach(() => {
  globalThis.document = savedDocument;
});

// A fresh fake-fullscreen document per test (the shared toggle is cached per document).
function fixture(fsOpts = {}) {
  const fs = makeFullscreenDoc(fsOpts);
  globalThis.document = fs.doc; // controls.js uses the global document
  const tb = createTaskbar({ doc: fs.doc, now: () => new Date(2024, 0, 1, 9, 5) });
  fs.doc.body.appendChild(tb.el);
  return { fs, doc: fs.doc, tb };
}

const tray = (tb) => tb.el.querySelector(".taskbar__tray");
const fsButtonOf = (tb) => tb.el.querySelector(".taskbar__fullscreen");

// Plain snapshot of an element tree, for "nothing changed" checks.
// Fullscreen_Buttons are expected to change, so they are reduced to a marker.
function snapshot(el) {
  if (el.classList.contains("fullscreen-toggle")) return { fullscreenButton: true };
  return {
    tag: el.tagName,
    className: el.className,
    hidden: el.hidden,
    text: el.textContent,
    attributes: { ...el.attributes },
    dataset: { ...el.dataset },
    children: el.children.map(snapshot),
  };
}

test("System_Tray order is Fullscreen_Button, Calm_Indicator, clock (R1.3)", () => {
  const f = fixture();
  try {
    const kids = tray(f.tb).children;
    assert.deepEqual(
      kids.map((k) => k.className),
      ["taskbar__btn taskbar__fullscreen", "taskbar__calm", "taskbar__clock"]
    );
    assert.equal(kids[1], f.tb.calmEl);
    assert.equal(kids[2], f.tb.clockEl);
    assert.equal(tray(f.tb).querySelectorAll(".taskbar__fullscreen").length, 1);
    const btn = kids[0];
    assert.equal(btn.tagName, "BUTTON");
    assert.equal(btn.type, "button");
    assert.equal(btn.hidden, false);
    assert.equal(btn.getAttribute("aria-label"), "Full screen");
    assert.equal(btn.getAttribute("aria-pressed"), "false");
    assert.equal(btn.textContent, "Full screen: Off");
  } finally {
    f.tb.destroy();
  }
});

test("tray Fullscreen_Button follows fullscreenchange while mounted", () => {
  const f = fixture();
  try {
    const btn = fsButtonOf(f.tb);
    btn.dispatch("click");
    assert.equal(f.fs.callCount("enter"), 1);
    f.fs.acceptPending();
    assert.equal(btn.getAttribute("aria-pressed"), "true");
    assert.equal(btn.textContent, "Full screen: On");
    f.fs.browserExit();
    assert.equal(btn.getAttribute("aria-pressed"), "false");
    assert.equal(btn.textContent, "Full screen: Off");
  } finally {
    f.tb.destroy();
  }
});

test("taskbar.destroy() releases the button and its document listeners (R1.5)", () => {
  const f = fixture();
  const btn = fsButtonOf(f.tb);
  assert.ok(f.fs.fullscreenListenerCount() > 0);
  assert.ok((btn.listeners.click || []).length > 0);

  f.tb.destroy();
  assert.equal(f.fs.fullscreenListenerCount(), 0);
  assert.equal((btn.listeners.click || []).length, 0);
  assert.equal(f.tb.el.parentNode, null);

  // The released button no longer updates, and a click makes no API call.
  f.fs.setFullscreen(true, { fire: true });
  assert.equal(btn.getAttribute("aria-pressed"), "false");
  assert.equal(btn.textContent, "Full screen: Off");
  btn.dispatch("click");
  assert.equal(f.fs.calls.length, 0);

  f.tb.destroy(); // second destroy is a no-op
  assert.equal(f.fs.fullscreenListenerCount(), 0);
});

test("destroying the taskbar keeps listeners while another button is mounted", () => {
  const f = fixture();
  const parent = f.doc.createElement("div");
  f.doc.body.appendChild(parent);
  const menu = createStartMenu({ parent, startButton: f.tb.startButton, doc: f.doc });
  try {
    f.tb.destroy();
    assert.ok(f.fs.fullscreenListenerCount() > 0);
    const menuBtn = menu.element.querySelector(".fullscreen-toggle");
    f.fs.setFullscreen(true, { fire: true });
    assert.equal(menuBtn.getAttribute("aria-pressed"), "true");
  } finally {
    menu.destroy();
  }
  assert.equal(f.fs.fullscreenListenerCount(), 0);
});

test("an open Start_Menu and windows stay as they were when full screen turns off (R6.2, R7.2)", () => {
  const f = fixture({ fullscreen: true });
  const root = f.doc.createElement("div");
  const layer = f.doc.createElement("div");
  root.append(layer);
  f.doc.body.appendChild(root);

  const wm = createWindowManager({
    layer,
    taskbar: f.tb,
    screen: () => ({ width: 1280, height: 720 }),
    announce: () => {},
    doc: f.doc,
    inertRoot: root,
    focusFallback: () => {},
  });
  const menu = createStartMenu({ parent: root, startButton: f.tb.startButton, doc: f.doc });
  try {
    wm.open({ id: "notes", title: "Notes" });
    wm.open({ id: "explorer", title: "File Explorer" });
    menu.open();
    assert.equal(menu.isOpen(), true);
    assert.equal(Object.keys(wm.getState().windows).length, 2);
    assert.equal(layer.children.length, 2);
    assert.equal(f.tb.tasks.querySelectorAll(".taskbar__task").length, 2);

    const trayBtn = fsButtonOf(f.tb);
    const menuBtn = menu.element.querySelector(".fullscreen-toggle");
    assert.equal(trayBtn.getAttribute("aria-pressed"), "true");
    assert.equal(menuBtn.getAttribute("aria-pressed"), "true");

    const focused = f.doc.activeElement;
    assert.ok(focused);
    const rootBefore = snapshot(root);
    const tasksBefore = snapshot(f.tb.tasks);
    const stateBefore = structuredClone(wm.getState());
    const keydownBefore = f.doc.listenerCount("keydown");
    const pointerBefore = f.doc.listenerCount("pointerdown");

    // Player leaves full screen with Esc; the key press is not delivered to the page.
    assert.equal(f.fs.browserExit(), true);

    // Every Fullscreen_Button shows off.
    assert.equal(trayBtn.getAttribute("aria-pressed"), "false");
    assert.equal(menuBtn.getAttribute("aria-pressed"), "false");
    assert.equal(trayBtn.textContent, "Full screen: Off");

    // Menu still open, focus unchanged, no API call made.
    assert.equal(menu.isOpen(), true);
    assert.equal(menu.element.hidden, false);
    assert.equal(f.tb.startButton.getAttribute("aria-expanded"), "true");
    assert.equal(f.doc.activeElement, focused);
    assert.equal(f.fs.calls.length, 0);

    // Windows, task buttons and menu/dialog DOM unchanged apart from the button state.
    assert.deepEqual(structuredClone(wm.getState()), stateBefore);
    assert.deepEqual(snapshot(f.tb.tasks), tasksBefore);
    assert.deepEqual(snapshot(root), rootBefore);
    assert.equal(f.doc.listenerCount("keydown"), keydownBefore);
    assert.equal(f.doc.listenerCount("pointerdown"), pointerBefore);
  } finally {
    menu.destroy();
    wm.destroy();
    f.tb.destroy();
  }
  assert.equal(f.fs.fullscreenListenerCount(), 0);
});
