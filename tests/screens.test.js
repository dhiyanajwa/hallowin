import { test } from "node:test";
import assert from "node:assert/strict";
import { showStickyNote, NOTE_LINES, NOTE_BUTTON_LABEL, NOTE_TITLE } from "../src/apps/notes.js";
import {
  showTutorialProblem,
  connectRunner,
  handleCodeBoxKeydown,
  TUTORIAL_INITIAL_CODE,
  FEEDBACK,
} from "../src/chapters/tutorial.js";
import { showBootScreen, BLACK_MS, LOGO_MS } from "../src/os/boot.js";
import { runSuccessTransition } from "../src/os/successTransition.js";
import { playSuccessChime } from "../src/game/chime.js";

// ---------------------------------------------------------------------------
// Minimal fake DOM
// ---------------------------------------------------------------------------

class FakeElement {
  constructor(tag, doc) {
    this.tagName = tag.toUpperCase();
    this.ownerDocument = doc;
    this.children = [];
    this.parentNode = null;
    this.listeners = {};
    this.attributes = {};
    this.style = {};
    this.textContent = "";
    this.value = "";
    this.disabled = false;
    this.hidden = false;
    this.className = "";
    this.offsetWidth = 0;
    this.classList = { add() {} };
  }
  appendChild(child) {
    if (child.parentNode) child.remove();
    child.parentNode = this;
    this.children.push(child);
    return child;
  }
  append(...nodes) {
    nodes.forEach((n) => this.appendChild(n));
  }
  replaceChildren(...nodes) {
    this.children = [];
    this.append(...nodes);
  }
  remove() {
    if (!this.parentNode) return;
    this.parentNode.children = this.parentNode.children.filter((c) => c !== this);
    this.parentNode = null;
  }
  setAttribute(k, v) {
    this.attributes[k] = v;
  }
  addEventListener(type, fn) {
    (this.listeners[type] ||= []).push(fn);
  }
  removeEventListener(type, fn) {
    this.listeners[type] = (this.listeners[type] || []).filter((f) => f !== fn);
  }
  dispatch(type, event = {}) {
    (this.listeners[type] || []).slice().forEach((fn) => fn(event));
  }
  focus() {
    this.ownerDocument.activeElement = this;
  }
  descendants() {
    return this.children.flatMap((c) => [c, ...c.descendants()]);
  }
  querySelectorAll() {
    return this.descendants().filter(
      (e) => (e.tagName === "BUTTON" || e.tagName === "TEXTAREA") && !e.disabled
    );
  }
}

function makeDoc() {
  const doc = {
    activeElement: null,
    listeners: {},
    createElement: (tag) => new FakeElement(tag, doc),
    getElementById: () => liveRegion,
    addEventListener(type, fn) {
      (this.listeners[type] ||= []).push(fn);
    },
    removeEventListener(type, fn) {
      this.listeners[type] = (this.listeners[type] || []).filter((f) => f !== fn);
    },
    dispatch(type, event) {
      (this.listeners[type] || []).slice().forEach((fn) => fn(event));
    },
  };
  const liveRegion = new FakeElement("div", doc);
  doc.liveRegion = liveRegion;
  return doc;
}

function keyEvent(props) {
  return {
    key: "",
    ctrlKey: false,
    shiftKey: false,
    defaultPrevented: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
    stopPropagation() {},
    ...props,
  };
}

// ---------------------------------------------------------------------------
// Sticky_Note (Requirements 3.2, 3.3, 3.5)
// ---------------------------------------------------------------------------

test("Sticky_Note shows the exact message lines, title, and button label", () => {
  const doc = makeDoc();
  const parent = doc.createElement("div");
  const note = showStickyNote({ parent, doc, load: () => ({}), save: () => {} });

  const lines = note.element
    .descendants()
    .filter((e) => e.className === "sticky-note__line")
    .map((e) => e.textContent);
  assert.deepEqual(lines, NOTE_LINES);
  assert.equal(lines[0], "If you're reading this, you found my laptop.");
  assert.equal(lines[lines.length - 1], "P.S. Not everything I left is on the screen.");
  assert.equal(lines[lines.length - 2], "- Mira");
  assert.equal(NOTE_TITLE, "note.txt");
  assert.equal(note.button.textContent, "OK, I'll help");
  assert.equal(NOTE_BUTTON_LABEL, "OK, I'll help");
});

test("Sticky_Note moves focus to the button on open and traps Tab inside", () => {
  const doc = makeDoc();
  const parent = doc.createElement("div");
  const note = showStickyNote({ parent, doc, load: () => ({}), save: () => {} });
  assert.equal(doc.activeElement, note.button);

  // Only one focusable control, so Tab and Shift+Tab both stay on the button.
  const tab = keyEvent({ key: "Tab" });
  note.element.dispatch("keydown", tab);
  assert.equal(tab.defaultPrevented, true);
  assert.equal(doc.activeElement, note.button);
  const shiftTab = keyEvent({ key: "Tab", shiftKey: true });
  note.element.dispatch("keydown", shiftTab);
  assert.equal(shiftTab.defaultPrevented, true);
  assert.equal(doc.activeElement, note.button);
});

test("Sticky_Note button saves stickyDismissed, closes, and calls back", () => {
  const doc = makeDoc();
  const parent = doc.createElement("div");
  const saved = [];
  let dismissed = 0;
  const note = showStickyNote({
    parent,
    doc,
    load: () => ({ bootSeen: true }),
    save: (p) => saved.push(p),
    onDismiss: () => dismissed++,
  });
  note.button.dispatch("click");
  assert.equal(parent.children.length, 0);
  assert.equal(dismissed, 1);
  assert.equal(saved.length, 1);
  assert.equal(saved[0].stickyDismissed, true);
  assert.equal(saved[0].bootSeen, true);
});

// ---------------------------------------------------------------------------
// Code_Box (Requirements 4.2, 5.2)
// ---------------------------------------------------------------------------

test("Code_Box is pre-filled with print(\"___\") and focused", () => {
  const doc = makeDoc();
  const parent = doc.createElement("div");
  const ui = showTutorialProblem({ parent, doc });
  assert.equal(TUTORIAL_INITIAL_CODE, 'print("___")');
  assert.equal(ui.codeBox.value, 'print("___")');
  assert.equal(ui.getCode(), 'print("___")');
  assert.equal(doc.activeElement, ui.codeBox);
});

test("Ctrl+Enter and the Run button call the same handler with the same code", () => {
  const doc = makeDoc();
  const parent = doc.createElement("div");
  const calls = [];
  const ui = showTutorialProblem({ parent, doc, onRun: (code) => calls.push(code) });
  ui.codeBox.value = 'print("open")';

  ui.runButton.dispatch("click");
  const ev = keyEvent({ key: "Enter", ctrlKey: true });
  ui.codeBox.dispatch("keydown", ev);

  assert.equal(ev.defaultPrevented, true);
  assert.deepEqual(calls, ['print("open")', 'print("open")']);
});

test("Plain Enter does not run; every keydown notes a keystroke", () => {
  const doc = makeDoc();
  const parent = doc.createElement("div");
  const calls = [];
  let keystrokes = 0;
  const ui = showTutorialProblem({
    parent,
    doc,
    onRun: (c) => calls.push(c),
    noteKeystroke: () => keystrokes++,
  });
  ui.codeBox.dispatch("keydown", keyEvent({ key: "Enter" }));
  ui.codeBox.dispatch("keydown", keyEvent({ key: "a" }));
  assert.equal(calls.length, 0);
  assert.equal(keystrokes, 2);
});

// ---------------------------------------------------------------------------
// Feedback (Requirements 7.1, 7.4)
// ---------------------------------------------------------------------------

function makeRunner(stdout) {
  return {
    status: "ready",
    onStatusChange: null,
    run: () => Promise.resolve({ stdout }),
    restart: () => Promise.resolve(),
  };
}

test("Wrong answer shows the exact message and announces it", async () => {
  const doc = makeDoc();
  const ui = showTutorialProblem({ parent: doc.createElement("div"), doc });
  const announced = [];
  const conn = connectRunner(ui, makeRunner("close\n"), {
    announce: (t) => announced.push(t),
    doc,
  });
  await conn.run(ui.getCode());
  assert.equal(ui.feedback.textContent, "Wrong password. The laptop stays locked.");
  assert.equal(FEEDBACK.wrong, "Wrong password. The laptop stays locked.");
  assert.ok(announced.includes("Wrong password. The laptop stays locked."));
});

test("Feedback stays visible while the player edits, until the next run", async () => {
  const doc = makeDoc();
  const ui = showTutorialProblem({ parent: doc.createElement("div"), doc });
  const conn = connectRunner(ui, makeRunner("nope\n"), { doc });
  await conn.run(ui.getCode());
  const before = ui.feedback.textContent;
  assert.equal(before, FEEDBACK.wrong);

  // Editing and keystrokes do not clear the feedback.
  ui.codeBox.value = 'print("ope")';
  ui.codeBox.dispatch("keydown", keyEvent({ key: "e" }));
  ui.codeBox.dispatch("input", {});
  assert.equal(ui.feedback.textContent, before);

  // The next run replaces it.
  const second = makeRunner("open\n");
  const conn2 = connectRunner(ui, second, { doc });
  await conn2.run(ui.getCode());
  assert.equal(ui.feedback.textContent, FEEDBACK.success);
});

// ---------------------------------------------------------------------------
// Success transition, audio-blocked fallback (Requirement 9.6)
// ---------------------------------------------------------------------------

function makeTransitionFixture() {
  const doc = makeDoc();
  const root = doc.createElement("div");
  const lock = doc.createElement("div");
  root.append(lock);
  const timers = [];
  const saved = [];
  const mountDesktop = (parent) => {
    const el = doc.createElement("div");
    parent.append(el);
    return { element: el, destroy() {} };
  };
  return { doc, root, lock, timers, saved, mountDesktop };
}

test("Fade and tutorialComplete continue when the chime rejects", async () => {
  const f = makeTransitionFixture();
  const { desktop, done } = runSuccessTransition({
    root: f.root,
    lockScreenEl: f.lock,
    mountDesktop: f.mountDesktop,
    playChime: () => Promise.reject(new Error("blocked")),
    load: () => ({}),
    save: (p) => f.saved.push(p),
    setTimer: (fn, ms) => f.timers.push({ fn, ms }),
  });
  assert.ok(desktop);
  assert.equal(f.lock.style.opacity, "0");
  assert.equal(f.saved[0].tutorialComplete, true);
  assert.equal(f.timers[0].ms, 2000);
  f.timers[0].fn();
  await done;
  assert.equal(f.lock.parentNode, null);
});

test("Fade continues when the chime throws synchronously", async () => {
  const f = makeTransitionFixture();
  const { done } = runSuccessTransition({
    root: f.root,
    lockScreenEl: f.lock,
    mountDesktop: f.mountDesktop,
    playChime: () => {
      throw new Error("no audio");
    },
    load: () => ({}),
    save: (p) => f.saved.push(p),
    setTimer: (fn, ms) => f.timers.push({ fn, ms }),
  });
  assert.equal(f.lock.style.opacity, "0");
  f.timers[0].fn();
  await done;
});

test("playSuccessChime resolves false when audio is missing or suspended", async () => {
  assert.equal(await playSuccessChime({ AudioContextCtor: undefined }), false);
  class Blocked {
    constructor() {
      this.state = "suspended";
    }
    resume() {
      return Promise.resolve();
    }
    close() {
      return Promise.resolve();
    }
  }
  assert.equal(await playSuccessChime({ AudioContextCtor: Blocked }), false);
  class Throws {
    constructor() {
      throw new Error("blocked");
    }
  }
  assert.equal(await playSuccessChime({ AudioContextCtor: Throws }), false);
});

// ---------------------------------------------------------------------------
// Boot_Screen skip keys (Requirement 1.5)
// ---------------------------------------------------------------------------

function bootFixture() {
  const doc = makeDoc();
  const root = doc.createElement("div");
  const timers = [];
  let done = 0;
  const boot = showBootScreen(root, {
    doc,
    onDone: () => done++,
    setTimer: (fn, ms) => {
      const t = { fn, ms, cleared: false };
      timers.push(t);
      return t;
    },
    clearTimer: (t) => {
      if (t) t.cleared = true;
    },
  });
  return { doc, boot, timers, getDone: () => done };
}

test("Boot_Screen timing: 1s black then 3s logo, then done", () => {
  const f = bootFixture();
  assert.equal(f.timers[0].ms, BLACK_MS);
  f.timers[0].fn();
  assert.equal(f.timers[1].ms, LOGO_MS);
  assert.equal(f.getDone(), 0);
  f.timers[1].fn();
  assert.equal(f.getDone(), 1);
});

for (const key of ["Escape", "Enter"]) {
  test(`Boot_Screen skips immediately on ${key} and only once`, () => {
    const f = bootFixture();
    f.doc.dispatch("keydown", { key });
    assert.equal(f.getDone(), 1);
    assert.ok(f.timers[0].cleared);
    f.doc.dispatch("keydown", { key });
    assert.equal(f.getDone(), 1);
  });
}

test("Boot_Screen ignores other keys", () => {
  const f = bootFixture();
  f.doc.dispatch("keydown", { key: "a" });
  f.doc.dispatch("keydown", { key: " " });
  assert.equal(f.getDone(), 0);
});
