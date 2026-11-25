import { test } from "node:test";
import assert from "node:assert/strict";
import {
  TASKBAR_HEIGHT,
  MIN_W,
  MIN_H,
  CASCADE,
  workArea,
  createState,
  openWindow,
  focusWindow,
  closeWindow,
  minimizeWindow,
  resizeWindow,
  reclampAll,
  taskbarClick,
} from "../src/os/windowModel.js";

const screen = { width: 1280, height: 720 };

test("workArea subtracts the taskbar", () => {
  assert.deepEqual(workArea(screen), { x: 0, y: 0, w: 1280, h: 720 - TASKBAR_HEIGHT });
});

test("cascade offsets each new window and wraps inside the work area", () => {
  const small = { width: 500, height: 400 };
  const area = workArea(small);
  let s = createState();
  const xs = [];
  for (let i = 0; i < 12; i++) {
    s = openWindow(s, { id: `w${i}`, title: "t", w: MIN_W, h: MIN_H }, small);
    const win = s.windows[`w${i}`];
    xs.push(win.x);
    assert.ok(win.x >= 0 && win.x + win.w <= area.w);
    assert.ok(win.y >= 0 && win.y + win.h <= area.h);
  }
  assert.equal(xs[1] - xs[0], CASCADE);
  assert.ok(xs.some((x, i) => i > 0 && x < xs[i - 1]), "positions wrap");
});

test("opening an existing id focuses it instead of adding another", () => {
  let s = createState();
  s = openWindow(s, { id: "a", title: "A" }, screen);
  s = openWindow(s, { id: "b", title: "B" }, screen);
  s = minimizeWindow(s, "a");
  s = openWindow(s, { id: "a", title: "A" }, screen);
  assert.deepEqual(s.order, ["b", "a"]);
  assert.equal(s.focusedId, "a");
  assert.equal(s.windows.a.minimized, false);
});

test("minimize refocuses the next topmost visible window", () => {
  let s = createState();
  s = openWindow(s, { id: "a", title: "A" }, screen);
  s = openWindow(s, { id: "b", title: "B" }, screen);
  s = openWindow(s, { id: "c", title: "C" }, screen);
  s = minimizeWindow(s, "c");
  assert.equal(s.focusedId, "b");
  s = minimizeWindow(s, "b");
  assert.equal(s.focusedId, "a");
  s = minimizeWindow(s, "a");
  assert.equal(s.focusedId, null);
});

test("closing the last window gives focusedId null", () => {
  let s = openWindow(createState(), { id: "a", title: "A" }, screen);
  s = closeWindow(s, "a");
  assert.equal(s.focusedId, null);
  assert.deepEqual(s.order, []);
});

test("unknown ids return the same state", () => {
  const s = openWindow(createState(), { id: "a", title: "A" }, screen);
  assert.equal(focusWindow(s, "x"), s);
  assert.equal(closeWindow(s, "x"), s);
  assert.equal(minimizeWindow(s, "x"), s);
  assert.equal(taskbarClick(s, "x"), s);
  assert.equal(resizeWindow(s, "x", "e", 5, 5, screen), s);
});

test("taskbar click minimizes the focused window and restores a minimized one", () => {
  let s = openWindow(createState(), { id: "a", title: "A" }, screen);
  s = taskbarClick(s, "a");
  assert.equal(s.windows.a.minimized, true);
  s = taskbarClick(s, "a");
  assert.equal(s.windows.a.minimized, false);
  assert.equal(s.focusedId, "a");
});

test("tiny screen shrinks windows to the work area", () => {
  let s = openWindow(createState(), { id: "a", title: "A", w: 800, h: 600 }, screen);
  const tiny = { width: 300, height: 200 };
  s = reclampAll(s, tiny);
  const area = workArea(tiny);
  const win = s.windows.a;
  assert.deepEqual({ x: win.x, y: win.y, w: win.w, h: win.h }, { x: 0, y: 0, w: area.w, h: area.h });
});

test("resizing from the n edge anchors the bottom edge", () => {
  let s = openWindow(createState(), { id: "a", title: "A", w: 600, h: 400 }, screen);
  const before = s.windows.a;
  s = resizeWindow(s, "a", "n", 0, 50, screen);
  const win = s.windows.a;
  assert.equal(win.y + win.h, before.y + before.h);
  assert.equal(win.h, before.h - 50);
  // shrinking past the minimum must not push the window
  s = resizeWindow(s, "a", "n", 0, 5000, screen);
  assert.equal(s.windows.a.h, MIN_H);
  assert.equal(s.windows.a.y + s.windows.a.h, before.y + before.h);
});

test("resizing from the w edge anchors the right edge", () => {
  let s = openWindow(createState(), { id: "a", title: "A", w: 600, h: 400 }, screen);
  const before = s.windows.a;
  s = resizeWindow(s, "a", "w", 40, 0, screen);
  assert.equal(s.windows.a.x + s.windows.a.w, before.x + before.w);
  assert.equal(s.windows.a.w, before.w - 40);
  s = resizeWindow(s, "a", "w", 5000, 0, screen);
  assert.equal(s.windows.a.w, MIN_W);
  assert.equal(s.windows.a.x + s.windows.a.w, before.x + before.w);
});
