import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import {
  MIRA_MESSAGE,
  UNKNOWN_TEXT,
  TYPE_INTERVAL_MS,
  CREDITS_DELAY_MS,
  SIGN_IN_HOLD_MS,
} from "../src/game/ending.js";
import {
  runEndingDesktop,
  MIRA_WINDOW,
  UNKNOWN_WINDOW,
  tick,
  chooseEnding,
  typedArticle,
  shownText,
  lineTexts,
  isWindowOpen,
  enterOn,
  endingB,
  count,
} from "./endingPolish.fixture.js";
// Feature: hallowin-ending-polish, Property 3: A Typing_Window only ever shows a growing prefix of its Final_Text, and the Typing_Shortcut completes it once
// **Validates: Requirements 1.2, 1.3, 1.4, 1.7, 1.10, 1.12, 1.13, 1.15, 6.2, 6.3, 6.4, 6.6, 6.7, 6.11, 6.12, 6.13, 6.15, 8.1, 8.2, 16.3**

const ACTION_STEP_MS = 10; // step of the advance action
const DRAIN_STEP_MS = TYPE_INTERVAL_MS; // largest step that keeps self-scheduled timers running

// ---- Arbitraries -------------------------------------------------------------

const actionArb = fc.oneof(
  { weight: 4, arbitrary: fc.integer({ min: 1, max: 400 }).map((ms) => ({ kind: "advance", ms })) },
  // target -1 is the article itself, otherwise a paragraph index (mod the paragraph count).
  { weight: 2, arbitrary: fc.integer({ min: -1, max: 20 }).map((target) => ({ kind: "click", target })) },
  { weight: 2, arbitrary: fc.constant({ kind: "enter" }) },
  { weight: 1, arbitrary: fc.constant({ kind: "close" }) },
  { weight: 1, arbitrary: fc.boolean().map((on) => ({ kind: "calm", on })) },
);

// Optional lead-in time before the mixed actions, as advance(400) actions, so
// runs also act while the Unknown_Window types and after the letter ended.
const LEAD_STEP_MS = 400;
const LETTER_MS = MIRA_MESSAGE.length * TYPE_INTERVAL_MS;
const leadArb = fc.oneof(
  fc.constant(0),
  fc.integer({ min: 1900, max: 4500 }), // while the Unknown_Window types
  fc.integer({ min: 1900, max: 4500 }),
  fc.integer({ min: 0, max: LETTER_MS + 4000 }),
  fc.integer({ min: LETTER_MS, max: LETTER_MS + 4000 }), // after the letter ended
);
const leadActions = (ms) => {
  const out = [];
  for (let t = 0; t < ms; t += LEAD_STEP_MS) out.push({ kind: "advance", ms: Math.min(LEAD_STEP_MS, ms - t) });
  return out;
};

const runArb = fc.record({
  choice: fc.constantFrom("A", "B"),
  mode: fc.oneof(
    { weight: 2, arbitrary: fc.constant("normal") },
    { weight: 1, arbitrary: fc.constantFrom("calm", "reducedMotion") },
  ),
  lead: leadArb,
  actions: fc.array(actionArb, { maxLength: 50 }),
});

// ---- Helpers -----------------------------------------------------------------

// True while a typing step (an Ending_Timer of TYPE_INTERVAL_MS) is pending.
const typingPending = (f) => f.pendingTimers().some((t) => t.ending && t.ms === TYPE_INTERVAL_MS);
const timerSnapshot = (f) => f.pendingTimers().map((t) => [t.ms, t.dueAt, t.ending]);

// Model of one run, filled in as the run goes.
function makeRun(f, choice, reduced) {
  return {
    f,
    choice,
    reduced,
    id: choice === "A" ? MIRA_WINDOW : UNKNOWN_WINDOW,
    final: choice === "A" ? MIRA_MESSAGE : UNKNOWN_TEXT,
    choiceAt: f.now(),
    endAt: null, // Ending_A: first end of the letter
    article: null, // article of the open Typing_Window
    len: 0, // its Shown_Text length at the last sample
    lastArticle: null, // last article seen, for shortcuts after a close
    closedText: null, // text of a closed window's article, which must stay frozen
  };
}

// Ending_A: the Mira_Toast is due CREDITS_DELAY_MS after the first end of the letter.
const toastAt = (r) => (r.endAt === null ? null : r.endAt + CREDITS_DELAY_MS);
const screenAt = (r) => r.choiceAt + SIGN_IN_HOLD_MS;

// Tick borders that must be hit exactly, so the timing checks are exact.
function borders(r) {
  const at = r.choice === "A" ? toastAt(r) : screenAt(r);
  return at === null ? [] : [at - 1, at];
}

// Checks after every tick: natural end of typing, toast count, Ending_B_Screen.
function afterTick(r, wasTyping) {
  const { f } = r;
  if (wasTyping && !typingPending(f)) {
    // Typing ended by itself inside this tick: the full text shows.
    assert.equal(shownText(f, r.id), r.final, "full text when typing ends");
    if (r.choice === "A") {
      assert.equal(r.endAt, null, "the letter ends only once");
      r.endAt = f.now();
    }
  }
  if (r.choice === "A") {
    const due = toastAt(r);
    const expected = due !== null && f.now() >= due ? 1 : 0;
    assert.equal(count(f, "showMiraToast"), expected, `showMiraToast calls at ${f.now()} (due ${due})`);
  } else {
    assert.equal(Boolean(endingB(f)), f.now() >= screenAt(r), `Ending_B_Screen at ${f.now()}`);
  }
}

// Advances to `target` in steps of at most `step`, splitting at the exact borders.
function stepTo(r, target, step) {
  const { f } = r;
  while (f.now() < target) {
    let next = Math.min(f.now() + step, target);
    for (const b of borders(r)) if (b > f.now() && b < next) next = b;
    const wasTyping = typingPending(f);
    tick(next - f.now());
    afterTick(r, wasTyping);
  }
}

// Samples the Typing_Window after an action (prefix, never shrinks, frozen after close).
function sample(r) {
  const { f } = r;
  if (isWindowOpen(f, r.id)) {
    const article = typedArticle(f, r.id);
    const text = shownText(f, r.id);
    assert.ok(r.final.startsWith(text), "Shown_Text is a prefix of the Final_Text");
    if (article === r.article) assert.ok(text.length >= r.len, "Shown_Text never shrinks");
    r.article = article;
    r.len = text.length;
    r.lastArticle = article;
  } else if (r.article) {
    // The window just closed: remember what it showed.
    r.closedText = lineTexts(r.article).join("\n");
    r.article = null;
    r.len = 0;
  }
  if (r.closedText !== null) {
    assert.equal(lineTexts(r.lastArticle).join("\n"), r.closedText, "a closed window adds no character");
  }
  if (r.reduced) assert.equal(typingPending(f), false, "no typing in a Reduced_Ending");
  assert.equal(count(f, "noteKeystroke"), 0, "noteKeystroke is never called");
}

// A Typing_Shortcut (click or Enter) on the last article seen.
function shortcut(r, use) {
  const { f } = r;
  const article = r.lastArticle;
  if (!article) return;
  const wasTyping = typingPending(f);
  const before = { text: lineTexts(article).join("\n"), timers: timerSnapshot(f), log: f.log.length };
  use(article);
  if (wasTyping) {
    // Used while typing: the full text at once, no typing timer left.
    assert.equal(shownText(f, r.id), r.final, "full text right after the shortcut");
    assert.equal(typingPending(f), false, "no typing timer after the shortcut");
    if (r.choice === "A" && r.endAt === null) r.endAt = f.now();
  } else {
    // Used after typing ended, after a close, or in a Reduced_Ending: no change.
    assert.equal(lineTexts(article).join("\n"), before.text);
    assert.deepEqual(timerSnapshot(f), before.timers);
    assert.equal(f.log.length, before.log);
  }
}

function runAction(r, action) {
  const { f } = r;
  switch (action.kind) {
    case "advance":
      stepTo(r, f.now() + action.ms, ACTION_STEP_MS);
      break;
    case "click":
      shortcut(r, (article) => {
        const ps = article.children;
        const el = action.target < 0 || ps.length === 0 ? article : ps[action.target % ps.length];
        el.dispatch("click");
      });
      break;
    case "enter":
      shortcut(r, (article) => enterOn(article));
      break;
    case "close":
      if (isWindowOpen(f, r.id)) {
        const wasTyping = typingPending(f);
        f.desktop.wm.close(r.id);
        assert.equal(typingPending(f), false, "closing stops the typing");
        // Ending_A: an early close ends the letter (messageClosed).
        if (r.choice === "A" && wasTyping && r.endAt === null) r.endAt = f.now();
      }
      break;
    case "calm":
      f.setCalm(action.on);
      break;
  }
}

// Drains time to the end of the sequence and checks the final state.
function drain(r) {
  const { f } = r;
  if (r.choice === "A") {
    const limit = r.choiceAt + r.final.length * TYPE_INTERVAL_MS + 60000;
    while (r.endAt === null) {
      assert.ok(f.now() < limit, "the letter ends");
      stepTo(r, f.now() + 1000, DRAIN_STEP_MS);
    }
    stepTo(r, Math.max(f.now(), toastAt(r)) + DRAIN_STEP_MS, DRAIN_STEP_MS);
    assert.equal(count(f, "showMiraToast"), 1, "exactly one Mira_Toast request");
  } else {
    stepTo(r, Math.max(f.now(), screenAt(r)) + DRAIN_STEP_MS, DRAIN_STEP_MS);
    assert.ok(endingB(f), "the Ending_B_Screen shows");
  }
  sample(r);
  if (isWindowOpen(f, r.id)) {
    assert.equal(shownText(f, r.id), r.final, "full Final_Text after draining");
  } else {
    assert.ok(r.closedText !== null, "the window was opened and closed by an action");
  }
  assert.equal(typingPending(f), false);
}

// ---- Property ------------------------------------------------------------------

test("Property 3: a Typing_Window only shows a growing prefix, and the Typing_Shortcut completes it once", () => {
  fc.assert(
    fc.property(runArb, ({ choice, mode, lead, actions }) => {
      const opts = mode === "calm" ? { calm: true } : mode === "reducedMotion" ? { reducedMotion: true } : {};
      runEndingDesktop(opts, (f) => {
        chooseEnding(f, choice);
        const r = makeRun(f, choice, mode !== "normal");
        // A Reduced_Ending letter is complete at the choice.
        if (choice === "A" && r.reduced) r.endAt = r.choiceAt;
        if (choice === "A") assert.equal(typingPending(f), !r.reduced, "the letter types unless reduced");
        sample(r);
        for (const action of [...leadActions(lead), ...actions]) {
          runAction(r, action);
          sample(r);
        }
        drain(r);
      });
    }),
    { numRuns: 100 },
  );
});
