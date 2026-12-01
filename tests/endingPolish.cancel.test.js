// Cancellation of both endings on the Desktop (task 5.4): destroy() and a
// confirmed "Reset game" in every phase stop every ending step, and nothing
// that happens later changes text, opens a window, calls an option, or saves.
// Requirements 8.5, 11.1-11.5, 15.5.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MIRA_MESSAGE,
  UNKNOWN_TEXT,
  TYPE_INTERVAL_MS,
  CREDITS_DELAY_MS,
  TITLE_CARD_DELAY_MS,
  TITLE_LINE_DELAY_MS,
  ENDING_A_CREDITS_MS,
  UNKNOWN_DELAY_MS,
  SIGN_IN_HOLD_MS,
} from "../src/game/ending.js";
import {
  withEndingDesktop,
  MIRA_WINDOW,
  UNKNOWN_WINDOW,
  CREDITS_WINDOW,
  advance,
  tick,
  chooseEnding,
  resetGame,
  typedArticle,
  lineTexts,
  windowEl,
  windowIds,
  titleCard,
  continueButton,
  endingB,
  dialogCount,
  enterOn,
  count,
  cls,
} from "./endingPolish.fixture.js";

const L = MIRA_MESSAGE.length;
const U = UNKNOWN_TEXT.length;
const TYPING_IDS = [MIRA_WINDOW, UNKNOWN_WINDOW, CREDITS_WINDOW];
// The Window_Manager's own "<title> closed" announcements are not an ending path.
const CLOSE_ANNOUNCEMENTS = new Set(["mira.txt closed", "unknown.txt closed", "Credits closed"]);

// Long enough for every ending step that could still be pending.
const drain = () => advance(L * TYPE_INTERVAL_MS + SIGN_IN_HOLD_MS + ENDING_A_CREDITS_MS, TYPE_INTERVAL_MS);
const typeLetter = () => advance(L * TYPE_INTERVAL_MS, TYPE_INTERVAL_MS);

// ---- Phases ------------------------------------------------------------------

// Each entry drives a fresh Desktop from the choice into one phase and checks it got there.
const PHASES = {
  aTyping(f) {
    chooseEnding(f, "A");
    advance(TYPE_INTERVAL_MS * 7, TYPE_INTERVAL_MS);
    assert.equal(lineTexts(typedArticle(f, MIRA_WINDOW)).join("\n").length, 7);
  },
  aWaitCredits(f) {
    chooseEnding(f, "A");
    typeLetter();
    tick(CREDITS_DELAY_MS / 2);
    assert.equal(count(f, "showMiraToast"), 0);
  },
  aToast(f) {
    chooseEnding(f, "A");
    typeLetter();
    tick(CREDITS_DELAY_MS);
    assert.equal(count(f, "showMiraToast"), 1);
    tick(TITLE_CARD_DELAY_MS / 2);
    assert.equal(titleCard(f), undefined);
  },
  aTitle(f) {
    chooseEnding(f, "A");
    typeLetter();
    tick(CREDITS_DELAY_MS);
    tick(TITLE_CARD_DELAY_MS);
    assert.ok(titleCard(f));
    assert.equal(continueButton(f), undefined);
  },
  aContinue(f) {
    chooseEnding(f, "A");
    typeLetter();
    tick(CREDITS_DELAY_MS);
    tick(TITLE_CARD_DELAY_MS);
    tick(TITLE_LINE_DELAY_MS);
    assert.ok(continueButton(f));
    assert.equal(windowIds(f).includes(CREDITS_WINDOW), true);
  },
  "bSignIn before the Unknown_Window"(f) {
    chooseEnding(f, "B");
    tick(UNKNOWN_DELAY_MS - 1);
    assert.equal(count(f, "showSignInToast"), 1);
    assert.equal(windowIds(f).includes(UNKNOWN_WINDOW), false);
  },
  "bSignIn after the Unknown_Window"(f) {
    chooseEnding(f, "B");
    tick(UNKNOWN_DELAY_MS);
    advance(TYPE_INTERVAL_MS * 5, TYPE_INTERVAL_MS);
    const shown = lineTexts(typedArticle(f, UNKNOWN_WINDOW)).join("\n");
    assert.ok(shown.length > 0 && shown.length < U, "the note is still typing");
  },
  bScreen(f) {
    chooseEnding(f, "B");
    advance(SIGN_IN_HOLD_MS, TYPE_INTERVAL_MS);
    assert.ok(endingB(f));
  },
};

const METHODS = {
  "destroy()": (f) => f.desktop.destroy(),
  'a confirmed "Reset game"': (f) => resetGame(f),
};

// ---- Helpers -----------------------------------------------------------------

// Element references that outlive the cancel: articles, buttons, screens.
function leftovers(f) {
  const articles = TYPING_IDS.map((id) => typedArticle(f, id)).filter(Boolean);
  const closeButtons = TYPING_IDS.map((id) => windowEl(f, id))
    .filter(Boolean)
    .map((w) => w.find(cls("window__btn--close")))
    .filter(Boolean);
  const screenB = endingB(f);
  return {
    articles,
    closeButtons,
    card: titleCard(f),
    continueBtn: continueButton(f),
    screenB,
    retry: screenB ? screenB.find(cls("ending-b__retry")) : undefined,
  };
}

const texts = (left) => left.articles.map((a) => lineTexts(a).join("\n"));

// Everything a later event could try: ticks, closes, clicks, Escape, Enter, replay.
function pokeEverything(f, left) {
  drain();
  for (const article of left.articles) {
    article.dispatch("click");
    if (article.children[0]) article.children[0].dispatch("click");
    enterOn(article);
  }
  for (const btn of [left.continueBtn, left.retry]) if (btn) btn.dispatch("click");
  for (const el of [left.card, left.screenB]) if (el) el.dispatch("keydown", { key: "Escape" });
  for (const btn of left.closeButtons) btn.dispatch("click");
  for (const id of windowIds(f)) f.desktop.wm.close(id);
  f.desktop.openFile("send_evidence.exe");
  drain();
}

// Asserts the Desktop holds no ending step: no timer, no Title_Card, no Ending_B_Screen.
function assertStopped(f, base) {
  assert.ok(f.pendingCount() <= base, `pending ${f.pendingCount()} > baseline ${base}`);
  assert.equal(f.pendingEndingCount(), 0);
  assert.equal(titleCard(f), undefined);
  assert.equal(endingB(f), undefined);
}

// ---- Tests -------------------------------------------------------------------

for (const [phase, reach] of Object.entries(PHASES)) {
  for (const [method, cancel] of Object.entries(METHODS)) {
    test(
      `${method} in ${phase} stops every ending step and nothing happens later`,
      withEndingDesktop({}, (f) => {
        const base = f.pendingCount();
        const keysBefore = Object.keys(f.storage.snapshot());
        reach(f);
        const left = leftovers(f);
        const savesBefore = f.saves.length;
        const logMark = f.log.length;

        cancel(f);

        // Right after: nothing pending, no screen, no onDialogClose (R11.1, R11.2).
        assertStopped(f, base);
        assert.deepEqual(f.log.slice(logMark), []);
        assert.equal(f.saves.length, savesBefore);
        if (left.card) assert.equal(left.card.parentNode, null);
        if (left.screenB) assert.equal(left.screenB.parentNode, null);

        // Reference point for everything that follows.
        const shown = texts(left);
        const ids = windowIds(f);
        const callMark = f.calls.length;
        const storeAfter = f.storage.snapshot();
        const writesAfter = f.storage.writes();
        const windowCount = f.desktop.element.querySelectorAll("div.window").length;

        pokeEverything(f, left);

        // No text change, no new window, no option callback, no save (R8.5, R11.3).
        assert.deepEqual(texts(left), shown);
        for (const id of windowIds(f)) assert.ok(ids.includes(id), `window ${id} opened after ${method}`);
        assert.ok(f.desktop.element.querySelectorAll("div.window").length <= windowCount);
        assert.equal(dialogCount(f), 0);
        const later = f.calls.slice(callMark).filter(
          (c) => !(c.name === "announce" && CLOSE_ANNOUNCEMENTS.has(c.args[0])),
        );
        assert.deepEqual(later, []);
        assert.equal(f.log.length, logMark);
        assert.equal(f.saves.length, savesBefore);
        assertStopped(f, base);

        // Nothing new in localStorage (R11.4, R11.5).
        assert.deepEqual(f.storage.snapshot(), storeAfter);
        assert.equal(f.storage.writes(), writesAfter);
        for (const key of Object.keys(storeAfter)) assert.ok(keysBefore.includes(key), `new key ${key}`);
      }),
    );
  }
}
