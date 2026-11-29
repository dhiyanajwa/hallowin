// Start_Menu footer gets the Fullscreen_Button through mountControls (R1.1, R1.2).
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { createStartMenu } from "../src/os/startMenu.js";
import { makeDoc } from "./fakeDom.js";
import { makeFullscreenDoc } from "./fakeFullscreen.js";

const hadDocument = "document" in globalThis;
const previousDocument = globalThis.document;

// Put back whatever global document existed before each test.
afterEach(() => {
  if (hadDocument) globalThis.document = previousDocument;
  else delete globalThis.document;
});

// Builds a Start_Menu on `doc`. Shared controls use the global document.
function fixture(doc) {
  globalThis.document = doc;
  const parent = doc.createElement("div");
  const startButton = doc.createElement("button");
  parent.append(startButton);
  const menu = createStartMenu({ parent, startButton, doc });
  const footer = menu.element.querySelector(".start-menu__footer");
  return { doc, parent, startButton, menu, footer };
}

// Class names of the controls row children, in order.
function rowClasses(footer) {
  const bar = footer.querySelector(".shared-controls");
  return bar.children.map((c) => c.className);
}

test("footer has exactly one Fullscreen_Button between Calm toggle and Reset", () => {
  const fs = makeFullscreenDoc();
  const f = fixture(fs.doc);
  assert.equal(f.footer.querySelectorAll(".shared-controls").length, 1);
  assert.equal(f.footer.querySelectorAll(".fullscreen-toggle").length, 1);
  assert.deepEqual(rowClasses(f.footer), [
    "control-button calm-toggle",
    "control-button fullscreen-toggle",
    "reset-control",
  ]);
  f.menu.destroy();
});

test("footer Fullscreen_Button is visible and shows the off state", () => {
  const fs = makeFullscreenDoc();
  const f = fixture(fs.doc);
  const btn = f.footer.querySelector(".fullscreen-toggle");
  assert.equal(btn.tagName, "BUTTON");
  assert.equal(btn.type, "button");
  assert.equal(btn.hidden, false);
  assert.equal(btn.textContent, "Full screen: Off");
  assert.equal(btn.getAttribute("aria-pressed"), "false");
  assert.equal(btn.getAttribute("aria-label"), "Full screen");
  assert.equal(fs.callCount(), 0); // no request without a click (R7.4)
  f.menu.destroy();
});

test("footer Fullscreen_Button requests full screen and keeps the menu open", () => {
  const fs = makeFullscreenDoc();
  const f = fixture(fs.doc);
  f.menu.open();
  const btn = f.footer.querySelector(".fullscreen-toggle");
  btn.dispatch("click");
  assert.equal(fs.callCount("enter"), 1);
  fs.acceptPending();
  assert.equal(btn.textContent, "Full screen: On");
  assert.equal(btn.getAttribute("aria-pressed"), "true");
  assert.equal(f.menu.isOpen(), true);
  f.menu.destroy();
});

test("closing keeps the button mounted; destroy releases fullscreen listeners", () => {
  const fs = makeFullscreenDoc();
  const f = fixture(fs.doc);
  const btn = f.footer.querySelector(".fullscreen-toggle");
  assert.ok(fs.fullscreenListenerCount() > 0);
  f.menu.open();
  f.menu.close();
  assert.ok(fs.fullscreenListenerCount() > 0);
  f.menu.destroy();
  assert.equal(fs.fullscreenListenerCount(), 0);
  // The released button no longer follows the state.
  fs.setFullscreen(true, { fire: true });
  assert.equal(btn.textContent, "Full screen: Off");
  assert.equal(btn.getAttribute("aria-pressed"), "false");
});

test("unsupported document: button present but hidden, order unchanged", () => {
  const doc = makeDoc(); // no fullscreen members
  const f = fixture(doc);
  const btn = f.footer.querySelector(".fullscreen-toggle");
  assert.ok(btn);
  assert.equal(btn.hidden, true);
  assert.deepEqual(rowClasses(f.footer), [
    "control-button calm-toggle",
    "control-button fullscreen-toggle",
    "reset-control",
  ]);
  f.menu.destroy();
});
