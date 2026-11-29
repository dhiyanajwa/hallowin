// Fullscreen_Button inside the Shared_Controls (src/os/controls.js).
// Requirements: 1.1, 1.5, 2.6, 4.1, 4.2, 8.7
import { test } from "node:test";
import assert from "node:assert/strict";
import { mountControls, unmountControls, isCalmMode, applyCalmMode } from "../src/os/controls.js";
import { makeFullscreenDoc } from "./fakeFullscreen.js";

// Runs fn with a fresh fake-fullscreen document as globalThis.document and an
// in-memory localStorage, then restores both and turns Calm Mode off again.
// A fresh document per test gives a fresh shared toggle (it is cached per document).
async function withControlsDoc(opts, fn) {
  const fs = makeFullscreenDoc(opts);
  const hadDoc = Object.getOwnPropertyDescriptor(globalThis, "document");
  const hadStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const store = new Map();
  globalThis.document = fs.doc; // controls.js uses the global document
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    writable: true,
    value: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    },
  });
  const bars = [];
  const mount = (options) => {
    const host = fs.doc.createElement("div");
    fs.doc.body.appendChild(host);
    const bar = mountControls(host, options);
    bars.push(bar);
    return bar;
  };
  const unmount = (bar) => {
    unmountControls(bar);
    bars.splice(bars.indexOf(bar), 1);
  };
  try {
    await fn({ fs, mount, unmount });
  } finally {
    for (const bar of bars.slice()) unmount(bar);
    applyCalmMode(false);
    if (hadDoc) Object.defineProperty(globalThis, "document", hadDoc);
    else delete globalThis.document;
    if (hadStorage) Object.defineProperty(globalThis, "localStorage", hadStorage);
    else delete globalThis.localStorage;
  }
}

// Class names of the bar's direct children, in order.
function childKinds(bar) {
  return bar.children.map((el) => {
    if (el.classList.contains("calm-toggle")) return "calm";
    if (el.classList.contains("fullscreen-toggle")) return "fullscreen";
    if (el.classList.contains("reset-control")) return "reset";
    return el.className;
  });
}

test("mountControls order is Calm toggle, Fullscreen_Button, Reset with one Fullscreen_Button", async () => {
  await withControlsDoc({}, ({ mount }) => {
    const bar = mount();
    assert.deepEqual(childKinds(bar), ["calm", "fullscreen", "reset"]);
    const fsButtons = bar.querySelectorAll(".fullscreen-toggle");
    assert.equal(fsButtons.length, 1);
    const btn = fsButtons[0];
    assert.equal(btn.tagName, "BUTTON");
    assert.equal(btn.type, "button");
    assert.ok(btn.classList.contains("control-button"));
    assert.equal(btn.hidden, false);
    assert.equal(btn.getAttribute("aria-label"), "Full screen");
    assert.equal(btn.getAttribute("aria-pressed"), "false");
    assert.equal(btn.textContent, "Full screen: Off");
  });
});

test("unmountControls releases the Fullscreen_Button and its document listeners", async () => {
  await withControlsDoc({}, ({ fs, mount, unmount }) => {
    const first = mount();
    const second = mount();
    const firstBtn = first.querySelector(".fullscreen-toggle");
    const secondBtn = second.querySelector(".fullscreen-toggle");
    assert.ok(fs.fullscreenListenerCount() > 0);

    unmount(first);
    assert.equal(firstBtn.listeners.click.length, 0);
    assert.equal(first.parentNode, null); // the bar left the page

    // A later state change updates the mounted button only.
    fs.setFullscreen(true, { fire: true });
    assert.equal(secondBtn.textContent, "Full screen: On");
    assert.equal(secondBtn.getAttribute("aria-pressed"), "true");
    assert.equal(firstBtn.textContent, "Full screen: Off");
    assert.equal(firstBtn.getAttribute("aria-pressed"), "false");

    // Releasing the last button removes every document fullscreen listener.
    unmount(second);
    assert.equal(fs.fullscreenListenerCount(), 0);
    fs.setFullscreen(false, { fire: true });
    assert.equal(secondBtn.textContent, "Full screen: On");

    // A click on a released button makes no API call.
    firstBtn.dispatch("click");
    assert.equal(fs.callCount(), 0);
  });
});

for (const mode of ["unsupported", "none"]) {
  test(`unsupported document (${mode}): button hidden, Calm toggle and Reset still work in order`, async () => {
    await withControlsDoc({ mode }, ({ fs, mount }) => {
      applyCalmMode(false);
      const resets = [];
      const bar = mount({ onReset: (fresh) => resets.push(fresh) });
      assert.deepEqual(childKinds(bar), ["calm", "fullscreen", "reset"]);

      const fsBtn = bar.querySelector(".fullscreen-toggle");
      assert.equal(fsBtn.hidden, true);
      assert.equal(fs.fullscreenListenerCount(), 0);

      // Calm toggle flips Calm Mode both ways.
      const calm = bar.querySelector(".calm-toggle");
      calm.dispatch("click");
      assert.equal(isCalmMode(), true);
      assert.equal(calm.getAttribute("aria-pressed"), "true");
      calm.dispatch("click");
      assert.equal(isCalmMode(), false);
      assert.equal(calm.textContent, "Calm Mode: Off");

      // Reset shows its confirmation, then confirming runs onReset.
      const confirm = bar.querySelector(".reset-confirm");
      assert.equal(confirm.hidden, true);
      bar.querySelector(".reset-button").dispatch("click");
      assert.equal(confirm.hidden, false);
      bar.querySelector(".reset-yes").dispatch("click");
      assert.equal(confirm.hidden, true);
      assert.equal(resets.length, 1);
      assert.equal(fs.callCount(), 0);
    });
  });
}

test("confirming Reset while in full screen makes no exit call and the buttons stay On", async () => {
  await withControlsDoc({ fullscreen: true }, ({ fs, mount }) => {
    const resets = [];
    const bootBar = mount({ onReset: (fresh) => resets.push(fresh) });
    const menuBar = mount();
    const buttons = [bootBar, menuBar].map((b) => b.querySelector(".fullscreen-toggle"));
    for (const btn of buttons) {
      assert.equal(btn.textContent, "Full screen: On");
      assert.equal(btn.getAttribute("aria-pressed"), "true");
    }

    bootBar.querySelector(".reset-button").dispatch("click");
    bootBar.querySelector(".reset-yes").dispatch("click");

    assert.equal(resets.length, 1);
    assert.equal(fs.callCount("exit"), 0);
    assert.equal(fs.callCount(), 0);
    assert.equal(fs.isFullscreen(), true);
    for (const btn of buttons) {
      assert.equal(btn.textContent, "Full screen: On");
      assert.equal(btn.getAttribute("aria-pressed"), "true");
    }
  });
});
