import { test } from "node:test";
import assert from "node:assert/strict";
import { mountDesktop, DESKTOP_ICONS } from "../src/os/desktop.js";
import { defaultProgress } from "../src/game/progress.js";
import { applyCalmMode } from "../src/os/controls.js";
import { makeDoc, keyEvent } from "./fakeDom.js";

function fixture() {
  const doc = makeDoc();
  globalThis.document = doc;
  const root = doc.createElement("div");
  const desktop = mountDesktop(root, {
    doc,
    progress: defaultProgress(),
    screen: () => ({ width: 1280, height: 720 }),
  });
  const el = desktop.element;
  const icons = el.querySelectorAll(".desktop-icon");
  const iconsEl = el.querySelector(".desktop__icons");
  const taskBtn = (id) => el.querySelector(`.taskbar__task[data-window-id="${id}"]`);
  const taskButtons = () => el.querySelector(".taskbar__tasks").querySelectorAll(".taskbar__task");
  return { doc, desktop, el, icons, iconsEl, taskBtn, taskButtons };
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

const selectedFlags = (f) => f.icons.map((i) => i.getAttribute("aria-selected"));

test(
  "single click selects an icon without opening a window",
  withDesktop((f) => {
    assert.equal(f.icons.length, DESKTOP_ICONS.length);
    f.icons[1].dispatch("click");
    assert.deepEqual(selectedFlags(f), ["false", "true", "false", "false"]);
    assert.equal(f.icons[1].tabIndex, 0);
    assert.equal(f.icons[0].tabIndex, -1);
    assert.deepEqual(Object.keys(f.desktop.wm.getState().windows), []);
  })
);

test(
  "double click opens the app window",
  withDesktop((f) => {
    f.icons[1].dispatch("dblclick");
    assert.deepEqual(Object.keys(f.desktop.wm.getState().windows), ["app:notes"]);
    assert.equal(f.icons[1].getAttribute("aria-selected"), "true");
  })
);

test(
  "Enter on an icon opens its app",
  withDesktop((f) => {
    f.icons[0].dispatch("keydown", keyEvent("Enter"));
    assert.deepEqual(Object.keys(f.desktop.wm.getState().windows), ["app:explorer"]);
  })
);

test(
  "arrow keys move selection and focus following moveIndex",
  withDesktop((f) => {
    f.icons[0].focus();
    const down = f.icons[0].dispatch("keydown", keyEvent("ArrowDown"));
    assert.equal(down.defaultPrevented, true);
    assert.equal(f.doc.activeElement, f.icons[1]);
    assert.deepEqual(selectedFlags(f), ["false", "true", "false", "false"]);
    assert.equal(f.icons[1].tabIndex, 0);

    f.icons[1].dispatch("keydown", keyEvent("End"));
    assert.equal(f.doc.activeElement, f.icons[3]);
    f.icons[2].dispatch("keydown", keyEvent("ArrowUp"));
    assert.equal(f.doc.activeElement, f.icons[1]);

    // The edge keeps the index and still prevents page scrolling.
    f.icons[3].focus();
    const edge = f.icons[3].dispatch("keydown", keyEvent("ArrowDown"));
    assert.equal(edge.defaultPrevented, true);
    assert.equal(f.doc.activeElement, f.icons[3]);
  })
);

test(
  "opening an app twice focuses the existing window",
  withDesktop((f) => {
    f.icons[0].dispatch("dblclick");
    f.icons[1].dispatch("dblclick");
    assert.equal(f.desktop.wm.getState().focusedId, "app:notes");
    f.icons[0].dispatch("dblclick");
    const s = f.desktop.wm.getState();
    assert.deepEqual(Object.keys(s.windows).sort(), ["app:explorer", "app:notes"]);
    assert.equal(s.focusedId, "app:explorer");
    assert.equal(s.order[s.order.length - 1], "app:explorer");
    assert.equal(f.taskButtons().length, 2);
  })
);

test(
  "Start_Menu opens from the Start_Button; Escape and outside pointerdown close it",
  withDesktop((f) => {
    const start = f.el.querySelector(".taskbar__start");
    const menu = f.el.querySelector(".start-menu");
    assert.equal(menu.hidden, true);
    start.dispatch("click");
    assert.equal(menu.hidden, false);
    f.doc.dispatch("keydown", keyEvent("Escape"));
    assert.equal(menu.hidden, true);
    assert.equal(f.doc.activeElement, start);

    start.dispatch("click");
    f.doc.dispatch("pointerdown", { target: f.iconsEl });
    assert.equal(menu.hidden, true);
  })
);

test(
  "Task_Button click cycles focus, minimize, restore",
  withDesktop((f) => {
    const wm = f.desktop.wm;
    f.icons[0].dispatch("dblclick");
    f.icons[1].dispatch("dblclick");
    const btn = f.taskBtn("app:explorer");

    btn.dispatch("click"); // unfocused -> focus
    assert.equal(wm.getState().focusedId, "app:explorer");
    assert.equal(btn.getAttribute("aria-pressed"), "true");

    btn.dispatch("click"); // focused -> minimize
    assert.equal(wm.getState().windows["app:explorer"].minimized, true);
    assert.equal(btn.getAttribute("aria-pressed"), "false");

    btn.dispatch("click"); // minimized -> restore and focus
    const s = wm.getState();
    assert.equal(s.windows["app:explorer"].minimized, false);
    assert.equal(s.focusedId, "app:explorer");
    assert.equal(btn.getAttribute("aria-pressed"), "true");
  })
);

test(
  "taskbar clock shows Oct 31",
  withDesktop((f) => {
    assert.equal(f.el.querySelector(".taskbar__date").textContent, "Oct 31");
  })
);

test(
  "Calm_Indicator flips on applyCalmMode inside the desktop",
  withDesktop((f) => {
    const calm = f.el.querySelector(".taskbar__calm");
    applyCalmMode(true);
    assert.equal(calm.getAttribute("aria-label"), "Calm Mode on");
    applyCalmMode(false);
    assert.equal(calm.getAttribute("aria-label"), "Calm Mode off");
  })
);
