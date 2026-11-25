import { test } from "node:test";
import assert from "node:assert/strict";
import { createWindowManager, MOVE_MODE_TEXT } from "../src/os/windowManager.js";
import { STEP } from "../src/os/windowModel.js";

// Minimal fake DOM -----------------------------------------------------------

class FakeElement {
  constructor(tag, doc) {
    this.tagName = tag.toUpperCase();
    this.ownerDocument = doc;
    this.children = [];
    this.parentNode = null;
    this.listeners = {};
    this.attributes = {};
    this.dataset = {};
    this.style = {};
    this.textContent = "";
    this.className = "";
    const classes = new Set();
    this.classList = {
      toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)),
      add: (c) => classes.add(c),
    };
  }
  appendChild(child) {
    if (child.parentNode) child.parentNode.removeChild(child);
    child.parentNode = this;
    this.children.push(child);
    return child;
  }
  append(...nodes) {
    nodes.forEach((n) => this.appendChild(n));
  }
  removeChild(child) {
    this.children = this.children.filter((c) => c !== child);
    child.parentNode = null;
  }
  contains(node) {
    return node === this || this.children.some((c) => c.contains(node));
  }
  setAttribute(k, v) {
    this.attributes[k] = String(v);
  }
  removeAttribute(k) {
    delete this.attributes[k];
  }
  getAttribute(k) {
    return k in this.attributes ? this.attributes[k] : null;
  }
  querySelector() {
    return null;
  }
  addEventListener(type, fn) {
    (this.listeners[type] ||= []).push(fn);
  }
  dispatch(type, event = {}) {
    (this.listeners[type] || []).slice().forEach((fn) => fn(event));
  }
  focus() {
    this.ownerDocument.activeElement = this;
  }
}

function makeFixture() {
  const doc = {
    activeElement: null,
    body: null,
    createElement: (tag) => new FakeElement(tag, doc),
  };
  const root = doc.createElement("div");
  const layer = doc.createElement("div");
  root.append(layer);
  const announced = [];
  let fallbacks = 0;
  const wm = createWindowManager({
    layer,
    screen: () => ({ width: 1280, height: 720 }),
    announce: (t) => announced.push(t),
    doc,
    inertRoot: root,
    focusFallback: () => fallbacks++,
  });
  const el = (id) => layer.children.find((c) => c.dataset.windowId === id);
  const titlebar = (id) => el(id).children[0];
  const key = (k, props = {}) => ({
    key: k,
    shiftKey: false,
    defaultPrevented: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
    stopPropagation() {},
    ...props,
  });
  const press = (id, k, props) => {
    const tb = titlebar(id);
    const e = key(k, { target: tb, ...props });
    tb.dispatch("keydown", e);
    return e;
  };
  return { doc, root, layer, wm, announced, el, titlebar, press, fallbacks: () => fallbacks };
}

const open = (f, id) => f.wm.open({ id, title: id });

// Tests ------------------------------------------------------------------------

test("title bar is focusable with tabindex 0 (Req 6)", () => {
  const f = makeFixture();
  open(f, "a");
  assert.equal(f.titlebar("a").getAttribute("tabindex"), "0");
  assert.equal(f.doc.activeElement, f.titlebar("a"));
});

test("Enter on the title bar enters move mode and announces it", () => {
  const f = makeFixture();
  open(f, "a");
  const e = f.press("a", "Enter");
  assert.equal(e.defaultPrevented, true);
  assert.ok(f.announced.includes(MOVE_MODE_TEXT));
  assert.ok(f.el("a").classList); // rendered
});

test("arrow keys in move mode change the rect through the model", () => {
  const f = makeFixture();
  open(f, "a");
  const before = { ...f.wm.getState().windows.a };
  f.press("a", "Enter");
  f.press("a", "ArrowRight");
  f.press("a", "ArrowDown");
  const mid = f.wm.getState().windows.a;
  assert.equal(mid.x, before.x + STEP);
  assert.equal(mid.y, before.y + STEP);
  assert.equal(f.el("a").style.left, mid.x + "px");

  f.press("a", "ArrowRight", { shiftKey: true });
  assert.equal(f.wm.getState().windows.a.w, before.w + STEP);

  f.press("a", "Enter"); // leave move mode
  f.press("a", "ArrowRight");
  assert.equal(f.wm.getState().windows.a.x, mid.x);
});

test("arrow keys do nothing outside move mode", () => {
  const f = makeFixture();
  open(f, "a");
  const before = { ...f.wm.getState().windows.a };
  f.press("a", "ArrowLeft");
  assert.deepEqual(f.wm.getState().windows.a, before);
});

test("Escape in normal mode does not close the window", () => {
  const f = makeFixture();
  open(f, "a");
  f.press("a", "Escape");
  assert.ok(f.wm.getState().windows.a);
  assert.equal(f.layer.children.length, 1);
});

test("setInert toggles inert and aria-hidden on the container", () => {
  const f = makeFixture();
  f.wm.setInert(true);
  assert.equal(f.root.getAttribute("inert"), "");
  assert.equal(f.root.getAttribute("aria-hidden"), "true");
  f.wm.setInert(false);
  assert.equal(f.root.getAttribute("inert"), null);
  assert.equal(f.root.getAttribute("aria-hidden"), null);
});

test("closing a window focuses the next window, then the fallback", () => {
  const f = makeFixture();
  open(f, "a");
  open(f, "b");
  assert.equal(f.doc.activeElement, f.titlebar("b"));
  f.wm.close("b");
  assert.equal(f.doc.activeElement, f.titlebar("a"));
  assert.equal(f.fallbacks(), 0);
  f.wm.close("a");
  assert.equal(f.fallbacks(), 1);
  assert.equal(f.layer.children.length, 0);
});
