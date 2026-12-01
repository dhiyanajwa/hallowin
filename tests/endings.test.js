// Ending reducer and the Desktop endings: send_evidence.exe, the
// Ending_Choice_Dialog, Ending_A (typing and credits), Ending_B (sign-in toast
// and the Ending_B_Screen), reopening, and destroy (task 12.5).
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import {
  MIRA_MESSAGE, TYPE_INTERVAL_MS, CREDITS_DELAY_MS, SIGN_IN_HOLD_MS,
  CHOICE_TITLE, CHOICE_MESSAGE, CHOICE_SEND, CHOICE_CLOSE,
  typedPrefix, creditsLines, createEndingState, reduceEnding,
  ENDING_A_CREDITS_MS, TITLE_CARD_DELAY_MS, UNKNOWN_DELAY_MS,
} from "../src/game/ending.js";
import { mountDesktop } from "../src/os/desktop.js";
import { defaultProgress } from "../src/game/progress.js";
import { GAME_TITLE } from "../src/os/boot.js";
import { renderNotes } from "../src/apps/notes.js";
import { applyCalmMode } from "../src/os/controls.js";
import { makeDoc } from "./fakeDom.js";

// ---- Pure reducer ------------------------------------------------------------

const open = { type: "open" };
const chooseA = (reduced) => ({ type: "choose", choice: "A", reduced });
const chooseB = (reduced) => ({ type: "choose", choice: "B", reduced });
const run = (state, ...events) => events.reduce((s, e) => reduceEnding(s, e).state, state);

// One state per phase, reached through the reducer itself.
function phases() {
  const idle = createEndingState();
  const choice = run(idle, open);
  const aTyping = run(choice, chooseA(false));
  const aWaitCredits = run(aTyping, { type: "typingDone" });
  const bSignIn = run(choice, chooseB(false));
  const bSignInReduced = run(choice, chooseB(true));
  const bScreen = run(bSignIn, { type: "timer", name: "screen" });
  const destroyed = run(idle, { type: "destroy" });
  return { idle, choice, aTyping, aWaitCredits, bSignIn, bSignInReduced, bScreen, destroyed };
}

function check(state, event, phase, effects) {
  const result = reduceEnding(state, event);
  assert.equal(result.state.phase, phase);
  assert.deepEqual(result.effects, effects);
  return result.state;
}

test("createEndingState starts idle with no choice", () => {
  assert.deepEqual(createEndingState(), { phase: "idle", choice: null, reduced: false });
});

test("idle + open goes to choice and opens the dialog", () => {
  check(phases().idle, open, "choice", [{ type: "openChoice" }]);
});

test("choice + cancel goes back to idle and closes the dialog", () => {
  check(phases().choice, { type: "cancel" }, "idle", [{ type: "closeChoice" }]);
});

test("choice + choose A types the message in normal mode", () => {
  const s = check(phases().choice, chooseA(false), "aTyping", [
    { type: "save", choice: "A" },
    { type: "closeChoice" },
    { type: "reportChoice", choice: "A" },
    { type: "openMessage", instant: false },
  ]);
  assert.equal(s.choice, "A");
  assert.equal(s.reduced, false);
});

test("choice + choose A when reduced shows the message at once and schedules the credits", () => {
  const s = check(phases().choice, chooseA(true), "aWaitCredits", [
    { type: "save", choice: "A" },
    { type: "closeChoice" },
    { type: "reportChoice", choice: "A" },
    { type: "openMessage", instant: true },
    { type: "schedule", name: "credits", ms: CREDITS_DELAY_MS },
  ]);
  assert.equal(s.reduced, true);
});

for (const reduced of [false, true]) {
  test(`choice + choose B (reduced ${reduced}) shows the sign-in and schedules the screen`, () => {
    const s = check(phases().choice, chooseB(reduced), "bSignIn", [
      { type: "save", choice: "B" },
      { type: "closeChoice" },
      { type: "reportChoice", choice: "B" },
      { type: "showSignIn", silent: reduced },
      { type: "schedule", name: "unknown", ms: UNKNOWN_DELAY_MS },
      { type: "schedule", name: "screen", ms: SIGN_IN_HOLD_MS },
    ]);
    assert.equal(s.choice, "B");
    assert.equal(s.reduced, reduced);
  });
}

for (const type of ["typingDone", "messageClosed"]) {
  test(`aTyping + ${type} stops typing and schedules the credits`, () => {
    check(phases().aTyping, { type }, "aWaitCredits", [
      { type: "stopTyping" },
      { type: "schedule", name: "credits", ms: CREDITS_DELAY_MS },
    ]);
  });
}

test("aWaitCredits + timer credits shows the Mira toast and schedules the title card", () => {
  check(phases().aWaitCredits, { type: "timer", name: "credits" }, "aToast", [{ type: "showMiraToast", silent: false }, { type: "schedule", name: "titleCard", ms: TITLE_CARD_DELAY_MS }]);
});

test("bSignIn + timer screen shows the Ending_B_Screen, with the fade only when not reduced", () => {
  const p = phases();
  check(p.bSignIn, { type: "timer", name: "screen" }, "bScreen", [{ type: "showEndingB", fade: true }]);
  check(p.bSignInReduced, { type: "timer", name: "screen" }, "bScreen", [{ type: "showEndingB", fade: false }]);
});

test("bScreen + tryAgain removes the screen and returns to idle", () => {
  check(phases().bScreen, { type: "tryAgain" }, "idle", [{ type: "removeEndingB" }]);
});

test("destroy from every phase but destroyed cancels everything", () => {
  const p = phases();
  for (const name of ["idle", "choice", "aTyping", "aWaitCredits", "bSignIn", "bScreen"]) {
    check(p[name], { type: "destroy" }, "destroyed", [{ type: "cancelAll" }]);
  }
});

test("every other phase and event pair keeps the same state with no effects", () => {
  const p = phases();
  const pairs = [
    [p.idle, { type: "cancel" }],
    [p.idle, chooseA(false)],
    [p.idle, { type: "timer", name: "credits" }],
    [p.idle, { type: "tryAgain" }],
    [p.choice, open],
    [p.choice, { type: "typingDone" }],
    [p.choice, { type: "choose", choice: "C", reduced: false }],
    [p.choice, { type: "choose" }],
    [p.aTyping, open],
    [p.aTyping, { type: "timer", name: "credits" }],
    [p.aTyping, chooseB(false)],
    [p.aWaitCredits, { type: "typingDone" }],
    [p.aWaitCredits, { type: "timer", name: "screen" }],
    [p.aWaitCredits, open],
    [p.bSignIn, { type: "timer", name: "credits" }],
    [p.bSignIn, { type: "tryAgain" }],
    [p.bSignIn, open],
    [p.bScreen, open],
    [p.bScreen, { type: "timer", name: "screen" }],
    [p.destroyed, open],
    [p.destroyed, { type: "destroy" }],
    [p.destroyed, chooseA(false)],
    [p.idle, { type: "nope" }],
    [p.idle, null],
    [p.idle, undefined],
    [p.idle, "open"],
  ];
  for (const [state, event] of pairs) {
    const result = reduceEnding(state, event);
    assert.equal(result.state, state, `${state.phase} + ${JSON.stringify(event)}`);
    assert.deepEqual(result.effects, []);
  }
  for (const bad of [null, undefined, {}, { phase: "nope", choice: null, reduced: false }]) {
    const result = reduceEnding(bad, open);
    assert.equal(result.state, bad);
    assert.deepEqual(result.effects, []);
  }
});

test("typedPrefix clamps the count to the message", () => {
  assert.equal(typedPrefix(MIRA_MESSAGE, 0), "");
  assert.equal(typedPrefix(MIRA_MESSAGE, 1), "I");
  assert.equal(typedPrefix(MIRA_MESSAGE, 5), "If yo");
  assert.equal(typedPrefix(MIRA_MESSAGE, MIRA_MESSAGE.length), MIRA_MESSAGE);
  assert.equal(typedPrefix(MIRA_MESSAGE, 1000), MIRA_MESSAGE);
  assert.equal(typedPrefix(MIRA_MESSAGE, -3), "");
  assert.equal(typedPrefix(MIRA_MESSAGE, 2.7), "If");
  assert.equal(typedPrefix(MIRA_MESSAGE, NaN), "");
  assert.equal(typedPrefix(null, 3), "");
});

test("creditsLines gives the seven credits lines in order", () => {
  assert.deepEqual(creditsLines(GAME_TITLE), [
    "What you learned",
    "print() · variables · slicing · lists · for loops · if / else · functions",
    "You can open Python Notes any time.",
    "Written and built by Dhiya Najwa",
    "Made with Kiro for Kiroween 2026",
    "All characters are fictional.",
    "Thank you for learning.",
  ]);
});

// ---- Desktop fixture ---------------------------------------------------------

// Progress at Chapter_Level 6, so send_evidence.exe is unlocked.
function progressAt6(extra = {}) {
  return {
    ...defaultProgress(),
    chapter1Complete: true,
    chapter2Complete: true,
    chapter3Complete: true,
    chapter4Complete: true,
    chapter5Complete: true,
    chapter6Complete: true,
    ...extra,
  };
}

const HOOKS = ["onDialogOpen", "onDialogClose", "onEndingChosen", "showSignInToast", "noteKeystroke"];

// Mounts a Desktop on a fake DOM. Each hook logs its name and arguments.
function fixture({ progress = progressAt6(), reducedMotion = false } = {}) {
  const doc = makeDoc();
  const live = doc.createElement("div");
  doc.getElementById = () => live;
  if (reducedMotion) {
    doc.defaultView = { matchMedia: (q) => ({ matches: q.includes("reduce") }) };
  }
  globalThis.document = doc;
  const root = doc.createElement("div");
  const log = [];
  const hooks = {};
  for (const name of HOOKS) hooks[name] = (...args) => log.push({ name, args });
  const announced = [];
  let stored = structuredClone(progress);
  const saves = [];
  const notesCalls = [];
  const desktop = mountDesktop(root, {
    doc,
    progress: structuredClone(progress),
    runner: { status: "ready", run: () => Promise.resolve({ stdout: "" }), restart: () => Promise.resolve() },
    loadProgress: () => structuredClone(stored),
    saveProgress: (p) => {
      saves.push(p);
      stored = structuredClone(p);
    },
    playSuccessChime: () => {},
    screen: () => ({ width: 1280, height: 720 }),
    announce: (text) => announced.push(text),
    renderers: {
      notes: (el, ctx) => {
        notesCalls.push(ctx);
        return renderNotes(el, ctx);
      },
    },
    ...hooks,
  });
  return { doc, root, desktop, log, saves, notesCalls, announced };
}

// Mocked setTimeout plus a tracker of pending timeouts, so tests can check
// that nothing is left after destroy(). Always tears the Desktop down.
const withDesktop = (opts, fn) => async () => {
  const realSet = globalThis.setTimeout;
  const realClear = globalThis.clearTimeout;
  mock.timers.enable({ apis: ["setTimeout"] });
  const mockSet = globalThis.setTimeout;
  const mockClear = globalThis.clearTimeout;
  const pending = new Set();
  globalThis.setTimeout = (cb, ms, ...args) => {
    const id = mockSet(() => {
      pending.delete(id);
      cb(...args);
    }, ms);
    pending.add(id);
    return id;
  };
  globalThis.clearTimeout = (id) => {
    pending.delete(id);
    mockClear(id);
  };
  const f = fixture(opts);
  f.pending = pending;
  try {
    await fn(f);
  } finally {
    f.desktop.destroy();
    applyCalmMode(false);
    mock.timers.reset();
    globalThis.setTimeout = realSet;
    globalThis.clearTimeout = realClear;
  }
};

const tick = (ms) => mock.timers.tick(ms);
// Advances in small steps, so timers scheduled by other timers also run
// (one mock tick only runs timers that were due before it started).
const advance = (ms, step = 10) => {
  for (let t = 0; t < ms; t += step) tick(Math.min(step, ms - t));
};
const cls = (name) => (e) => (e.className || "").split(/\s+/).includes(name);
const dialogEl = (f) => f.desktop.dialogLayer.find(cls("unlock-dialog"));
const dialogCount = (f) => f.desktop.dialogLayer.querySelectorAll(".unlock-dialog").length;
const choiceButtons = (f) => f.desktop.dialogLayer.querySelectorAll("button.unlock-dialog__choice");
const windowIds = (f) => Object.keys(f.desktop.wm.getState().windows);
const windowEl = (f, id) => f.desktop.element.querySelector(`div.window[data-window-id="${id}"]`);
const desk = (f) => f.desktop.element.children[0];
const isInert = (f) => desk(f).getAttribute("inert") === "";
const endingB = (f) => f.desktop.element.find(cls("ending-b"));
const count = (f, name) => f.log.filter((e) => e.name === name).length;
const argsOf = (f, name) => f.log.filter((e) => e.name === name).map((e) => e.args);
const icons = (f) => f.desktop.element.querySelectorAll("div.desktop-icon");
const miraText = (f) => lineTexts(windowEl(f, "file:mira.txt")).join("\n");
const lineTexts = (el) => el.querySelectorAll("p.notes-article__line").map((p) => p.textContent);

function openChoice(f) {
  const route = f.desktop.openFile("send_evidence.exe");
  assert.equal(route.kind, "ending");
  assert.equal(dialogCount(f), 1);
}
function clickChoice(f, label) {
  choiceButtons(f).find((b) => b.textContent === label).dispatch("click");
}

// ---- Ending_Choice_Dialog ----------------------------------------------------

test(
  "send_evidence.exe at level 6 opens the Ending_Choice_Dialog; Escape closes it with no save",
  withDesktop({}, (f) => {
    const opener = icons(f)[2];
    opener.focus();
    openChoice(f);
    assert.equal(f.desktop.dialogLayer.find(cls("unlock-dialog__title")).textContent, CHOICE_TITLE);
    assert.equal(f.desktop.dialogLayer.find(cls("unlock-dialog__message")).textContent, CHOICE_MESSAGE);
    const buttons = choiceButtons(f);
    assert.deepEqual(buttons.map((b) => b.textContent), [CHOICE_SEND, CHOICE_CLOSE]);
    assert.equal(f.doc.activeElement, buttons[0]);
    assert.equal(isInert(f), true);
    assert.deepEqual(f.log.map((e) => e.name), ["onDialogOpen"]);

    dialogEl(f).dispatch("keydown", { key: "Escape" });
    assert.equal(dialogCount(f), 0);
    assert.deepEqual(f.saves, []);
    assert.equal(f.doc.activeElement, opener);
    assert.equal(isInert(f), false);
    assert.deepEqual(f.log.map((e) => e.name), ["onDialogOpen", "onDialogClose"]);
    assert.deepEqual(windowIds(f), []);
    assert.equal(count(f, "onEndingChosen"), 0);
  }),
);

// ---- Ending_A ----------------------------------------------------------------

test(
  "Ending_A saves once, types one character per 40 ms, and opens the credits after the title card",
  withDesktop({}, (f) => {
    openChoice(f);
    clickChoice(f, CHOICE_SEND);
    assert.equal(f.saves.length, 1);
    assert.equal(f.saves[0].endingChosen, "A");
    assert.deepEqual(argsOf(f, "onEndingChosen"), [["A"]]);
    assert.equal(dialogCount(f), 0);
    assert.equal(count(f, "onDialogClose"), 1);
    assert.deepEqual(windowIds(f), ["file:mira.txt"]);
    assert.equal(f.desktop.wm.getState().windows["file:mira.txt"].title, "mira.txt");
    const ctx = f.notesCalls.at(-1);
    assert.equal(ctx.handwriting, false);
    assert.equal(miraText(f), "");

    // send_evidence.exe is ignored while the ending runs.
    f.desktop.openFile("send_evidence.exe");
    assert.equal(dialogCount(f), 0);

    for (let n = 1; n <= MIRA_MESSAGE.length; n++) {
      tick(TYPE_INTERVAL_MS - 1);
      assert.equal(miraText(f), typedPrefix(MIRA_MESSAGE, n - 1));
      tick(1);
      assert.equal(miraText(f), typedPrefix(MIRA_MESSAGE, n));
    }
    assert.equal(miraText(f), MIRA_MESSAGE);

    // One Live_Region announcement of the full message, no typed characters.
    assert.equal(f.announced.filter((t) => t === MIRA_MESSAGE).length, 1);
    assert.equal(f.announced.some((t) => t !== MIRA_MESSAGE && MIRA_MESSAGE.startsWith(t)), false);
    assert.equal(count(f, "noteKeystroke"), 0);

    advance(ENDING_A_CREDITS_MS - 1);
    assert.equal(windowIds(f).includes("ending:credits"), false);
    tick(1);
    assert.equal(f.desktop.wm.getState().windows["ending:credits"].title, "Credits");
    assert.deepEqual(lineTexts(windowEl(f, "ending:credits")), [
      "What you learned",
      "print() · variables · slicing · lists · for loops · if / else · functions",
      "You can open Python Notes any time.",
      "Written and built by Dhiya Najwa",
      "Made with Kiro for Kiroween 2026",
      "All characters are fictional.",
      "Thank you for learning.",
    ]);
    assert.equal(f.saves.length, 1);
    assert.equal(f.pending.size, 0);
  }),
);

for (const mode of ["Calm_Mode", "Reduced_Motion"]) {
  const opts = mode === "Calm_Mode" ? { progress: progressAt6({ calmMode: true }) } : { reducedMotion: true };
  test(
    `Ending_A under ${mode} shows the full message at once`,
    withDesktop(opts, (f) => {
      openChoice(f);
      clickChoice(f, CHOICE_SEND);
      assert.equal(f.saves.length, 1);
      assert.equal(f.saves[0].endingChosen, "A");
      assert.equal(miraText(f), MIRA_MESSAGE);
      assert.equal(f.announced.filter((t) => t === MIRA_MESSAGE).length, 1);
      advance(ENDING_A_CREDITS_MS - 1);
      assert.equal(miraText(f), MIRA_MESSAGE);
      assert.equal(windowIds(f).includes("ending:credits"), false);
      tick(1);
      assert.equal(windowIds(f).includes("ending:credits"), true);
    }),
  );
}

test(
  "closing the Mira_Message_Window early stops the typing and still opens the credits",
  withDesktop({}, (f) => {
    openChoice(f);
    clickChoice(f, CHOICE_SEND);
    advance(TYPE_INTERVAL_MS * 5);
    assert.equal(miraText(f), typedPrefix(MIRA_MESSAGE, 5));
    f.desktop.wm.close("file:mira.txt");
    assert.deepEqual(windowIds(f), []);
    advance(ENDING_A_CREDITS_MS - 1);
    assert.deepEqual(windowIds(f), []);
    tick(1);
    assert.deepEqual(windowIds(f), ["ending:credits"]);
    assert.equal(f.pending.size, 0);
  }),
);

// ---- Ending_B ----------------------------------------------------------------

for (const close of ["Try again", "Escape"]) {
  test(
    `Ending_B saves once, shows the screen after 2000 ms, and "${close}" gives the Desktop back`,
    withDesktop({}, (f) => {
      openChoice(f);
      clickChoice(f, CHOICE_CLOSE);
      assert.equal(f.saves.length, 1);
      assert.equal(f.saves[0].endingChosen, "B");
      assert.deepEqual(argsOf(f, "onEndingChosen"), [["B"]]);
      assert.deepEqual(argsOf(f, "showSignInToast"), [[{ silent: false }]]);
      assert.equal(dialogCount(f), 0);
      const before = f.log.length;

      tick(SIGN_IN_HOLD_MS - 1);
      assert.equal(endingB(f), undefined);
      tick(1);
      const screen = endingB(f);
      assert.ok(screen);
      assert.equal(screen.parentNode, f.desktop.element);
      assert.equal(screen.className, "ending-b ending-b--fade");
      assert.equal(screen.getAttribute("role"), "dialog");
      assert.equal(screen.getAttribute("aria-modal"), "true");
      assert.equal(screen.find(cls("ending-b__time")).textContent, "11:52 PM");
      assert.equal(screen.find(cls("ending-b__date")).textContent, "October 31");
      const retry = screen.find(cls("ending-b__retry"));
      assert.equal(retry.textContent, "Try again");
      assert.equal(f.doc.activeElement, retry);
      assert.equal(isInert(f), true);
      assert.deepEqual(f.log.slice(before).map((e) => e.name), ["onDialogOpen"]);

      if (close === "Try again") retry.dispatch("click");
      else screen.dispatch("keydown", { key: "Escape" });
      assert.equal(endingB(f), undefined);
      assert.deepEqual(f.log.slice(before).map((e) => e.name), ["onDialogOpen", "onDialogClose"]);
      assert.equal(isInert(f), false);
      assert.ok(icons(f).includes(f.doc.activeElement));
      assert.equal(f.saves.length, 1);
      assert.equal(f.pending.size, 0);
    }),
  );
}

for (const mode of ["Calm_Mode", "Reduced_Motion"]) {
  const opts = mode === "Calm_Mode" ? { progress: progressAt6({ calmMode: true }) } : { reducedMotion: true };
  test(
    `Ending_B under ${mode} shows a silent sign-in and the screen without the fade`,
    withDesktop(opts, (f) => {
      openChoice(f);
      clickChoice(f, CHOICE_CLOSE);
      assert.equal(f.saves.length, 1);
      assert.equal(f.saves[0].endingChosen, "B");
      assert.deepEqual(argsOf(f, "showSignInToast"), [[{ silent: true }]]);
      tick(SIGN_IN_HOLD_MS);
      assert.equal(endingB(f).className, "ending-b");
      assert.equal(f.doc.activeElement, endingB(f).find(cls("ending-b__retry")));
    }),
  );
}

// ---- Reopening and destroy ---------------------------------------------------

test(
  "send_evidence.exe opens the Ending_Choice_Dialog again after Ending_A and after Ending_B",
  withDesktop({}, (f) => {
    openChoice(f);
    clickChoice(f, CHOICE_SEND);
    advance(TYPE_INTERVAL_MS * MIRA_MESSAGE.length + ENDING_A_CREDITS_MS);
    assert.equal(windowIds(f).includes("ending:credits"), true);
    f.desktop.element.find(cls("title-card__continue")).dispatch("click");

    openChoice(f);
    assert.deepEqual(choiceButtons(f).map((b) => b.textContent), [CHOICE_SEND, CHOICE_CLOSE]);
    clickChoice(f, CHOICE_CLOSE);
    assert.equal(f.saves.length, 2);
    // Merge rule: "A" outranks "B", so the stored ending stays "A".
    assert.equal(f.saves[1].endingChosen, "A");
    assert.deepEqual(argsOf(f, "onEndingChosen"), [["A"], ["B"]]);
    tick(SIGN_IN_HOLD_MS);
    endingB(f).find(cls("ending-b__retry")).dispatch("click");
    assert.equal(endingB(f), undefined);

    openChoice(f);
    assert.equal(f.desktop.dialogLayer.find(cls("unlock-dialog__title")).textContent, CHOICE_TITLE);
  }),
);

test(
  "a choice after destroy() saves nothing and reports nothing",
  withDesktop({}, (f) => {
    openChoice(f);
    const send = choiceButtons(f)[0];
    const closeBtn = choiceButtons(f)[1];
    const before = f.log.length;
    f.desktop.destroy();
    send.dispatch("click");
    closeBtn.dispatch("click");
    tick(10000);
    assert.deepEqual(f.saves, []);
    assert.deepEqual(f.log.slice(before), []);
    assert.equal(f.pending.size, 0);
  }),
);

test(
  "destroy() during typing cancels the typing and credits timers",
  withDesktop({}, (f) => {
    openChoice(f);
    clickChoice(f, CHOICE_SEND);
    advance(TYPE_INTERVAL_MS * 3);
    const paragraph = windowEl(f, "file:mira.txt").querySelector("p.notes-article__line");
    assert.equal(paragraph.textContent, typedPrefix(MIRA_MESSAGE, 3));
    const before = { log: f.log.length, notes: f.notesCalls.length };
    f.desktop.destroy();
    assert.equal(f.pending.size, 0);
    advance(TYPE_INTERVAL_MS * MIRA_MESSAGE.length + CREDITS_DELAY_MS * 2);
    assert.equal(paragraph.textContent, typedPrefix(MIRA_MESSAGE, 3));
    assert.equal(f.notesCalls.length, before.notes);
    assert.deepEqual(f.log.slice(before.log), []);
    assert.equal(f.saves.length, 1);
  }),
);

test(
  "destroy() before the Ending_B_Screen leaves no timer and no screen",
  withDesktop({}, (f) => {
    openChoice(f);
    clickChoice(f, CHOICE_CLOSE);
    tick(SIGN_IN_HOLD_MS - 500);
    const before = f.log.length;
    f.desktop.destroy();
    assert.equal(f.pending.size, 0);
    tick(SIGN_IN_HOLD_MS * 2);
    assert.equal(endingB(f), undefined);
    assert.deepEqual(f.root.children, []);
    assert.deepEqual(f.log.slice(before), []);
  }),
);

test(
  "destroy() while the Ending_B_Screen is shown removes it with no callbacks",
  withDesktop({}, (f) => {
    openChoice(f);
    clickChoice(f, CHOICE_CLOSE);
    tick(SIGN_IN_HOLD_MS);
    assert.ok(endingB(f));
    const before = f.log.length;
    f.desktop.destroy();
    assert.equal(endingB(f), undefined);
    assert.equal(f.pending.size, 0);
    assert.deepEqual(f.log.slice(before), []);
  }),
);
