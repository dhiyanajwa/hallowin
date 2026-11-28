# Implementation Plan: HalloWin Phase 2 Desktop and Chapter 1
## Overview
JavaScript (ES modules), same stack as Phase 1. Work starts with the pure, Node-testable modules (progress v2, output checker, puzzle definitions, files, window model, icon grid, clock) and their tests. Then come the shared puzzle component, the window manager, the shell modules (desktop, taskbar, start menu), the apps, Chapter 1, the scare, wiring, and docs.
Rules for every task:
- Do not rewrite Phase 1 modules. Make only the additive changes listed in design.md "Changes to existing modules".
- Run `npm test` at the end of each top-level task. The full Phase 1 suite must stay green.
- Each property test goes in its own file under `tests/` with `numRuns >= 100`.
- Each new CSS partial is imported by `styles/main.css`.
## Tasks
- [x] 1. Progress v2 and migration
  - [x] 1.1 Extend `src/game/progress.js`
    - `PROGRESS_VERSION = 2`. Add `chapter1Complete` (false) and `chapter1HintLevel` (0) to `defaultProgress`, validation, and `serializeProgress` (fixed key order from design.md).
    - Add pure `migrateProgress(data)`: valid v1 becomes v2 with the new defaults, valid v2 passes, everything else gives defaults. Never throws.
    - `deserializeProgress` uses `migrateProgress`. `loadProgress` uses the migrated result and no longer re-validates the raw JSON separately. Keep the reduced-motion Calm default for missing or corrupt saves.
    - `resetProgressObject` keeps only `calmMode`.
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 12.7_
  - [x] 1.2 Update existing progress tests for v2
    - `progress.corrupt`, `progress.reset`, `progress.roundtrip`, `progress.calmDefault` tests: change only hard-coded version and field lists. Same checks as before.
    - _Requirements: 12.8, 14.6_
  - [x] 1.3 Write migration unit tests
    - `tests/progress.migrate.test.js`: a real Phase 1 save (with `tutorialComplete: true`) migrates and keeps values, `null`, arrays, numbers, newer version 3, version 1 with a bad field.
    - _Requirements: 12.3, 12.4_
  - [x] 1.4 Property tests for migration
    - `tests/progress.migrate.property.test.js`: **Property 24**.
    - `tests/progress.v1.property.test.js`: **Property 25**.
    - `tests/progress.reset.v2.property.test.js`: **Property 26**.
    - _Requirements: 12.3, 12.4, 12.7_
- [x] 2. Output checker and puzzle definitions
  - [x] 2.1 Create `src/game/puzzle.js`
    - `checkOutput(stdout, expectedOutput)` and `validatePuzzleDefinition(def)`. Pure, no imports of browser globals.
    - Change `src/game/answerChecker.js` so `checkAnswer(stdout)` returns `checkOutput(stdout, 'open')`.
    - _Requirements: 8.2, 8.3, 8.8, 8.9_
  - [x] 2.2 Create `src/chapters/chapter1.js`
    - Export `CHAPTER1_PUZZLE` and `DIARY_LINES` with the exact text from design.md and the requirements. No DOM.
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 11.5_
  - [x] 2.3 Write unit tests
    - `tests/puzzle.test.js`: checker examples (`""`, trailing newline, two newlines, leading space, non-string), validation of good and bad definitions (2 hints, 4 hints, missing fields, `null`).
    - `tests/chapter1.test.js`: definition valid, starter code text, 3 hints in order, lesson has 2 to 3 lines, diary has 6 to 8 lines and mentions `n_corvin`, `messages.db`, and "inside the computer", and contains no gore words from a small deny list.
    - Existing `tests/answerChecker.test.js` and `.property.test.js` pass unchanged.
    - _Requirements: 8.8, 8.9, 10.x, 11.5, 15.3_
  - [x] 2.4 Property tests
    - `tests/puzzle.output.property.test.js`: **Property 27**.
    - `tests/puzzle.programs.property.test.js`: **Property 28** (template programs with known stdout, plus single-character mutations rejected).
    - `tests/puzzle.validate.property.test.js`: **Property 32**.
    - _Requirements: 8.3, 8.8, 10.5_
- [x] 3. File catalog and open routing
  - [x] 3.1 Create `src/game/files.js`
    - `FILES`, `getFileStatus`, `routeOpen`, `listFiles`. Pure, never throw.
    - _Requirements: 7.3, 7.6, 7.7, 7.8, 7.10, 11.6_
  - [x] 3.2 Write tests
    - `tests/files.test.js`: statuses before and after `chapter1Complete`, `note.txt` always unlocked, later-phase files unavailable, unknown id, `null` progress.
    - `tests/files.route.property.test.js`: **Property 31**.
    - _Requirements: 7.3, 7.10, 15.3_
- [x] 4. Window model
  - [x] 4.1 Create `src/os/windowModel.js`
    - All functions from design.md, immutable updates, invariants from design.md. Constants `TASKBAR_HEIGHT`, `MIN_W`, `MIN_H`, `STEP`, `CASCADE`.
    - _Requirements: 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 5.10, 5.11_
  - [x] 4.2 Write example tests
    - `tests/windowModel.test.js`: cascade positions wrap inside the work area, opening an existing id focuses it, minimize refocuses the next window, close of the last window gives `focusedId: null`, tiny screen shrinks windows, resize from the `n` and `w` edges anchors the opposite edge.
    - _Requirements: 5.x_
  - [x] 4.3 Property tests
    - Define the operation-sequence generator inside each of the four property test files below. Do not create a shared helper file.
    - `tests/windowModel.zorder.property.test.js`: **Property 20**.
    - `tests/windowModel.bounds.property.test.js`: **Property 21**.
    - `tests/windowModel.focus.property.test.js`: **Property 22**.
    - `tests/windowModel.maximize.property.test.js`: **Property 23**.
    - _Requirements: 5.2, 5.3, 5.5, 5.6, 5.7, 5.8, 5.10, 5.11_
- [x] 5. Icon grid and clock
  - [x] 5.1 Create `src/os/iconGrid.js` and `src/os/clockText.js`
    - `moveIndex`, `gridRows`, `formatClock`. Pure.
    - _Requirements: 2.5, 3.4, 7.4_
  - [x] 5.2 Write tests
    - `tests/clockText.test.js`: always "Oct 31", 12-hour and 24-hour, invalid date.
    - `tests/iconGrid.property.test.js`: **Property 29**. Include example checks for column-major order (3 icons, rows 6: Down moves 0 to 1 to 2).
    - _Requirements: 2.5, 3.4_
- [x] 6. Checkpoint: pure core
  - Run `npm test`. All Phase 1 tests and the new pure tests must pass. Ask the user if anything is unclear.
- [x] 7. Move Phase 1 helpers and extend shared modules
  - [x] 7.1 Split `placeholderDesktop.js`
    - Move `playSuccessChime` and chime constants to `src/game/chime.js`.
    - Move `runSuccessTransition` to `src/os/successTransition.js`, with an injected `mountDesktop(root)` that replaces `mountPlaceholderDesktop`.
    - Delete `src/os/placeholderDesktop.js` and its `.placeholder-desktop` CSS. Update imports in `src/main.js` and `tests/screens.test.js` (paths only).
    - _Requirements: 1.1, 1.6, 11.2, 14.6_
  - [x] 7.2 Additive changes to `unlockDialog.js`
    - Optional `onEscape`, `onClose`, `fallbackFocus`. On `close()`, if the previously focused element is not connected, call `fallbackFocus()`. Defaults keep Phase 1 behavior exactly.
    - Existing `focusTrap.property.test.js` stays unchanged and green.
    - _Requirements: 6.8, 9.3_
  - [x] 7.3 Additive options for `connectRunner` and `connectHints` in `tutorial.js`
    - `connectRunner(..., { check, wrongText })` defaulting to `checkAnswer` and `FEEDBACK.wrong`. `connectHints(..., { hints, hintKey })` defaulting to `HINT_TEXTS` and `'hintLevel'`.
    - Phase 1 tutorial tests pass unchanged.
    - _Requirements: 8.5, 8.6, 8.7_
- [x] 8. Puzzle_Dialog component
  - [x] 8.1 Create `src/game/puzzleDialog.js`
    - `openPuzzleDialog` as designed: intro text, optional Lesson, prompt, code box, Run Code, Hint, optional Cancel, status, feedback, hints.
    - Uses `openUnlockDialog`, `handleCodeBoxKeydown`, `connectRunner`, and `connectHints`. Add `dispose` that ignores late results and restores `runner.onStatusChange`.
    - Escape and Cancel only when `onCancel` is given.
    - _Requirements: 8.1, 8.4, 8.5, 8.6, 8.7, 8.11, 8.12, 9.1, 9.2, 9.3, 9.4_
  - [x] 8.2 Add `styles/puzzle.css`
    - Dialog scrolls inside the viewport at 1280x720, Lesson block styling, padlock icon and the break animation, `.calm-mode` and `prefers-reduced-motion` overrides.
    - _Requirements: 9.5, 11.3, 14.2, 14.5_
  - [x] 8.3 Write fake-DOM tests
    - Same approach as `tests/tutorial.*.test.js`: Cancel hidden without `onCancel`, Lesson shown before the prompt, wrong text override used, late result after `dispose` does not call `onSolved`, starter code restored on reopen, hint level persisted under `chapter1HintLevel`.
    - _Requirements: 8.4, 8.7, 8.11, 8.12, 9.4_
  - [x] 8.4 Try to render the tutorial through the Puzzle_Dialog
    - Add a tutorial Puzzle_Definition (`id: 'tutorial'`, hints from `HINT_TEXTS`, expected `open`, no Cancel, `hintKey: 'hintLevel'`). Make `showTutorialProblem` a wrapper that keeps its return shape and `tutorial__*` class names.
    - Run the whole suite. IF any Phase 1 test or the lock screen flow changes, revert this sub-task and add a note here explaining why (R8.10).
    - **Reverted / not applied (R8.10).** `showTutorialProblem` stays as the Phase 1 implementation. A wrapper over `openPuzzleDialog` would change Phase 1 behavior:
      1. `openPuzzleDialog` requires a `runner` and wires `connectRunner` and `connectHints` internally. `showTutorialProblem` takes `onRun`/`onHint` callbacks and no runner, and `main.js` wires `connectRunner`/`connectHints` on the returned `ui` itself. A wrapper would need a stub runner, and `connectRunner` would then disable Run (non-`ready` status), write status text and announcements, and wire hints a second time once `main.js` connects its own. `tests/screens.test.js` calls `showTutorialProblem({ parent, doc, onRun })` and expects `onRun(code)` on Run click and Ctrl+Enter.
      2. `openPuzzleDialog` always adds the `puzzle__intro` paragraph, the `puzzle`/`puzzle__*` classes, and a different child order. That changes the lock screen's tutorial DOM.
      3. `puzzleDialog.js` imports from `tutorial.js`, so a wrapper in `tutorial.js` would also create a circular import.
      Suite baseline before and after: 141 pass, 0 fail. No source files were changed.
    - _Requirements: 8.10, 14.6_
- [x] 9. Window manager
  - [x] 9.1 Create `src/os/windowManager.js`
    - `createWindowManager` as designed: title bar, three buttons, 8 resize handles, pointer capture drag and resize, double click maximize, keyboard move mode with announcements, `setInert`, focus handling on open, close, and minimize, announcements, `destroy`.
    - Taskbar buttons are added and removed through callbacks passed in by the Desktop.
    - _Requirements: 5.1, 5.4, 5.5, 5.7, 5.8, 5.9, 5.10, 5.12, 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.9_
  - [x] 9.2 Add `styles/windows.css`
    - Window chrome, rounded corners, focus ring with `--focus`, active and inactive title bars with contrast of 4.5:1 or more, no transitions under reduced motion or Calm Mode.
    - _Requirements: 14.2, 14.4, 14.5_
  - [x] 9.3 Write fake-DOM tests
    - Title bar focusable, Enter enters move mode and arrow keys change the rect through the model, Escape in normal mode does not close, `setInert(true)` marks the container `inert` and `aria-hidden`, closing moves focus to the next window or the icon grid.
    - _Requirements: 6.x_
- [x] 10. Desktop shell, taskbar, and start menu
  - [x] 10.1 Create `src/os/taskbar.js` and `styles/taskbar.css`
    - Centered Start_Button and app icons, Task_Buttons with `aria-pressed`, System_Tray with Clock (15 s interval, cleared on destroy, not a live region) and Calm_Indicator subscribed through `onCalmModeChange`.
    - _Requirements: 3.1 to 3.7_
  - [x] 10.2 Create `src/os/startMenu.js` and `styles/startMenu.css`
    - Opens above the Taskbar, 12px radius, Pinned_Apps grid, Recommended list with padlocks, Shared_Controls in the footer through `mountControls`. Escape and outside `pointerdown` close it, focus returns to the Start_Button. Uses `createFocusTrap` while open.
    - _Requirements: 4.1 to 4.9_
  - [x] 10.3 Create `src/os/desktop.js`, `styles/desktop.css`, and `assets/images/wallpaper.svg`
    - Original wallpaper artwork (dark blue gradient, soft shapes; no Microsoft imagery) with CSS gradient fallback. Roving-tabindex icon grid with select, open, arrows, Enter. `mountDesktop` returns `{ element, destroy, wm, openApp, openFile, refreshFileStates }`. A `#dialog-layer` sibling sits outside the inert subtree.
    - Replace the old `.placeholder-desktop` rules in `desktop.css`.
    - _Requirements: 1.1 to 1.5, 2.1 to 2.9, 14.3_
  - [x] 10.4 Write fake-DOM tests
    - Icon single click selects, double click opens, Enter opens, arrow keys follow the model, opening an app twice focuses the existing window, Start_Menu Escape and outside click, Task_Button click cycle (focus, minimize, restore), clock shows "Oct 31", Calm_Indicator text flips on `applyCalmMode`.
    - _Requirements: 2.x, 3.x, 4.x_
- [x] 11. Apps and file opening
  - [x] 11.1 Add `renderNotes` to `src/apps/notes.js`
    - Read-only content from lines. Phase 1 `showStickyNote` and its tests stay as they are.
    - _Requirements: 2.7, 7.5, 7.7, 11.4_
  - [x] 11.2 Create `src/apps/explorer.js` and `styles/explorer.css`
    - File list with padlock or file icon, name, status text, roving tabindex, `update(files)`. Recycle Bin view with the empty message.
    - _Requirements: 2.8, 7.1, 7.2, 7.4, 7.9_
  - [x] 11.3 Wire file opening in `desktop.js`
    - `openFile` uses `routeOpen`. Notes route opens or focuses a Notes window. Puzzle route closes the Start_Menu, calls `wm.setInert(true)`, and opens the Puzzle_Dialog in `#dialog-layer`. The unavailable route opens an Unlock_Dialog with "Not available yet" and one Close button focused. Closing any dialog calls `wm.setInert(false)`.
    - Keep an in-memory progress object, updated before `saveProgress`.
    - _Requirements: 6.7, 6.8, 7.5 to 7.10, 11.6, 11.8_
  - [x] 11.4 Write tests
    - `tests/explorer.test.js` (fake DOM): four items, padlock on three of them, status text, Enter opens, `update` after unlock removes the padlock.
    - `tests/desktop.openFile.test.js`: `note.txt` opens Notes, `messages.db` shows "Not available yet" and does not call the runner, unknown id shows the same dialog, a second open focuses the existing window.
    - _Requirements: 7.x_
- [x] 12. Chapter 1 success flow
  - [x] 12.1 Implement success handling in `desktop.js`
    - On solve: update in-memory progress and save `chapter1Complete`, play the Lock_Break_Animation (static in Calm Mode or reduced motion), start `playSuccessChime` (failure ignored), announce `successText`, close the dialog within 1.2 s, open the Notes window with `DIARY_LINES`, call `refreshFileStates` for the explorer and the Start_Menu.
    - _Requirements: 11.1 to 11.9_
  - [x] 12.2 Write tests
    - `tests/chapter1.flow.test.js` (fake runner and fake DOM): wrong output keeps the dialog open, error and timeout show Phase 1 text, `print(message)` output unlocks, trailing newline accepted, progress saved, a failing `saveProgress` still unlocks for the session, the second open of the file goes to Notes with no dialog, Calm Mode path skips the animation class.
    - _Requirements: 10.x, 11.x_
- [x] 13. Atmosphere
  - [x] 13.1 Create `src/os/atmosphere.js`
    - `installAtmosphere` registers `wallpaperToast`, `requestWallpaperScare` with the single retry, Toast (text only, close button, 8 s timeout), overlay dimming (at most 0.35 opacity), cancel on Calm Mode, `destroy`.
    - Add the dim overlay and toast CSS to `styles/desktop.css`, with no transition under reduced motion.
    - _Requirements: 13.1 to 13.9_
  - [x] 13.2 Write tests
    - `tests/atmosphere.test.js` (fake timers and DOM): exact toast text, blocked-then-retry-once, dropped if still blocked, Calm Mode turned on mid-scare clears the overlay and the toast, announce called only when shown, no replay after `destroy`.
    - `tests/atmosphere.gate.property.test.js`: **Property 30**.
    - _Requirements: 13.x_
- [x] 14. Wire up `src/main.js`
  - [x] 14.1 Use the real Desktop
    - `showDesktop` mounts `mountDesktop`. `runSuccessTransition` receives `mountDesktop`. Add the document-level `keydown` listener that calls `gate.noteKeystroke()`. Install the atmosphere module and pass `requestWallpaperScare` to the success flow.
    - `resetToBoot` calls the desktop `destroy()` (windows, timers, listeners, scare).
    - _Requirements: 1.1, 1.2, 4.9, 13.3, 14.6_
  - [x] 14.2 Update `styles/main.css` imports
    - Add `taskbar.css`, `startMenu.css`, `windows.css`, `explorer.css`, `puzzle.css`. Check there are no leftover rules for the deleted placeholder.
    - _Requirements: 1.6_
- [x] 15. Checkpoint: full suite
  - Run `npm test`. All tests must pass. Serve the site and run the happy path once in a browser (tutorial, desktop, explorer, Chapter 1, diary). Ask the user if anything is unclear.
- [x] 16. Documentation
  - [x] 16.1 Update `README.md`
    - Phase 2 feature list, new file map, run and test instructions unchanged, credits: wallpaper artwork (self-made SVG), logo reuse, chime (synthesized, now in `chime.js`).
    - _Requirements: 16.1_
  - [x] 16.2 Create `docs/manual-qa.md`
    - The file does not exist yet. Checklists for every item in R16.2: icons (click, double click, arrows, Enter), Start_Menu (open, Escape, outside click, Recommended padlocks), window drag, resize, minimize, maximize, close, and keyboard move mode, keyboard-only pass from the lock screen to the diary, dialog focus trap while windows are open, `messages.db` and `contacts.zip` "Not available yet", Chapter 1 happy path (`print(message)`, `print("I think someone is following me")`), each failure path (unfilled `print(___)`, wrong text, `print(mesage)` NameError, `while True: pass`, huge output), Cancel during a run, refresh persistence, Phase 1 save migration (load a v1 save in localStorage), Reset keeps Calm Mode, Calm Mode (no scare, static unlock), reduced motion, Wallpaper_Scare (fires once, blocked while typing, retried once, never in Calm Mode), screen sizes 1280x720 and 1920x1080, screen reader smoke test.
    - Include the Phase 1 regression section: boot, lock screen, sticky note, tutorial.
    - _Requirements: 16.2, 14.x_
- [x] 17. Fix issues found while writing manual QA
  - [x] 17.1 Request the Wallpaper_Scare after the diary opens
    - In `handleSolved` in `src/os/desktop.js`, move the `opts.requestWallpaperScare()` call and its try/catch into the delayed callback, after `openNotesWindow({ fileId: 'mira_diary.txt' })` and `refreshFileStates()`. Skip it when `destroyed` is true. This matches design.md "Success flow" step 4.
    - Add tests to `tests/chapter1.flow.test.js`: no scare request before the close delay ends, and exactly one request after the diary window is open. No request if the desktop is destroyed during the delay.
    - In `docs/manual-qa.md`, the Wallpaper_Scare check expects the Toast only after the diary window is open.
    - _Requirements: 13.1, 13.8_
  - [x] 17.2 Show the puzzle's success text instead of the tutorial's
    - Add an optional `successText` to `connectRunner` in `src/chapters/tutorial.js`, defaulting to `buildFeedback({ type: 'success' })`. Additive only: the Phase 1 tutorial still shows "Password accepted. Welcome back, Mira.".
    - In `src/game/puzzleDialog.js`, pass `successText: definition.successText`.
    - "Access granted. mira_diary.txt is open." must be announced exactly once per solve. If `connectRunner` now announces it, remove the duplicate `announce(definition.successText)` in `desktop.js` `handleSolved`, and keep the existing chapter1 flow tests green.
    - Add tests: a Chapter 1 solve shows "Access granted. mira_diary.txt is open." in the feedback area, never shows "Password accepted. Welcome back, Mira.", and announces the success text once. Phase 1 tutorial tests pass unchanged.
    - In `docs/manual-qa.md`, the Chapter 1 happy path checks that "Password accepted. Welcome back, Mira." does not appear.
    - _Requirements: 11.9, 14.6_
- [x] 18. Final checkpoint
  - Run `npm test`. Walk through `docs/manual-qa.md` at 1280x720 and 1920x1080. Report anything not checked.
## Notes
- All tasks, including property tests, are required. No task is marked optional.
- Property 28 checks the Output_Checker against known template outputs. It cannot run Python in Node. End-to-end Python behavior is covered by manual QA.
- There is no `tests/helpers/` folder. The window operation generator is defined inside each window model property test file.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "2.1", "2.2", "3.1", "4.1", "5.1"] },
    { "id": 1, "tasks": ["1.2", "1.3", "1.4", "2.3", "2.4", "3.2", "4.2", "4.3", "5.2"] },
    { "id": 2, "tasks": ["6"] },
    { "id": 3, "tasks": ["7.1", "7.2", "7.3"] },
    { "id": 4, "tasks": ["8.1", "8.2", "9.1", "9.2"] },
    { "id": 5, "tasks": ["8.3", "8.4", "9.3", "10.1", "10.2"] },
    { "id": 6, "tasks": ["10.3", "11.1", "11.2"] },
    { "id": 7, "tasks": ["10.4", "11.3"] },
    { "id": 8, "tasks": ["11.4", "12.1", "13.1"] },
    { "id": 9, "tasks": ["12.2", "13.2", "14.1"] },
    { "id": 10, "tasks": ["14.2"] },
    { "id": 11, "tasks": ["15"] },
    { "id": 12, "tasks": ["16.1", "16.2"] },
    { "id": 13, "tasks": ["17.1"] },
    { "id": 14, "tasks": ["17.2"] },
    { "id": 15, "tasks": ["18"] }
  ]
}
```
