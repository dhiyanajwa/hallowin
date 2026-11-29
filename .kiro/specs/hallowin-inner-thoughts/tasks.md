# Implementation Plan: HalloWin Inner Thoughts

## Overview

JavaScript (ES modules), same stack as the earlier phases. The plan follows the Phase 3 quest pattern from design.md. Work starts with the pure modules in dependency order: the Thought_Catalog (`src/game/thoughts.js`), the Thought_Engine (`src/game/thoughtEngine.js`), the Explorer_Files list in `src/game/files.js`, and the Progress_Store version 6 bump. Each code change that breaks an existing test is paired, in the same sub-task or the same top-level task, with the Requirement 14 edit that fixes it, so the suite is green at every checkpoint. After the pure layer come the three story changes, the DOM shell (`src/os/thoughtBubble.js`), the Desktop additions, the styles, the `main.js` wiring with the injected Visibility_Source, and the docs.

Rules for every task:

- Changes are additive. Make only the changes listed in design.md "Changes to existing modules". The only deliberate behavior changes are: the last `DIARY_LINES` entry, the ninth `NOTE_LINES` entry, the fourth `CONSOLE_LINES` entry, `PROGRESS_VERSION` 5 to 6 with `shownThoughtIds`, the nine-file File_Explorer, and `progress.js` importing `./thoughts.js`.
- Do not change `explorer.js`, `startMenu.js`, `questNotifier.js`, `questEngine.js`, `quests.js`, `atmosphere.js`, `scares.js`, `liveRegion.js`, `unlockDialog.js`, `windowManager.js`, any file under `vellum-labs/`, or `.github/workflows/pages.yml`.
- `src/game/thoughts.js` and `src/game/files.js` import nothing. `src/game/thoughtEngine.js` imports only `./thoughts.js`. `src/game/progress.js` imports only `./quests.js` and `./thoughts.js`. `src/os/thoughtBubble.js` imports only the engine, the catalog, `progress.js`, and `liveRegion.js`, never `scares.js`. Only `src/main.js` imports `thoughtBubble.js`.
- Existing test files change only in sub-tasks 4.2 to 4.6, 6.1 to 6.3, and 8.1, only in the edit kinds of Requirement 14.2, and only for the files of Requirement 14.3. Every other existing test file stays unchanged and must pass. `tests/fakeDom.js` may only gain new helpers.
- Every test task is required. No task is optional.
- Each property test goes in its own file under `tests/` with `numRuns >= 100` (200 to 300 for the timeline properties 1, 2, 3, and 5), tagged `// Feature: hallowin-inner-thoughts, Property N: <text>` and `// **Validates: Requirements X.Y**`. New test file names avoid the prefixes `files*`, `desktop*`, `quest*`, `questEngine.*`, `atmosphere*`, `corvin*`, `scares*`, `secondToast*`, `teamPage*`, `teamRestore*`, and `restore.ending*`.
- Run the suite with `npm test` (`node --test`, single run, no watch mode). No dependency is added; `fast-check` is already a dev dependency.
- New player-visible text has no Microsoft product names (including "Notepad"), no key names, no "F12", no "console", no violence, and no gore. No new image, sound, or font file is added.

## Tasks

- [x] 1. Thought_Catalog (pure)
  - [x] 1.1 Create `src/game/thoughts.js`
    - No imports. Export `THOUGHT_TRIGGERS`, `ENDING_THOUGHT_ID = "t-choice"`, `THOUGHTS_EMPTY_TEXT = "Nothing yet."`, the deep-frozen `THOUGHT_CATALOG` of the twelve Thoughts with `id`, `trigger` or `after`, `level`, and the exact `text` of R1.1, and `THOUGHT_IDS` in catalog order, exactly as in design.md "game/thoughts.js".
    - Texts use ASCII apostrophes, three ASCII periods per ellipsis, and ASCII double quotes around `inside the computer.` in `t-diary`.
    - Local `deepFreeze` copy. Implement `getThought(id)` (own lookup, `null` otherwise), `followerOf(id)`, and `validateThought(value)` (one message per problem, `["thought must be an object"]` for non-objects, `["thought could not be read"]` for a throwing getter, never throws).
    - Implement `catchUpHolds(id, progress)` with a private copy of the six-flag chain rule (stop at the first flag that is not exactly `true` or that throws; a throwing `tutorialComplete` counts as `false`; a non-object is level 0), and `catchUpIds(progress)` as the filter of `THOUGHT_IDS` inside a `try` that returns `[]`.
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 8.1, 8.3, 8.4, 8.9, 15.1_

  - [x] 1.2 Write unit tests in `tests/thoughts.catalog.test.js`
    - One literal table of the exact ids, order, triggers, Leaders, `level` values, and texts of R1.1, compared with `THOUGHT_CATALOG`.
    - ASCII-only texts and the double quote positions in `t-diary`; unique non-empty ids; exactly one of `trigger` or `after`; every `after` names an earlier Trigger_Thought; at most one Follower per Leader; `followerOf` for every Leader and `null` otherwise; `getThought` for every id and `null` for unknown and inherited names; `THOUGHT_IDS` order; deep freezing of the catalog, each Thought, and each trigger.
    - Static check that `src/game/thoughts.js` has no `import` statement.
    - `validateThought` returns `[]` for every catalog Thought, and the expected messages for a non-object, a missing id, both `trigger` and `after`, neither, an unknown trigger type, a `fileOpenedAfterSolve` without `fileId`, an empty text, and a throwing getter.
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 15.2_

  - [x] 1.3 Write property test in `tests/thoughts.validate.property.test.js`
    - **Property 9: Thought validation is total**
    - Inputs: `fc.anything()`, catalog Thoughts with one field removed or retyped, both `trigger` and `after`, neither, unknown trigger types, `fileOpenedAfterSolve` without `fileId`, and objects with throwing getters (built from descriptors inside the property). The call never throws and returns an array of strings, empty for every catalog Thought and non-empty for every broken variant. `numRuns >= 100`.
    - **Validates: Requirements 1.7, 1.8**

- [x] 2. Thought_Engine (pure)
  - [x] 2.1 Create `src/game/thoughtEngine.js`
    - Imports only `./thoughts.js`. Export `THOUGHT_DELAY_MS = 1000`, `THOUGHT_GAP_MS = 1000`, `THOUGHT_VISIBLE_MS = 7000`, `THOUGHT_TYPING_RECHECK_MS = 250`, `createThoughtState`, `reduceThought`, `holdReason`, `takeNext`, `nextWakeAt`, and `stepThought`, exactly as in design.md "game/thoughtEngine.js".
    - Events of the design table: `desktopShown` (offer `t-desktop`, then the R8.7 catch-up walk in catalog order), `diaryOpenedAfterSolve`, `fileOpenedAfterSolve` (unknown or non-string `fileId` offers nothing), `endingChosen`, `dialogOpened` (close a visible Thought with reason `"dialog"`, then set `dialogOpen`), `dialogClosed`, `visibility`, `pointer`, `focus`, `dismiss`, `tick`. Any other value leaves the state unchanged.
    - Offer rule (ignore shown, queued, or visible ids), ending rule (`t-choice` recorded in `shownIds` instead of queued while an ending is known), close rule (close time, pause flags reset, Follower at the front with `dueAt = close + THOUGHT_GAP_MS`), Bubble_Pause with a new full run on resume, the hold order `empty`, `visible`, `dialog`, `hidden`, `due`, `gap`, `typing`, and `nextWakeAt` (expiry, due or gap time, `now + 250` for typing, `null` for dialog and hidden).
    - Every function reads `state` and `ctx` inside `try`, ignores non-finite `now`, and never throws. Calm_Mode, Reduced_Motion, and toasts are not inputs.
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 2.9, 2.10, 2.11, 2.12, 2.13, 2.14, 2.15, 3.1, 3.2, 3.3, 3.4, 3.5, 3.7, 3.10, 3.11, 3.12, 3.19, 4.2, 4.3, 4.4, 4.10, 8.7, 8.8, 15.1_

  - [x] 2.2 Create the engine runner in `tests/thoughtSim.js`
    - New test helper (not a test file). A virtual clock, and an engine runner that drives `stepThought` and `nextWakeAt` with the same wake loop the shell uses.
    - Records starts (id, time), closes (id, time, reason), and independent Due_Times computed by the helper from event times and close times, without calling engine internals.
    - _Requirements: 15.3_

  - [x] 2.3 Write property test in `tests/thoughts.order.property.test.js`
    - **Property 2: Thoughts start in queue order and never early**
    - Timelines through the engine runner of `tests/thoughtSim.js`: every Thought_Trigger (all Story_File ids, `"thoughts.txt"`, unknown strings, non-strings), `desktopShown`, `endingChosen`, dialog opens and closes, typing on and off, visibility, pointer, focus, dismiss, `tick`, malformed events, time advances, and Progress changes through the six chapters.
    - Checks: no call throws; at most one visible Thought; Trigger_Thoughts and caught-up Thoughts start at or after their event plus 1000 ms; every start is at least 1000 ms after the previous close; each Follower starts at or after its Leader's close plus 1000 ms and before every Thought queued after or waiting behind the Leader; other Thoughts start in trigger acceptance order. `numRuns` 200 to 300.
    - **Validates: Requirements 2.1, 2.2, 2.3, 2.4, 2.6, 2.7, 2.11, 3.7, 3.12, 8.8**

- [x] 3. Explorer_Files in the File_Catalog (pure)
  - [x] 3.1 Update `src/game/files.js`
    - Still no imports. Add the frozen `THOUGHTS_FILE` entry (`id` and `name` `thoughts.txt`, kind `text`, `puzzleId: null`, `chapter: null`, `opens: "thoughts"`), the private `withThoughtsFile`, and `listExplorerFiles(progress)` that inserts `thoughts.txt` with status `unlocked` directly after `note.txt`, exactly as in design.md "game/files.js".
    - `FILES`, `LATE_FILES`, `findFile`, `listFiles`, `listStoryFiles`, `getFileStatus`, `routeOpen`, and `prerequisiteLine` keep every result, so `routeOpen("thoughts.txt")` stays `unavailable`.
    - _Requirements: 6.1, 6.2, 6.3, 15.1_

  - [x] 3.2 Write property test in `tests/thoughts.explorerFiles.property.test.js`
    - **Property 7: The Explorer_Files are the Story_Files plus an always-unlocked thoughts.txt**
    - Inputs: `fc.anything()`, records of arbitrary chapter flags, objects with throwing getters, and a throw-all Proxy. `listExplorerFiles` never throws and returns nine files; without `thoughts.txt` it equals `listStoryFiles` of the same value; `thoughts.txt` is fifth, after `note.txt`, `unlocked`, kind `text`, `puzzleId: null`, `chapter: null`; `getFileStatus("thoughts.txt", p)` is `unavailable`, `routeOpen("thoughts.txt", p)` is `{ kind: "unavailable", fileId: "thoughts.txt" }`, and `listFiles(p)` still lists the four early files. `numRuns >= 100`.
    - **Validates: Requirements 6.2, 6.3**

- [x] 4. Progress_Store version 6 and the existing progress test edits
  - [x] 4.1 Update `src/game/progress.js`
    - Import `THOUGHT_IDS` and `catchUpIds` from `./thoughts.js` next to `./quests.js`. `PROGRESS_VERSION = 6`. Add `shownThoughtIds` to `PROGRESS_KEYS` and `defaultProgress` directly after `shownQuestIds`, default `[]`.
    - Export `normalizeShownThoughtIds(list)` (catalog ids only, first occurrence, stored order, `[]` for non-arrays and throws). Add `hasValidV6Fields`, `buildV6` (replacing `buildV5`), and `validV6OrDefault` (replacing `validV5OrDefault`).
    - `tryMigrate`: versions 1 to 5 keep their branches through `buildV6(..., [])`, then set `shownThoughtIds = catchUpIds(built)`; a valid version 6 save copies every field with both id lists cleaned and no catch-up; anything else gives `null`, so `migrateProgress` returns defaults and `loadProgress` applies the reduced-motion Calm default.
    - `applyPatch` merges a `shownThoughtIds` patch that is an array of strings by ordered union and ignores any other value; `mergeProgress` copies `shownThoughtIds` before patching; `serializeProgress` normalizes it. All version 5 merge rules stay. `resetProgressObject` keeps only `calmMode`.
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 7.9, 7.10, 7.11, 7.13, 7.14, 8.2, 8.5, 8.6, 15.1_

  - [x] 4.2 Edit `tests/imports.test.js` for the new progress.js import
    - Edit kind l only, in the test "src/game/progress.js imports only ./quests.js": the allowed set becomes `./quests.js` and `./thoughts.js`; the test name may name both.
    - _Requirements: 14.1, 14.2, 14.3, 14.4_

  - [x] 4.3 Edit the unversioned progress tests for version 6
    - Files: `tests/progress.merge.property.test.js`, `tests/progress.migrate.property.test.js`, `tests/progress.migrate.test.js`, `tests/progress.reset.property.test.js`, `tests/progress.roundtrip.property.test.js`, `tests/progress.shownIds.property.test.js`.
    - Apply only the edit kinds a to g whose patterns are present: version 5 to 6; `shownThoughtIds` in defaults, reset objects, fixtures, `fc.shuffledSubarray(THOUGHT_IDS)` generators, and key-order lists after `shownQuestIds`; literal Catch_Up_Ids in example migrations and an independent oracle copy of the R8.1 table (not `catchUpIds`) in property tests; the newer-version example 6 to 7 and invalid ranges from 7; a thought writer owning `shownThoughtIds` with ordered-union merging in the merge model; a version 6 entry in validity oracles; "v5" to "v6" in names and comments. Keep the same checks and the same or larger `numRuns`.
    - _Requirements: 14.1, 14.2, 14.3, 14.4_

  - [x] 4.4 Edit the version 1 to 3 progress tests for version 6
    - Files: `tests/progress.v1.property.test.js`, `tests/progress.v2tov3.property.test.js`, `tests/progress.v3.test.js`.
    - Same edit rules as 4.3 (kinds a, b, c, d, g where present). Migration results gain the Catch_Up_Ids of the save (literal lists in example tests, the independent R8.1 oracle in property tests).
    - _Requirements: 14.1, 14.2, 14.3, 14.4_

  - [x] 4.5 Edit the version 4 progress tests for version 6
    - Files: `tests/progress.v4.legacy.property.test.js`, `tests/progress.v4.merge.property.test.js`, `tests/progress.v4.migrate.property.test.js`, `tests/progress.v4.reset.property.test.js`, `tests/progress.v4.roundtrip.property.test.js`, `tests/progress.v4.test.js`.
    - Same edit rules as 4.3 (kinds a to g where present).
    - _Requirements: 14.1, 14.2, 14.3, 14.4_

  - [x] 4.6 Edit the version 5 progress tests for version 6
    - Files: `tests/progress.v5.legacy.property.test.js`, `tests/progress.v5.merge.property.test.js`, `tests/progress.v5.migrate.property.test.js`, `tests/progress.v5.reset.property.test.js`, `tests/progress.v5.roundtrip.property.test.js`, `tests/progress.v5.test.js`.
    - Same edit rules as 4.3 (kinds a to g where present), including `{"version":7}` as the newer-version example and invalid version ranges starting at 7.
    - _Requirements: 14.1, 14.2, 14.3, 14.4_

  - [x] 4.7 Write unit tests in `tests/progress.v6.test.js` (pure part)
    - `PROGRESS_VERSION === 6`; `defaultProgress()`; key order with `shownThoughtIds` after `shownQuestIds`; `{"version":7}` gives defaults; `shownThoughtIds: "t-desktop"` and `[1]` in a version 6 save give defaults; unknown and repeated thought ids are dropped on load, merge, and serialize; merge examples (union order, stale list, invalid patch ignored); Reset keeps only `calmMode` and clears `shownThoughtIds`; `DESKTOP_FIELDS` is unchanged.
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.6, 7.9, 7.13, 15.2_

  - [x] 4.8 Write property test in `tests/progress.v6.migrate.property.test.js`
    - **Property 4: Migration never throws and keeps every field**
    - Inputs to `migrateProgress` and string inputs to `deserializeProgress`: `fc.anything()`, arbitrary JSON strings, valid version 1 to 6 objects, valid version 6 objects with one field removed, retyped, or out of range (including `shownThoughtIds` as `"t-desktop"`, `[1]`, `[null]`, sparse arrays, `{}`), versions 7 and higher, and objects with throwing getters. Never throws; keys exactly `PROGRESS_KEYS` in R7.2 order; valid version 1 to 5 saves keep the version 5 migration values and get `shownThoughtIds` equal to an independent R8.1 oracle; valid version 6 saves keep their cleaned list; every other input deep-equals `defaultProgress()`. `numRuns >= 100`.
    - **Validates: Requirements 7.2, 7.4, 7.5, 7.6, 7.7, 8.5, 8.6**

  - [x] 4.9 Write property test in `tests/progress.v6.merge.property.test.js`
    - **Property 5: Saves never remove a shown thought id**
    - Interleavings through `updateProgress` on a fake store: the thought writer with possibly stale `{ shownThoughtIds }`, the Desktop writer with `pick(sessionCopy, DESKTOP_FIELDS)`, the Quest_Notifier writer, full-object writers (`{ ...load(), calmMode }`), invalid `shownThoughtIds` patches (non-arrays, non-string slots, unknown ids), throwing saves, and `resetProgress`. After every step the stored Progress equals a reference model: ordered union of valid thought ids since the last Reset, and every version 5 field by its existing rule. `numRuns` 200 to 300.
    - **Validates: Requirements 7.9, 7.10, 7.11, 7.13**

  - [x] 4.10 Write property test in `tests/progress.v6.roundtrip.property.test.js`
    - **Property 6: Version 6 Progress round-trips**
    - Valid version 6 Progress with `shownQuestIds` a `fc.shuffledSubarray(QUEST_IDS)` and `shownThoughtIds` a `fc.shuffledSubarray(THOUGHT_IDS)`: `deserializeProgress(serializeProgress(p))` deep-equals `p`, and serialize after deserialize after serialize equals serialize. `numRuns >= 100`.
    - **Validates: Requirements 7.4, 7.8**

  - [x] 4.11 Write property test in `tests/thoughts.catchUp.property.test.js`
    - **Property 8: Catch-up ids follow the table, and id cleaning is total**
    - Inputs: `fc.anything()`, records with arbitrary values for the six chapter flags and `tutorialComplete`, out-of-order flags, throwing getters, and a throw-all Proxy. `catchUpIds` never throws and equals an independent oracle of the R8.1 table; changing `endingChosen`, `shownQuestIds`, `shownThoughtIds`, any hint level, `bootSeen`, `stickyDismissed`, or `calmMode` never changes the result; `normalizeShownThoughtIds` never throws, returns only catalog ids, each once, in first-occurrence order, and `[]` for every non-array. `numRuns >= 100`.
    - **Validates: Requirements 7.3, 8.1, 8.2, 8.3, 8.4, 8.9**

- [x] 5. Checkpoint - Ensure all tests pass
  - Run `npm test` once (single run, no watch mode). Every existing and new test passes. Ensure all tests pass, ask the user if questions arise.

- [x] 6. The three story changes
  - [x] 6.1 Change the last diary line and edit `tests/chapter1.test.js`
    - In `src/chapters/chapter1.js`, replace only `DIARY_LINES[7]` with "They took my name off our team page. If you need proof I existed, it's still there: /vellum-labs/team". The first seven lines and the length of 8 stay.
    - Edit kind h only, in the test "diary ends with the team page clue after the original lines": the expected last line becomes the new line; the length check and the check of the line before it stay.
    - _Requirements: 9.1, 9.2, 9.3, 14.2, 14.3, 14.4_

  - [x] 6.2 Add the note.txt postscript and the Thought_Voice option, and edit `tests/screens.test.js`
    - In `src/apps/notes.js`, append "P.S. Not everything I left is on the screen." as the ninth `NOTE_LINES` entry (`NOTE_TEXT` follows), and add the option `thought = false` to `renderNotes`: with `true` the article class is `notes-article notes-article--thought`; with the default the DOM is exactly as before.
    - Edit kind i only, in the test "Sticky_Note shows the exact message lines, title, and button label": the last line is the P.S. line and the line before it is "- Mira".
    - _Requirements: 6.11, 10.1, 10.2, 10.3, 14.2, 14.3, 14.4_

  - [x] 6.3 Add the fourth console line and edit `tests/devConsole.test.js`
    - In `src/game/devConsole.js`, `CONSOLE_LINES` becomes the four lines of R11.1, with "I'm not where they think I am." directly before "\u2014 M". `logConsoleMessage` is unchanged.
    - Edit kind j only, in the test "the console message is exactly three lines": the expected list gains the new line before "\u2014 M"; the name may say four lines.
    - _Requirements: 11.1, 11.2, 11.5, 11.6, 14.2, 14.3, 14.4_

  - [x] 6.4 Write unit tests in `tests/story.changes.test.js`
    - Diary: the exact last line, the unchanged first seven lines, eight lines in total; the `mira_diary.txt` Notes window (rendered by `renderNotes` on the fake DOM) shows `/vellum-labs/team` as the `textContent` of a `p`, with no `a` element and no click listener.
    - Note: `NOTE_LINES` is the eight old lines plus the P.S. line; the Sticky_Note and the `note.txt` window show nine lines with the P.S. after "- Mira"; `renderNotes` without `thought` renders the old class.
    - Console: `CONSOLE_LINES` is the four lines; a fake logger passed to `logConsoleMessage` receives one `typeof === "string"` argument per call, one call per line.
    - GitHub Pages resolution of the Team_Page: `.github/workflows/pages.yml` still copies `vellum-labs` into `_site`; `vellum-labs/team.html` loads `team.css`, `team.js`, and `../assets/images/team-*.svg` by relative paths with no leading slash, so `<Site_Base>vellum-labs/team` and `<Site_Base>vellum-labs/team.html` resolve the same files.
    - No file under `src/` or `vellum-labs/` contains a `debugger` statement, `outerWidth`, or `outerHeight`.
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 10.1, 10.2, 11.1, 11.2, 11.5, 11.6, 15.2_

  - [x] 6.5 Write unit tests in `tests/thoughts.content.test.js`
    - No Answer_Code (last hint of `CHAPTER1_PUZZLE` to `CHAPTER6_PUZZLE`) in any Thought text, ignoring case; no Answer_Text of a puzzle whose chapter is greater than the Thought's `level`.
    - No Brand_Words (the list of `tests/quests.test.js` plus "notepad") in the Story_Texts; no Dark_Words or Thought_Threat_Words ("threat", "hurt", "revenge", "punish", "warn", "hunt") as whole words in the Thought texts and "Nothing yet.".
    - No key names (`F1` to `F12`, "Shift", "Ctrl", "Control", "Alt", "Option", "Cmd", "Command", "Meta", "Enter", "Return", "Escape", "Esc", "Tab", "Space") in the Story_Texts (Thought texts, "Nothing yet.", `DIARY_LINES`, `NOTE_LINES`, `CONSOLE_LINES`).
    - No "F12" and no "console" in any letter case in the Player_Visible_Text: the Story_Texts, quest titles and texts, puzzle fields, reward lines, Atmosphere and ending constants, file names, Prerequisite_Lines, `MOVE_MODE_TEXT`, the visible text of `vellum-labs/team.html`, and the strings in `vellum-labs/team.js`.
    - Every Trigger_Thought uses `desktopShown`, `diaryOpenedAfterSolve`, or `fileOpenedAfterSolve` with a reward file id, and every Follower's Leader does.
    - _Requirements: 11.3, 11.4, 13.1, 13.2, 13.3, 13.4, 13.5, 13.6, 15.2_

- [x] 7. Thought_Bubble DOM shell
  - [x] 7.1 Create `src/os/thoughtBubble.js`
    - Export `THOUGHT_FADE_MS = 300` and `installThoughtBubble(options)` with the injected options of design.md "os/thoughtBubble.js", returning `{ notify, destroy, getState }`. Imports only `../game/thoughtEngine.js`, `../game/thoughts.js`, `../game/progress.js`, and `../game/liveRegion.js`.
    - Loop: `run(event)` builds `ctx` from `readNow`, `readTyping` (a throw counts as typing), and `readProgress`, calls `stepThought`, applies `closed` then `showId`, saves when `showId` or `recordedIds` is set, and keeps one wake timer at `nextWakeAt` that sends `tick`. No document keydown listener.
    - Install: start from `loadProgress().shownThoughtIds`, send the install-time `visibility` from `readHidden()` (a throw counts as visible), subscribe to the Visibility_Source (non-boolean reports fall back to `isPageHidden()`; a missing or throwing `subscribe` is tolerated), and add one document `focusin` listener that remembers the last focused element outside the bubble. No `document.visibilityState`, no `visibilitychange`, no `scares.js`, and none of `canFire`, `fireScare`, `registerScare`, `noteKeystroke`.
    - Render: `div.thought-bubble` with `role="note"`, `tabindex="0"`, `aria-label="Thought: <text>"`, `data-thought-id`, and a `p.thought-bubble__text` set by `textContent`; no image, link, title, or button; no `toast` class; no `role="status"` or `aria-live`; appended to `host` without `focus()`; `announce(text)` once; `thought-bubble--fade` only when not Calm_Mode and not Reduced_Motion; no sound.
    - Listeners: click and Enter (with `preventDefault`) or Escape send `dismiss`; `pointerenter` and `pointerleave` send `pointer`; `focusin` and `focusout` send `focus`. Each checks the element is still current.
    - Close: return focus to the remembered element if connected, else `focusFallback()`; remove at once for reason `"dialog"` or when the fade is off; otherwise mark `is-leaving`, `aria-hidden="true"`, `tabindex="-1"`, and remove after `THOUGHT_FADE_MS`. A `dialogOpened` during a fade removes the fading element at once.
    - Save: `updateProgress({ shownThoughtIds }, { load, save })`, then `onShownChange([...ids])`. A failed save keeps the session list. Every injected callback runs inside `try`.
    - Destroy: clear both timers, remove the visible and fading elements without moving focus, remove the `focusin` listener, call the unsubscribe inside `try`; later `notify` and timer callbacks return at once.
    - _Requirements: 2.12, 3.4, 3.8, 3.9, 3.13, 3.14, 3.15, 3.16, 3.17, 3.18, 4.1, 4.5, 4.6, 4.7, 4.8, 4.9, 4.11, 4.12, 4.13, 4.14, 5.5, 5.7, 5.8, 7.12, 12.8, 12.9_

  - [x] 7.2 Add the shell runner to `tests/thoughtSim.js`
    - Add a fake store with optional failing saves, a fake Visibility_Source with `set(hidden)` that calls subscribers and counts unsubscribes, and a shell runner that installs `installThoughtBubble` on `tests/fakeDom.js` with the virtual clock, the real `createScareGate` on that clock, and reload support (destroy, then a new shell from the stored Progress).
    - Record starts, closes, bubble elements, `isTyping()` call times, and saved patches. The engine runner of 2.2 stays as it is.
    - _Requirements: 15.3_

  - [x] 7.3 Write unit tests in `tests/thoughtBubble.test.js`
    - Timing: no bubble at 999 ms after a trigger, a bubble at 1000 ms; the next start 1000 ms after a close; 7000 ms visible time.
    - Order and chaining: `t-diary`, then `t-teamlink` 1000 ms after the close; first-in first-out for two file triggers.
    - Holds: the dialog hold; the typing hold with `isTyping()` calls at most 250 ms apart; a Thought that waits through a 5000 ms typing hold and starts only after it ends; a keystroke never closes a visible bubble.
    - Hidden page with the fake Visibility_Source: a Thought queued while hidden starts only once visible and no other hold applies; a bubble visible while hidden stays past 7000 ms and closes exactly 7000 ms after the page becomes visible; `isPageHidden()` throwing counts as visible.
    - Force close: a dialog over a visible bubble removes it with no `is-leaving` class; that Thought never starts again after the dialog closes, after a reload, or after a new `desktopShown`, and stays in `onShownChange` ids; the Follower of a force-closed Leader is due 1000 ms after the forced close and starts once the dialog has closed, whichever is later; a dialog during a fade-out removes the fading element at once.
    - Dismiss and pause: close by click, Enter, and Escape; pause and full restart on `pointerenter`/`pointerleave` and on `focusin`/`focusout`; focus returns to the remembered element, or `focusFallback` runs when that element is disconnected.
    - Accessibility and look: announced exactly once per Thought; no `role="status"` and no `aria-live`; `tabindex="0"` and an `aria-label` containing the text; no `img`, `a`, or button inside; no `toast` class and not inside the Toast_Host.
    - Motion: `thought-bubble--fade` and a 300 ms removal outside Calm_Mode and Reduced_Motion; instant show and hide under each of them; Thoughts still shown under Calm_Mode with the same timing.
    - Ending rule: `endingChosen` while `t-choice` is queued gives no bubble, and `onShownChange` receives `t-choice`.
    - Destroy: element removed, no timers left, document `focusin` listener gone, Visibility_Source unsubscribe ran, nothing saved after a late timer.
    - Errors: a throwing `isTyping` blocks starts; throwing `announce`, `onShownChange`, and `saveProgress` leave the loop working; a failed save never shows the same Thought twice.
    - _Requirements: 2.1, 2.2, 2.3, 2.6, 2.7, 2.8, 2.9, 2.10, 2.11, 2.12, 2.14, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 3.10, 3.13, 3.14, 3.16, 3.17, 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 4.9, 4.10, 4.11, 4.12, 4.13, 4.14, 5.5, 5.7, 5.8, 12.8, 12.9, 15.2_

  - [x] 7.4 Add the bubble save checks to `tests/progress.v6.test.js`
    - The bubble's save patch has the single key `shownThoughtIds`; the serialized save after a session with a queued, not yet shown Thought contains only `PROGRESS_KEYS` and no queue, Due_Time, or timer state.
    - _Requirements: 7.12, 7.14, 15.2_

  - [x] 7.5 Write property test in `tests/thoughts.once.property.test.js`
    - **Property 1: A Thought is never shown twice**
    - Timelines on the shell runner of `tests/thoughtSim.js` (fake DOM, fake clock, real Scare_Gate, fake Visibility_Source, fake store): Thought_Triggers with every Story_File id, `"thoughts.txt"`, unknown strings, and non-strings; `desktopShown`; `endingChosen` with `"A"` and `"B"`; dialog opens and closes; keystrokes; visibility changes; pointer and focus in and out; clicks, Enter, Escape; time advances; throwing saves; reloads; malformed events; forward Progress changes through the six chapter flags and `endingChosen`.
    - Checks: no call throws; no id starts twice across all shells since the last Reset; no Thought starts while in the session list; `t-choice` never starts after an `endingChosen` event or while the session Progress has `endingChosen` set, and is in the session list after such an event whenever it was queued; after every successful save the stored list equals the saving shell's session list, and a failed save leaves the session list unchanged. `numRuns` 200 to 300.
    - **Validates: Requirements 2.5, 2.12, 2.13, 2.14, 2.15, 3.5, 8.7, 12.8**

  - [x] 7.6 Write property test in `tests/thoughts.holds.property.test.js`
    - **Property 3: Holds are respected and the visible time pauses**
    - Timelines on the shell runner: Thought_Triggers, dialog opens and closes, keystrokes, visibility changes, pointer and focus in and out, Calm_Mode changes, Reduced_Motion changes, and time advances.
    - Checks: no start while a dialog is open, while `isTyping()` is `true`, or while hidden; `dialogOpened` leaves no bubble element, fading or not; no timeout close while hidden, while pointer or focus is inside, or less than 7000 ms after the later of the start and the end of the last Bubble_Pause; a keystroke never closes a bubble; a due Thought under a hold starts only after every hold ends; with typing as the only hold past the Due_Time, `isTyping()` calls are at most 250 ms apart; a timeline differing only in Calm_Mode and Reduced_Motion gives the same start and close times. `numRuns` 200 to 300.
    - **Validates: Requirements 2.9, 2.10, 3.1, 3.2, 3.3, 3.4, 3.9, 3.10, 3.11, 3.13, 3.19, 4.2, 4.3, 4.4, 4.10**

- [x] 8. Desktop: thoughts.txt and the Thoughts_Window
  - [x] 8.1 Update `src/os/desktop.js` and edit `tests/lateChapters.flow.test.js`
    - Import `THOUGHTS_FILE` and `listExplorerFiles` from `files.js`, and `getThought`, `THOUGHT_IDS`, and `THOUGHTS_EMPTY_TEXT` from `thoughts.js`.
    - Session ids from `cleanThoughtIds(progress.shownThoughtIds)`. Add `setShownThoughtIds(ids)` (ignored after `destroy()` and for non-arrays; appends new lines to an open Thoughts_Window when the old list is a prefix, else re-renders; removes "Nothing yet." before the first line; never moves focus; updates the session copy with a plain object copy). `persist` still saves only `DESKTOP_FIELDS`.
    - `openFile`: check `thoughts.txt` first, after `startMenu.close`: open the Thoughts_Window unless a dialog is open, return `{ kind: "thoughts", fileId: "thoughts.txt" }`, with no `routeOpen`, puzzle, Unlock_Dialog, or `fireHook`.
    - `openThoughtsWindow()`: `wm.open({ id: "file:thoughts.txt", title: "thoughts.txt", render })`, rendering with `renderNotes(..., { lines, handwriting: false, focusable: true, label: "thoughts.txt", thought: true, doc })`, `[THOUGHTS_EMPTY_TEXT]` when empty; keeps its own article reference outside `views`, cleared on close.
    - The File_Explorer gets `listExplorerFiles(progress)` on open and in `refreshFileStates`; the Start_Menu keeps `listFiles(progress)`. Return `thoughtHost: desk` and `setShownThoughtIds` on the API.
    - Edit kind k only, in the test "the File_Explorer lists eight Story_Files and the Start_Menu four": the expected row ids gain `thoughts.txt` after `note.txt`; the eight status checks stay; the name may say nine files.
    - _Requirements: 3.6, 6.4, 6.5, 6.6, 6.7, 6.8, 6.9, 6.10, 6.12, 7.12, 12.5, 12.7, 14.2, 14.3, 14.4_

  - [x] 8.2 Write unit tests in `tests/thoughts.file.test.js`
    - `listExplorerFiles` order and statuses at every Chapter_Level 0 to 6; `thoughts.txt` always `unlocked`; `routeOpen("thoughts.txt")` unchanged; `THOUGHTS_FILE` fields and freezing.
    - On the fake DOM Desktop: the File_Explorer shows nine rows with `thoughts.txt` after `note.txt`, also after `refreshFileStates`; the Start_Menu still has the four Recommended files; `openFile("thoughts.txt")` and a File_Explorer double-click open `file:thoughts.txt` titled "thoughts.txt", and a second open focuses it.
    - Content: "Nothing yet." when empty; lines in Shown_Thought_Ids order; `setShownThoughtIds` appends lines while open without moving focus and replaces "Nothing yet."; the article has `notes-article--thought`, `tabindex="0"`, and `aria-label="thoughts.txt"`.
    - No side effects: opening calls no `onFileOpenedAfterSolve`, `onDiaryOpenedAfterSolve`, or `onAppOpened`, never reaches `routeOpen` (spy renderer and the returned `kind: "thoughts"`), and queues no Thought.
    - The window fits the work area at 1280x720 and 1920x1080; a Desktop without the bubble lists the saved `shownThoughtIds`.
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8, 6.9, 6.10, 6.11, 6.12, 12.7, 15.2_

  - [x] 8.3 Write unit tests in `tests/thoughts.catchUp.test.js`
    - Literal Catch_Up_Ids for one valid version 1, 2, 3, 4, and 5 save each; a version 4 save with `chapter3Complete: true` and `chapter2Complete: false` catches up only through `t-teamlink`.
    - With the shell runner: a version 6 save at level 2 missing `t-messages` gets it shown 1000 ms after `desktopShown`; a version 6 save with `t-messages` shown and `t-underneath` missing gets `t-underneath` back; a Follower whose Leader is not shown is not caught up.
    - A migrated version 5 save at level 6 shows no bubble on load, and the Desktop's Thoughts_Window lists twelve lines.
    - _Requirements: 8.1, 8.2, 8.3, 8.5, 8.6, 8.7, 8.8, 15.2_

- [x] 9. Thought styles
  - [x] 9.1 Create `styles/thoughts.css` and import it from `styles/main.css`
    - `.thought-bubble` exactly as in design.md "Styles": `position: absolute`, `left: 50%`, `bottom: 64px`, `transform: translateX(-50%)`, `max-width: min(36rem, max(18rem, calc(100vw - 944px)))`, `#e6e9f2` on `#0f1424`, italic 1.0625rem text, `overflow-wrap: break-word`, `z-index: 800`, `cursor: pointer`; `.thought-bubble__text`, `:focus-visible`, `.is-leaving`; the 300 ms `thought-in` and `thought-out` animations on `.thought-bubble--fade`; `animation: none` under `.calm-mode` and `prefers-reduced-motion: reduce`; `.notes-article--thought` italic at 1rem.
    - Add `@import url("thoughts.css");` to `styles/main.css` before the `a11y.css` import.
    - _Requirements: 4.8, 4.9, 5.1, 5.2, 5.3, 5.4, 5.6, 5.9, 6.13_

  - [x] 9.2 Write unit tests in `tests/thoughts.styles.test.js`
    - `font-style: italic` for `.thought-bubble` and `.notes-article--thought`; every `font-size` at least 1rem; `bottom: 64px` (at least 48 + 12); `left: 50%` with `transform: translateX(-50%)`.
    - The exact declaration `max-width: min(36rem, max(18rem, calc(100vw - 944px)))`, evaluated by a test helper `bubbleMaxWidth(vw) = min(576, max(288, vw - 944))` (1rem = 16px).
    - Toast_Area check: for every integer viewport width from 1280 to 1920, `vw / 2 + bubbleMaxWidth(vw) / 2 <= vw - 452 - 16`.
    - Width floor and cap: for every integer viewport width from 1 to 3840, including every width below 1232, `bubbleMaxWidth(vw)` is at least 288 (18rem) and at most 576; worked values `bubbleMaxWidth(1000) === 288`, `(1231) === 288`, `(1232) === 288`, `(1280) === 336`, `(1520) === 576`, `(1920) === 576`.
    - `z-index: 800` is greater than every Window_Manager z-index for up to 50 windows and less than the Start_Menu (900), the Toast_Host (950), and `#dialog-layer` (2000).
    - `.calm-mode .thought-bubble` and the reduced-motion rule set `animation: none`; `styles/main.css` imports `thoughts.css`.
    - _Requirements: 4.9, 5.1, 5.2, 5.3, 5.4, 5.6, 5.9, 6.13, 15.2_

- [x] 10. Checkpoint - Ensure all tests pass
  - Run `npm test` once (single run, no watch mode). Every existing and new test passes. Ensure all tests pass, ask the user if questions arise.

- [x] 11. Wiring in `src/main.js`
  - [x] 11.1 Install the Thought_Bubble with the injected Visibility_Source
    - Import `installThoughtBubble`. Build the frozen `visibilitySource` with `isPageHidden()` reading `document.visibilityState === "hidden"` and `subscribe(fn)` adding and removing a `visibilitychange` listener.
    - In `mountDesktop`, add `let thoughts = null` and the `think` forwarder. `onDesktopShown`, `onDiaryOpenedAfterSolve`, `onFileOpenedAfterSolve`, `onDialogOpen`, `onDialogClose`, and `onEndingChosen` each call both `notify(...)` and `think(...)` with the same event; `onEndingChosen` keeps `atmosphere.cancel()` first. `onAppOpened` and `onCountdownEnded` stay quest-only.
    - After `installQuestNotifier`, call `installThoughtBubble({ host: desktop.thoughtHost, announce, isTyping: () => gate.isTyping(), visibility: visibilitySource, isCalm: isCalmMode, getProgress: () => desktop.getProgress(), onShownChange: (ids) => desktop.setShownThoughtIds(ids), focusFallback: desktop.focusIconGrid, doc: document })`.
    - The destroy wrapper becomes `thoughts.destroy(); quests.destroy(); atmosphere.destroy(); destroyDesktop();`, which also covers "Reset game".
    - _Requirements: 3.15, 4.14, 12.1, 12.2, 12.3, 12.4, 12.5, 12.6_

  - [x] 11.2 Write unit tests in `tests/thoughts.wiring.test.js`
    - Static checks on `src/main.js`: `installThoughtBubble` is called with `isTyping`, `visibility`, `getProgress`, and `onShownChange`; each of the six callbacks calls both `notify(` and `think(`; the Visibility_Source uses `document.visibilityState` and `visibilitychange`; `thoughts.destroy()` comes before `destroyDesktop()`.
    - `src/os/thoughtBubble.js` and `src/game/thoughtEngine.js` contain neither `visibilityState` nor `visibilitychange`; `thoughtBubble.js` contains none of `canFire`, `fireScare`, `registerScare`, `noteKeystroke`, and does not import `scares.js`.
    - Import rules of design.md "Architecture" with a copy of the import parser of `tests/imports.test.js`: `thoughts.js` and `files.js` import nothing, `thoughtEngine.js` only `./thoughts.js`, `progress.js` only `./quests.js` and `./thoughts.js`, `thoughtBubble.js` only its four allowed modules, and only `src/main.js` imports `thoughtBubble.js`.
    - No new file under `assets/`, and no new pinned app, Desktop icon, or Start_Menu entry.
    - _Requirements: 3.15, 3.18, 12.1, 12.2, 12.3, 12.4, 13.7, 15.2_

- [x] 12. Checkpoint - Ensure all tests pass
  - Run `npm test` once (single run, no watch mode). Every existing and new test passes. Ensure all tests pass, ask the user if questions arise.

- [x] 13. Documentation
  - [x] 13.1 Update `README.md`
    - Describe the inner thoughts: the Thought_Bubble, its holds (open dialog, typing, hidden page), its timing (1000 ms delay and gap, 7000 ms visible time, paused while hovered, focused, or hidden, then a full restart), Calm_Mode and Reduced_Motion (thoughts still show, no fade), `thoughts.txt`, and the catch-up rules for older saves.
    - ARG section: replace the quoted old diary line "They took my name off the team page. vellum-labs/team" with the new line of R9.1, change the console message from three lines to four, and mention the `note.txt` postscript.
    - GitHub Pages: explain that `/vellum-labs/team` is a path to add to the game's own address (`<Site_Base>vellum-labs/team`), that both the path with and without `.html` work on GitHub Pages because the Pages_Workflow publishes `vellum-labs/` and `team.html` uses relative paths, and that the host root is out of scope.
    - File map and test list: the four new source and style files, `tests/thoughtSim.js`, every new test file, and each edited existing test file with its reason (version 6, the diary line, the postscript, the console line, the nine-file File_Explorer, the progress.js import). Note version 6 with automatic migration and catch-up of version 1 to 5 saves.
    - Credits: still accurate, and this feature adds no sound, image, or font files.
    - _Requirements: 16.1, 16.2, 16.3, 16.4, 16.5_

  - [x] 13.2 Update `docs/manual-qa.md`
    - Add checks for: each Thought's bubble after its trigger; the delay and Follower chaining; the dialog and typing holds; a force-closed Thought not coming back; the hidden-page hold while a Thought waits and while a bubble shows, then a full 7000 ms; hover and focus pause; close by click, Enter, and Escape; Calm_Mode and Reduced_Motion; one screen reader announcement per Thought; the position clear of the Taskbar and the Toast_Area at 1280x720 and 1920x1080, and the 288px minimum width in a narrower window; `thoughts.txt` after `note.txt`, its empty state, order, live update, and scrolling; no repeat after reload; catch-up with paste-in version 5 saves at several Chapter_Levels; Reset clearing the thoughts; the three story changes; and `<Site_Base>vellum-labs/team` and `<Site_Base>vellum-labs/team.html` on the live site.
    - Update the existing checks: Mira's note from 8 lines ending with "- Mira" to nine ending with the postscript; the File_Explorer from eight to nine files with `thoughts.txt` after `note.txt`; the console message from three to four lines; the diary last line; paste-in saves from `"version":5` to `"version":6` with `shownThoughtIds` in the new key order; the newer-version example `{"version":6}` to `{"version":7}`.
    - _Requirements: 16.6, 16.7_

- [x] 14. Final checkpoint - Ensure all tests pass
  - Run `npm test` once (single run, no watch mode). Every existing and new test passes, and no existing test file outside Requirement 14.3 changed. Ensure all tests pass, ask the user if questions arise.

## Notes

- No task or sub-task is optional. Every test task is required (R15.5).
- Each code change that breaks an existing test is paired with its Requirement 14 edit: 4.1 with 4.2 to 4.6, 6.1 to 6.3 each in the same sub-task, and 8.1 in the same sub-task. The suite is expected to be red only between 4.1 and the end of task 4.
- Property tests 1 to 6 cover R15.3 a to f; properties 7 to 9 are the extra design properties.
- `tests/thoughtSim.js` is a helper, written in two steps (2.2 for the engine runner, 7.2 for the shell runner).
- `tests/progress.v6.test.js` is written in two steps (4.7 for the pure checks, 7.4 for the bubble save checks).

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "1.3", "2.1", "3.1"] },
    { "id": 2, "tasks": ["2.2", "3.2", "4.1"] },
    { "id": 3, "tasks": ["2.3", "4.2", "4.3", "4.4", "4.5", "4.6", "4.7"] },
    { "id": 4, "tasks": ["4.8", "4.9", "4.10", "4.11"] },
    { "id": 5, "tasks": ["5"] },
    { "id": 6, "tasks": ["6.1", "6.2", "6.3", "7.1"] },
    { "id": 7, "tasks": ["6.4", "6.5", "7.2", "8.1"] },
    { "id": 8, "tasks": ["7.3", "7.4", "7.5", "7.6", "8.2", "9.1"] },
    { "id": 9, "tasks": ["8.3", "9.2"] },
    { "id": 10, "tasks": ["10"] },
    { "id": 11, "tasks": ["11.1"] },
    { "id": 12, "tasks": ["11.2"] },
    { "id": 13, "tasks": ["12"] },
    { "id": 14, "tasks": ["13.1", "13.2"] },
    { "id": 15, "tasks": ["14"] }
  ]
}
```
