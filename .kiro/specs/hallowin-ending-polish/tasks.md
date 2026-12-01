# Implementation Plan: HalloWin Ending Polish

## Overview

JavaScript (ES modules), same stack as the earlier phases. The plan starts with the additive Atmosphere change (the Mira_Toast), which keeps the whole suite green on its own. It then changes the pure `src/game/ending.js` (texts, timings, `typedLines`, new reducer phases), the Desktop ending effects in `src/os/desktop.js` (shared typing helper with the Typing_Shortcut, Ending_A Title_Card, Ending_B Unknown_Window and note, cancellation), the styles, and finally the docs.

Rules for every task:

- Changes are additive except the text and sequence changes listed in requirements.md "These existing behaviors change on purpose". Every existing export keeps its name and signature.
- Reuse the existing Ending_Reducer, Notes_Renderer (`src/apps/notes.js`), Window_Manager (`src/os/windowManager.js`), Atmosphere toast slot, Live_Region, and the Calm_Mode / Reduced_Motion `reduced` flag. Do not edit `src/apps/notes.js`, `src/os/windowManager.js`, or `tests/fakeDom.js`.
- `src/game/ending.js` stays pure: no import, no DOM, no clock, no storage.
- Existing test files change only in tasks 3.3 and 4.4, and only with the edits a to j of Requirement 14.2 in `tests/endings.test.js`. Every other existing test file stays unchanged and must pass.
- Between task 3.2 and task 4.3 the Desktop does not yet handle the new reducer effects, so the Ending_A Desktop tests in `tests/endings.test.js` fail in that window. Run only the named test files inside tasks 3 and 4; the full suite must pass at checkpoint 7.
- Every test task is required. No task is optional.
- Each property test goes in its own file under `tests/` with `numRuns >= 100`, tagged `// Feature: hallowin-ending-polish, Property N: <title>` and `// **Validates: Requirements X.Y**`.
- Run the suite with `npm test` (`node --test`, single run, no watch mode).
- No new sound, image, or font file. No new Progress field, key, or version. Nothing new is written to localStorage.
- New user-facing text has no Microsoft product names (the window is "Notes", never "Notepad"), no violence, no gore, no explicit threat, no "F12", and no "console".

## Tasks

- [x] 1. Mira_Toast in the Atmosphere and its wiring
  - [x] 1.1 Add the Mira_Toast to `src/os/atmosphere.js`
    - Export `MIRA_SENDER = 'mira_hale'`, `MIRA_TOAST_MESSAGE = 'See you on the team page.'`, and `MIRA_TOAST_ANNOUNCEMENT` (`"mira_hale: See you on the team page."`).
    - Move the body of `buildCorvinToast` into a shared `buildMessageToast(sender, message)`; `buildCorvinToast(message = CORVIN_MESSAGE)` delegates to it, so its DOM stays the same.
    - Add `showMiraToast({ silent = false } = {})` next to `showSignIn`: returns `false` when destroyed or without a toast host; otherwise `clearEffect()` and `mountToast(buildMessageToast(MIRA_SENDER, MIRA_TOAST_MESSAGE), 'mira', MIRA_TOAST_ANNOUNCEMENT, !silent)` and returns `true`. No Scare_Gate, no typing-state check, shown under Calm_Mode.
    - Rely on the existing `mountToast` (single slot, replace, one announcement, optional sound, 8000 ms close, close button, no dimming), the existing Calm_Mode subscription (removal), and `destroy()`.
    - Keep every existing export, scare name, and toast kind unchanged.
    - _Requirements: 2.2, 2.3, 2.4, 2.5, 2.7, 2.8, 2.9, 2.10, 2.11, 2.12, 13.4_

  - [x] 1.2 Write unit tests in `tests/endingPolish.miraToast.test.js`
    - Atmosphere on the fake DOM with injected timers and `playSound`.
    - DOM and class `toast toast--message`, `role="group"`, accessible name "Message from mira_hale", sender and message text, one announcement of `MIRA_TOAST_ANNOUNCEMENT`.
    - One sound when `silent` is `false`, none when `true`; shown under Calm_Mode and with a blocking Scare_Gate.
    - Closes at 8000 ms and by its close button; no wallpaper dimming; replaces a visible Atmosphere_Toast; removed when Calm_Mode turns on; `showMiraToast` returns `false` after destroy.
    - `buildCorvinToast()` with no argument gives the same DOM as before.
    - _Requirements: 2.2, 2.3, 2.4, 2.5, 2.7, 2.8, 2.9, 2.10, 2.11, 2.12, 13.4, 15.6_

  - [x] 1.3 Wire `showMiraToast` in `src/main.js`
    - Add `showMiraToast: (o) => atmosphere && atmosphere.showMiraToast(o),` with a short comment, next to the existing `showSignInToast` wiring in the `mountRealDesktop` options. Keep the four existing callbacks.
    - _Requirements: 2.13, 14.4_

- [x] 2. Checkpoint - Ensure all tests pass
  - Run `npm test` (`node --test`) once and confirm every test passes, including all existing tests. Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 13.4, 14.1, 16.6_

- [x] 3. Pure ending texts, timings, and reducer in `src/game/ending.js`
  - [x] 3.1 Add the new texts, timings, `typedLines`, and `creditsLines`
    - Export the frozen `MIRA_LETTER_LINES` (nine Glossary lines) and set `MIRA_MESSAGE` to `MIRA_LETTER_LINES.join("\n\n")`.
    - Export `TITLE_SECOND_LINE`, `CONTINUE_LABEL`, the frozen `CREDITS_LINES` (seven Glossary lines), `UNKNOWN_TITLE`, the frozen `UNKNOWN_LINES`, `UNKNOWN_TEXT` (`UNKNOWN_LINES.join("\n")`, 82 characters), and `ENDING_B_NOTE`.
    - Use straight `'` only; write the em dash as `"\u2014 "` and each credits separator as `" \u00B7 "`.
    - Export `TITLE_CARD_DELAY_MS` 3000, `TITLE_LINE_DELAY_MS` 1500, `ENDING_A_CREDITS_MS` (sum, 6500), `UNKNOWN_DELAY_MS` 2000, `UNKNOWN_HOLD_MS` 3000, and change `SIGN_IN_HOLD_MS` to `UNKNOWN_DELAY_MS + UNKNOWN_TEXT.length * TYPE_INTERVAL_MS + UNKNOWN_HOLD_MS` (8280). Keep `TYPE_INTERVAL_MS` 40, `CREDITS_DELAY_MS` 2000, `FADE_MS` 1500.
    - Add `typedLines(text, count)`: `[""]` for a non-string text or a non-finite or non-number count (including `±Infinity`), otherwise `typedPrefix(text, count).split("\n")`. Never throws.
    - Change `creditsLines()` to return `[...CREDITS_LINES]` and ignore any argument.
    - Keep every existing export with its name and signature; no import.
    - _Requirements: 1.2, 4.1, 4.2, 4.4, 6.4, 7.2, 8.3, 8.4, 9.2, 9.3, 9.4, 12.5, 12.6, 12.7, 12.9_

  - [x] 3.2 Add the new reducer phases and transitions
    - Add `"aToast"`, `"aTitle"`, `"aContinue"` to `PHASES`; keep the state shape and `createEndingState()`.
    - `choose` B: insert `{ type: "schedule", name: "unknown", ms: UNKNOWN_DELAY_MS }` between `showSignIn` and the `screen` schedule.
    - Add a small helper `stepEndingATimer(state, name)` for `aWaitCredits` + `credits` → `aToast` (`showMiraToast { silent: reduced }`, schedule `titleCard`), `aToast` + `titleCard` → `aTitle` (`showTitleCard { fade: !reduced }`, schedule `titleLine`), and `aTitle` + `titleLine` → `aContinue` (`openCredits`, `showTitleLine`).
    - Add `aContinue` + `continue` → `idle` with `removeTitleCard`, and `bSignIn` + `timer unknown` returning the same state object with `{ type: "openUnknown", instant: reduced }`.
    - Keep the outer `try`, `isEndingState`, "null means ignore", `destroy` from every non-destroyed phase, and `save` only for a valid `choose` in `choice`.
    - _Requirements: 5.1, 5.4, 9.1, 9.5, 9.6, 9.7, 9.8, 11.4_

  - [x] 3.3 Apply edits a to e of Requirement 14.2 to `tests/endings.test.js`
    - a: add `ENDING_A_CREDITS_MS`, `TITLE_CARD_DELAY_MS`, and `UNKNOWN_DELAY_MS` to the named imports from `"../src/game/ending.js"`; remove nothing.
    - b: insert `{ type: "schedule", name: "unknown", ms: UNKNOWN_DELAY_MS },` in the choose B test, between the `showSignIn` and `screen` entries.
    - c: rename the `aWaitCredits + timer credits` test and replace its expectation with `"aToast"` and the `showMiraToast` / `titleCard` schedule effects, exactly as written in Requirement 14.2 c.
    - d: in `"typedPrefix clamps the count to the message"` replace `"Y"` → `"I"`, `"You f"` → `"If yo"`, `"Yo"` → `"If"`.
    - e: rename the `creditsLines` test to `"creditsLines gives the seven credits lines in order"` and expect the seven Credits_Lines; keep the call `creditsLines(GAME_TITLE)`.
    - Make no other edit. Run only the reducer and text tests of this file at this point (the Desktop tests follow in task 4.4).
    - _Requirements: 14.2, 14.3, 14.5_

  - [x] 3.4 Write unit tests in `tests/endingPolish.texts.test.js`
    - Exact `MIRA_LETTER_LINES`, `CREDITS_LINES`, `UNKNOWN_LINES`, `TITLE_SECOND_LINE`, `CONTINUE_LABEL`, `ENDING_B_NOTE`, and the Atmosphere `MIRA_SENDER`, `MIRA_TOAST_MESSAGE`, `MIRA_TOAST_ANNOUNCEMENT`, in order; the three arrays are frozen.
    - `MIRA_MESSAGE === MIRA_LETTER_LINES.join("\n\n")`, `UNKNOWN_TEXT === UNKNOWN_LINES.join("\n")`, `UNKNOWN_TEXT.length === 82`.
    - U+0027 in every apostrophe, U+2014 followed by U+0020 at the start of the signature, U+00B7 with one space on each side in Credits line 2, and no U+2018, U+2019, U+201C, or U+201D anywhere.
    - Every timing constant of Requirement 9.2 with its exact value, including `ENDING_A_CREDITS_MS === 6500` and `SIGN_IN_HOLD_MS === 8280`.
    - `creditsLines()` and `creditsLines(GAME_TITLE)` return equal arrays that are distinct objects on each call.
    - `typedLines` returns `[""]` for `Infinity`, `-Infinity`, `"3"`, `undefined`, and a non-string text.
    - No brand, gore, or threat word from the lists in `tests/late.static.test.js`, and no "F12" or "console" in any letter case, in any new text.
    - _Requirements: 1.2, 2.5, 4.1, 4.2, 6.4, 7.2, 8.4, 9.2, 9.3, 12.5, 12.6, 12.9, 15.1_

  - [x] 3.5 Write unit tests in `tests/endingPolish.reducer.test.js`
    - Every new and changed row of the Requirement 9.5 table, for `reduced` `true` and `false`, with exact next phase and exact effect list in order.
    - `bSignIn` + `timer unknown` returns the same state object.
    - `destroy` from `aToast`, `aTitle`, and `aContinue` gives `destroyed` and `[{ type: "cancelAll" }]`.
    - The ignored pairs `aToast` + `continue`, `aTitle` + `continue`, `aTitle` + `timer titleCard`, `aContinue` + `open`, `aContinue` + `timer titleLine`, `bScreen` + `timer unknown`, and `idle` + `continue` each return the same state object and `[]`.
    - No new transition emits `save`.
    - _Requirements: 5.1, 5.4, 9.1, 9.5, 9.6, 9.7, 9.8, 15.2_

  - [x] 3.6 Write property test in `tests/endingPolish.reducer.property.test.js`
    - **Property 1: The Ending_Reducer is total, saves only on a valid choice, and is inert after destroy**
    - Start states: each of the ten phases reached through the reducer, plus malformed values (`null`, `{}`, unknown phase, non-boolean `reduced`, choice outside `"A"`/`"B"`).
    - Events: weighted `open`, `cancel`, `choose` (any choice, any `reduced`), `typingDone`, `messageClosed`, `timer` with `credits`, `titleCard`, `titleLine`, `unknown`, `screen` and random names, `continue`, `tryAgain`, `destroy`, and malformed values (`null`, strings, numbers, `{ type: "__proto__" }`, `fc.anything()`). A simulated scheduler fires pending `schedule` and `typingDone` jobs in random order.
    - Assert: never throws; `effects` is an array; known phase for valid starts; unlisted pairs and malformed inputs return the same state and `[]`; `[]` after an accepted `destroy`; `save` only for a valid `choose` in `choice`, once, followed by one matching `reportChoice`; `openChoice` only for `open` in `idle`. Coverage checks that some runs reach `aContinue`, some reach `bScreen`, and some send events after `destroy`. `numRuns: 300`.
    - **Validates: Requirements 5.3, 5.4, 9.5, 9.6, 9.7, 9.8, 11.4, 13.2, 16.1**

  - [x] 3.7 Write property test in `tests/endingPolish.typedText.property.test.js`
    - **Property 2: typedLines matches typedPrefix and only reveals prefixes**
    - Texts from `fc.string`, `fc.fullUnicodeString`, line arrays joined by `"\n"`, plus `MIRA_MESSAGE` and `UNKNOWN_TEXT`. Counts from `fc.integer`, `fc.double({ noDefaultInfinity: true })` with `NaN`, and huge integers.
    - Assert `typedLines(text, count).join("\n") === typedPrefix(text, count)`, the joined text is a prefix of `text`, every line but the last equals the matching full line, the last line is a prefix of its full line, and `[""]` for a non-string text. A second loop checks every integer count from 0 to the length of both fixed texts. `numRuns: 200`.
    - **Validates: Requirements 8.2, 8.3, 8.4, 16.2**

- [x] 4. Desktop typing helper, Typing_Shortcut, and Ending_A in `src/os/desktop.js`
  - [x] 4.1 Replace `typeNext` and `typingTimer` with the shared typing helper and the Typing_Shortcut
    - Add `let typing = null;` and the functions `startTyping(article, text, onDone)`, `typeLater`, `typeStep`, `completeJob`, `stopTyping` (same name, used by the `stopTyping` effect), `finishTyping`, `clearJobTimer`, `attachShortcut`, `showTyped`, `syncLines`, and `scrollToEnd`, as in design.md 2a, with the Typing job shape of "Data Models".
    - One job at a time; every step through `endingLater` (an Ending_Timer); the first character appears `TYPE_INTERVAL_MS` after the start.
    - `syncLines` updates paragraph text in place from `typedLines(text, count)` and appends `p.notes-article__line` per new line, so a focused article keeps focus; `scrollToEnd` sets `scrollTop = scrollHeight`. Both do nothing when the article is not an element.
    - `completeJob` sets `done`, clears the timer, detaches the listeners, and calls `onDone` once. `stopTyping` does the same without `onDone`. `finishTyping` shows the full text and calls `completeJob`; it does nothing when no job runs and never announces.
    - `attachShortcut(job)`: one `click` listener and one `keydown` listener on the typed article. Enter acts only when `e.target === article` and `doc.activeElement === article`; it calls `e.preventDefault()` and `finishTyping()`. Neither handler calls `stopPropagation`, `noteKeystroke`, or dispatches an event. `job.detach` removes both. Skip when the article has no `addEventListener`.
    - Add no visible control, attribute, or hint text.
    - _Requirements: 1.3, 1.6, 1.8, 1.10, 1.12, 1.13, 1.14, 1.15, 1.16, 1.17, 6.2, 6.8, 6.11, 6.13, 6.14, 6.15, 8.1, 8.2, 8.3, 8.5_

  - [x] 4.2 Open the letter and the credits through a shared typed Notes window
    - Add `openTypedNotesWindow({ id, title, text, instant, onClose })`: `wm.open` with a `render` that calls `renderNotesFn` with `lines: typedLines(text, instant ? text.length : 0)`, `handwriting: false`, `focusable: true`, `label: title`, and `doc`; add the class `notes-article--typed` when the article has a `classList`; return `onClose` as the cleanup; return the article.
    - Change `openMiraMessage(instant)`: `stopTyping()`, bump `messageToken`, close an earlier `file:mira.txt` and an earlier `ending:credits` with `wm.close`, open through `openTypedNotesWindow` (token-guarded `messageClosed` in `onClose`), `announce(MIRA_MESSAGE)` once, then, when not instant, `startTyping(article, MIRA_MESSAGE, () => ending('typingDone'))`.
    - Change `openCreditsWindow()`: close an earlier `ending:credits`, then open it with `lines: creditsLines()`, untyped, id `ending:credits`, title "Credits".
    - _Requirements: 1.1, 1.2, 1.4, 1.5, 1.7, 1.11, 4.1, 4.3, 4.4, 5.2, 5.3, 12.1_

  - [x] 4.3 Add the Title_Card, the new Ending_A effects, and their cancellation
    - Document the optional `showMiraToast({ silent })` option in the header comment next to `showSignInToast`. Import `TITLE_SECOND_LINE`, `CONTINUE_LABEL`, and `typedLines` from `ending.js` as needed.
    - Add `runEndingEffect` cases: `showMiraToast` → `fireHook('showMiraToast', { silent: effect.silent === true || isCalm() })`; `showTitleCard` → `showTitleCard(effect.fade === true)`; `showTitleLine` → `showTitleLine()`; `removeTitleCard` → `removeTitleCard({ report: true })`. Keep the order and behavior of the existing cases.
    - Add `let titleCard = null;` and make `desktopDialogOpen()` return `Boolean(activeDialog || endingB || titleCard)`.
    - `showTitleCard(fade)`: build the DOM of design.md 2c (`role="dialog"`, `aria-modal="true"`, `aria-labelledby="title-card-title"`, `tabindex="-1"`, Title_Line from `GAME_TITLE`), class `title-card title-card--fade` or `title-card`, append to the Desktop_Root, Escape `keydown` sends `ending('continue')`, `createFocusTrap`, `wm.setInert(true)`, focus the card, `announce(GAME_TITLE)`, `fireHook('onDialogOpen')`, `setCountdownDialog(true)`.
    - `showTitleLine()`: once, append `p.title-card__second` ("She does.") and a native `button.title-card__continue` ("Continue") whose `click` sends `ending('continue')`; `announce(TITLE_SECOND_LINE)`; focus the button.
    - `removeTitleCard({ report })`: release the trap, remove the element, `wm.setInert(desktopDialogOpen())`; with `report`, `setCountdownDialog(false)`, `fireHook('onDialogClose')`, then focus another open Desktop_Dialog, else `wm.focus('ending:credits')` when open, else `focusIconGrid()`.
    - In `cancelEnding()`, call `stopTyping()` first, then clear the other `endingTimers`, bump `messageToken`, and call `removeTitleCard({ report: false })` next to the existing `removeEndingB({ report: false })`.
    - Without the new options, every other flow runs as before.
    - _Requirements: 2.1, 2.6, 2.14, 3.1, 3.2, 3.3, 3.4, 3.5, 3.8, 3.9, 3.10, 3.11, 3.12, 5.1, 5.4, 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.9, 11.1, 11.3, 12.3_

  - [x] 4.4 Apply edits f to j of Requirement 14.2 to `tests/endings.test.js`
    - f: replace the `miraText` helper with `const miraText = (f) => lineTexts(windowEl(f, "file:mira.txt")).join("\n");`.
    - g: rename the Ending_A typing test to `"Ending_A saves once, types one character per 40 ms, and opens the credits after the title card"`, replace `tick(CREDITS_DELAY_MS - 1);` with `advance(ENDING_A_CREDITS_MS - 1);`, and expect the seven Credits_Lines.
    - h: in `` `Ending_A under ${mode} shows the full message at once` `` replace `tick(CREDITS_DELAY_MS - 1);` with `advance(ENDING_A_CREDITS_MS - 1);`.
    - i: in the early-close test replace `tick(CREDITS_DELAY_MS - 1);` with `advance(ENDING_A_CREDITS_MS - 1);`.
    - j: in the reopen test use `ENDING_A_CREDITS_MS` in the `advance` call and insert `f.desktop.element.find(cls("title-card__continue")).dispatch("click");` directly after `assert.equal(windowIds(f).includes("ending:credits"), true);`.
    - Make no other edit. Run `node --test tests/endings.test.js` and confirm it passes.
    - _Requirements: 14.1, 14.2, 14.3, 14.5_

  - [x] 4.5 Create the shared fixture `tests/endingPolish.fixture.js`
    - Export a Desktop fixture on `makeDoc` from `tests/fakeDom.js` with mocked `setTimeout`, the pending-timeout tracker, an `advance(ms, step)` helper (step 40 ms or less), logged hooks including `showMiraToast`, `showSignInToast`, `onDialogOpen`, `onDialogClose`, `onEndingChosen`, `noteKeystroke`, and `announce`, options for Calm_Mode and Reduced_Motion, a `localStorage` stub for confirmed "Reset game" (`.reset-button` then `.reset-yes`), and small DOM query helpers (window element by id, line texts, typed article).
    - The file name must not match the `node --test` patterns, so it is not run as a test.
    - _Requirements: 15.3, 15.4, 15.5, 16.3, 16.4_

  - [x] 4.6 Write unit tests in `tests/endingPolish.endingA.test.js`
    - Letter: typed at 40 ms per character with Shown_Text equal to `typedPrefix(MIRA_MESSAGE, n)` at chosen steps; 17 paragraphs when complete with empty odd paragraphs (`textContent === ""`); `scrollTop` equals a stubbed `scrollHeight` after each character; one announcement of the full letter; no `noteKeystroke`; window title "mira.txt", no handwriting, article labelled "mira.txt"; instant letter under Calm_Mode and under Reduced_Motion.
    - Mira_Toast: one `showMiraToast` call 2000 ms after the letter with `silent: false`; `silent: true` under Calm_Mode, under Reduced_Motion, and when Calm_Mode turns on after the choice; a missing option and a throwing option still lead to the Title_Card.
    - Title_Card: appears 3000 ms after the toast request with `role`, `aria-modal`, accessible name equal to `GAME_TITLE`, focus on the card, inert Desktop, one `onDialogOpen`, fade class only outside a Reduced_Ending, one announcement of the Title_Line; Escape ignored before Continue; `openApp("pythonNotes")` and `send_evidence.exe` blocked while the card shows.
    - Title line: at +1500 ms "She does." and the "Continue" button, "She does." announced once and last, focus on Continue; the Credits_Window opens behind the card with the seven Credits_Lines before Continue gets focus.
    - Continue (click, and Escape after it is shown) removes the card, ends inert, calls `onDialogClose` once, and focuses the Credits_Window; with the Credits_Window closed first, focus goes to the Icon_Grid.
    - Replay: after Continue, `send_evidence.exe` opens the dialog again; Ending_A closes the earlier `mira.txt` and Credits windows with no ending event, plays the same sequence, saves `endingChosen: "A"` once, and calls `onEndingChosen("A")` once.
    - Typing_Shortcut: a `click` on the article and, in a separate test, Enter `keydown` on the focused article during typing each show the full letter at once, leave only the `credits` timer pending, add no character on later ticks, and set `scrollTop` to `scrollHeight`; exactly one `showMiraToast` call `CREDITS_DELAY_MS` after the shortcut, the Title_Card `TITLE_CARD_DELAY_MS` later, and the Credits_Window `ENDING_A_CREDITS_MS` after the shortcut, measured with the mocked clock.
    - Typing_Shortcut details: the Enter event has `defaultPrevented === true`, `stopPropagation` was not called, and a stand-in listener on the topmost ancestor of the article receives it; a click or Enter after typing ended, after an earlier shortcut, and in a Reduced_Ending changes no text, pending timer, effect, or announcement; Enter on the focused window title bar leaves typing running (the next tick adds a character); no `noteKeystroke` call; the full letter announced exactly once; no button or new text inside the window content.
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 1.10, 1.11, 1.12, 1.13, 1.14, 1.15, 1.16, 1.17, 2.1, 2.6, 2.14, 3.1, 3.2, 3.3, 3.4, 3.5, 3.8, 3.9, 3.10, 3.11, 3.12, 4.1, 4.3, 5.1, 5.2, 5.3, 5.4, 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 15.3_

- [x] 5. Ending_B, cancellation, and Desktop property tests in `src/os/desktop.js`
  - [x] 5.1 Add the Unknown_Window and the Ending_B_Note
    - Import `UNKNOWN_TITLE`, `UNKNOWN_TEXT`, and `ENDING_B_NOTE`. Add the `runEndingEffect` case `openUnknown` → `openUnknownWindow(effect.instant === true)`.
    - `openUnknownWindow(instant)`: bump `unknownToken`, close an earlier `file:unknown.txt`, remember `doc.activeElement` when a Desktop_Dialog is open, open through `openTypedNotesWindow` with id `file:unknown.txt` and title `UNKNOWN_TITLE` (its `onClose` calls `stopTyping()` only for the current token and the current job's article), `announce(UNKNOWN_TEXT)` once, restore the remembered focus, then, when not instant, `startTyping(article, UNKNOWN_TEXT, () => {})`. No reducer event and no dialog hook.
    - `showEndingB(fade)`: call `finishTyping()` first; append `<p id="ending-b-note" class="ending-b__note">` with `ENDING_B_NOTE` between the date and "Try again"; set `aria-describedby="ending-b-note"`. Keep role, label, classes, focus, trap, inert, `onDialogOpen`, Escape, and "Try again" unchanged.
    - In `cancelEnding()`, also bump `unknownToken`.
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8, 6.9, 6.10, 6.12, 7.1, 7.2, 7.3, 7.4, 7.5, 10.7, 10.8, 11.1, 12.1_

  - [x] 5.2 Confirm the Desktop cancellation path covers every new phase
    - Check that `destroy()` and the confirmed "Reset game" handler still send `ending('destroy')` before `wm.destroy()` and before the reset continues, and that `cancelEnding()` now runs `stopTyping()`, clears every timer in `endingTimers`, bumps both tokens, and removes the Title_Card and the Ending_B_Screen with no callbacks.
    - Check that after destroy `ending()`, `runEndingEffect`, and `fireHook` drop everything except `destroy` / `cancelAll`, so later timers, closes, clicks, and Typing_Shortcut events on a leftover article do nothing. Fix any gap in `src/os/desktop.js` with the smallest change.
    - _Requirements: 8.5, 11.1, 11.2, 11.3, 11.4, 11.5_

  - [x] 5.3 Write unit tests in `tests/endingPolish.endingB.test.js`
    - Sign_In_Toast still requested at the choice with its existing `silent` rule.
    - Unknown_Window at exactly 2000 ms with title "unknown.txt", no handwriting, article labelled "unknown.txt"; typed at 40 ms per character with Shown_Text equal to `typedPrefix(UNKNOWN_TEXT, n)`; three paragraphs and no blank line when complete; instant under Calm_Mode and under Reduced_Motion; one announcement of the full note; no `noteKeystroke`; focus returns to an open Puzzle_Dialog when the window opens behind it.
    - Ending_B_Screen absent at `SIGN_IN_HOLD_MS - 1` and present at `SIGN_IN_HOLD_MS`; "11:52 PM", "October 31", the Ending_B_Note, and "Try again" in that order; `aria-describedby="ending-b-note"` with `role`, `aria-modal`, and `aria-labelledby` unchanged; fade class rule unchanged.
    - Full note when the screen appears during typing (single `tick(SIGN_IN_HOLD_MS)`), with no pending typing timer; early close stops typing and the screen still appears on time; "Try again" and Escape unchanged; replay closes the earlier Unknown_Window first and plays the same sequence.
    - Typing_Shortcut: a `click` on the article and, in a separate test, Enter on the focused article during typing each show the full note at once, leave only the `screen` timer pending, add no character on later ticks, and scroll to the end; the hook log gains no entry; the Ending_B_Screen still appears at exactly `SIGN_IN_HOLD_MS` after the choice; repeated clicks and Enter presses, a shortcut after typing ended, and a shortcut in a Reduced_Ending change nothing; Enter on the title bar leaves typing running; `defaultPrevented` set and propagation kept; no `noteKeystroke`; the full note announced exactly once; no visible skip control.
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8, 6.9, 6.10, 6.11, 6.12, 6.13, 6.14, 6.15, 7.1, 7.2, 7.3, 7.4, 7.5, 10.7, 10.8, 12.9, 15.4_

  - [x] 5.4 Write unit tests in `tests/endingPolish.cancel.test.js`
    - For each phase `aTyping`, `aWaitCredits`, `aToast`, `aTitle`, `aContinue`, `bSignIn` before and after the Unknown_Window opens, and `bScreen`, and for both `destroy()` and a confirmed "Reset game":
    - no pending timer beyond the baseline before the first choice, no Title_Card, no Ending_B_Screen, and no `onDialogClose` from the destroy or Reset itself;
    - later ticks, window closes, button clicks, and clicks or Enter on a leftover typed article change no window text, open no window, call no option callback, and save nothing; nothing new appears in localStorage.
    - _Requirements: 8.5, 11.1, 11.2, 11.3, 11.4, 11.5, 15.5_

  - [x] 5.5 Write property test in `tests/endingPolish.desktopTyping.property.test.js`
    - **Property 3: A Typing_Window only ever shows a growing prefix of its Final_Text, and the Typing_Shortcut completes it once**
    - Each run mounts a fresh fixture Desktop for ending `"A"` or `"B"` in normal, Calm_Mode, or Reduced_Motion start mode. Actions in any order and number: `advance(1..400)` with a 10 ms step, `clickArticle` (article or one of its paragraphs), `enterArticle` (focus, then Enter `keydown`), `closeTypingWindow`, and `setCalm(on)`; shortcut actions stay possible after typing ends and after the window closes (on the last article seen).
    - After every action: Shown_Text is a prefix of the Final_Text and never shrinks while the window stays open; right after a shortcut used while typing, Shown_Text equals the Final_Text, no typing timer is pending, and later advances add nothing. After draining time: full Final_Text unless closed early.
    - Ending_A: exactly one `showMiraToast` call, at `CREDITS_DELAY_MS` after the first end of the letter (last character, shortcut, early close, or the choice for a Reduced_Ending). Ending_B: the Ending_B_Screen appears at `SIGN_IN_HOLD_MS` after the choice regardless of shortcuts. `noteKeystroke` is never called. `numRuns: 100`.
    - **Validates: Requirements 1.2, 1.3, 1.4, 1.7, 1.10, 1.12, 1.13, 1.15, 6.2, 6.3, 6.4, 6.6, 6.7, 6.11, 6.12, 6.13, 6.15, 8.1, 8.2, 16.3**

  - [x] 5.6 Write property test in `tests/endingPolish.destroy.property.test.js`
    - **Property 4: Destroy or Reset at any point stops every ending step**
    - Each run mounts a fresh fixture Desktop. Actions: choose A or B, `advance(1..2000)`, close a window, click Continue, click "Try again", Escape on the Title_Card, and click or Enter on a typed article. Insert exactly one `desktop.destroy()` or one confirmed "Reset game" at a random index, then more random actions and a long `advance`.
    - Assert right after it: no pending Ending_Timer beyond the baseline, no Title_Card, no Ending_B_Screen, no `onDialogClose` from the destroy or Reset. Assert afterwards: no window text change, no window opens, no call to `showMiraToast`, `showSignInToast`, `onDialogOpen`, `onDialogClose`, or `onEndingChosen`, and no save. `numRuns: 100`.
    - **Validates: Requirements 8.5, 11.1, 11.2, 11.3, 16.4**

- [x] 6. Styles and static checks
  - [x] 6.1 Add the new rules to `styles/endings.css`
    - `.title-card` (fixed, `inset: 0`, `z-index: 10000`, centered flex, `#000` background, `#f2f5fa` text, `font-size: 1rem`), `.title-card:focus { outline: none; }`, `.title-card__inner`, `.title-card__title` (2rem), `.title-card__second` (1.5rem), `.title-card__continue` styled like `.ending-b__retry` (1rem), and `.title-card__continue:focus-visible` with the shared 3px focus ring.
    - `.ending-b__note` (1.125rem, `#f2f5fa`).
    - `.notes-article--typed .notes-article__line:empty::before { content: "\200B"; }` for one line of blank space.
    - `.title-card--fade` and `.title-card--fade .title-card__second` reuse the `ending-b-fade` keyframes over 1.5s; `.calm-mode` guards and an `@media (prefers-reduced-motion: reduce)` block set `animation: none` for both selectors.
    - Every `font-size` is 1rem or larger. No new asset reference.
    - _Requirements: 1.9, 2.8, 3.1, 3.6, 3.7, 12.2, 12.3, 12.4, 12.8_

  - [x] 6.2 Write static tests in `tests/endingPolish.static.test.js`
    - `src/game/ending.js` has no `import`; `src/main.js` passes `showMiraToast` to `mountRealDesktop`.
    - Every `font-size` in `styles/endings.css` is at least 1rem; the `.calm-mode` and `prefers-reduced-motion` guards set `animation: none` for `.title-card--fade`; the blank-line `:empty::before` rule exists.
    - Asset references: read only the code and CSS files this feature changes (`src/game/ending.js`, `src/os/desktop.js`, `src/os/atmosphere.js`, `src/main.js`, `styles/endings.css`) with the `ROOT` + `read(rel)` pattern from `tests/late.static.test.js`. Find every `assets/...` path inside string literals (`'`, `"`, or backtick) and inside CSS `url(...)`, with or without a leading `./` or `../`. Assert that each path names a file on the pre-feature list: `assets/fonts/.gitkeep`, `assets/images/.gitkeep`, `assets/sounds/.gitkeep`, and the seven SVGs `assets/images/hallowin-logo.svg`, `assets/images/mira-avatar.svg`, `assets/images/team-blank.svg`, `assets/images/team-daniel.svg`, `assets/images/team-iris.svg`, `assets/images/team-tomas.svg`, `assets/images/wallpaper.svg`.
    - Do not compare the whole `assets/` file list, so later features can add assets.
    - _Requirements: 2.13, 3.7, 9.4, 11.4, 12.4, 12.8, 15.7_

- [x] 7. Checkpoint - Ensure all tests pass
  - Run `npm test` (`node --test`) once and confirm every new and existing test passes, including `tests/ending.reducer.property.test.js`, `tests/pythonNotes.dialogGuard.test.js`, `tests/late.static.test.js`, `tests/thoughts.content.test.js`, `tests/secondToast.test.js`, and the `tests/atmosphere*`, `tests/corvin*`, and `tests/scares*` files unchanged. Confirm that `tests/endings.test.js` differs only by edits a to j. Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 13.1, 13.2, 13.3, 13.4, 14.1, 14.4, 14.5, 15.8, 16.5, 16.6_

- [x] 8. Documentation
  - [x] 8.1 Update `README.md`
    - Replace the Ending A and Ending B descriptions in the Chapters 4 to 6 section with the new sequences: the letter, the Mira_Toast and its Calm_Mode rule, the Title_Card and its fade rule, the seven Credits_Lines, replay, the Unknown_Window, the Ending_B_Note, the new timings, and the Typing_Shortcut (click the typed text, or Enter while it has focus, with no visible skip button).
    - In the credits section, state that the Title_Card, the Unknown_Window, and the new Credits_Window are text only, that the Mira_Toast reuses the synthesized notification sound and is silent in Calm_Mode and with reduced motion, and that no sound, image, or font file was added.
    - Add the new test files of tasks 1.2, 3.4 to 3.7, 4.6, 5.3 to 5.6, and 6.2 to the test list.
    - _Requirements: 17.1, 17.2, 17.3_

  - [x] 8.2 Update `docs/manual-qa.md` section 23
    - Replace the checks that expect "You found me. Now they can't say I don't exist.", typing "in about 2 seconds", a Credits_Window "about 2 seconds" after the message with the game title and "All characters are fictional.", and the Ending_B_Screen "About 2 seconds later", with checks for the new texts and timings.
    - Add manual checks for every item of Requirement 17.5, including the Typing_Shortcut: click on the letter and on `unknown.txt` during typing, Enter with the article focused, Enter without focus, the Mira_Toast about 2 seconds after the shortcut and the Title_Card about 3 seconds after that, the Ending_B_Screen still about 8.3 seconds after "Close the laptop", and no change from a click or Enter after typing ended. Include contrast (Requirement 12.2) and "nothing graphic" (Requirement 12.7) review checks.
    - _Requirements: 12.2, 12.7, 17.4, 17.5_

- [x] 9. Final checkpoint - Ensure all tests pass
  - Run `npm test` (`node --test`) once more and confirm every test passes. Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 14.1, 16.6_

## Notes

- No task is optional. Every unit, static, and property test task is required (Requirement 15.8).
- Each task references requirement clauses for traceability; the property test tasks map one to one to design Properties 1 to 4.
- `src/os/desktop.js` is edited by tasks 4.1, 4.2, 4.3, 5.1, and 5.2, and `tests/endings.test.js` by tasks 3.3 and 4.4, so these tasks run in separate waves.
- The full suite is expected to fail between tasks 3.2 and 4.4 (Ending_A Desktop tests in `tests/endings.test.js`); checkpoint 7 is the first full-suite run after the sequence changes.
- Contrast and "nothing graphic" are reviewed by hand through the manual QA checks of task 8.2.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.3"] },
    { "id": 1, "tasks": ["1.2"] },
    { "id": 2, "tasks": ["2"] },
    { "id": 3, "tasks": ["3.1"] },
    { "id": 4, "tasks": ["3.2"] },
    { "id": 5, "tasks": ["3.3", "3.4", "3.5", "3.6", "3.7"] },
    { "id": 6, "tasks": ["4.1", "6.1"] },
    { "id": 7, "tasks": ["4.2"] },
    { "id": 8, "tasks": ["4.3"] },
    { "id": 9, "tasks": ["4.4", "4.5"] },
    { "id": 10, "tasks": ["4.6"] },
    { "id": 11, "tasks": ["5.1"] },
    { "id": 12, "tasks": ["5.2"] },
    { "id": 13, "tasks": ["5.3", "5.4", "6.2"] },
    { "id": 14, "tasks": ["5.5", "5.6"] },
    { "id": 15, "tasks": ["7"] },
    { "id": 16, "tasks": ["8.1", "8.2"] },
    { "id": 17, "tasks": ["9"] }
  ]
}
```
