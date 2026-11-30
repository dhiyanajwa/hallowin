# Implementation Plan: HalloWin Python Notes

## Overview

JavaScript (ES modules), same stack as the earlier phases. The plan follows design.md. Work starts with the pure layer in dependency order: the Note_Catalog (`src/game/pythonNotesCatalog.js`), the Note_Quests and Note_Relevance in `src/game/quests.js`, and the Progress_Store version 7 bump with the note catch-up. The fresh-save tutorial fix (`isCurrentProgress`, `markTutorialComplete()`, and the guarded call in `runSuccessTransition`) comes right after the pure layer, together with its required integration test, so the bug is covered before any UI work. After that come the two app modules (`src/apps/pythonNotes.js`, `src/apps/pythonEditor.js`), the Desktop wiring, the styles and layout, and the docs.

Each code change that breaks an existing test is paired, in the same top-level task, with the Requirement 13 edit that fixes it, so the suite is green at every checkpoint.

Rules for every task:

- Changes are additive. The only deliberate non-additive changes are: the fourth `PINNED_APPS` entry, the seven Note_Quests and seven Note_Relevance names appended to `src/game/quests.js`, `PROGRESS_VERSION` 6 to 7, the Note_File_Name branch in the Desktop's `openFile`, and the one added call in `runSuccessTransition`.
- Do not change `src/main.js`, `src/game/questEngine.js`, `src/os/questNotifier.js`, `src/game/files.js`, `routeOpen`, `src/game/thoughts.js`, `src/game/thoughtEngine.js`, `DESKTOP_FIELDS` or any existing method of `src/os/desktop.js`, `PROGRESS_KEYS` or any default value, any file under `vellum-labs/` or `assets/`, or `.github/workflows/pages.yml` (Requirements 9.14, 10.1, 11.4, 11.7, 11.8, 11.18).
- `src/game/pythonNotesCatalog.js` and `src/game/quests.js` import nothing. `src/game/progress.js` imports only `./quests.js` and `./thoughts.js`. `src/os/successTransition.js` gains no import. The Python Notes app modules never import `src/game/scares.js`, `src/game/puzzle.js`, `src/game/answerChecker.js`, or `src/game/progress.js`, and never reference `localStorage` (Requirements 1.7, 7.4, 9.4, 10.12, 11.16).
- Existing test files change only in sub-tasks 2.2 to 2.5, 3.2 to 3.6, and 9.2 to 9.4, only with the edit kinds of Requirement 13.3 to 13.6. Every other existing test file stays unchanged and must pass. `tests/fakeDom.js` may only gain new helpers (Requirement 13.8).
- Every test task is required. No task is optional (Requirement 12.5).
- Each property test goes in its own file under `tests/` with `numRuns >= 100`, tagged `// Feature: hallowin-python-notes, Property N: <text>` and `// **Validates: Requirements X.Y**` (Requirement 12.4).
- Tests use no browser, Pyodide, real storage, or real timers. DOM tests use `tests/fakeDom.js`, runner tests use a fake Python_Runner, and quest sequencing tests use `tests/questSim.js` (Requirement 12.1).
- Run the suite with `npm test` (`node --test`, single run, no watch mode). The green baseline before this feature is 1136 pass, 0 fail. No dependency is added; `fast-check` is already a dev dependency (Requirement 12.6, 13.1).
- New player-visible text has no Microsoft product names (including "Notepad"), no "F12", no "console", no violence, and no gore. Python example code inside JavaScript strings never contains "debugger", "outerWidth", or "outerHeight". No new image, sound, or font file is added (Requirements 4.6 to 4.8, 11.8, 11.10).

## Tasks

- [x] 1. Note_Catalog (pure)
  - [x] 1.1 Create `src/game/pythonNotesCatalog.js`
    - No imports, no DOM, no storage, no timers. Export the deep-frozen `PYTHON_NOTES` with the seven Notes of design.md "The seven Notes (exact content)": `id`, `fileName`, `unlockChapter` (0 for `01_print.txt`, 1 to 6 for the rest), `title`, `explanation`, `exampleCode`, `exampleOutput`, `tryItLine`, `closingLine`.
    - Example code and output exactly as in Requirement 1.3 (four-space indents, no tab). Explanation, Try_It_Line, and Closing_Line exactly as in Requirement 1.4; use "indented block", never the whole word "body".
    - Export the frozen `NOTE_FILE_NAMES`, `getNote(fileName)` (own properties only, `null` for unknown strings, `"__proto__"`, `"constructor"`, and non-strings), `noteStatus(note, progress)` returning `"unlocked"` or `"locked"`, and `listNotes(progress)` returning `{ note, status }` in catalog order.
    - Private `tutorialDone` (exactly `true`, throwing read counts as not done) and a private copy of the `chapterLevel` chain rule from `src/game/files.js`. `noteStatus` is `tutorialDone(p) && chapterLevel(p) >= note.unlockChapter` inside `try`, returning `"locked"` on any throw.
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 12.1_

  - [x] 1.2 Write unit tests in `tests/pythonNotes.catalog.test.js`
    - A literal table of the exact ids, Note_File_Names, order, unlock conditions, titles, example code, and example output of Requirement 1.1 and 1.3, compared with `PYTHON_NOTES`.
    - Unique ids and file names; 4 to 8 lines of explanation plus Try_It_Line plus Closing_Line, each line at most 100 characters; 1 to 6 example code lines; no tab character in example code.
    - Deep freezing of the list, each Note, and each nested array. Static check that the module source has no `import` statement and no `document`, `localStorage`, `setTimeout`, or `setInterval` reference.
    - `getNote` for every Note_File_Name, unknown strings, `"__proto__"`, `"constructor"`, and non-strings.
    - _Requirements: 1.1, 1.2, 1.3, 1.5, 1.6, 1.7, 1.8, 12.2a_

  - [x] 1.3 Write content rule tests in `tests/pythonNotes.content.test.js`
    - Scan every Note_Text of every Note for: no Starter_Code of any Puzzle_Definition (tutorial `TUTORIAL_INITIAL_CODE` and `CHAPTER1_PUZZLE` to `CHAPTER6_PUZZLE`) as a substring; no Chapter_Puzzle Answer_Code, case-insensitive; no Chapter_Puzzle Answer_Text as a whole word or phrase, case-insensitive; no example code line equal after trimming to a Starter_Code line except `else:`; no `___`; no Brand_Words (the `tests/quests.test.js` list plus "notepad"), Dark_Words, or Threat_Words as whole words, case-insensitive; no "F12" or "console" in any case; no "debugger", "outerWidth", or "outerHeight"; no HTML markup and no `http://`, `https://`, or `www.`.
    - Narrowed tutorial answer rules: no Note_Text matches the Tutorial_Answer_Code_Pattern `print\s*\(\s*(?:"open"|'open')\s*\)`; `checkAnswer` from `src/game/answerChecker.js` returns `{ correct: false }` for every Example_Stdout (`exampleOutput.join("\n") + "\n"`) and for it without its last newline.
    - Pattern self-checks: it matches `print("open")`, `print('open')`, `print( "open" )`, and `print ("open")`, and does not match `print("OPEN")`, `print("opened")`, or "Double click a note to open it.". The file contains no check that bans the word "open" in prose.
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 4.9, 4.11, 4.12, 4.13, 4.14, 12.2b_

  - [x] 1.4 Write example output tests in `tests/pythonNotes.output.test.js`
    - For each Note, an independent JavaScript model of its example code computes the output lines (for example `Array.from("lantern").reverse().join("")` and `"lantern".slice(1, 4)` for `03_slicing.txt`, a JS loop summing `[1, 2, 3]` for `05_loops.txt`), joined by newlines, and compares it with `exampleOutput.join("\n")`.
    - _Requirements: 4.10, 12.2c_

  - [x] 1.5 Write property test in `tests/pythonNotes.status.property.test.js`
    - **Property 1: Note status matches the unlock-rule oracle**
    - Inputs: `fc.anything()`, records with arbitrary `tutorialComplete` and chapter-flag values plus extra fields, objects with throwing getters (built from descriptors inside the property), and Proxies whose traps throw. For every Note, `noteStatus` equals an independent oracle of the Requirement 2.1 table, `listNotes` returns seven entries in catalog order with the same statuses, and no call throws. `numRuns >= 100`.
    - **Validates: Requirements 2.1, 2.2, 2.3, 2.5**

  - [x] 1.6 Write property test in `tests/pythonNotes.prefix.property.test.js`
    - **Property 2: Unlocked notes form a prefix of the catalog order**
    - Same input families as Property 1. The statuses from `listNotes` are a run of `unlocked` followed by a run of `locked`. `numRuns >= 100`.
    - **Validates: Requirements 2.4**

- [x] 2. Note_Quests and Note_Relevance in the Quest_Catalog, with the Quest_Catalog test edits
  - [x] 2.1 Update `src/game/quests.js`
    - Still no imports. Add a private `tutorialDone` helper mirroring `thoughts.js`. Add `note1Unlocked` to `note7Unlocked` to `RELEVANCE` exactly as in design.md "Note_Relevance", each reading progress safely and never throwing.
    - Append the seven Note_Quests of Requirement 9.1 to `QUEST_CATALOG` in order: kind `learn`, text "Mira left a note about this.", `afterNotification` trigger with the listed `afterId`, `openFile` action with the Note_File_Name, and the listed relevance. They go through the existing `deepFreeze` wrapper.
    - Export the frozen `NOTE_QUEST_IDS` in catalog order. Every existing Quest_Definition, its order, and every existing Relevance_Condition stay unchanged.
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.13, 9.15_

  - [x] 2.2 Edit `tests/quests.test.js`
    - Only the `EXPECTED` list: append the seven Note_Quest definitions of Requirement 9.1 in order.
    - _Requirements: 13.2, 13.4a, 13.7_

  - [x] 2.3 Edit `tests/quests.chapters.test.js`
    - Only the `CATALOG_ORDER` list: append the seven Note_Quest ids in order.
    - _Requirements: 13.2, 13.4b, 13.7_

  - [x] 2.4 Edit `tests/quests.late.test.js`
    - Only the `CATALOG_ORDER` list: add the seven Note_Quest ids after `send-evidence`; the name of the test that checks it may mention the Note_Quests.
    - _Requirements: 13.2, 13.4c, 13.7_

  - [x] 2.5 Edit `tests/quests.relevanceChain.property.test.js`
    - Only the `RELEVANCE_KEYS` list: add the seven Note_Relevance names; the name of the key test may say fifteen keys. Keep `numRuns` the same or larger.
    - _Requirements: 13.2, 13.4d, 13.7_

  - [x] 2.6 Write property test in `tests/pythonNotes.relevance.property.test.js`
    - **Property 3: Note_Relevance equals the Note_Unlock_Rule**
    - Same hostile input families as Property 1. For each Note_Quest, `RELEVANCE[quest.relevance](p)` returns the same boolean as `noteStatus(getNote(quest.action.fileId), p) === "unlocked"`, and never throws. `numRuns >= 100`.
    - **Validates: Requirements 9.2, 12.3d**

- [x] 3. Progress_Store version 7 with the note catch-up, and the version 7 test edits
  - [x] 3.1 Update `src/game/progress.js`
    - Imports stay `./quests.js` (now also `NOTE_QUEST_IDS`, `QUEST_CATALOG`, and `RELEVANCE` as needed) and `./thoughts.js`. `PROGRESS_VERSION = 7`. `PROGRESS_KEYS`, their order, and every default value unchanged.
    - Add `hasValidV7Fields` equal to the version 6 field rules, and build/validate helpers for version 7 replacing the version 6 ones.
    - Migration: a valid version 7 save returns a cleaned copy (both id lists normalized) with no catch-up. A valid version 1 to 6 save applies its existing branch (thought catch-up for 1 to 5, stored `shownThoughtIds` cleaned for 6), sets `version` to 7, then appends every Note_Catch_Up_Id not already in `shownQuestIds`, in Quest_Catalog order, computed from the migrated Progress through the Note_Relevance. Anything else, including versions newer than 7, gives default Progress, so `loadProgress` keeps the reduced-motion Calm_Mode default.
    - Add the pure export `isCurrentProgress(value)`: true exactly when `value` is a plain object with `version === PROGRESS_VERSION` and valid version 7 fields, the same test `mergeProgress` applies; `false` on any throwing read.
    - `mergeProgress`, `serializeProgress`, `deserializeProgress`, and `resetProgressObject` keep their rules. No Scratchpad or window state is saved.
    - _Requirements: 2.6, 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 10.8, 10.9, 10.10, 10.11, 10.12, 10.13, 11.11_

  - [x] 3.2 Edit the general progress tests for version 7
    - Files: `tests/progress.migrate.property.test.js`, `tests/progress.migrate.test.js`, `tests/progress.reset.property.test.js`, `tests/progress.shownIds.property.test.js`, `tests/progress.v1.property.test.js`, `tests/progress.v2tov3.property.test.js`, `tests/progress.v3.test.js`.
    - Only where a check would otherwise fail, and only with the edit kinds of Requirement 13.5: current version 6 becomes 7; expected migration results of valid version 1 to 6 saves have `version` 7 and `shownQuestIds` equal to the cleaned stored ids followed by the missing Note_Catch_Up_Ids (literal lists in example tests, an independent oracle of the Requirement 2.1 table in property tests); the "unknown or newer version" example 7 becomes 8 and invalid ranges starting at 7 start at 8; per-version validity oracles gain a version 7 entry; names and comments may say "v7". Keep `numRuns` the same or larger.
    - _Requirements: 13.2, 13.5, 13.6, 13.7_

  - [x] 3.3 Edit the version 4 progress tests for version 7
    - Files: `tests/progress.v4.legacy.property.test.js`, `tests/progress.v4.migrate.property.test.js`, `tests/progress.v4.reset.property.test.js`, `tests/progress.v4.roundtrip.property.test.js`, `tests/progress.v4.test.js`.
    - Same edit kinds and limits as 3.2.
    - _Requirements: 13.2, 13.5, 13.6, 13.7_

  - [x] 3.4 Edit the version 5 progress tests for version 7
    - Files: `tests/progress.v5.legacy.property.test.js`, `tests/progress.v5.migrate.property.test.js`, `tests/progress.v5.reset.property.test.js`, `tests/progress.v5.roundtrip.property.test.js`, `tests/progress.v5.test.js`.
    - Same edit kinds and limits as 3.2.
    - _Requirements: 13.2, 13.5, 13.6, 13.7_

  - [x] 3.5 Edit the version 6 progress tests and the thought catch-up version check
    - Files: `tests/progress.v6.migrate.property.test.js`, `tests/progress.v6.roundtrip.property.test.js`, `tests/progress.v6.test.js`, and in `tests/thoughts.catchUp.test.js` only its `version` check of 6.
    - Valid version 6 saves become older saves that migrate (Requirement 13.5b). Same edit kinds and limits as 3.2.
    - _Requirements: 13.2, 13.5, 13.6, 13.7_

  - [x] 3.6 Check the merge and round-trip tests that read `PROGRESS_VERSION`
    - Run `tests/progress.merge.property.test.js`, `tests/progress.roundtrip.property.test.js`, `tests/progress.v4.merge.property.test.js`, `tests/progress.v5.merge.property.test.js`, and `tests/progress.v6.merge.property.test.js` with `node --test`. Edit a file only if one of its checks fails because of the bump, and then only with the edit kinds of Requirement 13.5.
    - _Requirements: 13.2, 13.6, 13.7_

  - [x] 3.7 Write unit tests in `tests/progress.v7.test.js`
    - `PROGRESS_VERSION` is 7; `PROGRESS_KEYS` order and every default unchanged apart from `version`.
    - Note catch-up for one valid version 1, 3, 5, and 6 save each with literal expected `shownQuestIds`; a version 6 save without Tutorial_Done (no catch-up); a save with chapter flags out of order; a valid version 7 save with no catch-up; a version 8 save giving defaults; Reset keeping only `calmMode` so every Note locks and every Note_Quest id leaves `shownQuestIds`.
    - `isCurrentProgress` for default Progress, a valid version 7 save, a version 6 object, non-objects, and an object with a throwing getter.
    - The Team_Page restore decision of `src/game/teamRestore.js` gives the same result for a version 7 save as for the matching version 6 save.
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.7, 10.11, 10.13, 10.14, 12.2l_

  - [x] 3.8 Write property test in `tests/progress.v7.migrate.property.test.js`
    - **Property 5: Migration keeps every field and catches up note quests without flooding**
    - For any valid version 1 to 6 save: migration returns valid version 7 Progress with every existing field kept, `shownThoughtIds` by Requirement 10.5 and 10.6, and `shownQuestIds` equal to the cleaned stored ids followed by the missing Note_Catch_Up_Ids from an independent oracle of the Requirement 2.1 table. For any valid version 7 save, migration adds nothing. For any other input (`fc.anything()`, versions 8 and above, throwing objects), migration returns default Progress without throwing.
    - No flood: for any valid version 1 to 6 save, a fresh Quest_Engine state built from the migrated `shownQuestIds` queues no Note_Quest on the Desktop_Shown_Event. `numRuns >= 100`.
    - **Validates: Requirements 10.4, 10.5, 10.6, 10.8, 12.3e, 12.3f**

  - [x] 3.9 Write property test in `tests/progress.v7.roundtrip.property.test.js`
    - **Property 6: Version 7 progress round-trips**
    - For any valid version 7 Progress, `serialize(deserialize(serialize(p))) === serialize(p)`. `numRuns >= 100`.
    - **Validates: Requirements 10.9**

- [x] 4. Note_Quest sequencing tests on the Quest_Engine
  - Write `tests/pythonNotes.quests.test.js` with `tests/questSim.js`: the exact Note_Quest definitions of Requirement 9.1, `validateQuestDefinition` passing, deep freezing, and `NOTE_QUEST_IDS`.
  - `note-print` queued directly after `find-diary` on the Desktop_Shown_Event of a fresh save with Tutorial_Done; each chapter's Note_Quest queued directly after the existing quests of its Success_Flow reward event; each Note_Quest shown once across a reload by `shownQuestIds`; the version 7 reload catch-up of Requirement 9.8 in catalog order after the existing catch-up quests; no Note_Quest queued after the Desktop_Shown_Event of a migrated version 1 to 6 save at every Chapter_Level 0 to 6.
  - Note_Quests never become the Active_Quest, show in Calm_Mode, follow the existing holds, and their titles and texts contain no HTML, link, Brand_Words, Dark_Words, Threat_Words, "F12", or "console".
  - _Requirements: 9.1, 9.4, 9.5, 9.6, 9.7, 9.8, 9.9, 9.10, 9.12, 9.13, 9.15, 12.2k_

- [x] 5. Checkpoint - Ensure all tests pass
  - Run `npm test` (`node --test`, single run). Every existing test and every new test so far passes, 0 fail, with no existing test edited outside sub-tasks 2.2 to 2.5 and 3.2 to 3.6. Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 13.1, 13.2, 13.8_

- [x] 6. Fresh-save tutorial fix
  - [x] 6.1 Add `markTutorialComplete()` to `src/os/desktop.js`
    - Add `isCurrentProgress` to the existing `progress.js` import line. Add the method exactly as in design.md "Desktop wiring": no-op after `destroy()`; `mergeProgress(progress, { tutorialComplete: true })` when `isCurrentProgress(progress)`, otherwise a plain copy `{ ...progress, tutorialComplete: true }`; a throwing spread keeps the object as it is. It saves nothing, does not call `persist`, fires no hook, and moves no focus.
    - Return it from `mountDesktop` beside the existing keys. `DESKTOP_FIELDS` and every existing method stay unchanged. The Notes_Folder_Window row update is added in 10.1.
    - _Requirements: 11.11, 11.12, 11.18_

  - [x] 6.2 Add the guarded call to `src/os/successTransition.js`
    - After the existing save `try/catch`, in its own `try/catch`, call `desktop.markTutorialComplete()` when it is a function, so it also runs when the save threw. Same synchronous run, before `done` is built and before the function returns.
    - Saved object `{ ...load(), tutorialComplete: true }`, call order, `FADE_MS`, parameters, imports, and the `{ desktop, done }` result unchanged. The header comment may mention the step.
    - _Requirements: 11.13, 11.14, 11.15, 11.16, 11.17, 11.18_

  - [x] 6.3 Write property test in `tests/pythonNotes.markTutorialComplete.property.test.js`
    - **Property 7: markTutorialComplete changes only tutorialComplete in the session copy**
    - Mount the real `mountDesktop` on `tests/fakeDom.js` with `opts.progress` set to a generated value (valid version 7 Progress, and plain objects with extra keys, missing keys, or wrongly typed fields), a counting `saveProgress`, counting hook callbacks, and a fake runner. After the call, `getProgress()` equals `mergeProgress(p, { tutorialComplete: true })` when `isCurrentProgress(p)` and `{ ...p, tutorialComplete: true }` otherwise; zero saves, zero hooks, unchanged `document.activeElement`. With a generated destroyed-first flag, the call does not throw and `getProgress()` is unchanged. `numRuns >= 100`.
    - **Validates: Requirements 11.11, 11.12**

  - [x] 6.4 Write the required integration test `tests/pythonNotes.tutorialFlow.test.js`
    - Setup (Requirement 12.2o): one fake store shared by every `load` and `save`, fresh save; the real `runSuccessTransition` with a `mountDesktop` built like the `src/main.js` wrapper (the real `mountDesktop` with a fake Python_Runner plus the real `installQuestNotifier` with `getProgress: () => desktop.getProgress()`), on `tests/fakeDom.js`, with a fake clock and timer queue; call `desktop.markShown()` after the fade timer, as `done.then` does.
    - Integration checks: the Desktop mounts while the stored `tutorialComplete` is `false`; after `runSuccessTransition` returns, the store and `desktop.getProgress()` both have `tutorialComplete: true`; after the fade and `markShown` the `find-diary` toast shows first; after it closes (case A close button, case B auto-dismiss) "New note: print()" shows in the same session with no reload and no second Desktop; it shows exactly once through later `tick`, `activity`, and dialog events; stored `shownQuestIds` end as `["find-diary", "note-print"]`; solving the Chapter 1 puzzle with the fake runner shows "New note: variables" after the existing Chapter 1 toasts. The Notes_Folder_Window check is added in 10.4.
    - Method checks (Requirement 12.2p): `markTutorialComplete()` sets only `tutorialComplete`, saves nothing, fires no hook, keeps an unusual session object's other fields, and does nothing after `destroy()`. With a shared call log of `load`, `save`, `mountDesktop`, and the method, the Success_Transition calls it exactly once, after the save attempt and before it returns, and still calls it when `save` throws. With a Desktop `{ element, destroy }` that has no method, and with a method that throws, the opacity `0`, the 2000 ms timer, the saved object, and the `{ desktop, done }` result are as before.
    - _Requirements: 9.6, 9.16, 9.17, 11.11, 11.12, 11.13, 11.14, 11.15, 11.16, 11.17, 12.2o, 12.2p_

- [x] 7. Checkpoint - Ensure all tests pass
  - Run `npm test`. `tests/screens.test.js`, `tests/imports.test.js`, and every existing test pass unchanged, 0 fail (Requirement 13.9). Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 13.1, 13.9_

- [x] 8. Python Notes app modules
  - [x] 8.1 Create `src/apps/pythonNotes.js`
    - Imports only the Note_Catalog, `renderNotes` from `src/apps/notes.js`, and `moveIndex` from `src/os/iconGrid.js`. Export `renderPythonNotes(contentEl, { progress, onOpenNote, onLockedNote, announce, doc })` returning `{ element, update(progress), focusRow(fileName), destroy }`, and `renderNoteWindow(contentEl, { note, onTryIt, announce, doc })` returning `{ element }`, as in design.md.
    - Folder: `role="listbox"` with `aria-label="Python Notes"`, one `role="option"` row per Note in catalog order, roving `tabindex`, ArrowUp/Down/Left/Right/Home/End through `moveIndex`, single click selects, Enter or double click activates. Unlocked rows show the title and "Unlocked" with the name "<fileName>, <title>, unlocked". Locked rows show an `aria-hidden="true"` inline SVG padlock and "Solve a puzzle to unlock." with the name "<fileName>, locked. Solve a puzzle to unlock.", and hold no Note content besides the Note_File_Name. `update` rewrites only changed rows and keeps focus.
    - Note_Window: title, explanation lines, "Example", example code, "Output", example output, Try_It_Line, Closing_Line, then the "Try it" button. Prose goes through `renderNotes`; code and output go in monospace `pre` blocks through `textContent` only. The article is focusable and scrollable by keyboard with the accessible name equal to the Note_File_Name.
    - Every visible string avoids Brand_Words. No sound, no scare call, no `scares.js` import.
    - _Requirements: 3.6, 3.7, 3.8, 3.12, 3.13, 5.1, 5.2, 5.3, 5.4, 5.5, 7.3, 7.4, 7.7, 8.1, 8.2, 11.9, 11.10_

  - [x] 8.2 Write renderer tests in `tests/pythonNotes.folder.test.js`
    - On the fake DOM at every Chapter_Level 0 to 6, with and without Tutorial_Done: row order, unlocked rows with title and "Unlocked", locked rows with padlock and "Solve a puzzle to unlock." and no Note content, the accessible names, the listbox name, one row in the Tab order, the keyboard model (Arrow keys, Home, End, single click select, Enter and double click calling `onOpenNote` or `onLockedNote`), and `update` changing a row in place without moving focus.
    - _Requirements: 3.6, 3.7, 3.8, 3.12, 3.13, 8.2, 12.2d_

  - [x] 8.3 Write renderer tests in `tests/pythonNotes.window.test.js`
    - For every Note: part order, monospace code and output with kept spaces and line breaks, text set through `textContent` only (a Note_Text containing `<b>` renders as text in a stubbed case), the accessible name, keyboard focusability, and the "Try it" button calling `onTryIt`.
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 12.2e_

  - [x] 8.4 Create `src/apps/pythonEditor.js`
    - Imports only `handleCodeBoxKeydown`, `STATUS_TEXT`, `RUN_BUTTON_LABEL`, `RETRY_BUTTON_LABEL`, and `buildFeedback` from `src/chapters/tutorial.js`. Export `renderScratchpad(contentEl, { runner, noteKeystroke, announce, isDialogOpen, doc })` returning `{ element, setCode(text), focusCodeBox, dispose }`.
    - Code_Box named "Python code", Run_Button "Run Code", status line, Output_Area named "Output". Keys through `handleCodeBoxKeydown`. Run only when `runner.status === "ready"`: clear output, call `runner.run(codeBox.value)` once with a new `runToken`.
    - Status subscription wraps `runner.onStatusChange` like `connectRunner`, calling the previous handler and restoring it on `dispose`. Not ready: Run_Button disabled, Ctrl+Enter ignored, `STATUS_TEXT` shown.
    - Results: `stdout` with kept spaces; "The program printed nothing." for empty output; `buildFeedback` for `error`, `timeout`, `output-overflow`; `load-error` text plus a "Try again" button calling `runner.restart()`; `not-ready` and `superseded` change nothing. Stale results (after `dispose`, a newer run, or `setCode`) are ignored.
    - Announcements: the Output_Area text once per finished run, or "The program printed <n> lines." above 500 characters; `loading` and `ready` once per change, never `running`; none while `isDialogOpen()` is true.
    - No `checkOutput`, `checkAnswer`, hints, `localStorage`, Progress writes, scare calls, or sound.
    - _Requirements: 6.1, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8, 6.9, 6.10, 6.11, 6.12, 6.13, 6.14, 6.16, 7.2, 7.3, 7.4, 7.5, 7.7, 8.3, 8.4, 11.9_

  - [x] 8.5 Write Scratchpad tests in `tests/pythonNotes.scratchpad.test.js`
    - With a fake Python_Runner: run by button and Ctrl+Enter; exact code passed to `run`; Tab moves focus without inserting a tab; `noteKeystroke` on every key; Run_Button disabled while loading and running; `stdout` with kept spaces; the empty-output text; `error` with and without a line number, `timeout`, and `output-overflow` showing the `buildFeedback` texts; `load-error` text with "Try again" calling `restart`; `not-ready` and `superseded` ignored; stale results ignored after `dispose`, after a newer run, and after `setCode`.
    - Announcements of Requirement 8.3 and 8.4, none while `isDialogOpen()` is true. A Puzzle_Dialog `connectRunner` handler keeps receiving status updates for both orders: Scratchpad opened then disposed before the dialog closes, and the dialog closed before the Scratchpad is disposed.
    - _Requirements: 6.4 to 6.13, 7.2, 8.3, 8.4, 12.2f_

  - [x] 8.6 Write static tests in `tests/pythonNotes.scratchpad.static.test.js`
    - The source of `src/apps/pythonEditor.js` never calls `checkOutput`, `checkAnswer`, `canFire`, `fireScare`, or `registerScare`, never imports `src/game/scares.js`, `src/game/puzzle.js`, `src/game/answerChecker.js`, or `src/game/progress.js`, never references `localStorage`, and creates no `Worker`. The same import and scare checks hold for `src/apps/pythonNotes.js`.
    - _Requirements: 6.14, 6.16, 7.3, 7.4, 12.2g_

  - [x] 8.7 Write property test in `tests/pythonNotes.scratchpad.property.test.js`
    - **Property 4: The Scratchpad forwards code unchanged and ignores stale results**
    - For any string (empty, spaces, tabs, line breaks, quotes, backslashes, non-ASCII), set by typing into the Code_Box or by `setCode`, each run by the Run_Button or Ctrl+Enter with a `ready` fake runner passes exactly that string to `run` exactly once. A Run_Result that arrives after `dispose`, after a newer run, or after `setCode` leaves the Output_Area unchanged. `numRuns >= 100`.
    - **Validates: Requirements 6.4, 6.13, 12.3c**

- [x] 9. Python Notes pinned app, with the app list test edits
  - [x] 9.1 Register the Python_Notes_App
    - `src/os/startMenu.js`: append the frozen `{ id: "pythonNotes", label: "Python Notes", ... }` entry to `PINNED_APPS` after `recycle`, with an original inline SVG icon builder (marked `aria-hidden="true"`, no image or font file, no Microsoft or Python logo). Place the builder where the three icon slots reach it without a new import cycle. `RECOMMENDED_IDS` unchanged.
    - Render the SVG in the Desktop icon, Taskbar button, and Start_Menu button slots for this entry only (`src/os/desktop.js`, `src/os/taskbar.js`, `src/os/startMenu.js`), keeping the three existing glyphs.
    - `src/os/desktop.js`: add `APP_CONFIG.pythonNotes` (window id `app:pythonNotes`, title "Python Notes"), and make `openApp("pythonNotes")` open the Notes_Folder_Window through the Window_Manager with `renderPythonNotes` and the Session_Progress, or focus it when open, reporting a new open through `onAppOpened("pythonNotes")`. Guard with the existing `activeDialog` check. Keep the folder controller for later updates.
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.14, 7.1, 8.10, 11.3, 11.6_

  - [x] 9.2 Edit `tests/late.static.test.js`
    - Only the test "the pinned app list is still File Explorer, Notes, and Recycle Bin": expected ids become `["explorer", "notes", "recycle", "pythonNotes"]`; the `DESKTOP_ICONS === PINNED_APPS` and Recommended checks stay; the name may name Python Notes.
    - _Requirements: 13.2, 13.3a, 13.7_

  - [x] 9.3 Edit `tests/thoughts.wiring.test.js`
    - Only the constant `EXISTING_APP_IDS`: it becomes `["explorer", "notes", "recycle", "pythonNotes"]`; the names of the two tests that use it may name Python Notes.
    - _Requirements: 13.2, 13.3b, 13.7_

  - [x] 9.4 Edit `tests/desktop.test.js`
    - Only "single click selects an icon without opening a window" and "arrow keys move selection and focus following moveIndex": each expected `aria-selected` list gains a fourth `"false"`, the expected element after End becomes `f.icons[3]`, and the three `f.icons[2]` references of the bottom-edge block become `f.icons[3]`.
    - _Requirements: 13.2, 13.3c, 13.7_

  - [x] 9.5 Write app list tests in `tests/pythonNotes.apps.test.js`
    - Four Pinned_Apps in order; the fourth Desktop icon, Taskbar button, and Start_Menu button named "Python Notes" with an inline SVG marked `aria-hidden="true"` and no `img`; the unchanged Recommended list; the File_Explorer still lists its nine files and no Python Notes entry; opening from each of the three entry points opens the Notes_Folder_Window once and focuses it on a second open.
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.14, 12.2h_

- [x] 10. Desktop note routing
  - [x] 10.1 Route Notes in `src/os/desktop.js`
    - In `openFile`, before `routeOpen` (like `thoughts.txt`): when `getNote(id)` is non-null, open or focus the Note_Window (window id `note:<fileName>`, title the Note_File_Name, `renderNoteWindow`) for an unlocked Note, or open the Not_Available_Dialog on the shared `openUnlockDialog` with "<fileName> is not available yet." and "Solve a puzzle to unlock." for a locked Note. Every other id keeps its result.
    - Folder `onOpenNote` and `onLockedNote` use the same paths; on close the Not_Available_Dialog returns focus to the row that opened it. No puzzle starts for a locked Note.
    - `refreshFileStates()` also calls the folder controller's `update(progress)`, and `markTutorialComplete()` calls it too, each in `try/catch`. The Success_Flow steps, order, and hooks stay unchanged. All new openers check `activeDialog` and wrap renderers so a throw leaves the Desktop working.
    - _Requirements: 3.9, 3.10, 3.11, 3.12, 5.8, 5.9, 5.10, 7.1, 9.11, 11.1, 11.2, 11.6, 11.11_

  - [x] 10.2 Write `openFile` tests in `tests/pythonNotes.openFile.test.js`
    - For each Note_File_Name, unlocked opens or focuses its Note_Window without calling `routeOpen`, and locked opens the Not_Available_Dialog with the exact texts and no Note_Window. `thoughts.txt`, a Story_File, and an unknown id keep their existing results.
    - _Requirements: 5.8, 5.9, 5.10, 12.2i_

  - [x] 10.3 Add Desktop cases to `tests/pythonNotes.folder.test.js`
    - Through the real `mountDesktop`: activating a locked row opens the Not_Available_Dialog and returns focus to that row on close; activating an unlocked row opens the Note_Window; solving a chapter puzzle with a fake runner while the folder is open turns the next row unlocked in place without closing the window or moving focus.
    - _Requirements: 3.9, 3.10, 3.11, 3.12, 12.2d_

  - [x] 10.4 Add the folder check to `tests/pythonNotes.tutorialFlow.test.js`
    - In the same session as 6.4, after the transition, the Notes_Folder_Window shows `01_print.txt` as unlocked; when the folder is already open before `markTutorialComplete()` runs, the row turns unlocked in place without a focus move.
    - _Requirements: 3.12, 11.11, 12.2o_

  - [x] 10.5 Add the toast action case to `tests/pythonNotes.quests.test.js`
    - Through the real Desktop and Quest_Notifier with a fake clock: activating a Note_Quest's Quest_Toast calls the Desktop's `openFile` with the Note_File_Name and opens that Note's Note_Window.
    - _Requirements: 9.11, 12.2k_

- [x] 11. Scratchpad on the Desktop
  - [x] 11.1 Wire the Scratchpad in `src/os/desktop.js`
    - Note_Window `onTryIt`: when no Desktop_Dialog is open, open the single Scratchpad window (`app:scratchpad`, title "Scratchpad") with `renderScratchpad` using `getRunner()`, the Desktop `noteKeystroke`, `announce`, and `isDialogOpen: () => Boolean(activeDialog)`, then `setCode(exampleCode.join("\n"))` and focus the Code_Box. When already open, focus it, `setCode`, and focus the Code_Box. While a dialog is open, change nothing.
    - On window close, `dispose` the Scratchpad and drop its text. `destroy()` and "Reset game" close the Notes_Folder_Window, every Note_Window, and the Scratchpad, and keep no Python Notes state. A throwing renderer or callback leaves other windows working.
    - _Requirements: 5.6, 5.7, 6.2, 6.3, 6.15, 6.16, 7.1, 7.2, 8.10, 11.5, 11.6_

  - [x] 11.2 Add Try it cases to `tests/pythonNotes.window.test.js`
    - Through the real `mountDesktop` with a fake runner: "Try it" with the Scratchpad closed opens it with exactly the example code, an empty Output_Area, and focus in the Code_Box; with the Scratchpad open and holding other code and output, it focuses the Scratchpad, replaces the code exactly, clears the output, and focuses the Code_Box; only one Scratchpad window exists.
    - _Requirements: 5.6, 5.7, 6.2, 12.2e_

  - [x] 11.3 Write dialog guard tests in `tests/pythonNotes.dialogGuard.test.js`
    - With each kind of Desktop_Dialog open (Puzzle_Dialog, Not_Available_Dialog, Ending_Choice_Dialog, Ending_B_Screen): opening the Python_Notes_App, a Note through `openFile`, or the Scratchpad opens no window, a "Try it" request changes no Code_Box, and the Scratchpad makes no Live_Region announcement.
    - _Requirements: 7.1, 7.2, 12.2j_

  - [x] 11.4 Write wiring tests in `tests/pythonNotes.wiring.test.js`
    - `onAppOpened("pythonNotes")` fires once on a new folder open and the Quest_Engine queues nothing for it; a Success_Flow fires the same hook list as before; a throwing renderer or injected callback leaves the Desktop and other windows working; `destroy()` and Reset close every Python Notes window and a later Run_Result changes nothing.
    - Each Python Notes window moves, resizes, minimizes, maximizes, and closes through the Window_Manager with one Taskbar task button; Calm_Mode on and off give the same behavior; no Python Notes module plays a sound.
    - Static: no new file under `assets/`; the new modules sit in `src/game/`, `src/apps/`, and `styles/`; the new visible strings (labels, status texts, row texts, dialog texts) contain no Brand_Words and say "Notes" or "Python Notes"; `src/main.js`, `src/game/questEngine.js`, `src/os/questNotifier.js`, and `src/game/files.js` are unchanged in their exported names and imports.
    - _Requirements: 7.3, 7.5, 7.7, 8.10, 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 11.7, 11.8, 11.9, 11.10_

- [x] 12. Checkpoint - Ensure all tests pass
  - Run `npm test`. Every existing test and every new test passes, 0 fail; no existing test was edited outside sub-tasks 2.2 to 2.5, 3.2 to 3.6, and 9.2 to 9.4. Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 13.1, 13.2, 13.7, 13.8_

- [x] 13. Styles, accessibility, and layout
  - [x] 13.1 Create `styles/pythonNotes.css` and set window sizes
    - Import it from `styles/main.css`. Every font size at least 1rem; system font stacks only, with a system monospace stack for code and output; text and background pairs (row text, locked row text, status text, buttons, code, output) and the focus indicator at contrast 4.5:1 or more; a visible focus indicator on every focusable element; long content scrolls inside the window.
    - No animation or transition under `.calm-mode` and under `@media (prefers-reduced-motion: reduce)`.
    - In the Desktop's open calls for the three window kinds, set default sizes so each window opens inside the Work_Area across the Viewport_Range, and so at 1280x720 the Scratchpad shows the Code_Box, Run_Button, status line, and at least four Output_Area lines without page scroll.
    - _Requirements: 7.6, 8.1, 8.5, 8.6, 8.7, 8.8, 8.9, 11.9_

  - [x] 13.2 Write style tests in `tests/pythonNotes.styles.test.js`
    - Parse `styles/pythonNotes.css`: every font size at least 1rem; a system monospace stack for code and output and no web font; contrast at least 4.5:1 for each declared text and background pair and for the focus indicator; no animation or transition under `.calm-mode` and under `prefers-reduced-motion: reduce`; the `@import` from `styles/main.css`.
    - _Requirements: 7.6, 8.1, 8.5, 8.6, 8.7, 12.2m_

  - [x] 13.3 Write layout tests in `tests/pythonNotes.layout.test.js`
    - Open the Notes_Folder_Window, a Note_Window, and the Scratchpad through the real Desktop and Window_Manager at 1280x720, 1366x768, 1600x900, and 1920x1080; each window lies fully inside the Work_Area (viewport minus 48 px Taskbar). At 1280x720 the Scratchpad's Code_Box, Run_Button, status line, and four Output_Area lines fit inside the window height.
    - _Requirements: 8.8, 8.9, 12.2n_

- [x] 14. Documentation
  - [x] 14.1 Update `README.md`
    - Add a Python Notes section: the app on the Desktop, Taskbar, and Start_Menu; the seven Notes and when each unlocks; locked rows and the Not_Available_Dialog; the Note_Window and "Try it"; the Scratchpad with its 5 second limit, 10,000 character cap, and Friendly_Messages; that it checks and saves nothing; the "New note" toasts; Calm_Mode and Reduced_Motion behavior.
    - Note that saved progress moved to version 7 with no new field, that version 1 to 6 saves migrate automatically, and that already unlocked Notes are recorded as shown so no toast flood appears.
    - Add the new files to the file map and the new tests to the test list, and list each edited existing test file with its reason. In Credits, state that Python Notes adds no sound, image, or font file and that its icon is drawn in code.
    - _Requirements: 14.1, 14.2, 14.3, 14.4_

  - [x] 14.2 Update `docs/manual-qa.md`
    - Add a Python Notes section covering every item of Requirement 14.5: the entry points, the folder at several Chapter_Levels, a locked Note, a Note_Window, "Try it", Scratchpad runs with output, a Python error, an endless loop (timeout), a very long output (overflow), the Pyodide load error, keyboard-only use, a screen reader pass, Calm_Mode, Reduced_Motion, the "New note" toasts, a fresh save that finishes the tutorial and sees "New note: print()" after the `find-diary` toast without a reload, a version 6 save migration with no toast flood, and the window sizes at 1280x720 and 1920x1080.
    - Update the existing Desktop icon, Taskbar, and Start_Menu items to name the four Pinned_Apps, and the saved progress items to name version 7.
    - _Requirements: 14.5, 14.6_

- [x] 15. Final checkpoint - Ensure all tests pass
  - Run `npm test` (`node --test`, single run, no watch mode). All tests pass, 0 fail, with more than the 1136 baseline tests. Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 12.6, 13.1, 13.8_

## Notes

- No task is optional. Every unit, property, and integration test is required (Requirement 12.5).
- Property tests: P1 in 1.5, P2 in 1.6, P3 in 2.6, P5 in 3.8, P6 in 3.9, P7 in 6.3, P4 in 8.7. Each is its own file with `numRuns >= 100`.
- The fresh-save fix (tasks 6.1 to 6.4) lands before any UI work, so the required integration test guards it early. Sub-task 10.4 adds the one folder assertion that needs the Notes_Folder_Window.
- Existing test edits are limited to sub-tasks 2.2 to 2.5, 3.2 to 3.6, and 9.2 to 9.4, and only with the edit kinds of Requirement 13.
- Some test files are extended in a later task (`tests/pythonNotes.folder.test.js`, `tests/pythonNotes.window.test.js`, `tests/pythonNotes.quests.test.js`, `tests/pythonNotes.tutorialFlow.test.js`) once the Desktop wiring they need exists.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "1.3", "1.4", "1.5", "1.6", "2.1"] },
    { "id": 2, "tasks": ["2.2", "2.3", "2.4", "2.5", "2.6", "3.1"] },
    { "id": 3, "tasks": ["3.2", "3.3", "3.4", "3.5", "3.6", "3.7", "3.8", "3.9"] },
    { "id": 4, "tasks": ["4"] },
    { "id": 5, "tasks": ["5"] },
    { "id": 6, "tasks": ["6.1", "6.2"] },
    { "id": 7, "tasks": ["6.3", "6.4"] },
    { "id": 8, "tasks": ["7"] },
    { "id": 9, "tasks": ["8.1", "8.4"] },
    { "id": 10, "tasks": ["8.2", "8.3", "8.5", "8.6", "8.7"] },
    { "id": 11, "tasks": ["9.1"] },
    { "id": 12, "tasks": ["9.2", "9.3", "9.4", "9.5", "10.1"] },
    { "id": 13, "tasks": ["10.2", "10.3", "10.4", "10.5", "11.1"] },
    { "id": 14, "tasks": ["11.2", "11.3", "11.4"] },
    { "id": 15, "tasks": ["12"] },
    { "id": 16, "tasks": ["13.1"] },
    { "id": 17, "tasks": ["13.2", "13.3"] },
    { "id": 18, "tasks": ["14.1", "14.2"] },
    { "id": 19, "tasks": ["15"] }
  ]
}
```
