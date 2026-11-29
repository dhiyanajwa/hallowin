import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { FILES, LATE_FILES } from "../src/game/files.js";
import { createShellSim, createDueTracker } from "./thoughtSim.js";

// Feature: hallowin-inner-thoughts, Property 3: Holds are respected and the visible time pauses
// **Validates: Requirements 2.9, 2.10, 3.1, 3.2, 3.3, 3.4, 3.9, 3.10, 3.11, 3.13, 3.19, 4.2, 4.3, 4.4, 4.10**

const RUNS = { numRuns: 250 };

// Requirement constants, written here so the checks do not read the engine.
const VISIBLE_MS = 7000; // Thought_Visible_Time
const GAP_MS = 1000; // Thought_Gap
const RECHECK_MS = 250; // Typing_Recheck
const TYPING_WINDOW_MS = 3000; // Scare_Gate typing window after a keystroke
const DRAIN_MS = 200000; // long enough for all twelve Thoughts to show and close

// Literal copy of the R1.1 triggers and Leaders.
const TRIGGER_OF_FILE = Object.freeze({
  "messages.db": "t-messages",
  "contacts.zip": "t-contacts",
  "Private/": "t-private",
  "door_log.csv": "t-doorlog",
  "trace.exe": "t-trace",
});
const FOLLOWER_OF = Object.freeze({
  "t-diary": "t-teamlink",
  "t-messages": "t-underneath",
  "t-contacts": "t-checkaddress",
  "t-private": "t-lookdeeper",
  "t-trace": "t-choice",
});

const STORY_FILE_IDS = [...FILES, ...LATE_FILES].map((file) => file.id);

// --- generators ---

const dtArb = fc.oneof(
  { arbitrary: fc.constantFrom(0, 1, 249, 250, 251, 999, 1000, 1001, 2999, 3000, 3001, 6999, 7000, 7001), weight: 3 },
  { arbitrary: fc.integer({ min: 0, max: 3000 }), weight: 4 },
  { arbitrary: fc.integer({ min: 0, max: 12000 }), weight: 1 },
);

const fileIdArb = fc.oneof(
  { arbitrary: fc.constantFrom(...STORY_FILE_IDS, "thoughts.txt"), weight: 5 },
  { arbitrary: fc.string(), weight: 1 },
);

const triggerEvent = fc.oneof(
  { arbitrary: fc.constant({ type: "desktopShown" }), weight: 1 },
  { arbitrary: fc.constant({ type: "diaryOpenedAfterSolve" }), weight: 2 },
  { arbitrary: fileIdArb.map((fileId) => ({ type: "fileOpenedAfterSolve", fileId })), weight: 3 },
);

const one = (kind, valueArb) =>
  fc.tuple(dtArb, valueArb).map(([dt, value]) => [{ dt, kind, value }]);

// One timeline group: a list of { dt, kind, value } entries, one action each, so a
// setting that must come before a timer has its own entry.
const group = fc.oneof(
  { arbitrary: dtArb.map((dt) => [{ dt, kind: "wait" }]), weight: 2 },
  { arbitrary: one("trigger", triggerEvent), weight: 5 },
  { arbitrary: one("dialog", fc.boolean()), weight: 2 },
  {
    // A dialog opens and closes again.
    arbitrary: fc.tuple(dtArb, dtArb).map(([dt1, dt2]) => [
      { dt: dt1, kind: "dialog", value: true },
      { dt: dt2, kind: "dialog", value: false },
    ]),
    weight: 2,
  },
  {
    // A trigger, then a dialog opening near the bubble's timeout (often during the fade-out).
    arbitrary: fc.tuple(triggerEvent, fc.integer({ min: -100, max: 400 }), dtArb).map(([event, x, dt]) => [
      { dt: 0, kind: "trigger", value: event },
      { dt: 1000 + VISIBLE_MS + x, kind: "dialog", value: true },
      { dt, kind: "dialog", value: false },
    ]),
    weight: 2,
  },
  { arbitrary: one("keystroke", fc.constant(true)), weight: 2 },
  {
    // A burst of typing that keeps the Typing_Window open for a while.
    arbitrary: fc.array(fc.integer({ min: 0, max: 900 }), { minLength: 2, maxLength: 8 })
      .map((dts) => dts.map((dt) => ({ dt, kind: "keystroke", value: true }))),
    weight: 2,
  },
  { arbitrary: one("hidden", fc.boolean()), weight: 3 },
  { arbitrary: one("pointer", fc.boolean()), weight: 3 },
  { arbitrary: one("focus", fc.constantFrom("bubble", "outside", "none")), weight: 3 },
  { arbitrary: one("calm", fc.boolean()), weight: 2 },
  { arbitrary: one("reducedMotion", fc.boolean()), weight: 2 },
);

const timelineArb = fc.array(group, { maxLength: 40, size: "medium" }).map((groups) => groups.flat());

const mostlyFalse = fc.oneof({ arbitrary: fc.constant(false), weight: 3 }, { arbitrary: fc.constant(true), weight: 1 });

const optionsArb = fc.record({
  start: fc.oneof(fc.constant(0), fc.integer({ min: 0, max: 1_000_000 }), fc.constant(1_700_000_000_000)),
  hidden: mostlyFalse,
  calm: fc.boolean(),
  reducedMotion: fc.boolean(),
});

// Ends every hold, then lets the queue drain.
const DRAIN = Object.freeze([
  { dt: 0, kind: "dialog", value: false },
  { dt: 0, kind: "hidden", value: false },
  { dt: 0, kind: "pointer", value: false },
  { dt: 0, kind: "focus", value: "outside" },
  { dt: DRAIN_MS, kind: "wait" },
]);

// Same timeline with every Calm_Mode and Reduced_Motion value flipped.
function flipMotion(timeline, options) {
  const flipped = timeline.map((e) =>
    e.kind === "calm" || e.kind === "reducedMotion" ? { ...e, value: !e.value } : e,
  );
  return [flipped, { ...options, calm: !options.calm, reducedMotion: !options.reducedMotion }];
}

// Thought ids the timeline's triggers lead to (each Trigger_Thought and its Follower).
function expectedIds(timeline) {
  const ids = new Set();
  for (const e of timeline) {
    if (e.kind !== "trigger") continue;
    let id = null;
    if (e.value.type === "desktopShown") id = "t-desktop";
    else if (e.value.type === "diaryOpenedAfterSolve") id = "t-diary";
    else if (Object.prototype.hasOwnProperty.call(TRIGGER_OF_FILE, e.value.fileId)) id = TRIGGER_OF_FILE[e.value.fileId];
    if (id === null) continue;
    ids.add(id);
    if (FOLLOWER_OF[id]) ids.add(FOLLOWER_OF[id]);
  }
  return ids;
}

// Coverage counters, so the property cannot pass on timelines that never reach a case.
const seen = { pausedThenTimeout: 0, fadingRemovedByDialog: 0, dialogClose: 0, typingOnly: 0, hiddenStartWait: 0 };

// --- the run with its live checks ---

// Runs one timeline on the shell and checks every start, close, and action as it
// happens against an independent model of the Bubble_Pause (pointer, focus, hidden).
function runChecked(timeline, options) {
  const sim = createShellSim({
    start: options.start,
    hidden: options.hidden,
    calm: options.calm,
    reducedMotion: options.reducedMotion,
  });
  const r = sim.records;
  const model = {
    visible: null, // { id, el, t, runFrom } with runFrom null while paused
    hidden: options.hidden,
    pointerIn: false,
    focusIn: false,
    dialogOpening: false,
    paused: false, // the current bubble has been paused since its start
    seenStarts: 0,
    seenCloses: 0,
  };
  const now = () => sim.clock.now();

  // R3.1 to R3.3: no start under a hold; R2.11: one bubble at a time.
  function onStart(s) {
    const at = `${s.id} at t=${s.t}`;
    assert.equal(s.dialogOpen, false, `${at} started while a dialog was open`);
    assert.equal(s.typing, false, `${at} started while isTyping() was true`);
    assert.equal(s.hidden, false, `${at} started while the page was hidden`);
    assert.equal(model.visible, null, `${at} started while ${model.visible && model.visible.id} was visible`);
    model.visible = { id: s.id, el: s.el, t: s.t, runFrom: s.t };
    model.pointerIn = false;
    model.focusIn = false;
    model.paused = false;
  }

  // R3.4: dialog closes only from a dialogOpened; R3.10, R4.2, R4.3: timeout closes
  // never while paused and never before a full unpaused Thought_Visible_Time.
  function onClose(c) {
    const at = `${c.id} closed (${c.reason}) at t=${c.t}`;
    assert.ok(model.visible && model.visible.id === c.id, `${at} without being visible`);
    assert.ok(c.reason === "timeout" || c.reason === "dialog", `${at}: unexpected reason`);
    if (c.reason === "dialog") {
      assert.ok(model.dialogOpening, `${at} without a dialog opening`);
    } else {
      assert.equal(model.hidden, false, `${at} while the page was hidden`);
      assert.equal(model.pointerIn, false, `${at} while the pointer was inside`);
      assert.equal(model.focusIn, false, `${at} while focus was inside`);
      const runFrom = model.visible.runFrom;
      assert.ok(runFrom !== null, `${at} during a Bubble_Pause`);
      assert.ok(c.t - runFrom >= VISIBLE_MS, `${at}, only ${c.t - runFrom} ms after its run began at ${runFrom}`);
      if (model.paused) seen.pausedThenTimeout += 1;
    }
    model.visible = null;
    model.pointerIn = false;
    model.focusIn = false;
  }

  // Applies new start and close records in seq order.
  function sync() {
    const fresh = [
      ...r.starts.slice(model.seenStarts).map((s) => ({ rec: s, start: true })),
      ...r.closes.slice(model.seenCloses).map((c) => ({ rec: c, start: false })),
    ].sort((a, b) => a.rec.seq - b.rec.seq);
    model.seenStarts = r.starts.length;
    model.seenCloses = r.closes.length;
    for (const { rec, start } of fresh) (start ? onStart : onClose)(rec);
  }

  // Updates the Bubble_Pause after an action. R4.4: a pause end starts a new full run.
  // R4.2: an unpaused bubble is never still visible at its expiry.
  function updatePause() {
    const v = model.visible;
    assert.equal(sim.currentBubble(), v ? v.el : null, "the DOM bubble differs from the model");
    if (!v) return;
    const active = sim.doc.activeElement;
    model.focusIn = !!active && v.el.contains(active);
    const paused = model.hidden || model.pointerIn || model.focusIn;
    if (paused) {
      v.runFrom = null;
      model.paused = true;
    } else if (v.runFrom === null) {
      v.runFrom = now();
    } else {
      assert.ok(now() < v.runFrom + VISIBLE_MS, `${v.id} still visible at t=${now()}, run began at ${v.runFrom}`);
    }
  }

  function act(e) {
    sim.advance(e.dt);
    sync();
    updatePause();
    switch (e.kind) {
      case "trigger":
        sim.notify(e.value);
        break;
      case "dialog": {
        if (e.value) {
          const fading = sim.bubbleElements().some((el) => el.classList.contains("is-leaving"));
          model.dialogOpening = true;
          sim.dialog(true);
          sync();
          model.dialogOpening = false;
          // R3.4, R3.8: no bubble element is left, fading or not.
          assert.equal(sim.bubbleElements().length, 0, `a bubble element is left after dialogOpened at t=${now()}`);
          if (fading) seen.fadingRemovedByDialog += 1;
        } else {
          sim.dialog(false);
        }
        break;
      }
      case "keystroke": {
        // R3.9: a keystroke never closes a bubble.
        const before = sim.currentBubble();
        const closes = r.closes.length;
        sim.keystroke();
        sync();
        assert.equal(r.closes.length, closes, `a keystroke at t=${now()} closed a bubble`);
        assert.equal(sim.currentBubble(), before, `a keystroke at t=${now()} changed the bubble`);
        break;
      }
      case "hidden":
        sim.setHidden(e.value);
        model.hidden = e.value;
        break;
      case "pointer": {
        const before = model.visible;
        const dispatched = sim.pointer(e.value);
        if (dispatched && before) model.pointerIn = e.value;
        break;
      }
      case "focus":
        if (e.value === "bubble") sim.focusBubble();
        else if (e.value === "outside") sim.focusOutside();
        else sim.moveFocus(null);
        break;
      case "calm":
        sim.setCalm(e.value);
        break;
      case "reducedMotion":
        sim.setReducedMotion(e.value);
        break;
      default:
        break;
    }
    sync();
    updatePause();
  }

  for (const e of timeline) act(e);
  for (const e of DRAIN) act(e);
  return sim;
}

// --- checks after the run ---

// R2.10, R3.11: no held Thought is lost. After every hold ends, each triggered
// Thought (and its Follower) has started, and nothing else has.
function checkAllShown(sim, timeline) {
  const started = sim.records.starts.map((s) => s.id);
  assert.equal(new Set(started).size, started.length, `a Thought started twice: ${started.join(", ")}`);
  assert.deepEqual(new Set(started), expectedIds(timeline), "started Thoughts differ from the triggered ones");
  assert.equal(sim.state().queue.length, 0, "the queue is not empty after the drain");
  assert.equal(sim.currentBubble(), null, "a bubble is still visible after the drain");
}

// Snapshots of the hold inputs after the last record of each time, built from the
// sim's records and the independent Due_Time tracker (no engine state).
function holdSnapshots(sim, options) {
  const r = sim.records;
  const tracker = createDueTracker([]);
  const items = [
    ...r.notified.map((n) => ({ kind: "notify", t: n.t, seq: n.seq, event: n.event })),
    ...r.starts.map((s) => ({ kind: "start", t: s.t, seq: s.seq, id: s.id })),
    ...r.closes.map((c) => ({ kind: "close", t: c.t, seq: c.seq, id: c.id, reason: c.reason })),
    ...r.dialogs.map((d) => ({ kind: "dialog", t: d.t, seq: d.seq, open: d.open })),
    ...r.visibilityChanges.map((v) => ({ kind: "hidden", t: v.t, seq: v.seq, hidden: v.hidden })),
  ].sort((a, b) => a.seq - b.seq);

  const s = { visible: false, dialog: false, hidden: options.hidden, gapEnd: -Infinity };
  const minDue = () => {
    const due = tracker.offers.filter((o) => !tracker.isShown(o.id)).map((o) => o.dueAt);
    return due.length > 0 ? Math.min(...due) : Infinity;
  };
  const snaps = [{ t: options.start, ...s, minDue: Infinity }];
  items.forEach((item, i) => {
    if (item.kind === "notify") tracker.noteEvent(item.event, item.t, item.seq, {});
    else if (item.kind === "start") {
      tracker.noteStart(item.id, item.t, item.seq);
      s.visible = true;
    } else if (item.kind === "close") {
      tracker.noteClose(item.id, item.t, item.seq, item.reason);
      s.visible = false;
      s.gapEnd = item.t + GAP_MS;
    } else if (item.kind === "dialog") s.dialog = item.open;
    else s.hidden = item.hidden;
    const next = items[i + 1];
    if (!next || next.t !== item.t) snaps.push({ t: item.t, ...s, minDue: minDue() });
  });
  return snaps;
}

// Intervals [A, B) where typing is the only Thought_Hold and a queued Thought is
// past its Due_Time and the Thought_Gap (R3.13).
function typingOnlyIntervals(sim, options) {
  const snaps = holdSnapshots(sim, options);
  const keys = sim.records.keystrokes;
  const end = sim.clock.now();
  const typingAt = (t) => keys.some((k) => k <= t && t < k + TYPING_WINDOW_MS);
  const points = new Set([end]);
  for (const snap of snaps) {
    points.add(snap.t);
    if (Number.isFinite(snap.minDue)) points.add(snap.minDue);
    if (Number.isFinite(snap.gapEnd)) points.add(snap.gapEnd);
  }
  for (const k of keys) points.add(k).add(k + TYPING_WINDOW_MS);
  const sorted = [...points].filter((p) => p >= options.start && p <= end).sort((a, b) => a - b);

  const intervals = [];
  let j = 0;
  for (let i = 0; i + 1 < sorted.length; i += 1) {
    const p = sorted[i];
    while (j + 1 < snaps.length && snaps[j + 1].t <= p) j += 1;
    const snap = snaps[j];
    const on = !snap.visible && !snap.dialog && !snap.hidden &&
      snap.minDue <= p && p >= snap.gapEnd && typingAt(p);
    if (!on) continue;
    const last = intervals[intervals.length - 1];
    if (last && last.b === p) last.b = sorted[i + 1];
    else intervals.push({ a: p, b: sorted[i + 1] });
  }
  return intervals;
}

// R3.13, R2.9: while typing is the only hold past the Due_Time, isTyping() calls
// are at most Typing_Recheck apart, from the start of the wait to its end.
function checkTypingRecheck(sim, options) {
  const calls = sim.records.typingCalls;
  for (const { a, b } of typingOnlyIntervals(sim, options)) {
    seen.typingOnly += 1;
    let prev = -Infinity;
    for (const c of calls) if (c <= a) prev = c;
    assert.ok(a - prev <= RECHECK_MS, `no isTyping() call near the typing wait start t=${a} (last ${prev})`);
    for (const c of calls) {
      if (c <= a || c > b) continue;
      assert.ok(c - prev <= RECHECK_MS, `isTyping() calls ${prev} and ${c} are more than ${RECHECK_MS} ms apart`);
      prev = c;
    }
    assert.ok(b - prev <= RECHECK_MS, `no isTyping() call within ${RECHECK_MS} ms before the typing wait end t=${b}`);
  }
}

function countHiddenWaits(sim) {
  // A start right at an unhide means a Thought waited through Page_Hidden.
  const unhides = sim.records.visibilityChanges.filter((v) => !v.hidden).map((v) => v.t);
  if (sim.records.starts.some((s) => unhides.includes(s.t))) seen.hiddenStartWait += 1;
}

const startTimes = (sim) => sim.records.starts.map((s) => [s.id, s.t]);
const closeTimes = (sim) => sim.records.closes.map((c) => [c.id, c.t, c.reason]);

function checkTimeline(timeline, options) {
  const sim = runChecked(timeline, options);
  checkAllShown(sim, timeline);
  checkTypingRecheck(sim, options);
  countHiddenWaits(sim);
  if (sim.records.closes.some((c) => c.reason === "dialog")) seen.dialogClose += 1;
  return sim;
}

// --- tests ---

test("Property 3: Holds are respected and the visible time pauses", () => {
  fc.assert(
    fc.property(timelineArb, optionsArb, (timeline, options) => {
      const a = checkTimeline(timeline, options);
      // R3.19, R4.10: Calm_Mode and Reduced_Motion change only the fade.
      const [flipped, flippedOptions] = flipMotion(timeline, options);
      const b = checkTimeline(flipped, flippedOptions);
      assert.deepEqual(startTimes(b), startTimes(a), "start times differ with other motion settings");
      assert.deepEqual(closeTimes(b), closeTimes(a), "close times differ with other motion settings");
    }),
    RUNS,
  );
  // The generators reach every case the property talks about.
  for (const [name, count] of Object.entries(seen)) {
    assert.ok(count > 0, `no generated timeline reached the case "${name}"`);
  }
});

test("Property 3: a Thought waits through a typing hold with rechecks, then a pause restarts the full time", () => {
  // Typing from t=0 to t=3000 holds t-diary (due at 1000); it starts at the first
  // recheck at or after 3000. A pointer pause then gives a new full 7000 ms.
  const timeline = [
    { dt: 0, kind: "keystroke", value: true },
    { dt: 0, kind: "trigger", value: { type: "diaryOpenedAfterSolve" } },
    { dt: 3500, kind: "wait" },
    { dt: 0, kind: "pointer", value: true },
    { dt: 10000, kind: "wait" },
    { dt: 0, kind: "pointer", value: false },
  ];
  const sim = checkTimeline(timeline, { start: 0, hidden: false, calm: false, reducedMotion: false });
  const diary = sim.records.starts.find((s) => s.id === "t-diary");
  assert.ok(diary.t >= 3000 && diary.t <= 3000 + RECHECK_MS, `t-diary started at ${diary.t}`);
  const close = sim.records.closes.find((c) => c.id === "t-diary");
  assert.equal(close.reason, "timeout");
  assert.equal(close.t, 3500 + 10000 + VISIBLE_MS);
  const waits = sim.records.typingCalls.filter((t) => t >= 1000 && t <= diary.t);
  for (let i = 1; i < waits.length; i += 1) assert.ok(waits[i] - waits[i - 1] <= RECHECK_MS);
});
