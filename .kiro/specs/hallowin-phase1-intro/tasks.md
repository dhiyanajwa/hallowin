# Implementation Plan: HalloWin Phase 1 Intro

## Overview

The implementation language is JavaScript (ES modules), as chosen in the design. Work starts with the pure, Node-testable modules (Answer_Checker, Progress_Store, scare gate) and their tests. It then builds the Python worker and runner, the shared Unlock_Dialog and tutorial logic, the UI screens, Calm Mode, reset, accessibility, and finally wires everything together in `src/main.js`.

Each property test goes in its own file under `tests/`, so tasks in the same wave never write to the same file. Each screen's CSS goes in its own partial under `styles/`, imported by `styles/main.css`.

## Tasks

- [x] 1. Set up project structure and test tooling
  - [x] 1.1 Create package.json, folder skeleton, index.html, and base stylesheet
    - `package.json` with `"type": "module"`, `"scripts": { "test": "node --test" }`, and `fast-check` as the only devDependency. No runtime dependencies.
    - Create the folders from project-rules.md: `src/os`, `src/apps`, `src/game`, `src/chapters`, `src/workers`, `styles`, `assets/images`, `assets/sounds`, `assets/fonts`, `tests`.
    - `index.html` at the repository root with a root container, a shared live-region element, and a module script for `src/main.js`.
    - `styles/main.css` with base variables (16px+ body text, high-contrast palette) and `@import` lines for the per-screen partials (`boot.css`, `lockscreen.css`, `notes.css`, `unlockDialog.css`, `desktop.css`, `controls.css`, `a11y.css`).
    - Create empty placeholder partials so the imports resolve.
    - _Requirements: 13.1, 13.2, 13.3, 13.7, 14.8_

  - [x] 1.2 Write unit test for package.json test script
    - In `tests/package.test.js`, read `package.json` and assert `scripts.test === "node --test"`.
    - _Requirements: 14.8_

- [x] 2. Implement the Answer_Checker
  - [x] 2.1 Create `src/game/answerChecker.js`
    - Export pure `checkAnswer(stdout)` returning `{ correct: boolean }`.
    - Strip exactly one trailing `\n`, then compare to `"open"`.
    - No imports, no DOM, Pyodide, or storage access.
    - _Requirements: 6.1, 6.2, 6.3, 6.7, 6.8_

  - [x] 2.2 Write unit tests for the Answer_Checker
    - In `tests/answerChecker.test.js`.
    - Accept "open" and "open\n", and the outputs of the five listed programs.
    - Reject "Open", "OPEN", " open", "open ", "opened", "", and "open\nopen".
    - Confirm source text passed separately does not change the result.
    - _Requirements: 6.4, 6.5, 6.6, 14.1, 14.2, 14.3, 14.4, 14.5, 14.7_

  - [x] 2.3 Write property test for answer classification
    - In `tests/answerChecker.property.test.js`, with `numRuns` set to 100 or more.
    - **Property 1: Answer classification is total and exact**
    - **Validates: Requirements 6.2, 6.3, 6.5, 14.6**

- [x] 3. Implement the Progress_Store
  - [x] 3.1 Create `src/game/progress.js`
    - Export `PROGRESS_VERSION`, default progress, pure `serializeProgress` and `deserializeProgress`, and a pure `computeDefaultCalmMode(prefersReducedMotion)`.
    - Export browser wrappers `loadProgress`, `saveProgress`, and `resetProgress`.
    - `deserializeProgress` returns defaults for invalid JSON or missing fields and never throws.
    - Wrap localStorage access in try/catch. Save failures are ignored.
    - `resetProgress` keeps `calmMode` and resets every other field.
    - Keep top-level code free of `window` and `document` so the module imports under Node.
    - _Requirements: 8.7, 10.4, 10.6, 11.1, 11.2, 11.8, 11.9, 11.10, 11.11, 11.12, 11.13_

  - [x] 3.2 Write property test for round-trip and idempotent save
    - In `tests/progress.roundtrip.property.test.js`.
    - **Property 4: Progress round-trip and idempotent save**
    - **Validates: Requirements 11.12, 11.13, 8.7**

  - [x] 3.3 Write property test for reset
    - In `tests/progress.reset.property.test.js`.
    - **Property 5: Reset preserves Calm Mode only**
    - **Validates: Requirements 11.8, 11.9**

  - [x] 3.4 Write property test for corrupt or missing data
    - In `tests/progress.corrupt.property.test.js`.
    - **Property 10: Corrupt or missing saved data falls back to defaults**
    - **Validates: Requirements 11.10**

  - [x] 3.5 Write property test for the Calm Mode default
    - In `tests/progress.calmDefault.property.test.js`.
    - **Property 11: Calm Mode default follows reduced-motion preference**
    - **Validates: Requirements 10.6**

- [x] 4. Implement the scare gate
  - [x] 4.1 Create `src/game/scares.js`
    - Export `TYPING_WINDOW_MS = 3000` and `createScareGate({ now, isCalmMode })` with `noteKeystroke`, `isTyping`, and `canFire`.
    - Export the scare registry with `registerScare` and `fireScare`. `fireScare` does nothing unless `canFire()` is true.
    - No top-level browser references.
    - _Requirements: 10.2, 10.3, 10.8_

  - [x] 4.2 Write property test for Calm Mode suppression
    - In `tests/scares.calm.property.test.js`.
    - **Property 8: Calm Mode suppresses every registered scare**
    - **Validates: Requirements 10.2, 10.3**

  - [x] 4.3 Write property test and boundary examples for typing suppression
    - In `tests/scares.typing.property.test.js`, using an injected fake clock.
    - Include the boundary examples: keystroke at t=0, suppressed at 2999 ms, allowed at 3000 ms.
    - **Property 9: Recent keystrokes suppress every registered scare**
    - **Validates: Requirements 10.8**

- [x] 5. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 6. Implement the Python worker and runner
  - [x] 6.1 Create the worker and its output-capture helper
    - `src/game/outputCapture.js`: a pure helper that counts characters during capture and reports overflow past `OUTPUT_CAP` (10,000). Export `OUTPUT_CAP`.
    - `src/workers/pythonWorker.js`: handle `init` (load Pyodide, post `ready` or `init-error`) and `run`.
    - On `run`, echo `runId` on every message, post `execution-start`, create a fresh globals dict per run and destroy it in `finally`, and capture stdout through the helper.
    - On overflow, post `output-overflow` and abort execution. Otherwise post `result`, or `error` with `errorType`, `message`, and `lineNumber` for `SyntaxError`.
    - No `fetch`, XHR, or DOM use on behalf of player code.
    - _Requirements: 5.3, 5.7, 5.15, 5.16, 5.19, 7.3_

  - [x] 6.2 Create `src/game/pythonRunner.js`
    - `PythonRunner` with `start()`, `run(code)`, `restart()`, and an `onStatusChange` callback (`loading`, `ready`, `running`, `load-error`).
    - Start the 5-second timer only on `execution-start`, so load time is excluded.
    - On timeout or output overflow (from the worker or the runner's own guard on `result`), terminate the worker, call `restart()`, and reject with `{ type: 'timeout' }` or `{ type: 'output-overflow' }`.
    - Drop any run message whose `runId` is not current. Accept `ready` and `init-error` only from the current worker.
    - Export a helper that derives the Run_Button disabled state from the status.
    - _Requirements: 5.1, 5.4, 5.6, 5.7, 5.8, 5.9, 5.10, 5.12, 5.13, 5.14, 5.16, 5.17, 5.18_

  - [x] 6.3 Write property tests for pass-through and the execution budget
    - In `tests/pythonRunner.passthrough.property.test.js` and `tests/pythonRunner.budget.property.test.js`, using a fake Worker class.
    - **Property 2: Worker result pass-through**
    - **Property 3: Execution budget excludes load time**
    - **Validates: Requirements 5.7, 5.8, 5.9**

  - [x] 6.4 Write property test for stale run IDs
    - In `tests/pythonRunner.runId.property.test.js`.
    - **Property 17: Messages with a non-current run ID are ignored**
    - **Validates: Requirements 5.10, 5.16**

  - [x] 6.5 Write property test for the output cap
    - In `tests/pythonRunner.cap.property.test.js`. Cover the worker-side counter and the runner's main-side guard.
    - **Property 18: Output over the cap stops the run**
    - **Validates: Requirements 5.16, 5.17**

  - [x] 6.6 Write property test for restart and Run disabling
    - In `tests/pythonRunner.restart.property.test.js`.
    - **Property 19: Restart always re-enters loading and disables Run**
    - **Validates: Requirements 5.12, 5.14**

  - [x] 6.7 Write unit tests for the output capture boundary
    - In `tests/outputCapture.test.js`: exactly 10,000 characters succeeds and 10,001 overflows.
    - _Requirements: 5.16_

- [x] 7. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 8. Implement the shared Unlock_Dialog
  - [x] 8.1 Create focus-trap, live-region, and `src/game/unlockDialog.js`
    - A reusable focus-trap utility (`src/game/focusTrap.js`) used by both the Sticky_Note and the Unlock_Dialog.
    - A single shared `aria-live` region helper (`src/game/liveRegion.js`) with `announce(text)` that sets the text verbatim.
    - `unlockDialog.js`: an "Access Denied" dialog shell with a title, a body slot, and initial focus placement. Styles in `styles/unlockDialog.css`.
    - _Requirements: 3.5, 3.6, 4.6, 4.7, 5.5, 5.6, 7.5, 8.6_

  - [x] 8.2 Write property tests for focus trap and live region
    - In `tests/focusTrap.property.test.js` and `tests/liveRegion.property.test.js`, using a minimal fake DOM.
    - **Property 7: Focus stays trapped while a modal dialog is open**
    - **Property 16: Every Feedback_Message is announced verbatim**
    - **Validates: Requirements 3.6, 7.5**

- [x] 9. Implement tutorial chapter logic
  - [x] 9.1 Create pure logic in `src/chapters/tutorial.js`
    - Hint state reducer (levels 0 to 3, capped, accumulating) and the fixed hint text table (level 3 is `print("open")`).
    - A pure `buildFeedback(outcome)` that returns the exact Feedback_Message text. It handles wrong answer, Python error with type, message, and `SyntaxError` line number, timeout, overflow, load failure, and success.
    - Export the prompt text and the pre-filled code `print("___")`.
    - _Requirements: 4.1, 4.2, 5.11, 5.13, 5.17, 7.1, 7.2, 7.3, 8.1, 8.2, 8.3, 8.4, 8.5, 9.2_

  - [x] 9.2 Write property test for hint progression
    - In `tests/tutorial.hints.property.test.js`.
    - **Property 6: Hint progression is monotonic and capped**
    - **Validates: Requirements 8.1, 8.2, 8.3, 8.4, 8.5**

  - [x] 9.3 Write property test for error feedback
    - In `tests/tutorial.feedback.property.test.js`.
    - **Property 15: Error feedback includes type, message, and line number**
    - **Validates: Requirements 7.2, 7.3**

- [x] 10. Implement the UI screens
  - [x] 10.1 Create the Boot_Screen in `src/os/boot.js`
    - Black for 1 second, then the original HalloWin logo (SVG in `assets/images/`, with alt text) and a loading indicator for 3 seconds, then proceed to the lock screen.
    - Escape or Enter skips immediately. In Calm Mode, no flicker or glitch effects (go through the scare gate).
    - Styles in `styles/boot.css`.
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 12.7_

  - [x] 10.2 Create the Lock_Screen in `src/os/lockscreen.js`
    - Mira's avatar (original SVG with alt text), the name "Mira Hale", a clock updated once per minute in the browser locale format, and a password box with a blinking cursor (no faster than 1 blink per second in Calm Mode).
    - Provide a Password_Area host that the tutorial UI can replace the password box in.
    - Call `saveProgress` with `bootSeen` when first displayed.
    - Styles in `styles/lockscreen.css`.
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 11.2, 12.7_

  - [x] 10.3 Create the Sticky_Note in `src/apps/notes.js`
    - A "note.txt" window over the Lock_Screen with the exact message and line breaks in a handwriting-style font, and an "OK, I'll help" button.
    - Focus moves to the button on open and is trapped in the window.
    - On dismiss, save `stickyDismissed` and call back so the Tutorial_Problem displays.
    - Styles in `styles/notes.css`.
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 11.1_

  - [x] 10.4 Build the Code_Box and key handling in `src/chapters/tutorial.js`
    - Render through the shared Unlock_Dialog: prompt, multi-line Code_Box (monospace, 16px or larger, pre-filled with `print("___")`), "Run Code" and "Hint" buttons, and empty Feedback_Message and status areas.
    - Move focus to the Code_Box when shown. Tab in the Code_Box moves focus and inserts no tab character. Ctrl+Enter triggers the same handler as the Run button.
    - Call `noteKeystroke` on every Code_Box keydown.
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 5.2, 10.8, 12.4_

  - [x] 10.5 Wire Run to PythonRunner with loading, running, and error states in `src/chapters/tutorial.js`
    - Call `PythonRunner.run` with the exact Code_Box text. Disable Run while status is `loading` or `running`.
    - Show "Loading Python..." and announce it and the ready state through the live region.
    - On `load-error`, show the failure message and a retry button that calls `restart()`.
    - Handle `timeout`, `output-overflow`, and Python `error` rejections by rendering the matching message from `buildFeedback` (full text handling in 10.6).
    - _Requirements: 5.1, 5.4, 5.5, 5.6, 5.11, 5.12, 5.13, 5.14, 5.17_

  - [x] 10.6 Add feedback messages, hints, and hint persistence in `src/chapters/tutorial.js`
    - Run `checkAnswer` on stdout, then show the matching Feedback_Message (wrong answer, Python error with type, message, and `SyntaxError` line number) and announce it through the live region. Show no scares with feedback.
    - Keep feedback visible while the player edits until the next run.
    - Hint button advances the hint reducer, keeps earlier hints visible, announces each new hint, persists `hintLevel` with `saveProgress`, and restores it on load.
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7_

  - [x] 10.7 Implement the success transition and Placeholder_Desktop
    - `src/os/placeholderDesktop.js`: an empty desktop with no icons, taskbar, or start menu. Styles in `styles/desktop.css`.
    - On a correct result, play a soft Success_Chime synthesized with the Web Audio API (original, no audio file), show "Password accepted. Welcome back, Mira.", and fade from the Lock_Screen to the Placeholder_Desktop over 2 seconds.
    - If audio is blocked, continue the fade without the chime. In Calm Mode, play at normal volume and fade without flicker.
    - Save `tutorialComplete` when the desktop displays.
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.8_

  - [x] 10.8 Write property tests for Code_Box behavior
    - In `tests/codeBox.tab.property.test.js` and `tests/codeBox.multiline.property.test.js`, using fakes.
    - **Property 12: Tab in the Code_Box never inserts a tab character**
    - **Property 13: Code_Box preserves arbitrary multi-line input**
    - **Validates: Requirements 12.4, 4.4**

  - [x] 10.9 Write property test for run forwarding
    - In `tests/tutorial.run.property.test.js`, using a fake `PythonRunner`.
    - **Property 14: Run request forwards code unmodified**
    - **Validates: Requirements 5.1**

  - [x] 10.10 Write unit tests for screen logic
    - In `tests/screens.test.js`, using small fakes.
    - Cover the Sticky_Note exact text, button, and focus. Cover the Code_Box pre-fill and Ctrl+Enter equivalence, the exact wrong-answer text, and the audio-blocked fallback.
    - Cover feedback persistence across edits and Boot_Screen skip keys.
    - _Requirements: 1.5, 3.2, 3.3, 3.5, 4.2, 5.2, 7.1, 7.4, 9.6_
- [x] 11. Implement Calm Mode, reset, and accessibility
  - [x] 11.1 Create the shared controls in `src/os/controls.js`
    - A Calm Mode toggle button with an accessible name and `aria-pressed`, and a "Reset game" button with a confirmation step.
    - Mountable on the Boot_Screen, Lock_Screen, and Placeholder_Desktop.
    - Toggling calls `saveProgress` and takes effect immediately. Confirmed reset calls `resetProgress`, keeps Calm Mode, and restarts at the Boot_Screen.
    - Apply the saved Calm Mode, or the reduced-motion default, before the Boot_Screen renders. Styles in `styles/controls.css`.
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 11.6, 11.7, 11.8, 11.9_

  - [x] 11.2 Add accessibility styles in `styles/a11y.css`
    - A visible focus indicator on all controls, body text of 16px or larger, and contrast of at least 4.5 to 1.
    - No horizontal scroll from 1280x720 to 1920x1080.
    - A `prefers-reduced-motion` rule that makes fades and animations instant.
    - Verify the tab order matches the visual order on each screen.
    - _Requirements: 12.1, 12.2, 12.3, 12.5, 12.6, 12.8_

- [x] 12. Wire everything together
  - [x] 12.1 Implement `src/main.js`
    - Load progress and apply Calm Mode first. Create the scare gate and `PythonRunner`, and start Pyodide loading.
    - Route on load: `tutorialComplete` goes to the Placeholder_Desktop. `bootSeen` skips the Boot_Screen to the Lock_Screen. `stickyDismissed` shows the Tutorial_Problem without the Sticky_Note.
    - If localStorage is unavailable or corrupt, start at the Boot_Screen with defaults.
    - Mount the controls on each screen and connect boot to lock to sticky to tutorial to success to desktop.
    - _Requirements: 1.1, 3.1, 3.4, 10.5, 11.3, 11.4, 11.5, 11.10, 13.1, 13.2_

- [ ] 13. Documentation, credits, and deployment
  - [x] 13.1 Update `README.md`
    - Describe how to run the game from a local static server (for example `npx serve` or `python -m http.server`) and `npm test`. Explain that ES modules and Web Workers do not work from `file://`, so opening `index.html` directly will not run the game.
    - Add a Credits section for every sound and image: the Success_Chime is synthesized in code, and the logo and avatar are self-made SVGs. List any fonts used and their licenses.
    - Add a "Known Limitations" section noting that Python's module cache (`sys.modules`) is shared across runs. Each run gets a clean namespace, but modules imported in an earlier run stay cached in the interpreter.
    - State that no Microsoft branding is used.
    - _Requirements: 5.19, 9.8, 13.1, 13.2, 13.4, 13.5, 13.6_

  - [-] 13.2 Deploy as a static site on GitHub Pages
    - Add `.github/workflows/pages.yml` that publishes the repository root as a static site (no build step) using the official GitHub Pages actions.
    - Confirm all asset, worker, and module paths are relative so the game works under the `/<repo>/` sub-path.
    - After the first deployment, record the live URL in `README.md`.
    - _Requirements: 13.1, 13.2, 13.3_

- [~] 14. Manual QA in a real browser
  - Run the game from a local static server (and the deployed URL once available) in a real desktop browser, and record results in `docs/manual-qa.md`.
  - Requirement 5.18: reload the page after Pyodide has loaded once and confirm Pyodide loads from the browser cache. Trigger a timeout (`while True: pass`) and confirm the replacement worker loads from cache.
  - Requirement 5.19: run `x = 5`, then run `print(x)` and expect a `NameError`. Run `import math`, then `print(math)` in a second run and expect a `NameError`.
  - Full intro flow: boot (1s black, logo 3s, Escape/Enter skip), lock screen, sticky note, tutorial unlock (wrong answer, Python error, hints 1 to 3, correct answer), success chime and 2-second fade, placeholder desktop.
  - Refresh persistence at each stage: after boot, after dismissing the note, after hints, and after unlock.
  - Reset game: confirmation prompt, progress cleared, Calm Mode kept, restart at the Boot_Screen.
  - Calm Mode: toggle on every screen, persistence after refresh, reduced-motion default.
  - Keyboard-only: complete the whole intro without a mouse, check focus indicators, focus trapping in the note, and Tab order.
  - _Requirements: 1.1, 1.2, 1.3, 1.5, 3.4, 5.18, 5.19, 9.1, 9.3, 10.4, 10.6, 11.3, 11.4, 11.5, 11.8, 11.9, 12.1, 12.2, 12.3_

- [~] 15. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.
## Notes

- All tasks, including test tasks, are required.
- Each task references specific requirements for traceability.
- Property tests use fast-check with at least 100 runs and a comment tag in the form `Feature: hallowin-phase1-intro, Property N: ...`.
- Requirements 5.18 (Pyodide cache on restart) and 5.19 (clean namespace) need a real browser with Pyodide. Task 14 covers them with manual QA.
- Animation timings, contrast, and layout are checked by manual visual QA (task 14).

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "2.1", "3.1", "4.1"] },
    { "id": 2, "tasks": ["2.2", "2.3", "3.2", "3.3", "3.4", "3.5", "4.2", "4.3"] },
    { "id": 3, "tasks": ["5"] },
    { "id": 4, "tasks": ["6.1", "8.1", "9.1"] },
    { "id": 5, "tasks": ["6.2", "6.7", "8.2", "9.2", "9.3"] },
    { "id": 6, "tasks": ["6.3", "6.4", "6.5", "6.6"] },
    { "id": 7, "tasks": ["7"] },
    { "id": 8, "tasks": ["10.1", "10.2", "10.3", "11.1", "13.1"] },
    { "id": 9, "tasks": ["10.4"] },
    { "id": 10, "tasks": ["10.5", "10.8"] },
    { "id": 11, "tasks": ["10.6", "10.9"] },
    { "id": 12, "tasks": ["10.7", "11.2"] },
    { "id": 13, "tasks": ["12.1"] },
    { "id": 14, "tasks": ["10.10", "13.2"] },
    { "id": 15, "tasks": ["14"] },
    { "id": 16, "tasks": ["15"] }
  ]
}
```
