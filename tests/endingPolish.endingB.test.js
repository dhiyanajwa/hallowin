// Ending_B on the Desktop (task 5.3): the Sign_In_Toast request, the typed
// unknown.txt note, the Ending_B_Screen with the Ending_B_Note, "Try again"
// and Escape, a full replay, and the Typing_Shortcut on the note.
// Requirements 6.1-6.15, 7.1-7.5, 10.7, 10.8, 12.9, 15.4.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  UNKNOWN_TEXT,
  UNKNOWN_LINES,
  UNKNOWN_TITLE,
  ENDING_B_NOTE,
  ENDING_B_TIME,
  ENDING_B_DATE,
  TYPE_INTERVAL_MS,
  UNKNOWN_DELAY_MS,
  SIGN_IN_HOLD_MS,
  typedPrefix,
} from "../src/game/ending.js";
import { MOVE_MODE_TEXT } from "../src/os/windowManager.js";
import {
  withEndingDesktop,
  progressAt6,
  UNKNOWN_WINDOW,
  advance,
  tick,
  chooseEnding,
  openChoice,
  typedArticle,
  shownText,
  endingB,
  windowIds,
  windowEl,
  titleBar,
  lineTexts,
  enterOn,
  topAncestor,
  isInert,
  icons,
  dialogCount,
  choiceButtons,
  count,
  argsOf,
  cls,
} from "./endingPolish.fixture.js";

const L = UNKNOWN_TEXT.length;
const SCROLL_HEIGHT = 1234;
// Time from the choice to the last typed character.
const TYPING_END_MS = UNKNOWN_DELAY_MS + L * TYPE_INTERVAL_MS;

// ---- Small helpers -----------------------------------------------------------

const endingTimers = (f) => f.pendingTimers().filter((t) => t.ending);
const contentEl = (f, id) => windowEl(f, id).querySelector("div.window__content");
const announcedCount = (f, text) => f.announced.filter((t) => t === text).length;
const partialAnnounced = (f) =>
  f.announced.some((t) => t !== UNKNOWN_TEXT && t.length > 0 && UNKNOWN_TEXT.startsWith(t));

// Advances `ms` in typing-sized steps, so self-scheduling timers run.
const run = (ms) => advance(ms, TYPE_INTERVAL_MS);

// Everything a no-op Typing_Shortcut must leave unchanged (R6.13).
function snapshot(f) {
  const article = typedArticle(f, UNKNOWN_WINDOW);
  return {
    text: shownText(f, UNKNOWN_WINDOW),
    paragraphs: article ? article.children.length : 0,
    timers: f.pendingTimers().map((t) => [t.ms, t.dueAt, t.ending]),
    calls: f.calls.length,
    announced: f.announced.length,
    windows: windowIds(f),
    screen: Boolean(endingB(f)),
  };
}

// Clicks the article, clicks one paragraph, and presses Enter on the focused article.
function useEveryShortcut(f) {
  const article = typedArticle(f, UNKNOWN_WINDOW);
  article.dispatch("click");
  article.children[0].dispatch("click");
  enterOn(article);
}

// The Ending_B_Screen appears exactly SIGN_IN_HOLD_MS after `choiceAt` (R6.12, R7.1).
function checkScreenOnTime(f, choiceAt) {
  const left = choiceAt + SIGN_IN_HOLD_MS - f.now();
  run(left - 1);
  assert.equal(endingB(f), undefined);
  tick(1);
  assert.ok(endingB(f));
  assert.equal(f.now() - choiceAt, SIGN_IN_HOLD_MS);
}

// ---- Sign_In_Toast -----------------------------------------------------------

test(
  "Ending_B still requests the Sign_In_Toast at the choice with silent false",
  withEndingDesktop({}, (f) => {
    chooseEnding(f, "B");
    assert.deepEqual(argsOf(f, "showSignInToast"), [[{ silent: false }]]);
    assert.equal(windowIds(f).includes(UNKNOWN_WINDOW), false);
    run(SIGN_IN_HOLD_MS);
    assert.equal(count(f, "showSignInToast"), 1);
  }),
);

for (const mode of ["Calm_Mode", "Reduced_Motion"]) {
  const opts = mode === "Calm_Mode" ? { calm: true } : { reducedMotion: true };
  test(
    `Ending_B under ${mode} requests a silent Sign_In_Toast at the choice`,
    withEndingDesktop(opts, (f) => {
      chooseEnding(f, "B");
      assert.deepEqual(argsOf(f, "showSignInToast"), [[{ silent: true }]]);
    }),
  );
}

// ---- The Unknown_Window ------------------------------------------------------

test(
  "the Unknown_Window opens at exactly 2000 ms and types the note at 40 ms per character",
  withEndingDesktop({ scrollHeight: SCROLL_HEIGHT }, (f) => {
    chooseEnding(f, "B");
    tick(UNKNOWN_DELAY_MS - 1);
    assert.equal(windowIds(f).includes(UNKNOWN_WINDOW), false);
    tick(1);
    assert.deepEqual(windowIds(f), [UNKNOWN_WINDOW]);
    assert.equal(f.desktop.wm.getState().windows[UNKNOWN_WINDOW].title, "unknown.txt");
    assert.equal(UNKNOWN_TITLE, "unknown.txt");
    const article = typedArticle(f, UNKNOWN_WINDOW);
    assert.equal(article.getAttribute("aria-label"), "unknown.txt");
    assert.equal(article.getAttribute("tabindex"), "0");
    assert.equal(article.classList.contains("notes-article--handwriting"), false);
    assert.equal(f.notesCalls.at(-1).handwriting, false);
    assert.equal(shownText(f, UNKNOWN_WINDOW), "");

    // One announcement of the full note before typing, no partial text (R6.5).
    assert.equal(announcedCount(f, UNKNOWN_TEXT), 1);

    for (let n = 1; n <= L; n++) {
      article.scrollTop = 0;
      tick(TYPE_INTERVAL_MS - 1);
      assert.equal(shownText(f, UNKNOWN_WINDOW), typedPrefix(UNKNOWN_TEXT, n - 1), `before character ${n}`);
      tick(1);
      assert.equal(shownText(f, UNKNOWN_WINDOW), typedPrefix(UNKNOWN_TEXT, n), `character ${n}`);
      // The line being typed stays visible (R6.8).
      assert.equal(article.scrollTop, SCROLL_HEIGHT, `scrollTop after character ${n}`);
    }

    // Three paragraphs, no blank line (R6.4).
    assert.equal(typedArticle(f, UNKNOWN_WINDOW), article);
    assert.deepEqual(lineTexts(article), [...UNKNOWN_LINES]);
    assert.equal(lineTexts(article).length, 3);
    assert.equal(lineTexts(article).some((line) => line === ""), false);
    assert.equal(shownText(f, UNKNOWN_WINDOW), UNKNOWN_TEXT);

    // Typing is done: only the screen timer is left.
    assert.deepEqual(endingTimers(f).map((t) => t.ms), [SIGN_IN_HOLD_MS]);
    assert.equal(announcedCount(f, UNKNOWN_TEXT), 1);
    assert.equal(partialAnnounced(f), false);
    assert.equal(count(f, "noteKeystroke"), 0);
  }),
);

for (const mode of ["Calm_Mode", "Reduced_Motion"]) {
  const opts = mode === "Calm_Mode" ? { calm: true } : { reducedMotion: true };
  test(
    `the Unknown_Window under ${mode} shows the full note at once`,
    withEndingDesktop(opts, (f) => {
      chooseEnding(f, "B");
      tick(UNKNOWN_DELAY_MS);
      assert.equal(shownText(f, UNKNOWN_WINDOW), UNKNOWN_TEXT);
      assert.deepEqual(lineTexts(typedArticle(f, UNKNOWN_WINDOW)), [...UNKNOWN_LINES]);
      assert.equal(typedArticle(f, UNKNOWN_WINDOW).getAttribute("aria-label"), "unknown.txt");
      assert.equal(announcedCount(f, UNKNOWN_TEXT), 1);
      // No typing timer, only the screen timer from the choice.
      assert.deepEqual(endingTimers(f).map((t) => t.ms), [SIGN_IN_HOLD_MS]);
      run(TYPE_INTERVAL_MS * 5);
      assert.equal(shownText(f, UNKNOWN_WINDOW), UNKNOWN_TEXT);
      assert.equal(count(f, "noteKeystroke"), 0);
    }),
  );
}

test(
  "the Unknown_Window opening behind an open Puzzle_Dialog gives focus back to the dialog",
  withEndingDesktop({}, (f) => {
    chooseEnding(f, "B");
    // Chapter_Level 5 in the session, so trace.exe is locked and opens its Puzzle_Dialog.
    f.desktop.refreshFileStates(progressAt6({ chapter6Complete: false }));
    const route = f.desktop.openFile("trace.exe");
    assert.equal(route.kind, "puzzle");
    assert.equal(dialogCount(f), 1);
    const focused = f.doc.activeElement;
    assert.ok(focused, "the Puzzle_Dialog has focus");
    assert.equal(f.desktop.dialogLayer.contains(focused), true);
    const mark = f.log.length;

    tick(UNKNOWN_DELAY_MS);
    assert.equal(windowIds(f).includes(UNKNOWN_WINDOW), true);
    assert.equal(f.doc.activeElement, focused);
    assert.equal(dialogCount(f), 1);
    assert.equal(isInert(f), true);
    // No dialog hook from the Unknown_Window (R6.1).
    assert.deepEqual(f.log.slice(mark), []);
    assert.equal(announcedCount(f, UNKNOWN_TEXT), 1);
  }),
);

// ---- Ending_B_Screen ---------------------------------------------------------

test(
  "the Ending_B_Screen appears at exactly SIGN_IN_HOLD_MS with the Ending_B_Note",
  withEndingDesktop({}, (f) => {
    chooseEnding(f, "B");
    const mark = f.log.length;
    run(SIGN_IN_HOLD_MS - 1);
    assert.equal(endingB(f), undefined);
    tick(1);
    const screen = endingB(f);
    assert.ok(screen);
    assert.equal(screen.parentNode, f.desktop.element);
    assert.equal(screen.className, "ending-b ending-b--fade");
    assert.equal(screen.getAttribute("role"), "dialog");
    assert.equal(screen.getAttribute("aria-modal"), "true");
    assert.equal(screen.getAttribute("aria-labelledby"), "ending-b-time");
    assert.equal(screen.getAttribute("aria-describedby"), "ending-b-note");

    // "11:52 PM", "October 31", the note, then "Try again" (R7.2, R12.9).
    assert.deepEqual(screen.children.map((c) => c.textContent), [
      "11:52 PM",
      "October 31",
      ENDING_B_NOTE,
      "Try again",
    ]);
    assert.equal(ENDING_B_TIME, "11:52 PM");
    assert.equal(ENDING_B_DATE, "October 31");
    const note = screen.children[2];
    assert.equal(note.tagName, "P");
    assert.equal(note.id, "ending-b-note");
    assert.equal(note.className, "ending-b__note");
    assert.equal(screen.find((e) => e.id === "ending-b-time"), screen.children[0]);

    const retry = screen.find(cls("ending-b__retry"));
    assert.equal(f.doc.activeElement, retry);
    assert.equal(isInert(f), true);
    assert.deepEqual(f.log.slice(mark).map((e) => e.name), ["onDialogOpen"]);
    // The Unknown_Window stays open behind the screen with the full note.
    assert.equal(shownText(f, UNKNOWN_WINDOW), UNKNOWN_TEXT);
  }),
);

for (const mode of ["Calm_Mode", "Reduced_Motion"]) {
  const opts = mode === "Calm_Mode" ? { calm: true } : { reducedMotion: true };
  test(
    `the Ending_B_Screen under ${mode} has no fade class and keeps the note`,
    withEndingDesktop(opts, (f) => {
      chooseEnding(f, "B");
      tick(SIGN_IN_HOLD_MS - 1);
      assert.equal(endingB(f), undefined);
      tick(1);
      const screen = endingB(f);
      assert.equal(screen.className, "ending-b");
      assert.equal(screen.getAttribute("aria-describedby"), "ending-b-note");
      assert.equal(screen.find(cls("ending-b__note")).textContent, ENDING_B_NOTE);
      assert.equal(f.doc.activeElement, screen.find(cls("ending-b__retry")));
    }),
  );
}

test(
  "the Ending_B_Screen completes a note that is still typing, with no typing timer left",
  withEndingDesktop({}, (f) => {
    chooseEnding(f, "B");
    // One tick: the Unknown_Window opens, typing starts, then the screen shows.
    tick(SIGN_IN_HOLD_MS);
    assert.ok(endingB(f));
    assert.equal(shownText(f, UNKNOWN_WINDOW), UNKNOWN_TEXT);
    assert.deepEqual(lineTexts(typedArticle(f, UNKNOWN_WINDOW)), [...UNKNOWN_LINES]);
    assert.equal(endingTimers(f).length, 0);
    run(TYPE_INTERVAL_MS * 5);
    assert.equal(shownText(f, UNKNOWN_WINDOW), UNKNOWN_TEXT);
    assert.equal(announcedCount(f, UNKNOWN_TEXT), 1);
    assert.equal(count(f, "noteKeystroke"), 0);
  }),
);

test(
  "closing the Unknown_Window early stops the typing and the screen still appears on time",
  withEndingDesktop({}, (f) => {
    chooseEnding(f, "B");
    const choiceAt = f.now();
    run(UNKNOWN_DELAY_MS + TYPE_INTERVAL_MS * 10);
    assert.equal(shownText(f, UNKNOWN_WINDOW), typedPrefix(UNKNOWN_TEXT, 10));
    const article = typedArticle(f, UNKNOWN_WINDOW);
    const mark = f.log.length;
    f.desktop.wm.close(UNKNOWN_WINDOW);
    assert.equal(windowIds(f).includes(UNKNOWN_WINDOW), false);
    // Typing stopped: only the screen timer is left, and no character is added.
    assert.deepEqual(endingTimers(f).map((t) => t.ms), [SIGN_IN_HOLD_MS]);
    run(TYPE_INTERVAL_MS * 3);
    assert.equal(lineTexts(article).join("\n"), typedPrefix(UNKNOWN_TEXT, 10));
    assert.deepEqual(f.log.slice(mark), []);
    checkScreenOnTime(f, choiceAt);
    assert.deepEqual(f.log.slice(mark).map((e) => e.name), ["onDialogOpen"]);
    // The screen opens no new Unknown_Window.
    assert.equal(windowIds(f).includes(UNKNOWN_WINDOW), false);
  }),
);

for (const close of ["Try again", "Escape"]) {
  test(
    `"${close}" on the Ending_B_Screen gives the Desktop back as before`,
    withEndingDesktop({}, (f) => {
      chooseEnding(f, "B");
      run(SIGN_IN_HOLD_MS);
      const screen = endingB(f);
      const retry = screen.find(cls("ending-b__retry"));
      const mark = f.log.length;
      if (close === "Try again") retry.dispatch("click");
      else screen.dispatch("keydown", { key: "Escape" });
      assert.equal(endingB(f), undefined);
      assert.deepEqual(f.log.slice(mark).map((e) => e.name), ["onDialogClose"]);
      assert.equal(isInert(f), false);
      assert.ok(icons(f).includes(f.doc.activeElement));
      assert.equal(f.saves.length, 1);
      assert.equal(f.saves[0].endingChosen, "B");
      assert.equal(endingTimers(f).length, 0);
      // send_evidence.exe opens the Ending_Choice_Dialog again (R7.5).
      openChoice(f);
      assert.equal(dialogCount(f), 1);
    }),
  );
}

test(
  "replaying Ending_B closes the earlier Unknown_Window first and plays the same sequence",
  withEndingDesktop({}, (f) => {
    chooseEnding(f, "B");
    run(SIGN_IN_HOLD_MS);
    endingB(f).find(cls("ending-b__retry")).dispatch("click");
    const oldWindow = windowEl(f, UNKNOWN_WINDOW);
    assert.ok(oldWindow);

    openChoice(f);
    const mark = f.log.length;
    choiceButtons(f).find((b) => b.textContent === "Close the laptop").dispatch("click");
    const choiceAt = f.now();
    assert.deepEqual(f.log.slice(mark).map((e) => e.name), ["onDialogClose", "onEndingChosen", "showSignInToast"]);
    assert.deepEqual(argsOf(f, "onEndingChosen"), [["B"], ["B"]]);
    assert.equal(f.saves.length, 2);
    assert.equal(f.saves[1].endingChosen, "B");

    // The earlier window stays until the new one opens at 2000 ms.
    tick(UNKNOWN_DELAY_MS - 1);
    assert.equal(windowEl(f, UNKNOWN_WINDOW), oldWindow);
    tick(1);
    assert.deepEqual(windowIds(f), [UNKNOWN_WINDOW]);
    assert.notEqual(windowEl(f, UNKNOWN_WINDOW), oldWindow);
    assert.equal(oldWindow.parentNode, null);
    assert.equal(shownText(f, UNKNOWN_WINDOW), "");
    assert.equal(announcedCount(f, UNKNOWN_TEXT), 2);

    // Same typing and the same screen time.
    tick(TYPE_INTERVAL_MS);
    assert.equal(shownText(f, UNKNOWN_WINDOW), typedPrefix(UNKNOWN_TEXT, 1));
    run(L * TYPE_INTERVAL_MS - TYPE_INTERVAL_MS);
    assert.equal(shownText(f, UNKNOWN_WINDOW), UNKNOWN_TEXT);
    assert.equal(f.now() - choiceAt, TYPING_END_MS);
    checkScreenOnTime(f, choiceAt);
    assert.equal(endingB(f).find(cls("ending-b__note")).textContent, ENDING_B_NOTE);
    assert.equal(count(f, "showSignInToast"), 2);
    assert.equal(announcedCount(f, UNKNOWN_TEXT), 2);
  }),
);

// ---- Typing_Shortcut ---------------------------------------------------------

// Checks the full note at once and the screen still on its timer from the choice.
function checkAfterShortcut(f, article, choiceAt) {
  const mark = f.log.length;
  assert.equal(shownText(f, UNKNOWN_WINDOW), UNKNOWN_TEXT);
  assert.deepEqual(lineTexts(article), [...UNKNOWN_LINES]);
  assert.equal(article.scrollTop, SCROLL_HEIGHT);
  // Only the screen timer is pending; no typing timer (R6.11, R6.12).
  assert.deepEqual(endingTimers(f).map((t) => t.ms), [SIGN_IN_HOLD_MS]);
  // No visible control or new text in the window content (R6.15).
  const content = contentEl(f, UNKNOWN_WINDOW);
  assert.equal(content.querySelectorAll("button").length, 0);
  assert.equal(content.descendants().every((e) => e === article || cls("notes-article__line")(e)), true);
  assert.equal(content.descendants().filter((e) => e !== article).map((e) => e.textContent).join("\n"), UNKNOWN_TEXT);
  assert.equal(article.className, "notes-article notes-article--typed");
  // Later ticks add nothing.
  tick(TYPE_INTERVAL_MS * 3);
  assert.equal(shownText(f, UNKNOWN_WINDOW), UNKNOWN_TEXT);
  // No reducer event: the hook log gains nothing until the screen (R6.12).
  run(choiceAt + SIGN_IN_HOLD_MS - f.now() - 1);
  assert.deepEqual(f.log.slice(mark), []);
  assert.equal(endingB(f), undefined);
  tick(1);
  assert.ok(endingB(f));
  assert.equal(f.now() - choiceAt, SIGN_IN_HOLD_MS);
  assert.deepEqual(f.log.slice(mark).map((e) => e.name), ["onDialogOpen"]);
  assert.equal(shownText(f, UNKNOWN_WINDOW), UNKNOWN_TEXT);
  assert.equal(announcedCount(f, UNKNOWN_TEXT), 1);
  assert.equal(partialAnnounced(f), false);
  assert.equal(count(f, "noteKeystroke"), 0);
}

for (const target of ["article", "paragraph"]) {
  test(
    `a click on the ${target} during typing shows the full note at once`,
    withEndingDesktop({ scrollHeight: SCROLL_HEIGHT }, (f) => {
      chooseEnding(f, "B");
      const choiceAt = f.now();
      run(UNKNOWN_DELAY_MS + TYPE_INTERVAL_MS * 7);
      const article = typedArticle(f, UNKNOWN_WINDOW);
      assert.equal(shownText(f, UNKNOWN_WINDOW), typedPrefix(UNKNOWN_TEXT, 7));
      article.scrollTop = 0;
      const el = target === "article" ? article : article.children[0];
      el.dispatch("click");
      checkAfterShortcut(f, article, choiceAt);
    }),
  );
}

test(
  "Enter on the focused article during typing shows the full note, prevents the default, and keeps propagating",
  withEndingDesktop({ scrollHeight: SCROLL_HEIGHT }, (f) => {
    chooseEnding(f, "B");
    const choiceAt = f.now();
    run(UNKNOWN_DELAY_MS + TYPE_INTERVAL_MS * 7);
    const article = typedArticle(f, UNKNOWN_WINDOW);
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
    checkAfterShortcut(f, article, choiceAt);
  }),
);

test(
  "repeated clicks and Enter presses after a shortcut change nothing",
  withEndingDesktop({}, (f) => {
    chooseEnding(f, "B");
    const choiceAt = f.now();
    run(UNKNOWN_DELAY_MS + TYPE_INTERVAL_MS * 4);
    typedArticle(f, UNKNOWN_WINDOW).dispatch("click");
    const before = snapshot(f);
    useEveryShortcut(f);
    useEveryShortcut(f);
    assert.deepEqual(snapshot(f), before);
    checkScreenOnTime(f, choiceAt);
    assert.equal(announcedCount(f, UNKNOWN_TEXT), 1);
    assert.equal(count(f, "noteKeystroke"), 0);
  }),
);

test(
  "a shortcut after typing ended changes nothing",
  withEndingDesktop({}, (f) => {
    chooseEnding(f, "B");
    const choiceAt = f.now();
    run(TYPING_END_MS);
    assert.equal(shownText(f, UNKNOWN_WINDOW), UNKNOWN_TEXT);
    const before = snapshot(f);
    useEveryShortcut(f);
    assert.deepEqual(snapshot(f), before);
    checkScreenOnTime(f, choiceAt);
    assert.equal(announcedCount(f, UNKNOWN_TEXT), 1);
  }),
);

for (const mode of ["Calm_Mode", "Reduced_Motion"]) {
  const opts = mode === "Calm_Mode" ? { calm: true } : { reducedMotion: true };
  test(
    `a shortcut in a Reduced_Ending (${mode}) changes nothing`,
    withEndingDesktop(opts, (f) => {
      chooseEnding(f, "B");
      const choiceAt = f.now();
      run(UNKNOWN_DELAY_MS + TYPE_INTERVAL_MS * 2);
      const before = snapshot(f);
      useEveryShortcut(f);
      assert.deepEqual(snapshot(f), before);
      checkScreenOnTime(f, choiceAt);
      assert.equal(announcedCount(f, UNKNOWN_TEXT), 1);
      assert.equal(count(f, "noteKeystroke"), 0);
    }),
  );
}

test(
  "Enter while the article does not have focus leaves the typing running",
  withEndingDesktop({}, (f) => {
    chooseEnding(f, "B");
    run(UNKNOWN_DELAY_MS + TYPE_INTERVAL_MS * 5);
    const article = typedArticle(f, UNKNOWN_WINDOW);

    // Enter on the focused title bar: the Window_Manager's move mode, as before.
    const e = enterOn(titleBar(f, UNKNOWN_WINDOW));
    assert.equal(e.defaultPrevented, true);
    assert.equal(f.announced.at(-1), MOVE_MODE_TEXT);
    assert.equal(shownText(f, UNKNOWN_WINDOW), typedPrefix(UNKNOWN_TEXT, 5));
    tick(TYPE_INTERVAL_MS);
    assert.equal(shownText(f, UNKNOWN_WINDOW), typedPrefix(UNKNOWN_TEXT, 6));

    // Enter aimed at the article while focus is elsewhere.
    assert.notEqual(f.doc.activeElement, article);
    const e2 = article.dispatch("keydown", { key: "Enter" });
    assert.equal(e2.defaultPrevented, false);
    tick(TYPE_INTERVAL_MS);
    assert.equal(shownText(f, UNKNOWN_WINDOW), typedPrefix(UNKNOWN_TEXT, 7));

    // A non-Enter key on the focused article does nothing either.
    article.focus();
    article.dispatch("keydown", { key: "a" });
    tick(TYPE_INTERVAL_MS);
    assert.equal(shownText(f, UNKNOWN_WINDOW), typedPrefix(UNKNOWN_TEXT, 8));
    assert.equal(count(f, "noteKeystroke"), 0);
    assert.equal(announcedCount(f, UNKNOWN_TEXT), 1);
  }),
);
