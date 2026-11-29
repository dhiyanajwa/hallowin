// Example-based tests for the Fullscreen_Toggle (src/os/fullscreen.js).
// Each test builds its own toggle on its own fake document, so tests stay isolated.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createFullscreenToggle,
  FULLSCREEN_LABEL,
  FULLSCREEN_UNAVAILABLE_TEXT,
} from "../src/os/fullscreen.js";
import { makeFullscreenDoc, makeAnnouncer } from "./fakeFullscreen.js";

// Builds a fake fullscreen document plus a toggle with a recording announcer.
function setup(opts = {}) {
  const fs = makeFullscreenDoc(opts);
  const announcer = makeAnnouncer();
  const toggle = createFullscreenToggle({ doc: fs.doc, announce: announcer.announce });
  return { fs, announcer, toggle };
}

// Asserts the visible text, aria-pressed and the constant name of a button.
function assertShows(button, on) {
  assert.equal(button.getAttribute("aria-pressed"), String(on));
  assert.equal(button.textContent, on ? "Full screen: On" : "Full screen: Off");
  assert.equal(button.getAttribute("aria-label"), "Full screen");
}

// **Validates: Requirements 1.4, 7.4**
test("a document already in full screen renders On with zero API calls", () => {
  const { fs, toggle } = setup({ fullscreen: true });
  const button = toggle.createButton();
  assertShows(button, true);
  assert.equal(fs.callCount(), 0);
});

// **Validates: Requirements 3.3, 3.4, 3.5**
test("label and aria-pressed match both states, the name stays constant", () => {
  const { fs, toggle } = setup();
  const button = toggle.createButton();
  assert.equal(FULLSCREEN_LABEL, "Full screen");
  assertShows(button, false);
  button.dispatch("click");
  fs.acceptPending();
  assertShows(button, true);
  button.dispatch("click");
  fs.acceptPending();
  assertShows(button, false);
});

// **Validates: Requirements 2.1, 2.2, 2.4**
test("click while off requests on documentElement, click while on exits on the document", () => {
  const { fs, toggle } = setup();
  const button = toggle.createButton();

  button.dispatch("click");
  // Recorded synchronously inside the click dispatch (user gesture).
  assert.equal(fs.callCount(), 1);
  assert.equal(fs.calls[0].kind, "enter");
  assert.equal(fs.calls[0].method, "requestFullscreen");
  assert.equal(fs.calls[0].thisArg, fs.doc.documentElement);
  fs.acceptPending();

  button.dispatch("click");
  assert.equal(fs.callCount(), 2);
  assert.equal(fs.calls[1].kind, "exit");
  assert.equal(fs.calls[1].method, "exitFullscreen");
  assert.equal(fs.calls[1].thisArg, fs.doc);
});

// **Validates: Requirements 2.4**
test("the request is made inside the click listener, not later", () => {
  const { fs, toggle } = setup();
  const button = toggle.createButton();
  let countDuringClick = -1;
  // Registered after the toggle's listener, so it runs right after it in the same dispatch.
  button.addEventListener("click", () => {
    countDuringClick = fs.callCount("enter");
  });
  button.dispatch("click");
  assert.equal(countDuringClick, 1);
});

// **Validates: Requirements 3.2**
test("a browser-initiated exit flips every mounted button to off", () => {
  const { fs, toggle } = setup({ fullscreen: true });
  const a = toggle.createButton({ className: "control-button fullscreen-toggle" });
  const b = toggle.createButton({ className: "taskbar__btn taskbar__fullscreen" });
  assertShows(a, true);
  assertShows(b, true);
  assert.equal(fs.browserExit(), true);
  assertShows(a, false);
  assertShows(b, false);
  assert.equal(fs.callCount(), 0);
});

// **Validates: Requirements 2.3**
test("a click while a request is pending makes no second call", () => {
  const { fs, toggle } = setup();
  const a = toggle.createButton();
  const b = toggle.createButton();
  a.dispatch("click");
  a.dispatch("click");
  b.dispatch("click");
  assert.equal(fs.callCount(), 1);
  assert.equal(fs.outstandingCount(), 1);
  // Once the browser answers, a new click works again.
  fs.acceptPending();
  b.dispatch("click");
  assert.equal(fs.callCount(), 2);
  assert.equal(fs.calls[1].kind, "exit");
});

// **Validates: Requirements 4.3**
test("one rejected enter request announces the exact text once and leaves buttons off", async () => {
  const { fs, announcer, toggle } = setup();
  const a = toggle.createButton();
  const b = toggle.createButton();
  a.dispatch("click");
  fs.rejectPendingBoth();
  await fs.flush();
  assert.deepEqual(announcer.texts, [FULLSCREEN_UNAVAILABLE_TEXT]);
  assert.equal(FULLSCREEN_UNAVAILABLE_TEXT, "Full screen is not available here.");
  assertShows(a, false);
  assertShows(b, false);
  // The request ended, so the next click makes a fresh call.
  b.dispatch("click");
  assert.equal(fs.callCount("enter"), 2);
});

// **Validates: Requirements 4.3**
test("the default announcer writes the text once to the shared live region", async () => {
  const fs = makeFullscreenDoc();
  const toggle = createFullscreenToggle({ doc: fs.doc });
  const button = toggle.createButton();
  button.dispatch("click");
  fs.rejectPendingPromise();
  await fs.flush();
  assert.equal(fs.announcementCount("Full screen is not available here."), 1);
  assertShows(button, false);
});

// **Validates: Requirements 4.4**
test("a rejected exit request re-renders the current state with no announcement", async () => {
  const { fs, announcer, toggle } = setup({ fullscreen: true });
  const button = toggle.createButton();
  button.dispatch("click");
  assert.equal(fs.calls[0].kind, "exit");
  fs.rejectPendingPromise();
  await fs.flush();
  assert.deepEqual(announcer.texts, []);
  assertShows(button, true);
  // Not pending any more.
  button.dispatch("click");
  assert.equal(fs.callCount("exit"), 2);
});

// **Validates: Requirements 4.1**
test("an unsupported document gives a hidden button and no listeners", () => {
  for (const mode of ["unsupported", "none"]) {
    const { fs, toggle } = setup({ mode });
    const button = toggle.createButton();
    assert.equal(toggle.isSupported(), false, mode);
    assert.equal(button.hidden, true, mode);
    assert.equal(fs.fullscreenListenerCount(), 0, mode);
  }
});

// **Validates: Requirements 4.1**
test("webkit-only support is detected and used", () => {
  const { fs, toggle } = setup({ mode: "webkit" });
  const button = toggle.createButton();
  assert.equal(toggle.isSupported(), true);
  assert.equal(button.hidden, false);
  button.dispatch("click");
  assert.equal(fs.calls[0].method, "webkitRequestFullscreen");
  fs.acceptPending();
  assertShows(button, true);
  button.dispatch("click");
  assert.equal(fs.calls[1].method, "webkitExitFullscreen");
});

// **Validates: Requirements 5.1, 5.2, 6.1**
test("the button is a native button with only a click listener", () => {
  const { toggle } = setup();
  const button = toggle.createButton();
  assert.equal(button.tagName, "BUTTON");
  assert.equal(button.type, "button");
  assert.equal(button.getAttribute("tabindex"), null);
  assert.deepEqual(
    Object.keys(button.listeners).filter((t) => button.listeners[t].length > 0),
    ["click"],
  );
  assert.equal(button.listeners.click.length, 1);
  assert.equal((button.listeners.keydown || []).length, 0);
});

// **Validates: Requirements 5.7**
test("the button holds text only, with no product names", () => {
  const { fs, toggle } = setup();
  const button = toggle.createButton();
  const banned = /microsoft|windows|edge|xbox|office/i;
  assert.equal(button.children.length, 0);
  const texts = [button.textContent, button.getAttribute("aria-label")];
  button.dispatch("click");
  fs.acceptPending();
  assert.equal(button.children.length, 0);
  texts.push(button.textContent, FULLSCREEN_UNAVAILABLE_TEXT);
  for (const t of texts) assert.doesNotMatch(t, banned);
});

// **Validates: Requirements 5.3**
test("a fullscreenchange leaves focus where it was", () => {
  const { fs, toggle } = setup();
  const button = toggle.createButton();
  const other = fs.doc.createElement("button");
  fs.doc.body.append(button, other);

  other.focus();
  fs.setFullscreen(true, { fire: true });
  assert.equal(fs.doc.activeElement, other);

  button.focus();
  fs.browserExit();
  assert.equal(fs.doc.activeElement, button);
});

// **Validates: Requirements 1.5, 6.1**
test("mounting adds no keydown listener and listeners return to zero after release", () => {
  const { fs, toggle } = setup();
  assert.equal(fs.fullscreenListenerCount(), 0);
  const a = toggle.createButton();
  const b = toggle.createButton();
  assert.ok(fs.fullscreenListenerCount() > 0);
  assert.equal(fs.keydownListenerCount(), 0);

  toggle.releaseButton(a);
  assert.ok(fs.fullscreenListenerCount() > 0);
  toggle.releaseButton(b);
  assert.equal(fs.fullscreenListenerCount(), 0);
  assert.equal(fs.keydownListenerCount(), 0);
  assert.equal((a.listeners.click || []).length, 0);
  assert.deepEqual(toggle.getButtons(), []);
  // Releasing twice is a no-op.
  toggle.releaseButton(a);
  assert.equal(fs.fullscreenListenerCount(), 0);
});

// **Validates: Requirements 1.5**
test("a released button no longer changes", () => {
  const { fs, toggle } = setup();
  const kept = toggle.createButton();
  const released = toggle.createButton();
  toggle.releaseButton(released);
  fs.setFullscreen(true, { fire: true });
  assertShows(kept, true);
  assertShows(released, false);
});

// **Validates: Requirements 2.5, 1.4**
test("replacing a button while on makes no exit call and the new button shows On", () => {
  const { fs, toggle } = setup();
  const first = toggle.createButton();
  first.dispatch("click");
  fs.acceptPending();
  assertShows(first, true);

  // Screen change: the old controls go away and new ones are mounted.
  toggle.releaseButton(first);
  const second = toggle.createButton();
  assert.equal(fs.callCount("exit"), 0);
  assert.equal(fs.isFullscreen(), true);
  assertShows(second, true);
});
