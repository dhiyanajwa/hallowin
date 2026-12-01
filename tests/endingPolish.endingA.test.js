// Ending_A on the Desktop (task 4.6): Mira's typed letter, the Mira_Toast
// request, the Title_Card with "She does." and Continue, the Credits_Window,
// a full replay, and the Typing_Shortcut on the letter.
// Requirements 1.1-1.17, 2.1, 2.6, 2.14, 3.1-3.5, 3.8-3.12, 4.1, 4.3,
// 5.1-5.4, 10.1-10.6, 15.3.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MIRA_MESSAGE,
  MIRA_LETTER_LINES,
  CREDITS_LINES,
  TITLE_SECOND_LINE,
  CONTINUE_LABEL,
  TYPE_INTERVAL_MS,
  CREDITS_DELAY_MS,
  TITLE_CARD_DELAY_MS,
  TITLE_LINE_DELAY_MS,
  ENDING_A_CREDITS_MS,
  typedPrefix,
} from "../src/game/ending.js";
import { GAME_TITLE } from "../src/os/boot.js";
import { MOVE_MODE_TEXT } from "../src/os/windowManager.js";
import {
  withEndingDesktop,
  MIRA_WINDOW,
  CREDITS_WINDOW,
  advance,
  tick,
  chooseEnding,
  openChoice,
  typedArticle,
  shownText,
  titleCard,
  continueButton,
  windowIds,
  windowEl,
  titleBar,
  lineTexts,
  enterOn,
  topAncestor,
  desk,
  isInert,
  icons,
  dialogCount,
  count,
  argsOf,
  cls,
} from "./endingPolish.fixture.js";

const L = MIRA_MESSAGE.length;
const SCROLL_HEIGHT = 4321;

// ---- Small helpers -----------------------------------------------------------

// Types the whole letter, one 40 ms tick per character.
const typeAll = () => advance(L * TYPE_INTERVAL_MS, TYPE_INTERVAL_MS);

// Normal Ending_A from the choice up to each step.
function toToast() {
  typeAll();
  tick(CREDITS_DELAY_MS);
}
function toTitleCard() {
  toToast();
  tick(TITLE_CARD_DELAY_MS);
}
function toTitleLine() {
  toTitleCard();
  tick(TITLE_LINE_DELAY_MS);
}

const endingTimers = (f) => f.pendingTimers().filter((t) => t.ending);
const contentEl = (f, id) => windowEl(f, id).querySelector("div.window__content");
const accessibleName = (el) => {
  const id = el.getAttribute("aria-labelledby");
  const label = el.find((e) => e.id === id);
  return label ? label.textContent : null;
};
const announcedCount = (f, text) => f.announced.filter((t) => t === text).length;

// Records every element that gets focus, in order.
function recordFocus(doc) {
  const history = [];
  let current = doc.activeElement;
  Object.defineProperty(doc, "activeElement", {
    configurable: true,
    get: () => current,
    set: (v) => {
      current = v;
      history.push(v);
    },
  });
  return history;
}

// Everything a no-op Typing_Shortcut must leave unchanged (R1.13).
function snapshot(f) {
  const article = typedArticle(f, MIRA_WINDOW);
  return {
    text: shownText(f, MIRA_WINDOW),
    paragraphs: article ? article.children.length : 0,
    timers: f.pendingTimers().map((t) => [t.ms, t.dueAt, t.ending]),
    calls: f.calls.length,
    announced: f.announced.length,
    windows: windowIds(f),
    card: Boolean(titleCard(f)),
  };
}

// Clicks the article, clicks one paragraph, and presses Enter on the focused article.
function useEveryShortcut(f) {
  const article = typedArticle(f, MIRA_WINDOW);
  article.dispatch("click");
  article.children[0].dispatch("click");
  enterOn(article);
}

// ---- The letter --------------------------------------------------------------

test(
  "Ending_A types the letter at 40 ms per character, scrolls to the end, and announces it once",
  withEndingDesktop({ scrollHeight: SCROLL_HEIGHT }, (f) => {
    chooseEnding(f, "A");
    assert.deepEqual(windowIds(f), [MIRA_WINDOW]);
    assert.equal(f.desktop.wm.getState().windows[MIRA_WINDOW].title, "mira.txt");
    const article = typedArticle(f, MIRA_WINDOW);
    assert.equal(article.getAttribute("aria-label"), "mira.txt");
    assert.equal(article.getAttribute("tabindex"), "0");
    assert.equal(article.classList.contains("notes-article--handwriting"), false);
    assert.equal(f.notesCalls.at(-1).handwriting, false);
    assert.equal(shownText(f, MIRA_WINDOW), "");

    const firstBreak = MIRA_MESSAGE.indexOf("\n");
    const chosen = new Set([1, 2, 10, firstBreak, firstBreak + 1, firstBreak + 2, firstBreak + 3, Math.floor(L / 2), L - 1, L]);
    for (let n = 1; n <= L; n++) {
      article.scrollTop = 0;
      tick(TYPE_INTERVAL_MS - 1);
      if (chosen.has(n)) assert.equal(shownText(f, MIRA_WINDOW), typedPrefix(MIRA_MESSAGE, n - 1));
      tick(1);
      if (chosen.has(n)) assert.equal(shownText(f, MIRA_WINDOW), typedPrefix(MIRA_MESSAGE, n));
      // The line being typed stays visible (R1.8).
      assert.equal(article.scrollTop, SCROLL_HEIGHT, `scrollTop after character ${n}`);
    }

    // 17 paragraphs, the odd ones blank with empty textContent (R1.2, R1.9).
    assert.equal(typedArticle(f, MIRA_WINDOW), article);
    const lines = lineTexts(article);
    assert.equal(lines.length, 17);
    lines.forEach((line, i) => {
      assert.equal(line, i % 2 === 1 ? "" : MIRA_LETTER_LINES[i / 2]);
    });
    assert.equal(shownText(f, MIRA_WINDOW), MIRA_MESSAGE);

    // One announcement of the full letter, no partial text (R1.5).
    assert.equal(announcedCount(f, MIRA_MESSAGE), 1);
    assert.equal(f.announced.some((t) => t !== MIRA_MESSAGE && t.length > 0 && MIRA_MESSAGE.startsWith(t)), false);
    assert.equal(count(f, "noteKeystroke"), 0);
  }),
);

for (const mode of ["Calm_Mode", "Reduced_Motion"]) {
  const opts = mode === "Calm_Mode" ? { calm: true } : { reducedMotion: true };
  test(
    `Ending_A under ${mode} shows the full letter at once`,
    withEndingDesktop(opts, (f) => {
      chooseEnding(f, "A");
      assert.equal(shownText(f, MIRA_WINDOW), MIRA_MESSAGE);
      assert.equal(lineTexts(typedArticle(f, MIRA_WINDOW)).length, 17);
      assert.equal(typedArticle(f, MIRA_WINDOW).getAttribute("aria-label"), "mira.txt");
      assert.equal(announcedCount(f, MIRA_MESSAGE), 1);
      // Only the credits timer, no typing timer.
      assert.deepEqual(endingTimers(f).map((t) => t.ms), [CREDITS_DELAY_MS]);
      advance(TYPE_INTERVAL_MS * 5, TYPE_INTERVAL_MS);
      assert.equal(shownText(f, MIRA_WINDOW), MIRA_MESSAGE);
      assert.equal(count(f, "noteKeystroke"), 0);
    }),
  );
}

// ---- Mira_Toast --------------------------------------------------------------

test(
  "Ending_A requests the Mira_Toast once, 2000 ms after the letter, with silent false",
  withEndingDesktop({}, (f) => {
    chooseEnding(f, "A");
    const start = f.now();
    typeAll();
    assert.equal(shownText(f, MIRA_WINDOW), MIRA_MESSAGE);
    tick(CREDITS_DELAY_MS - 1);
    assert.equal(count(f, "showMiraToast"), 0);
    tick(1);
    assert.deepEqual(argsOf(f, "showMiraToast"), [[{ silent: false }]]);
    assert.equal(f.now() - start, L * TYPE_INTERVAL_MS + CREDITS_DELAY_MS);
    advance(ENDING_A_CREDITS_MS, TYPE_INTERVAL_MS);
    assert.equal(count(f, "showMiraToast"), 1);
  }),
);

for (const mode of ["Calm_Mode", "Reduced_Motion"]) {
  const opts = mode === "Calm_Mode" ? { calm: true } : { reducedMotion: true };
  test(
    `Ending_A under ${mode} requests a silent Mira_Toast 2000 ms after the choice`,
    withEndingDesktop(opts, (f) => {
      chooseEnding(f, "A");
      tick(CREDITS_DELAY_MS - 1);
      assert.equal(count(f, "showMiraToast"), 0);
      tick(1);
      assert.deepEqual(argsOf(f, "showMiraToast"), [[{ silent: true }]]);
    }),
  );
}

test(
  "Calm_Mode turned on after the choice makes the Mira_Toast silent",
  withEndingDesktop({}, (f) => {
    chooseEnding(f, "A");
    f.setCalm(true);
    toToast();
    assert.deepEqual(argsOf(f, "showMiraToast"), [[{ silent: true }]]);
  }),
);

for (const miraToast of ["missing", "throwing"]) {
  test(
    `a ${miraToast} showMiraToast option still leads to the Title_Card`,
    withEndingDesktop({ miraToast }, (f) => {
      chooseEnding(f, "A");
      toToast();
      assert.equal(count(f, "showMiraToast"), miraToast === "throwing" ? 1 : 0);
      tick(TITLE_CARD_DELAY_MS - 1);
      assert.equal(titleCard(f), undefined);
      tick(1);
      assert.ok(titleCard(f));
      tick(TITLE_LINE_DELAY_MS);
      assert.ok(continueButton(f));
      assert.equal(windowIds(f).includes(CREDITS_WINDOW), true);
    }),
  );
}

// ---- Title_Card --------------------------------------------------------------

test(
  "the Title_Card appears 3000 ms after the toast request as a modal dialog named by the Title_Line",
  withEndingDesktop({}, (f) => {
    chooseEnding(f, "A");
    toToast();
    const mark = f.log.length;
    tick(TITLE_CARD_DELAY_MS - 1);
    assert.equal(titleCard(f), undefined);
    tick(1);
    const card = titleCard(f);
    assert.ok(card);
    assert.equal(card.parentNode, f.desktop.element);
    assert.equal(desk(f).contains(card), false);
    assert.equal(card.className, "title-card title-card--fade");
    assert.equal(card.getAttribute("role"), "dialog");
    assert.equal(card.getAttribute("aria-modal"), "true");
    assert.equal(accessibleName(card), GAME_TITLE);
    assert.equal(f.doc.activeElement, card);
    assert.equal(isInert(f), true);
    assert.deepEqual(f.log.slice(mark).map((e) => e.name), ["onDialogOpen"]);
    assert.equal(announcedCount(f, GAME_TITLE), 1);
    assert.equal(f.announced.at(-1), GAME_TITLE);
    assert.equal(continueButton(f), undefined);

    // Escape is ignored before Continue shows (R3.9).
    card.dispatch("keydown", { key: "Escape" });
    assert.equal(titleCard(f), card);
    assert.equal(isInert(f), true);
    assert.deepEqual(f.log.slice(mark).map((e) => e.name), ["onDialogOpen"]);

    // The card is a Desktop_Dialog: Python Notes and send_evidence.exe stay blocked (R3.11, R5.4).
    f.desktop.openApp("pythonNotes");
    assert.equal(windowIds(f).includes("app:pythonNotes"), false);
    f.desktop.openFile("send_evidence.exe");
    assert.equal(dialogCount(f), 0);
    assert.equal(titleCard(f), card);

    // The sequence goes on as planned after the ignored Escape.
    tick(TITLE_LINE_DELAY_MS - 1);
    assert.equal(continueButton(f), undefined);
    tick(1);
    assert.ok(continueButton(f));

    // Still blocked while Continue is shown.
    f.desktop.openApp("pythonNotes");
    assert.equal(windowIds(f).includes("app:pythonNotes"), false);
    f.desktop.openFile("send_evidence.exe");
    assert.equal(dialogCount(f), 0);
    assert.equal(announcedCount(f, GAME_TITLE), 1);
    assert.deepEqual(f.log.slice(mark).map((e) => e.name), ["onDialogOpen"]);
  }),
);

for (const mode of ["Calm_Mode", "Reduced_Motion"]) {
  const opts = mode === "Calm_Mode" ? { calm: true } : { reducedMotion: true };
  test(
    `the Title_Card under ${mode} has no fade class`,
    withEndingDesktop(opts, (f) => {
      chooseEnding(f, "A");
      tick(CREDITS_DELAY_MS);
      tick(TITLE_CARD_DELAY_MS - 1);
      assert.equal(titleCard(f), undefined);
      tick(1);
      assert.equal(titleCard(f).className, "title-card");
      assert.equal(f.doc.activeElement, titleCard(f));
      tick(TITLE_LINE_DELAY_MS);
      assert.equal(continueButton(f).textContent, CONTINUE_LABEL);
    }),
  );
}

test(
  "1500 ms after the Title_Card, \"She does.\" and Continue appear, after the Credits_Window opens behind",
  withEndingDesktop({}, (f) => {
    chooseEnding(f, "A");
    toTitleCard();
    const card = titleCard(f);
    const focusHistory = recordFocus(f.doc);
    tick(TITLE_LINE_DELAY_MS - 1);
    assert.equal(card.find(cls("title-card__second")), undefined);
    assert.equal(windowIds(f).includes(CREDITS_WINDOW), false);
    tick(1);

    const second = card.find(cls("title-card__second"));
    const btn = continueButton(f);
    assert.equal(second.textContent, TITLE_SECOND_LINE);
    assert.equal(second.textContent, "She does.");
    assert.equal(btn.tagName, "BUTTON");
    assert.equal(btn.textContent, "Continue");
    // Title_Line, then "She does.", then Continue.
    const inner = second.parentNode;
    assert.deepEqual(inner.children.map((c) => c.className), [
      "title-card__title",
      "title-card__second",
      "title-card__continue",
    ]);
    assert.equal(announcedCount(f, "She does."), 1);
    assert.equal(f.announced.at(-1), "She does.");
    assert.equal(f.doc.activeElement, btn);

    // The Credits_Window opened behind the card with the seven Credits_Lines (R3.5, R4.1).
    const credits = windowEl(f, CREDITS_WINDOW);
    assert.ok(credits);
    assert.equal(desk(f).contains(credits), true);
    assert.equal(f.desktop.wm.getState().windows[CREDITS_WINDOW].title, "Credits");
    assert.deepEqual(lineTexts(credits), [...CREDITS_LINES]);
    assert.equal(lineTexts(credits).length, 7);
    const creditsArticle = credits.querySelector("article.notes-article");
    assert.equal(creditsArticle.getAttribute("aria-label"), "Credits");
    assert.equal(creditsArticle.classList.contains("notes-article--handwriting"), false);
    const creditsFocus = focusHistory.findIndex((el) => credits.contains(el));
    const btnFocus = focusHistory.indexOf(btn);
    assert.ok(creditsFocus >= 0, "the Credits_Window got focus when it opened");
    assert.ok(creditsFocus < btnFocus, "the Credits_Window opened before Continue got focus");
    assert.equal(focusHistory.at(-1), btn);
    assert.equal(titleCard(f), card);
  }),
);

// ---- Continue ----------------------------------------------------------------

for (const how of ["click", "Escape"]) {
  test(
    `Continue by ${how} removes the Title_Card and focuses the Credits_Window`,
    withEndingDesktop({}, (f) => {
      chooseEnding(f, "A");
      toTitleLine();
      const mark = f.log.length;
      if (how === "click") continueButton(f).dispatch("click");
      else titleCard(f).dispatch("keydown", { key: "Escape" });
      assert.equal(titleCard(f), undefined);
      assert.equal(isInert(f), false);
      assert.deepEqual(f.log.slice(mark).map((e) => e.name), ["onDialogClose"]);
      assert.equal(f.desktop.wm.getState().focusedId, CREDITS_WINDOW);
      assert.equal(windowEl(f, CREDITS_WINDOW).contains(f.doc.activeElement), true);
      assert.equal(endingTimers(f).length, 0);
    }),
  );
}

test(
  "Continue focuses the Icon_Grid when the Credits_Window was closed first",
  withEndingDesktop({}, (f) => {
    chooseEnding(f, "A");
    toTitleLine();
    f.desktop.wm.close(CREDITS_WINDOW);
    assert.equal(windowIds(f).includes(CREDITS_WINDOW), false);
    continueButton(f).focus();
    const mark = f.log.length;
    continueButton(f).dispatch("click");
    assert.equal(titleCard(f), undefined);
    assert.equal(isInert(f), false);
    assert.deepEqual(f.log.slice(mark).map((e) => e.name), ["onDialogClose"]);
    assert.ok(icons(f).includes(f.doc.activeElement));
  }),
);

// ---- Replay ------------------------------------------------------------------

test(
  "after Continue, Ending_A plays again from the start with the earlier windows closed first",
  withEndingDesktop({}, (f) => {
    chooseEnding(f, "A");
    toTitleLine();
    continueButton(f).dispatch("click");
    assert.deepEqual(windowIds(f).sort(), [CREDITS_WINDOW, MIRA_WINDOW].sort());
    const oldMira = windowEl(f, MIRA_WINDOW);
    const oldCredits = windowEl(f, CREDITS_WINDOW);
    assert.equal(f.saves.length, 1);

    // send_evidence.exe opens the Ending_Choice_Dialog again (R5.1).
    openChoice(f);
    assert.equal(dialogCount(f), 1);
    const toastsBefore = count(f, "showMiraToast");
    const mark = f.log.length;
    f.desktop.dialogLayer
      .querySelectorAll("button.unlock-dialog__choice")
      .find((b) => b.textContent === "Send the evidence")
      .dispatch("click");

    // Earlier windows closed, a fresh empty letter opened (R5.2).
    assert.deepEqual(windowIds(f), [MIRA_WINDOW]);
    assert.notEqual(windowEl(f, MIRA_WINDOW), oldMira);
    assert.equal(oldCredits.parentNode, null);
    assert.equal(shownText(f, MIRA_WINDOW), "");
    assert.equal(f.saves.length, 2);
    assert.equal(f.saves[1].endingChosen, "A");
    assert.deepEqual(argsOf(f, "onEndingChosen"), [["A"], ["A"]]);
    assert.deepEqual(f.log.slice(mark).map((e) => e.name), ["onDialogClose", "onEndingChosen"]);

    // No messageClosed from the old window: the toast waits for the whole letter.
    advance(CREDITS_DELAY_MS, TYPE_INTERVAL_MS);
    assert.equal(count(f, "showMiraToast"), toastsBefore);
    assert.equal(shownText(f, MIRA_WINDOW), typedPrefix(MIRA_MESSAGE, CREDITS_DELAY_MS / TYPE_INTERVAL_MS));
    advance(L * TYPE_INTERVAL_MS - CREDITS_DELAY_MS, TYPE_INTERVAL_MS);
    assert.equal(shownText(f, MIRA_WINDOW), MIRA_MESSAGE);
    tick(CREDITS_DELAY_MS - 1);
    assert.equal(count(f, "showMiraToast"), toastsBefore);
    tick(1);
    assert.equal(count(f, "showMiraToast"), toastsBefore + 1);
    tick(TITLE_CARD_DELAY_MS);
    assert.ok(titleCard(f));
    tick(TITLE_LINE_DELAY_MS);
    assert.ok(continueButton(f));
    assert.deepEqual(lineTexts(windowEl(f, CREDITS_WINDOW)), [...CREDITS_LINES]);
    continueButton(f).dispatch("click");
    assert.equal(titleCard(f), undefined);
    assert.equal(f.saves.length, 2);
    assert.equal(count(f, "onEndingChosen"), 2);
    assert.equal(announcedCount(f, MIRA_MESSAGE), 2);
  }),
);

// ---- Typing_Shortcut ---------------------------------------------------------

// Checks the full letter at once and the later steps measured from the shortcut.
function checkAfterShortcut(f, article, at) {
  assert.equal(shownText(f, MIRA_WINDOW), MIRA_MESSAGE);
  assert.equal(lineTexts(article).length, 17);
  assert.equal(article.scrollTop, SCROLL_HEIGHT);
  // Only the credits timer is pending; no typing timer (R1.10).
  assert.deepEqual(endingTimers(f).map((t) => t.ms), [CREDITS_DELAY_MS]);
  // No visible control or new text in the window content (R1.16).
  const content = contentEl(f, MIRA_WINDOW);
  assert.equal(content.querySelectorAll("button").length, 0);
  assert.equal(content.descendants().every((e) => e === article || cls("notes-article__line")(e)), true);
  assert.equal(content.descendants().filter((e) => e !== article).map((e) => e.textContent).join("\n"), MIRA_MESSAGE);
  assert.equal(article.className, "notes-article notes-article--typed");
  // Later ticks add nothing.
  tick(TYPE_INTERVAL_MS * 3);
  assert.equal(shownText(f, MIRA_WINDOW), MIRA_MESSAGE);
  // typingDone reported once: the Mira_Toast, Title_Card, and credits follow from the shortcut (R1.11, R1.12).
  tick(CREDITS_DELAY_MS - TYPE_INTERVAL_MS * 3 - 1);
  assert.equal(count(f, "showMiraToast"), 0);
  tick(1);
  assert.equal(count(f, "showMiraToast"), 1);
  assert.equal(f.now() - at, CREDITS_DELAY_MS);
  tick(TITLE_CARD_DELAY_MS - 1);
  assert.equal(titleCard(f), undefined);
  tick(1);
  assert.ok(titleCard(f));
  assert.equal(f.now() - at, CREDITS_DELAY_MS + TITLE_CARD_DELAY_MS);
  tick(TITLE_LINE_DELAY_MS - 1);
  assert.equal(windowIds(f).includes(CREDITS_WINDOW), false);
  tick(1);
  assert.equal(windowIds(f).includes(CREDITS_WINDOW), true);
  assert.equal(f.now() - at, ENDING_A_CREDITS_MS);
  advance(L * TYPE_INTERVAL_MS, TYPE_INTERVAL_MS);
  assert.equal(count(f, "showMiraToast"), 1);
  assert.equal(announcedCount(f, MIRA_MESSAGE), 1);
  assert.equal(count(f, "noteKeystroke"), 0);
}

for (const target of ["article", "paragraph"]) {
  test(
    `a click on the ${target} during typing shows the full letter at once`,
    withEndingDesktop({ scrollHeight: SCROLL_HEIGHT }, (f) => {
      chooseEnding(f, "A");
      advance(TYPE_INTERVAL_MS * 7, TYPE_INTERVAL_MS);
      const article = typedArticle(f, MIRA_WINDOW);
      assert.equal(shownText(f, MIRA_WINDOW), typedPrefix(MIRA_MESSAGE, 7));
      article.scrollTop = 0;
      const el = target === "article" ? article : article.children[0];
      el.dispatch("click");
      checkAfterShortcut(f, article, f.now());
    }),
  );
}

test(
  "Enter on the focused article during typing shows the full letter, prevents the default, and keeps propagating",
  withEndingDesktop({ scrollHeight: SCROLL_HEIGHT }, (f) => {
    chooseEnding(f, "A");
    advance(TYPE_INTERVAL_MS * 7, TYPE_INTERVAL_MS);
    const article = typedArticle(f, MIRA_WINDOW);
    article.scrollTop = 0;
    // Stand-in for the document-level keydown listener of src/main.js.
    const seen = [];
    topAncestor(article).addEventListener("keydown", (e) => seen.push(e));
    let stops = 0;
    article.focus();
    const e = article.dispatch("keydown", { key: "Enter", stopPropagation: () => (stops += 1) });
    assert.equal(e.defaultPrevented, true);
    assert.equal(stops, 0);
    assert.deepEqual(seen, [e]);
    checkAfterShortcut(f, article, f.now());
  }),
);

test(
  "enterOn the focused article is the same shortcut",
  withEndingDesktop({ scrollHeight: SCROLL_HEIGHT }, (f) => {
    chooseEnding(f, "A");
    advance(TYPE_INTERVAL_MS * 3, TYPE_INTERVAL_MS);
    const article = typedArticle(f, MIRA_WINDOW);
    article.scrollTop = 0;
    const e = enterOn(article);
    assert.equal(e.defaultPrevented, true);
    checkAfterShortcut(f, article, f.now());
  }),
);

test(
  "a shortcut after typing ended changes nothing",
  withEndingDesktop({}, (f) => {
    chooseEnding(f, "A");
    typeAll();
    const end = f.now();
    const before = snapshot(f);
    useEveryShortcut(f);
    assert.deepEqual(snapshot(f), before);
    // The credits timer still counts from the last character.
    tick(CREDITS_DELAY_MS - 1);
    assert.equal(count(f, "showMiraToast"), 0);
    tick(1);
    assert.equal(count(f, "showMiraToast"), 1);
    assert.equal(f.now() - end, CREDITS_DELAY_MS);
    assert.equal(announcedCount(f, MIRA_MESSAGE), 1);
  }),
);

test(
  "a shortcut after an earlier shortcut changes nothing",
  withEndingDesktop({}, (f) => {
    chooseEnding(f, "A");
    advance(TYPE_INTERVAL_MS * 4, TYPE_INTERVAL_MS);
    typedArticle(f, MIRA_WINDOW).dispatch("click");
    const at = f.now();
    const before = snapshot(f);
    useEveryShortcut(f);
    useEveryShortcut(f);
    assert.deepEqual(snapshot(f), before);
    tick(CREDITS_DELAY_MS - 1);
    assert.equal(count(f, "showMiraToast"), 0);
    tick(1);
    assert.equal(count(f, "showMiraToast"), 1);
    assert.equal(f.now() - at, CREDITS_DELAY_MS);
    assert.equal(announcedCount(f, MIRA_MESSAGE), 1);
    assert.equal(count(f, "noteKeystroke"), 0);
  }),
);

for (const mode of ["Calm_Mode", "Reduced_Motion"]) {
  const opts = mode === "Calm_Mode" ? { calm: true } : { reducedMotion: true };
  test(
    `a shortcut in a Reduced_Ending (${mode}) changes nothing`,
    withEndingDesktop(opts, (f) => {
      chooseEnding(f, "A");
      advance(TYPE_INTERVAL_MS * 2, TYPE_INTERVAL_MS);
      const before = snapshot(f);
      useEveryShortcut(f);
      assert.deepEqual(snapshot(f), before);
      tick(CREDITS_DELAY_MS - TYPE_INTERVAL_MS * 2 - 1);
      assert.equal(count(f, "showMiraToast"), 0);
      tick(1);
      assert.equal(count(f, "showMiraToast"), 1);
      assert.equal(announcedCount(f, MIRA_MESSAGE), 1);
    }),
  );
}

test(
  "Enter while the article does not have focus leaves the typing running",
  withEndingDesktop({}, (f) => {
    chooseEnding(f, "A");
    advance(TYPE_INTERVAL_MS * 5, TYPE_INTERVAL_MS);
    const article = typedArticle(f, MIRA_WINDOW);

    // Enter on the focused title bar: the Window_Manager's move mode, as before.
    const bar = titleBar(f, MIRA_WINDOW);
    const e = enterOn(bar);
    assert.equal(e.defaultPrevented, true);
    assert.equal(f.announced.at(-1), MOVE_MODE_TEXT);
    assert.equal(shownText(f, MIRA_WINDOW), typedPrefix(MIRA_MESSAGE, 5));
    tick(TYPE_INTERVAL_MS);
    assert.equal(shownText(f, MIRA_WINDOW), typedPrefix(MIRA_MESSAGE, 6));

    // Enter aimed at the article while focus is elsewhere.
    assert.notEqual(f.doc.activeElement, article);
    const e2 = article.dispatch("keydown", { key: "Enter" });
    assert.equal(e2.defaultPrevented, false);
    tick(TYPE_INTERVAL_MS);
    assert.equal(shownText(f, MIRA_WINDOW), typedPrefix(MIRA_MESSAGE, 7));

    // A non-Enter key on the focused article does nothing either.
    article.focus();
    article.dispatch("keydown", { key: "a" });
    tick(TYPE_INTERVAL_MS);
    assert.equal(shownText(f, MIRA_WINDOW), typedPrefix(MIRA_MESSAGE, 8));
    assert.equal(count(f, "noteKeystroke"), 0);
    assert.equal(announcedCount(f, MIRA_MESSAGE), 1);
  }),
);
