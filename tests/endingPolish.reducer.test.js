// Ending_Reducer: the new and changed rows of the Requirement 9.5 table,
// destroy from the new phases, ignored pairs, and no save on new transitions.
// Every phase is reached through the reducer itself (task 3.5).
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  TITLE_CARD_DELAY_MS, TITLE_LINE_DELAY_MS,
  UNKNOWN_DELAY_MS, SIGN_IN_HOLD_MS,
  createEndingState, reduceEnding,
} from "../src/game/ending.js";

const open = { type: "open" };
const chooseA = (reduced) => ({ type: "choose", choice: "A", reduced });
const chooseB = (reduced) => ({ type: "choose", choice: "B", reduced });
const timer = (name) => ({ type: "timer", name });
const run = (state, ...events) => events.reduce((s, e) => reduceEnding(s, e).state, state);

// One state per phase for a given `reduced` flag, reached through the reducer.
function phases(reduced) {
  const idle = createEndingState();
  const choice = run(idle, open);
  // A Reduced_Ending skips aTyping; otherwise the letter ends with typingDone.
  const aWaitCredits = reduced
    ? run(choice, chooseA(true))
    : run(choice, chooseA(false), { type: "typingDone" });
  const aToast = run(aWaitCredits, timer("credits"));
  const aTitle = run(aToast, timer("titleCard"));
  const aContinue = run(aTitle, timer("titleLine"));
  const bSignIn = run(choice, chooseB(reduced));
  const bScreen = run(bSignIn, timer("screen"));
  return { idle, choice, aWaitCredits, aToast, aTitle, aContinue, bSignIn, bScreen };
}

// Exact next phase and exact effects in order; returns the result.
function check(state, event, phase, effects) {
  const result = reduceEnding(state, event);
  assert.equal(result.state.phase, phase);
  assert.deepEqual(result.effects, effects);
  return result;
}

const hasSave = (effects) => effects.some((e) => e.type === "save");

for (const reduced of [false, true]) {
  const mode = reduced ? "reduced" : "not reduced";

  test(`phases are reached through the reducer (${mode})`, () => {
    const p = phases(reduced);
    assert.equal(p.aWaitCredits.phase, "aWaitCredits");
    assert.equal(p.aToast.phase, "aToast");
    assert.equal(p.aTitle.phase, "aTitle");
    assert.equal(p.aContinue.phase, "aContinue");
    assert.equal(p.bSignIn.phase, "bSignIn");
    assert.equal(p.bScreen.phase, "bScreen");
    for (const s of [p.aToast, p.aTitle, p.aContinue]) assert.equal(s.reduced, reduced);
  });

  test(`choice + choose B schedules unknown between showSignIn and screen (${mode})`, () => {
    const p = phases(reduced);
    const result = check(p.choice, chooseB(reduced), "bSignIn", [
      { type: "save", choice: "B" },
      { type: "closeChoice" },
      { type: "reportChoice", choice: "B" },
      { type: "showSignIn", silent: reduced },
      { type: "schedule", name: "unknown", ms: UNKNOWN_DELAY_MS },
      { type: "schedule", name: "screen", ms: SIGN_IN_HOLD_MS },
    ]);
    assert.deepEqual(result.state, { phase: "bSignIn", choice: "B", reduced });
  });

  test(`aWaitCredits + timer credits -> aToast with the Mira_Toast (${mode})`, () => {
    const p = phases(reduced);
    check(p.aWaitCredits, timer("credits"), "aToast", [
      { type: "showMiraToast", silent: reduced },
      { type: "schedule", name: "titleCard", ms: TITLE_CARD_DELAY_MS },
    ]);
  });

  test(`aToast + timer titleCard -> aTitle with the Title_Card (${mode})`, () => {
    const p = phases(reduced);
    check(p.aToast, timer("titleCard"), "aTitle", [
      { type: "showTitleCard", fade: !reduced },
      { type: "schedule", name: "titleLine", ms: TITLE_LINE_DELAY_MS },
    ]);
  });

  test(`aTitle + timer titleLine -> aContinue with credits then title line (${mode})`, () => {
    const p = phases(reduced);
    check(p.aTitle, timer("titleLine"), "aContinue", [
      { type: "openCredits" },
      { type: "showTitleLine" },
    ]);
  });

  test(`aContinue + continue -> idle and removes the Title_Card (${mode})`, () => {
    const p = phases(reduced);
    check(p.aContinue, { type: "continue" }, "idle", [{ type: "removeTitleCard" }]);
  });

  test(`bSignIn + timer unknown opens the Unknown_Window and keeps the state (${mode})`, () => {
    const p = phases(reduced);
    const result = check(p.bSignIn, timer("unknown"), "bSignIn", [
      { type: "openUnknown", instant: reduced },
    ]);
    assert.equal(result.state, p.bSignIn);
  });

  test(`destroy from aToast, aTitle, and aContinue cancels everything (${mode})`, () => {
    const p = phases(reduced);
    for (const state of [p.aToast, p.aTitle, p.aContinue]) {
      const result = check(state, { type: "destroy" }, "destroyed", [{ type: "cancelAll" }]);
      assert.deepEqual(reduceEnding(result.state, { type: "continue" }).effects, []);
    }
  });

  test(`ignored pairs return the same state and no effects (${mode})`, () => {
    const p = phases(reduced);
    const pairs = [
      [p.aToast, { type: "continue" }],
      [p.aTitle, { type: "continue" }],
      [p.aTitle, timer("titleCard")],
      [p.aContinue, open],
      [p.aContinue, timer("titleLine")],
      [p.bScreen, timer("unknown")],
      [p.idle, { type: "continue" }],
    ];
    for (const [state, event] of pairs) {
      const result = reduceEnding(state, event);
      assert.equal(result.state, state, `${state.phase} + ${JSON.stringify(event)}`);
      assert.deepEqual(result.effects, []);
    }
  });

  test(`no new transition emits save (${mode})`, () => {
    const p = phases(reduced);
    const transitions = [
      [p.aWaitCredits, timer("credits")],
      [p.aToast, timer("titleCard")],
      [p.aTitle, timer("titleLine")],
      [p.aContinue, { type: "continue" }],
      [p.bSignIn, timer("unknown")],
      [p.aToast, { type: "destroy" }],
      [p.aTitle, { type: "destroy" }],
      [p.aContinue, { type: "destroy" }],
    ];
    for (const [state, event] of transitions) {
      const { effects } = reduceEnding(state, event);
      assert.ok(effects.length > 0, `${state.phase} + ${event.type} is accepted`);
      assert.equal(hasSave(effects), false, `${state.phase} + ${event.type}`);
    }
  });
}

test("a full Ending_A run saves once, only at the choice", () => {
  const events = [
    open, chooseA(false), { type: "typingDone" },
    timer("credits"), timer("titleCard"), timer("titleLine"), { type: "continue" },
  ];
  let state = createEndingState();
  let saves = 0;
  for (const event of events) {
    const result = reduceEnding(state, event);
    saves += result.effects.filter((e) => e.type === "save").length;
    state = result.state;
  }
  assert.equal(saves, 1);
  assert.equal(state.phase, "idle");
});
