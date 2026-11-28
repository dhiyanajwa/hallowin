import { test } from "node:test";
import assert from "node:assert/strict";
import { openPuzzleDialog, CANCEL_BUTTON_LABEL } from "../src/game/puzzleDialog.js";
import { CHAPTER1_PUZZLE } from "../src/chapters/chapter1.js";

// Minimal fake DOM, enough for puzzleDialog + unlockDialog + connectRunner/connectHints.
class FakeEl {
  constructor(tag) {
    this.tagName = tag;
    this.className = "";
    this.children = [];
    this.parentNode = null;
    this.attrs = {};
    this.listeners = {};
    this._text = "";
    this.value = "";
    this.disabled = false;
    this.isConnected = true;
  }
  get textContent() {
    return this.children.length ? this.children.map((c) => c.textContent).join("") : this._text;
  }
  set textContent(v) {
    this.children = [];
    this._text = String(v);
  }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return this.attrs[k]; }
  appendChild(c) { c.parentNode = this; this.children.push(c); return c; }
  append(...cs) { cs.forEach((c) => this.appendChild(c)); }
  remove() {
    if (this.parentNode) this.parentNode.children = this.parentNode.children.filter((c) => c !== this);
    this.parentNode = null;
  }
  addEventListener(t, fn) { (this.listeners[t] ||= []).push(fn); }
  removeEventListener(t, fn) { this.listeners[t] = (this.listeners[t] || []).filter((f) => f !== fn); }
  dispatch(t, ev = {}) { (this.listeners[t] || []).forEach((fn) => fn(ev)); }
  click() { this.dispatch("click", {}); }
  focus() { this.ownerDoc.activeElement = this; }
  querySelectorAll() { return []; }
  find(pred) {
    if (pred(this)) return this;
    for (const c of this.children) {
      const r = c.find(pred);
      if (r) return r;
    }
    return null;
  }
  findAll(pred, out = []) {
    if (pred(this)) out.push(this);
    this.children.forEach((c) => c.findAll(pred, out));
    return out;
  }
}

function makeDoc() {
  const live = new FakeEl("div");
  const doc = {
    activeElement: null,
    createElement(tag) {
      const el = new FakeEl(tag);
      el.ownerDoc = doc;
      return el;
    },
    getElementById: () => live,
  };
  live.ownerDoc = doc;
  const parent = doc.createElement("div");
  return { doc, parent, live };
}

function makeRunner(stdout = "") {
  return {
    status: "ready",
    onStatusChange: null,
    calls: [],
    pending: null,
    run(code) {
      this.calls.push(code);
      return new Promise((resolve) => { this.pending = () => resolve({ stdout }); });
    },
    restart: () => Promise.resolve(),
  };
}

const hasClass = (name) => (el) => el.className.split(" ").includes(name);
const byClass = (root, name) => root.find(hasClass(name));

function open(extra = {}) {
  const { doc, parent, live } = makeDoc();
  const runner = extra.runner || makeRunner(CHAPTER1_PUZZLE.expectedOutput);
  const handle = openPuzzleDialog({
    parent,
    definition: CHAPTER1_PUZZLE,
    runner,
    doc,
    ...extra,
  });
  return { doc, parent, live, runner, handle, root: handle.dialog.element };
}

test("Cancel button is hidden without onCancel and shown with it", () => {
  const without = open();
  assert.equal(byClass(without.root, "puzzle__cancel"), null);
  const withCancel = open({ onCancel: () => {} });
  const btn = byClass(withCancel.root, "puzzle__cancel");
  assert.ok(btn);
  assert.equal(btn.textContent, CANCEL_BUTTON_LABEL);
});

test("Lesson block is shown before the prompt", () => {
  const { root } = open();
  const content = byClass(root, "puzzle");
  const classes = content.children.map((c) => c.className);
  const lessonIdx = classes.findIndex((c) => c.includes("puzzle__lesson"));
  const promptIdx = classes.findIndex((c) => c.includes("puzzle__prompt"));
  assert.ok(lessonIdx >= 0 && promptIdx >= 0);
  assert.ok(lessonIdx < promptIdx);
  const lines = byClass(content, "puzzle__lesson").children.map((c) => c.textContent);
  assert.deepEqual(lines, CHAPTER1_PUZZLE.lesson);
});

test("wrong output shows the definition's wrongText override", async () => {
  const runner = makeRunner("something else");
  let solved = 0;
  const { root } = open({ runner, onSolved: () => solved++ });
  byClass(root, "puzzle__run").click();
  runner.pending();
  await new Promise((r) => setImmediate(r));
  assert.equal(byClass(root, "puzzle__feedback").textContent, CHAPTER1_PUZZLE.wrongText);
  assert.equal(solved, 0);
});

test("correct output calls onSolved once with stdout", async () => {
  const runner = makeRunner(CHAPTER1_PUZZLE.expectedOutput);
  const results = [];
  const { root } = open({ runner, onSolved: (r) => results.push(r) });
  byClass(root, "puzzle__run").click();
  runner.pending();
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(results, [{ stdout: CHAPTER1_PUZZLE.expectedOutput }]);
});

test("a result arriving after dispose does not call onSolved", async () => {
  const runner = makeRunner(CHAPTER1_PUZZLE.expectedOutput);
  let solved = 0;
  const { root, handle } = open({ runner, onSolved: () => solved++ });
  byClass(root, "puzzle__run").click();
  handle.dispose();
  runner.pending();
  await new Promise((r) => setImmediate(r));
  assert.equal(solved, 0);
});

test("Cancel disposes the dialog and calls onCancel; late result is ignored", async () => {
  const runner = makeRunner(CHAPTER1_PUZZLE.expectedOutput);
  let solved = 0;
  let cancelled = 0;
  const { root } = open({ runner, onSolved: () => solved++, onCancel: () => cancelled++ });
  byClass(root, "puzzle__run").click();
  byClass(root, "puzzle__cancel").click();
  runner.pending();
  await new Promise((r) => setImmediate(r));
  assert.equal(cancelled, 1);
  assert.equal(solved, 0);
});

test("starter code is restored when the dialog is reopened", () => {
  const { doc, parent, runner, handle, root } = open();
  const box = byClass(root, "puzzle__code-box");
  assert.equal(box.value, CHAPTER1_PUZZLE.starterCode);
  box.value = "print(message)";
  handle.close();
  const again = openPuzzleDialog({ parent, definition: CHAPTER1_PUZZLE, runner, doc });
  const box2 = byClass(again.dialog.element, "puzzle__code-box");
  assert.equal(box2.value, CHAPTER1_PUZZLE.starterCode);
});

test("hint level is persisted under chapter1HintLevel and restored", () => {
  let store = { hintLevel: 2 };
  const load = () => store;
  const save = (p) => { store = p; };
  const { root } = open({ load, save });
  const hintBtn = byClass(root, "puzzle__hint-button");
  const hints = byClass(root, "puzzle__hints");
  assert.equal(hints.children.length, 0);
  hintBtn.click();
  assert.equal(store.chapter1HintLevel, 1);
  assert.equal(store.hintLevel, 2, "other progress fields are kept");
  hintBtn.click();
  hintBtn.click();
  hintBtn.click();
  assert.equal(store.chapter1HintLevel, 3, "capped at 3");
  assert.deepEqual(
    hints.children.map((c) => c.textContent),
    CHAPTER1_PUZZLE.hints,
  );
  const reopened = open({ load, save });
  assert.equal(byClass(reopened.root, "puzzle__hints").children.length, 3);
});

test("correct output shows and announces the definition's successText", async () => {
  const runner = makeRunner(CHAPTER1_PUZZLE.expectedOutput);
  const announced = [];
  const { root } = open({ runner, announce: (t) => announced.push(t) });
  byClass(root, "puzzle__run").click();
  runner.pending();
  await new Promise((r) => setImmediate(r));
  assert.equal(byClass(root, "puzzle__feedback").textContent, CHAPTER1_PUZZLE.successText);
  assert.equal(announced.filter((t) => t === CHAPTER1_PUZZLE.successText).length, 1);
  assert.ok(!announced.includes("Password accepted. Welcome back, Mira."));
});
