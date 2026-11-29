// Unit tests for the Thought_Bubble shell in src/os/thoughtBubble.js (R2 to R5, R12.8, R12.9).
// Every test runs the real shell on tests/fakeDom.js through the shell runner of
// tests/thoughtSim.js: virtual clock, real Scare_Gate, fake store, fake Visibility_Source.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createShellSim, createVirtualClock } from "./thoughtSim.js";
import { getThought } from "../src/game/thoughts.js";
import { THOUGHT_FADE_MS } from "../src/os/thoughtBubble.js";

const DIARY = Object.freeze({ type: "diaryOpenedAfterSolve" });
const SHOWN = Object.freeze({ type: "desktopShown" });
const file = (fileId) => ({ type: "fileOpenedAfterSolve", fileId });
const text = (id) => getThought(id).text;

// [id, start time] of every bubble start, in order.
const startsOf = (sim) => sim.records.starts.map((s) => [s.id, s.t]);
// [id, close time, reason] of every close, in order.
const closesOf = (sim) => sim.records.closes.map((c) => [c.id, c.t, c.reason]);
const countStarts = (sim, id) => sim.records.starts.filter((s) => s.id === id).length;
const lastShownChange = (sim) => sim.records.shownChanges.at(-1).ids;

// Largest gap between two consecutive isTyping() calls in [from, to].
function maxTypingGap(sim, from, to) {
  const calls = sim.records.typingCalls.filter((t) => t >= from && t <= to);
  let max = 0;
  for (let i = 1; i < calls.length; i += 1) max = Math.max(max, calls[i] - calls[i - 1]);
  return { max, count: calls.length };
}

// A sim with t-diary visible from 1000 ms (trigger at 0).
function diaryVisible(options) {
  const sim = createShellSim(options);
  sim.notify(DIARY);
  sim.advanceTo(1000);
  assert.ok(sim.currentBubble(), "t-diary is visible at 1000 ms");
  return sim;
}

// --- timing ---

test("Thought_Delay: no bubble at 999 ms after a trigger, a bubble at 1000 ms", () => {
  const sim = createShellSim();
  sim.notify(DIARY);
  sim.advance(999);
  assert.equal(sim.currentBubble(), null);
  sim.advance(1);
  const el = sim.currentBubble();
  assert.ok(el);
  assert.equal(el.dataset.thoughtId, "t-diary");
  assert.deepEqual(startsOf(sim), [["t-diary", 1000]]);
});

test("a bubble stays exactly 7000 ms", () => {
  const sim = diaryVisible();
  sim.advanceTo(7999);
  assert.ok(sim.currentBubble());
  assert.deepEqual(closesOf(sim), []);
  sim.advanceTo(8000);
  assert.equal(sim.currentBubble(), null);
  assert.deepEqual(closesOf(sim), [["t-diary", 8000, "timeout"]]);
});

test("Thought_Gap: the next start is 1000 ms after a close", () => {
  const sim = createShellSim();
  sim.notify(file("door_log.csv"));
  sim.advanceTo(100);
  sim.notify(file("contacts.zip"));
  sim.advanceTo(8999);
  assert.deepEqual(startsOf(sim), [["t-doorlog", 1000]]);
  assert.deepEqual(closesOf(sim), [["t-doorlog", 8000, "timeout"]]);
  sim.advanceTo(9000);
  assert.deepEqual(startsOf(sim), [["t-doorlog", 1000], ["t-contacts", 9000]]);
});

// --- order and chaining ---

test("t-diary, then t-teamlink 1000 ms after the close", () => {
  const sim = diaryVisible();
  sim.advanceTo(8999);
  assert.equal(sim.currentBubble(), null);
  sim.advanceTo(9000);
  assert.equal(sim.currentBubble().dataset.thoughtId, "t-teamlink");
  sim.advanceTo(20000);
  assert.deepEqual(startsOf(sim), [["t-diary", 1000], ["t-teamlink", 9000]]);
  assert.deepEqual(closesOf(sim), [
    ["t-diary", 8000, "timeout"],
    ["t-teamlink", 16000, "timeout"],
  ]);
});

test("two file triggers start first in, first out", () => {
  const a = createShellSim();
  a.notify(file("door_log.csv"));
  a.advanceTo(100);
  a.notify(file("contacts.zip"));
  a.advanceTo(30000);
  assert.deepEqual(startsOf(a), [["t-doorlog", 1000], ["t-contacts", 9000], ["t-checkaddress", 17000]]);

  // Reverse order: the Follower goes to the front, before the later trigger.
  const b = createShellSim();
  b.notify(file("trace.exe"));
  b.advanceTo(100);
  b.notify(file("door_log.csv"));
  b.advanceTo(30000);
  assert.deepEqual(startsOf(b), [["t-trace", 1000], ["t-choice", 9000], ["t-doorlog", 17000]]);
});

// --- holds ---

test("dialog hold: no start while a dialog is open, a start when it closes", () => {
  const sim = createShellSim();
  sim.dialog(true);
  sim.notify(DIARY);
  sim.advanceTo(5000);
  assert.equal(sim.currentBubble(), null);
  sim.dialog(false);
  assert.deepEqual(startsOf(sim), [["t-diary", 5000]]);
});

test("typing hold: isTyping() is called at most 250 ms apart while a due Thought waits", () => {
  const sim = createShellSim();
  sim.keystroke();
  sim.notify(DIARY);
  for (let t = 2000; t <= 20000; t += 2000) {
    sim.advanceTo(t);
    sim.keystroke();
  }
  sim.advanceTo(22999);
  assert.deepEqual(startsOf(sim), []);
  sim.advanceTo(24000);
  assert.equal(sim.records.starts.length, 1);
  const start = sim.records.starts[0].t;
  assert.ok(start >= 23000 && start <= 23250, `start at ${start}`);
  const gaps = maxTypingGap(sim, 1000, start);
  assert.ok(gaps.count > 80, `isTyping() calls: ${gaps.count}`);
  assert.ok(gaps.max <= 250, `largest gap ${gaps.max}`);
});

test("a Thought waits through a 5000 ms typing hold and starts only after it ends", () => {
  const sim = createShellSim();
  sim.keystroke();
  sim.notify(DIARY);
  sim.advanceTo(1000);
  sim.keystroke();
  sim.advanceTo(2000);
  sim.keystroke(); // typing lasts until 5000
  sim.advanceTo(4999);
  assert.equal(sim.currentBubble(), null);
  sim.advanceTo(5250);
  assert.equal(sim.records.starts.length, 1);
  const start = sim.records.starts[0];
  assert.equal(start.id, "t-diary");
  assert.ok(start.t >= 5000 && start.t <= 5250, `start at ${start.t}`);
  assert.equal(start.typing, false);
});

test("a keystroke never closes a visible bubble", () => {
  const sim = diaryVisible();
  for (const t of [2000, 4000, 6000]) {
    sim.advanceTo(t);
    sim.keystroke();
    assert.ok(sim.currentBubble());
  }
  sim.advanceTo(7999);
  assert.ok(sim.currentBubble());
  sim.advanceTo(8000);
  assert.deepEqual(closesOf(sim), [["t-diary", 8000, "timeout"]]);
  assert.equal(sim.doc.listenerCount("keydown"), 0);
});

// --- hidden page ---

test("a Thought queued while hidden starts only once visible and no other hold applies", () => {
  const sim = createShellSim();
  sim.setHidden(true);
  sim.notify(DIARY);
  sim.advanceTo(10000);
  assert.equal(sim.currentBubble(), null);
  sim.dialog(true);
  sim.setHidden(false);
  sim.advanceTo(12000);
  assert.equal(sim.currentBubble(), null);
  sim.dialog(false);
  assert.deepEqual(startsOf(sim), [["t-diary", 12000]]);

  // Hidden alone: the start comes at the moment the page is visible again.
  const only = createShellSim({ hidden: true });
  only.notify(DIARY);
  only.advanceTo(5000);
  assert.equal(only.currentBubble(), null);
  only.setHidden(false);
  assert.deepEqual(startsOf(only), [["t-diary", 5000]]);
});

test("a bubble visible while hidden stays past 7000 ms and closes 7000 ms after the page is visible", () => {
  const sim = diaryVisible();
  sim.advanceTo(2000);
  sim.setHidden(true);
  sim.advanceTo(30000);
  assert.ok(sim.currentBubble());
  assert.deepEqual(closesOf(sim), []);
  sim.setHidden(false);
  sim.advanceTo(36999);
  assert.ok(sim.currentBubble());
  sim.advanceTo(37000);
  assert.deepEqual(closesOf(sim), [["t-diary", 37000, "timeout"]]);
});

test("isPageHidden() throwing counts as visible", () => {
  // Install-time read: the source says hidden but throws.
  const sim = createShellSim({ hidden: true });
  sim.setThrowing({ isPageHidden: true });
  sim.reload();
  sim.notify(DIARY);
  sim.advance(1000);
  assert.equal(sim.currentBubble().dataset.thoughtId, "t-diary");

  // A non-boolean report re-reads the source; the throw counts as visible.
  const other = diaryVisible();
  other.advanceTo(2000);
  other.setHidden(true);
  other.advanceTo(5000);
  other.setThrowing({ isPageHidden: true });
  other.reportVisibility("changed");
  other.advanceTo(11999);
  assert.ok(other.currentBubble());
  other.advanceTo(12000);
  assert.deepEqual(closesOf(other), [["t-diary", 12000, "timeout"]]);
});

// --- force close ---

test("a dialog over a visible bubble removes it at once with no is-leaving class", () => {
  const sim = diaryVisible();
  const el = sim.currentBubble();
  assert.ok(el.classList.contains("thought-bubble--fade"));
  sim.advanceTo(3000);
  sim.dialog(true);
  assert.equal(el.parentNode, null);
  assert.equal(el.classList.contains("is-leaving"), false);
  assert.deepEqual(sim.bubbleElements(), []);
  assert.deepEqual(closesOf(sim), [["t-diary", 3000, "dialog"]]);
});

test("a force-closed Thought never starts again and stays in the shown ids", () => {
  const sim = diaryVisible();
  sim.advanceTo(2000);
  sim.dialog(true);
  sim.advanceTo(2500);
  sim.dialog(false);
  sim.advanceTo(2600);
  sim.notify(DIARY);
  sim.advanceTo(11000);
  assert.ok(lastShownChange(sim).includes("t-diary"));

  sim.setProgress({ chapter1Complete: true });
  sim.reload();
  sim.notify(DIARY);
  sim.advanceTo(12000);
  sim.notify(SHOWN);
  sim.advanceTo(40000);

  assert.equal(countStarts(sim, "t-diary"), 1);
  assert.deepEqual(startsOf(sim), [["t-diary", 1000], ["t-teamlink", 3000], ["t-desktop", 13000]]);
  assert.deepEqual(lastShownChange(sim), ["t-diary", "t-teamlink", "t-desktop"]);
  assert.deepEqual(sim.result().stored.shownThoughtIds, ["t-diary", "t-teamlink", "t-desktop"]);
});

// R2.7 and R3.7: the Follower's Due_Time is the forced close plus 1000 ms, and it
// starts at the later of that time and the dialog close.
test("the Follower of a force-closed Leader starts after the dialog closes, not before close + 1000 ms", () => {
  // Dialog closes before the forced close + 1000 ms.
  const early = diaryVisible();
  early.advanceTo(2000);
  early.dialog(true);
  early.advanceTo(2500);
  early.dialog(false);
  early.advanceTo(2999);
  assert.equal(early.currentBubble(), null);
  early.advanceTo(3000);
  assert.deepEqual(startsOf(early), [["t-diary", 1000], ["t-teamlink", 3000]]);

  // Dialog closes later: the Follower starts when it closes.
  const late = diaryVisible();
  late.advanceTo(2000);
  late.dialog(true);
  late.advanceTo(6000);
  assert.equal(late.currentBubble(), null);
  late.dialog(false);
  assert.deepEqual(startsOf(late), [["t-diary", 1000], ["t-teamlink", 6000]]);
});

test("a dialog during a fade-out removes the fading element at once; the close time stays", () => {
  const sim = diaryVisible();
  const el = sim.currentBubble();
  sim.advanceTo(2000);
  sim.click();
  assert.ok(el.classList.contains("is-leaving"));
  assert.equal(el.parentNode, sim.host);
  sim.advanceTo(2100);
  sim.dialog(true);
  assert.equal(el.parentNode, null);
  assert.deepEqual(sim.bubbleElements(), []);
  sim.advanceTo(2200);
  sim.dialog(false);
  sim.advanceTo(2999);
  assert.equal(sim.currentBubble(), null);
  sim.advanceTo(3000);
  assert.deepEqual(closesOf(sim), [["t-diary", 2000, "dismiss"]]);
  assert.deepEqual(startsOf(sim), [["t-diary", 1000], ["t-teamlink", 3000]]);
});

// --- dismiss and pause ---

test("click closes the bubble", () => {
  const sim = diaryVisible();
  sim.advanceTo(2000);
  sim.click();
  assert.equal(sim.currentBubble(), null);
  assert.deepEqual(closesOf(sim), [["t-diary", 2000, "dismiss"]]);
});

test("Enter (with preventDefault) and Escape close the focused bubble", () => {
  const enter = diaryVisible();
  enter.advanceTo(2000);
  enter.focusBubble();
  const e = enter.key("Enter");
  assert.equal(e.defaultPrevented, true);
  assert.equal(enter.currentBubble(), null);
  assert.deepEqual(closesOf(enter), [["t-diary", 2000, "dismiss"]]);

  const esc = diaryVisible();
  esc.advanceTo(2000);
  esc.focusBubble();
  esc.key("Escape");
  assert.equal(esc.currentBubble(), null);
  assert.deepEqual(closesOf(esc), [["t-diary", 2000, "dismiss"]]);

  // Other keys do nothing.
  const other = diaryVisible();
  other.focusBubble();
  other.key("a");
  assert.ok(other.currentBubble());
});

test("pointerenter pauses and pointerleave starts a new full 7000 ms", () => {
  const sim = diaryVisible();
  sim.advanceTo(4000);
  sim.pointer(true);
  sim.advanceTo(20000);
  assert.ok(sim.currentBubble());
  sim.pointer(false);
  sim.advanceTo(26999);
  assert.ok(sim.currentBubble());
  sim.advanceTo(27000);
  assert.deepEqual(closesOf(sim), [["t-diary", 27000, "timeout"]]);
});

test("focusin pauses and focusout starts a new full 7000 ms", () => {
  const sim = diaryVisible();
  sim.advanceTo(4000);
  sim.focusBubble();
  sim.advanceTo(20000);
  assert.ok(sim.currentBubble());
  sim.focusOutside();
  sim.advanceTo(26999);
  assert.ok(sim.currentBubble());
  sim.advanceTo(27000);
  assert.deepEqual(closesOf(sim), [["t-diary", 27000, "timeout"]]);
});

test("closing a focused bubble returns focus to the remembered element", () => {
  const sim = createShellSim();
  sim.focusOutside();
  sim.notify(DIARY);
  sim.advanceTo(1000);
  sim.focusBubble();
  assert.equal(sim.doc.activeElement, sim.currentBubble());
  sim.key("Enter");
  assert.equal(sim.doc.activeElement, sim.outside);
  assert.deepEqual(sim.records.focusFallbacks, []);
});

test("focusFallback runs when the remembered element is disconnected", () => {
  const sim = createShellSim();
  sim.focusOutside();
  sim.notify(DIARY);
  sim.advanceTo(1000);
  sim.focusBubble();
  sim.outside.isConnected = false;
  sim.key("Escape");
  assert.equal(sim.records.focusFallbacks.length, 1);
  assert.equal(sim.doc.activeElement, sim.fallbackEl);
});

// --- accessibility and look ---

test("each Thought is announced exactly once", () => {
  const sim = diaryVisible();
  sim.advanceTo(3000);
  sim.pointer(true);
  sim.advanceTo(4000);
  sim.pointer(false);
  sim.setHidden(true);
  sim.setHidden(false);
  sim.advanceTo(30000);
  assert.deepEqual(
    sim.records.announcements.map((a) => a.text),
    [text("t-diary"), text("t-teamlink")],
  );
});

test("the bubble is a focusable note with the text in its name, text only, outside the Toast_Host", () => {
  const sim = createShellSim();
  const toastHost = sim.doc.createElement("div");
  toastHost.className = "desktop__toasts";
  sim.host.append(toastHost);
  sim.notify(DIARY);
  sim.advanceTo(1000);
  const el = sim.currentBubble();
  const all = [el, ...el.descendants()];

  assert.equal(el.getAttribute("role"), "note");
  assert.ok(all.every((n) => n.getAttribute("role") !== "status"));
  assert.ok(all.every((n) => n.getAttribute("aria-live") === null));
  assert.equal(el.getAttribute("tabindex"), "0");
  assert.ok(el.getAttribute("aria-label").includes(text("t-diary")));
  assert.equal(el.querySelector("p.thought-bubble__text").textContent, text("t-diary"));
  assert.deepEqual(el.descendants().map((n) => n.tagName), ["P"]);
  assert.equal(el.querySelectorAll("img, a, button").length, 0);
  assert.equal(el.getAttribute("title"), null);
  assert.equal(el.classList.contains("toast"), false);
  assert.equal(el.parentNode, sim.host);
  assert.equal(toastHost.contains(el), false);
  assert.equal(sim.doc.activeElement, null, "showing does not move focus");
});

// --- motion ---

test("outside Calm_Mode and Reduced_Motion the bubble fades and is removed after 300 ms", () => {
  assert.equal(THOUGHT_FADE_MS, 300);
  const sim = diaryVisible();
  const el = sim.currentBubble();
  assert.ok(el.classList.contains("thought-bubble--fade"));
  sim.advanceTo(2000);
  sim.click();
  assert.ok(el.classList.contains("is-leaving"));
  assert.equal(el.getAttribute("aria-hidden"), "true");
  assert.equal(el.getAttribute("tabindex"), "-1");
  sim.advanceTo(2299);
  assert.equal(el.parentNode, sim.host);
  sim.advanceTo(2300);
  assert.equal(el.parentNode, null);
});

for (const [name, options] of [
  ["Calm_Mode", { calm: true }],
  ["Reduced_Motion", { reducedMotion: true }],
]) {
  test(`under ${name} the bubble shows and hides at once`, () => {
    const sim = diaryVisible(options);
    const el = sim.currentBubble();
    assert.equal(el.classList.contains("thought-bubble--fade"), false);
    sim.advanceTo(2000);
    sim.click();
    assert.equal(el.parentNode, null);
    assert.equal(el.classList.contains("is-leaving"), false);
    assert.deepEqual(sim.bubbleElements(), []);
  });
}

test("Thoughts still show under Calm_Mode with the same timing", () => {
  const sim = createShellSim({ calm: true });
  sim.notify(DIARY);
  sim.advanceTo(999);
  assert.equal(sim.currentBubble(), null);
  sim.advanceTo(20000);
  assert.deepEqual(startsOf(sim), [["t-diary", 1000], ["t-teamlink", 9000]]);
  assert.deepEqual(closesOf(sim), [
    ["t-diary", 8000, "timeout"],
    ["t-teamlink", 16000, "timeout"],
  ]);
  assert.deepEqual(sim.bubbleElements(), []);
});

// --- ending rule ---

test("endingChosen while t-choice is queued gives no bubble and records t-choice", () => {
  const sim = createShellSim();
  sim.notify(file("trace.exe"));
  sim.advanceTo(8500); // t-trace closed at 8000, t-choice due at 9000
  sim.ending("A");
  assert.ok(lastShownChange(sim).includes("t-choice"));
  sim.advanceTo(30000);
  assert.deepEqual(startsOf(sim), [["t-trace", 1000]]);
  assert.deepEqual(lastShownChange(sim), ["t-trace", "t-choice"]);
  assert.deepEqual(sim.result().stored.shownThoughtIds, ["t-trace", "t-choice"]);
});

// --- destroy ---

test("destroy removes the bubble, timers, focusin listener, and the subscription", () => {
  const sim = diaryVisible();
  assert.equal(sim.doc.listenerCount("focusin"), 1);
  assert.equal(sim.visibility.subscriberCount(), 1);
  sim.advanceTo(2000);
  sim.click(); // a fading element and its timer
  sim.notify(file("door_log.csv")); // a queued Thought and a wake timer
  assert.ok(sim.clock.pending() > 0);
  sim.destroy();
  assert.deepEqual(sim.bubbleElements(), []);
  assert.equal(sim.clock.pending(), 0);
  assert.equal(sim.doc.listenerCount("focusin"), 0);
  assert.equal(sim.visibility.counts.unsubscribes, 1);
  assert.equal(sim.visibility.subscriberCount(), 0);
  const saves = sim.store.saves.length;
  sim.notify(file("contacts.zip"));
  sim.advanceTo(60000);
  assert.equal(sim.store.saves.length, saves);
  assert.deepEqual(startsOf(sim), [["t-diary", 1000]]);
});

test("nothing is saved after a late timer fires after destroy", () => {
  // clearTimer never cancels, so every timer fires late.
  const clock = createVirtualClock(0);
  const sim = createShellSim({
    clock,
    install: { setTimer: (fn, ms) => clock.setTimer(fn, ms), clearTimer: () => {} },
  });
  sim.notify(DIARY);
  sim.advanceTo(1000);
  assert.ok(sim.currentBubble());
  sim.notify(file("door_log.csv"));
  const saves = sim.store.saves.length;
  assert.equal(saves, 1);
  sim.destroy();
  assert.ok(clock.pending() > 0, "late timers are still pending");
  sim.advanceTo(60000);
  assert.equal(sim.store.saves.length, saves);
  assert.deepEqual(sim.bubbleElements(), []);
  assert.equal(sim.records.announcements.length, 1);
});

// --- errors ---

test("a throwing isTyping blocks starts until it stops throwing", () => {
  const sim = createShellSim();
  sim.setThrowing({ isTyping: true });
  sim.notify(DIARY);
  sim.advanceTo(10000);
  assert.equal(sim.currentBubble(), null);
  assert.ok(maxTypingGap(sim, 1000, 10000).max <= 250);
  sim.setThrowing({ isTyping: false });
  sim.advanceTo(10250);
  assert.equal(sim.records.starts.length, 1);
  const t = sim.records.starts[0].t;
  assert.ok(t >= 10000 && t <= 10250, `start at ${t}`);
});

for (const name of ["announce", "onShownChange"]) {
  test(`a throwing ${name} leaves the loop working`, () => {
    const sim = createShellSim();
    sim.setThrowing({ [name]: true });
    sim.notify(DIARY);
    sim.advanceTo(20000);
    assert.deepEqual(startsOf(sim), [["t-diary", 1000], ["t-teamlink", 9000]]);
    assert.deepEqual(sim.result().stored.shownThoughtIds, ["t-diary", "t-teamlink"]);
    sim.click(); // no bubble: nothing happens
    sim.notify(file("door_log.csv"));
    sim.advanceTo(21000);
    assert.equal(sim.currentBubble().dataset.thoughtId, "t-doorlog");
  });
}

test("a throwing saveProgress leaves the loop working and never shows a Thought twice", () => {
  const sim = createShellSim({ failSaves: true });
  sim.notify(DIARY);
  sim.advanceTo(20000);
  assert.deepEqual(startsOf(sim), [["t-diary", 1000], ["t-teamlink", 9000]]);
  assert.ok(sim.records.saves.length >= 2);
  assert.ok(sim.records.saves.every((s) => s.ok === false));
  assert.deepEqual(sim.result().stored.shownThoughtIds, []);

  // Same shell session: new triggers and the catch-up do not show them again.
  sim.notify(DIARY);
  sim.setProgress({ chapter1Complete: true });
  sim.notify(SHOWN);
  sim.advanceTo(40000);
  assert.deepEqual(startsOf(sim), [["t-diary", 1000], ["t-teamlink", 9000], ["t-desktop", 21000]]);
  assert.deepEqual(sim.state().shownIds, ["t-diary", "t-teamlink", "t-desktop"]);
});
