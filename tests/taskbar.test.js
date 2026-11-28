import { test } from "node:test";
import assert from "node:assert/strict";
import { createTaskbar, calmIndicatorText } from "../src/os/taskbar.js";
import { applyCalmMode } from "../src/os/controls.js";
import { makeDoc } from "./fakeDom.js";

function fixture(opts = {}) {
  const doc = makeDoc();
  globalThis.document = doc; // applyCalmMode touches document.documentElement
  const calls = { start: 0, apps: [], tasks: [] };
  const tb = createTaskbar({
    doc,
    apps: [{ id: "notes", label: "Notes", icon: "N" }],
    onStart: () => calls.start++,
    onApp: (id) => calls.apps.push(id),
    onTaskClick: (id) => calls.tasks.push(id),
    now: () => new Date(2024, 0, 1, 9, 5),
    ...opts,
  });
  return { doc, tb, calls };
}

test("clock shows the time and the date Oct 31", () => {
  const f = fixture();
  try {
    assert.equal(f.tb.clockEl.querySelector(".taskbar__date").textContent, "Oct 31");
    assert.equal(f.tb.clockEl.querySelector(".taskbar__time").textContent, "9:05 AM");
    assert.equal(f.tb.clockEl.getAttribute("aria-live"), null);
  } finally {
    f.tb.destroy();
  }
});

test("Calm_Indicator text and accessible name flip on applyCalmMode", () => {
  applyCalmMode(false);
  const f = fixture();
  try {
    assert.equal(f.tb.calmEl.getAttribute("aria-label"), calmIndicatorText(false));
    assert.equal(f.tb.calmEl.getAttribute("aria-label"), "Calm Mode off");
    const offText = f.tb.calmEl.textContent;
    applyCalmMode(true);
    assert.equal(f.tb.calmEl.getAttribute("aria-label"), "Calm Mode on");
    assert.equal(f.tb.calmEl.getAttribute("title"), "Calm Mode on");
    assert.notEqual(f.tb.calmEl.textContent, offText);
    applyCalmMode(false);
    assert.equal(f.tb.calmEl.getAttribute("aria-label"), "Calm Mode off");
  } finally {
    f.tb.destroy();
    applyCalmMode(false);
  }
});

test("destroyed taskbar ignores later Calm Mode changes", () => {
  applyCalmMode(false);
  const f = fixture();
  f.tb.destroy();
  applyCalmMode(true);
  assert.equal(f.tb.calmEl.getAttribute("aria-label"), "Calm Mode off");
  applyCalmMode(false);
});

test("Start_Button and app buttons call their callbacks", () => {
  const f = fixture();
  try {
    f.tb.startButton.dispatch("click");
    f.tb.el.querySelector('[data-app-id="notes"]').dispatch("click");
    assert.equal(f.calls.start, 1);
    assert.deepEqual(f.calls.apps, ["notes"]);
  } finally {
    f.tb.destroy();
  }
});

test("Task_Buttons track aria-pressed through update and can be removed", () => {
  const f = fixture();
  try {
    f.tb.addButton({ id: "w1", title: "One" });
    f.tb.addButton({ id: "w2", title: "Two" });
    f.tb.addButton({ id: "w1", title: "Dup" }); // ignored
    const btns = f.tb.tasks.querySelectorAll(".taskbar__task");
    assert.equal(btns.length, 2);
    assert.equal(btns[0].getAttribute("aria-pressed"), "false");

    f.tb.update({
      focusedId: "w1",
      windows: { w1: { title: "One", minimized: false }, w2: { title: "Two", minimized: false } },
    });
    assert.equal(btns[0].getAttribute("aria-pressed"), "true");
    assert.equal(btns[1].getAttribute("aria-pressed"), "false");

    // A minimized window is never active, even when it is the focused id.
    f.tb.update({
      focusedId: "w1",
      windows: { w1: { title: "One", minimized: true }, w2: { title: "Two", minimized: false } },
    });
    assert.equal(btns[0].getAttribute("aria-pressed"), "false");

    btns[1].dispatch("click");
    assert.deepEqual(f.calls.tasks, ["w2"]);
    f.tb.removeButton("w1");
    assert.equal(f.tb.tasks.querySelectorAll(".taskbar__task").length, 1);
  } finally {
    f.tb.destroy();
  }
});
