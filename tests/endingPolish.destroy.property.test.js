// Feature: hallowin-ending-polish, Property 4: Destroy or Reset at any point stops every ending step
// **Validates: Requirements 8.5, 11.1, 11.2, 11.3, 16.4**
//
// Each run mounts a fresh fixture Desktop, plays a random timeline of ending
// actions, inserts exactly one desktop.destroy() or one confirmed "Reset game",
// then plays more random actions and a long advance. Nothing after the cancel
// may change window text, open a window, call an option callback, or save.
import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import {
  MIRA_MESSAGE,
  TYPE_INTERVAL_MS,
  SIGN_IN_HOLD_MS,
  ENDING_A_CREDITS_MS,
  CHOICE_SEND,
  CHOICE_CLOSE,
} from "../src/game/ending.js";
import {
  runEndingDesktop,
  MIRA_WINDOW,
  UNKNOWN_WINDOW,
  CREDITS_WINDOW,
  advance,
  resetGame,
  typedArticle,
  lineTexts,
  windowEl,
  windowIds,
  titleCard,
  continueButton,
  endingB,
  dialogCount,
  choiceButtons,
  enterOn,
  cls,
} from "./endingPolish.fixture.js";

const WINDOW_IDS = [MIRA_WINDOW, UNKNOWN_WINDOW, CREDITS_WINDOW];
// Option callbacks that must stay silent after the cancel (R11.3).
const SILENT_HOOKS = new Set([
  "showMiraToast",
  "showSignInToast",
  "onDialogOpen",
  "onDialogClose",
  "onEndingChosen",
]);
// Long enough for every ending step that could still be pending.
const DRAIN_MS = MIRA_MESSAGE.length * TYPE_INTERVAL_MS + SIGN_IN_HOLD_MS + ENDING_A_CREDITS_MS;

// ---- Generators --------------------------------------------------------------

const windowIndex = fc.integer({ min: 0, max: WINDOW_IDS.length - 1 });
const choose = fc.record({ t: fc.constant("choose"), c: fc.constantFrom("A", "B") });
const action = fc.oneof(
  { weight: 2, arbitrary: choose },
  { weight: 7, arbitrary: fc.record({ t: fc.constant("advance"), ms: fc.integer({ min: 1, max: 2000 }) }) },
  { weight: 1, arbitrary: fc.record({ t: fc.constant("close"), i: windowIndex }) },
  { weight: 1, arbitrary: fc.record({ t: fc.constant("continue") }) },
  { weight: 1, arbitrary: fc.record({ t: fc.constant("retry") }) },
  { weight: 1, arbitrary: fc.record({ t: fc.constant("escape") }) },
  { weight: 2, arbitrary: fc.record({ t: fc.constant("clickArticle"), i: windowIndex, child: fc.boolean() }) },
  { weight: 2, arbitrary: fc.record({ t: fc.constant("enterArticle"), i: windowIndex }) },
);
// Most timelines start with a choice, so the cancel often lands inside an ending.
const timeline = fc.record({
  before: fc.oneof(
    {
      weight: 4,
      arbitrary: fc
        .tuple(choose, fc.array(action, { maxLength: 30, size: "max" }))
        .map(([c, rest]) => [c, ...rest]),
    },
    { weight: 1, arbitrary: fc.array(action, { maxLength: 30, size: "max" }) },
  ),
  method: fc.constantFrom("destroy", "reset"),
  after: fc.array(action, { maxLength: 15 }),
});

// ---- Element tracking ----------------------------------------------------------

// The last element seen for each target, so actions after the cancel can poke
// leftover articles, buttons, and screens that are no longer in the DOM.
function createSeen() {
  return { articles: {}, closeButtons: {}, card: null, continueBtn: null, screenB: null, retry: null };
}

function remember(f, seen) {
  for (const id of WINDOW_IDS) {
    const article = typedArticle(f, id);
    if (article) seen.articles[id] = article;
    const win = windowEl(f, id);
    const btn = win ? win.find(cls("window__btn--close")) : undefined;
    if (btn) seen.closeButtons[id] = btn;
  }
  const card = titleCard(f);
  if (card) seen.card = card;
  const cont = continueButton(f);
  if (cont) seen.continueBtn = cont;
  const screenB = endingB(f);
  if (screenB) {
    seen.screenB = screenB;
    const retry = screenB.find(cls("ending-b__retry"));
    if (retry) seen.retry = retry;
  }
}

// ---- Actions -------------------------------------------------------------------

// Opens send_evidence.exe and clicks the choice when the dialog opened.
// Unlike the fixture's chooseEnding, it never throws when the dialog stays shut.
function tryChoose(f, choice) {
  f.desktop.openFile("send_evidence.exe");
  const label = choice === "A" ? CHOICE_SEND : CHOICE_CLOSE;
  const btn = choiceButtons(f).find((b) => b.textContent === label);
  if (btn) btn.dispatch("click");
}

// Picks the a.i-th window id among those with a remembered element in `map`.
const pickId = (map, i) => {
  const ids = WINDOW_IDS.filter((id) => map[id]);
  return ids.length ? ids[i % ids.length] : undefined;
};

function runAction(f, seen, a) {
  const id = pickId(a.t === "close" ? seen.closeButtons : seen.articles, a.i || 0);
  switch (a.t) {
    case "choose":
      tryChoose(f, a.c);
      break;
    case "advance":
      advance(a.ms, TYPE_INTERVAL_MS);
      break;
    case "close": {
      const btn = seen.closeButtons[id];
      if (btn) btn.dispatch("click");
      break;
    }
    case "continue":
      if (seen.continueBtn) seen.continueBtn.dispatch("click");
      break;
    case "retry":
      if (seen.retry) seen.retry.dispatch("click");
      break;
    case "escape":
      if (seen.card) seen.card.dispatch("keydown", { key: "Escape" });
      break;
    case "clickArticle": {
      const article = seen.articles[id];
      if (!article) break;
      const target = a.child && article.children[0] ? article.children[0] : article;
      target.dispatch("click");
      break;
    }
    case "enterArticle":
      if (seen.articles[id]) enterOn(seen.articles[id]);
      break;
  }
  remember(f, seen);
}

// ---- Checks --------------------------------------------------------------------

const textsOf = (seen) =>
  Object.fromEntries(Object.entries(seen.articles).map(([id, a]) => [id, lineTexts(a).join("\n")]));
const silentCalls = (f, mark) => f.log.slice(mark).filter((e) => SILENT_HOOKS.has(e.name));

// No Ending_Timer, no Title_Card, no Ending_B_Screen (R11.1).
function assertStopped(f, seen) {
  assert.equal(f.pendingEndingCount(), 0, "an Ending_Timer is still pending");
  assert.ok(f.pendingCount() <= f.baseline, `pending ${f.pendingCount()} > baseline ${f.baseline}`);
  assert.equal(titleCard(f), undefined, "a Title_Card remains");
  assert.equal(endingB(f), undefined, "an Ending_B_Screen remains");
  if (seen.card) assert.equal(seen.card.parentNode, null);
  if (seen.screenB) assert.equal(seen.screenB.parentNode, null);
}

// ---- Property --------------------------------------------------------------------

test("Property 4: destroy or Reset at any point stops every ending step", () => {
  let endingActive = 0; // runs where a window or screen of an ending was up at the cancel
  fc.assert(
    fc.property(timeline, ({ before, method, after }) =>
      runEndingDesktop({}, (f) => {
        const seen = createSeen();
        for (const a of before) runAction(f, seen, a);
        if (f.pendingEndingCount() > 0 || titleCard(f) || endingB(f)) endingActive += 1;

        const savesMark = f.saves.length;
        const logMark = f.log.length;
        if (method === "destroy") f.desktop.destroy();
        else resetGame(f);

        // Right after the cancel (R11.1, R11.2).
        assertStopped(f, seen);
        assert.deepEqual(silentCalls(f, logMark), [], `${method} called an option callback`);
        assert.equal(f.saves.length, savesMark, `${method} saved`);

        // Reference point for everything that follows.
        remember(f, seen);
        const shown = textsOf(seen);
        const ids = windowIds(f);
        const windowCount = f.desktop.element.querySelectorAll("div.window").length;

        for (const a of after) runAction(f, seen, a);
        advance(DRAIN_MS, TYPE_INTERVAL_MS);

        // Nothing after the cancel (R8.5, R11.3).
        assert.deepEqual(textsOf(seen), shown, "window text changed");
        for (const id of windowIds(f)) assert.ok(ids.includes(id), `window ${id} opened after ${method}`);
        assert.ok(f.desktop.element.querySelectorAll("div.window").length <= windowCount);
        assert.equal(dialogCount(f), 0, "a dialog opened");
        assert.deepEqual(silentCalls(f, logMark), [], "an option callback ran");
        assert.equal(f.saves.length, savesMark, "something was saved");
        assertStopped(f, seen);
      }),
    ),
    { numRuns: 100 },
  );
  assert.ok(endingActive > 0, "no run cancelled a running ending");
});
