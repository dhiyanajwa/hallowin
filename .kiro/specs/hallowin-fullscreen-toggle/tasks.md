# Implementation Plan: HalloWin Full Screen Toggle

## Overview

JavaScript (ES modules), same stack as Phase 1 to Phase 3. Work starts with the new, Node-testable module `src/os/fullscreen.js`, built in three steps: support detection, then buttons with rendering and document listeners, then activation with the Pending_Request and error handling. A small non-test fake-fullscreen helper backs its tests. After that come the additive mounts in `src/os/controls.js` (Shared_Controls) and `src/os/taskbar.js` (System_Tray), the CSS, and the docs. `src/main.js`, `src/os/startMenu.js`, `src/os/boot.js` and `src/os/lockscreen.js` need no change, because they get the button through `mountControls`.

Rules for every task:

- Do not rewrite existing modules. Make only the changes listed in design.md "Changes to existing modules". Existing exports keep their names, signatures and behavior.
- `src/os/fullscreen.js` has no top-level browser references, takes the document as an option (default `globalThis.document`), and imports only `../game/liveRegion.js`.
- The Fullscreen_Toggle adds no `keydown` listener and never calls `fireScare`, a Scare_Gate function, the Progress_Store or `localStorage`. Full screen is never saved, and no request is made without a button click.
- Run `npm test` at the end of each top-level task. Every existing test file, including `tests/fakeDom.js`, `tests/taskbar.test.js`, `tests/startMenu.test.js` and `tests/imports.test.js`, stays unchanged and must pass.
- Each property test goes in its own file under `tests/` with `numRuns >= 100`, tagged `// Feature: hallowin-fullscreen-toggle, Property N: <text>` and `// **Validates: Requirements X.Y**`.
- Button text is "Full screen: On" or "Full screen: Off" with the constant accessible name "Full screen". No images, icons or Microsoft product names.

## Tasks

- [x] 1. Fullscreen_Toggle module
  - [x] 1.1 Create `src/os/fullscreen.js` with constants and support detection
    - Import only `getSharedLiveRegion` from `../game/liveRegion.js`. No top-level `document` or `window` reads.
    - Export `FULLSCREEN_LABEL = 'Full screen'` and `FULLSCREEN_UNAVAILABLE_TEXT = 'Full screen is not available here.'`.
    - Add the internal adapter from design.md: fullscreen element (standard, then `webkit`), request function on the target (standard, then `webkit`), exit function on the document (standard, then `webkit`), enabled flag (`fullscreenEnabled === true` or `webkitFullscreenEnabled === true`). Every read is wrapped in `try`, so a `null` doc, a missing member, a wrong type or a throwing getter gives `null` or `false`.
    - Export `hasFullscreenSupport(doc)`: returns a boolean, never throws, `true` exactly when the enabled flag is true and `doc.documentElement` has a request function.
    - _Requirements: 4.1, 4.6, 7.1, 7.3, 8.1, 8.2_

  - [x] 1.2 Create the test helper `tests/fakeFullscreen.js`
    - Not a test file (no `.test.js` suffix), so `node --test` does not run it. Builds on `makeDoc()` from `tests/fakeDom.js` without changing that file.
    - Adds `fullscreenEnabled`, `fullscreenElement`, `documentElement.requestFullscreen` and `exitFullscreen` (with an option for `webkit`-only members, and an option for an unsupported, iPhone-like document).
    - Records every API call. Lets a test accept the pending request (set the element and fire `fullscreenchange`), reject its promise, fire `fullscreenerror`, do both in either order, exit by browser action, make the next call throw, make the next call return no promise, or leave a request unsettled.
    - Exposes a count of the document's fullscreen listeners (standard and `webkit` event names) and a fake `#live-region` or a recording `announce` function.
    - _Requirements: 8.2, 8.5_

  - [x] 1.3 Add `createFullscreenToggle`, buttons, rendering and listeners to `src/os/fullscreen.js`
    - `createFullscreenToggle({ doc = globalThis.document, target = doc && doc.documentElement, announce } = {})` returns `{ createButton, releaseButton, isSupported, isFullscreen, getButtons, destroy }`. The default `announce` calls `getSharedLiveRegion(doc).announce(text)` inside `try`.
    - `createButton({ className = 'fullscreen-toggle', doc })` builds a native `button` with `type="button"`, no `tabindex`, `aria-label` set once to `FULLSCREEN_LABEL`, text only (no child elements), and one `click` listener. No `keydown` listener. If support is false the button gets `hidden = true`; otherwise it is rendered with the current state. No full screen request at creation.
    - `render()` sets `aria-pressed` to `String(isFullscreen())` and the text to "Full screen: On" or "Full screen: Off" on every mounted button. It never calls `focus()` and never changes `aria-label` or `hidden`.
    - Document listeners for `fullscreenchange`, `webkitfullscreenchange`, `fullscreenerror` and `webkitfullscreenerror` are attached when the first button mounts and removed when the last one is released (ref-counted). `fullscreenchange` re-renders every mounted button.
    - `releaseButton(button)` removes the button from the live set and removes its `click` listener; unknown or already-released buttons are a no-op. It does not remove the element from the DOM. `destroy()` releases every button and every document listener.
    - Export `getSharedFullscreenToggle(doc = globalThis.document)`, one toggle per document cached in a `WeakMap`.
    - _Requirements: 1.4, 1.5, 3.1, 3.2, 3.3, 3.4, 3.5, 4.1, 5.1, 5.2, 5.3, 5.7, 6.1, 7.4, 8.1, 8.2_

  - [x] 1.4 Write property test in `tests/fullscreen.support.property.test.js`
    - **Property 4: Fullscreen_Support detection is total**
    - Generators: `null`, `undefined`, `fc.anything()`, and `fc.record` documents whose `fullscreenEnabled`, `webkitFullscreenEnabled`, `documentElement`, `requestFullscreen`, `webkitRequestFullscreen` and `exitFullscreen` members are missing, wrongly typed, or throwing getters. Compare with a reference predicate. For object inputs that can host a button, check the created button is `hidden` exactly when `hasFullscreenSupport` is false.
    - **Validates: Requirements 4.1, 4.6**

  - [x] 1.5 Add activation, Pending_Request and error handling to `src/os/fullscreen.js`
    - The `click` handler runs `activate()` synchronously. If a Pending_Request exists, return. Otherwise set `pending`, `pendingKind` (`'enter'` or `'exit'`) and a new `requestToken`, then call the target's request function when the state is false or the document's exit function when it is true, inside `try`.
    - A returned thenable gets `.then`/`.catch` handlers that compare the token. A rejected enter request announces `FULLSCREEN_UNAVAILABLE_TEXT` once and clears pending; a rejected exit request clears pending and re-renders with no announcement. A throw or a non-thenable return clears pending at once and continues.
    - `fullscreenchange` clears pending for the current token. `fullscreenerror` announces once if the pending request was an enter request (no second announcement when the promise also rejects for the same token), clears pending and re-renders. Late settles from a superseded token are ignored.
    - `announce` errors are caught; the state update still happens. The state shown always comes from the fullscreen element, never from the promise result.
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 3.1, 3.6, 4.3, 4.4, 4.5_

  - [x] 1.6 Write unit tests in `tests/fullscreen.test.js`
    - Use `tests/fakeFullscreen.js`. Cover: a document already in full screen renders "Full screen: On" and `aria-pressed="true"` with zero API calls; both label and `aria-pressed` states; click while off calls `requestFullscreen` on `documentElement`, click while on calls `exitFullscreen`; the call count rises synchronously inside the `click` dispatch; a browser-initiated exit flips every mounted button to off; a click while pending makes no second call; one rejected enter request announces the exact text once and leaves buttons off; a rejected exit request re-renders with no announcement; an unsupported document gives a `hidden` button and `webkit`-only support is detected.
    - Also cover: native `button`, `type="button"`, no `tabindex`, only a `click` listener and no `keydown`; no child elements and no Microsoft product names in the labels; a `fullscreenchange` leaves `doc.activeElement` unchanged; mounting adds no document `keydown` listener and the fullscreen listener count returns to zero after every button is released; with the state on, releasing a button and creating a new one makes no `exitFullscreen` call and the new button shows On.
    - _Requirements: 1.4, 1.5, 2.1, 2.2, 2.3, 2.4, 2.5, 3.2, 3.3, 3.4, 3.5, 4.1, 4.3, 4.4, 5.1, 5.2, 5.3, 5.7, 6.1, 7.4, 8.7_

  - [x] 1.7 Write property test in `tests/fullscreen.sync.property.test.js`
    - **Property 1: Every mounted button mirrors the Fullscreen_State after each event**
    - Timeline steps from design.md "Testing Strategy": `mountControlsButton`, `mountTrayButton`, `releaseRandomButton`, `activateRandomButton`, `acceptPending`, `rejectPendingPromise`, `errorPending`, `rejectPendingBoth`, `browserExit`, `throwOnNextCall`, `noPromiseOnNextCall`, `advance`. After every step check `aria-pressed`, text and `aria-label` on mounted buttons, unchanged attributes on released buttons, listener count > 0 exactly when a button is mounted, and that no step throws.
    - **Validates: Requirements 1.4, 1.5, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 4.4, 8.5**

  - [x] 1.8 Write property test in `tests/fullscreen.request.property.test.js`
    - **Property 2: Activation maps to exactly one correct, gesture-scoped API call**
    - Same timeline generator. Each activation with no Pending_Request makes exactly one call (request on the target when off, exit on the document when on) inside the `click` dispatch; each activation while pending makes none; at most one request is outstanding.
    - **Validates: Requirements 2.1, 2.2, 2.3, 2.4**

  - [x] 1.9 Write property test in `tests/fullscreen.reject.property.test.js`
    - **Property 3: A failed, throwing, or promise-less request ends the Pending_Request and announces correctly**
    - Timelines where requests reject, error, do both, throw, or return no promise. After each outcome the next activation makes a fresh call, no step throws, and the announcement count of "Full screen is not available here." equals the number of rejected or errored enter requests, with none for rejected exit requests.
    - **Validates: Requirements 4.3, 4.5**

  - [x] 1.10 Write the static check in `tests/fullscreen.static.test.js`
    - Read `src/os/fullscreen.js` as text, like `tests/imports.test.js`. Check its only import is `../game/liveRegion.js` and that it contains no `keydown`, `fireScare`, `scares`, `progress` or `localStorage`.
    - _Requirements: 6.1, 7.1, 7.3, 8.1_

- [x] 2. Checkpoint: Fullscreen_Toggle module
  - Run `npm test`. Every existing test and the new `fullscreen.*` tests must pass. Ensure all tests pass, ask the user if questions arise.

- [x] 3. Mount the Fullscreen_Button in the Shared_Controls and the System_Tray
  - [x] 3.1 Add the Fullscreen_Button to `src/os/controls.js`
    - Import `getSharedFullscreenToggle` from `./fullscreen.js`. In `mountControls`, create a button with `className: 'control-button fullscreen-toggle'` from `getSharedFullscreenToggle(document)` and append calm toggle, then the Fullscreen_Button, then the Reset control.
    - In `unmountControls`, find `.fullscreen-toggle` and call `releaseButton` on the shared toggle before `bar.remove()`.
    - Keep the `.shared-controls`, `.calm-toggle` and `.reset-control` structure and every existing export. The Reset path does not touch full screen. The Boot_Screen, Lock_Screen and Start_Menu get the button through their existing `mountControls` calls.
    - _Requirements: 1.1, 1.2, 1.5, 2.5, 2.6, 4.2, 5.4, 8.3_

  - [x] 3.2 Add the Fullscreen_Button to the System_Tray in `src/os/taskbar.js`
    - Import `getSharedFullscreenToggle` from `./fullscreen.js`. In `createTaskbar`, create a button with `className: 'taskbar__btn taskbar__fullscreen'` and the taskbar's `doc` from `getSharedFullscreenToggle(d)`, and change the tray to `tray.append(fsButton, calmEl, clockEl)`.
    - In `destroy()`, call `fsToggle.releaseButton(fsButton)` before removing the element. Keep every other behavior and export unchanged.
    - _Requirements: 1.3, 1.5, 4.2, 5.4, 8.3_

  - [x] 3.3 Add the styles in `styles/controls.css` and `styles/taskbar.css`
    - Additive rules only. `styles/controls.css`: `.fullscreen-toggle[hidden] { display: none; }` and `.fullscreen-toggle { transition: none; animation: none; }`; the button otherwise uses `.control-button`. `styles/taskbar.css`: `.taskbar__fullscreen[hidden] { display: none; }` and no transition or animation; the button otherwise uses `.taskbar__btn`.
    - Keep the existing focus ring with `var(--focus)` and the existing text and background colors (at least 4.5:1). The tray and the controls row must still fit at 1280x720 to 1920x1080 (no fixed widths; use `white-space: nowrap` only if the row still fits).
    - _Requirements: 4.1, 4.2, 5.4, 5.5, 5.6, 5.8, 5.9, 8.3_

  - [x] 3.4 Write tests in `tests/controls.fullscreen.test.js`
    - Set `globalThis.document` to a fake-fullscreen document, as `tests/startMenu.test.js` does. Check `mountControls` order is `.calm-toggle`, `.fullscreen-toggle`, `.reset-control` with exactly one Fullscreen_Button; `unmountControls` drops the document fullscreen listener count and the removed button no longer changes on a later `fullscreenchange`.
    - With an unsupported document: the button is `hidden`, the Calm toggle still flips Calm Mode, and Reset still shows its confirmation, in the same order. With full screen on, confirming Reset makes no `exitFullscreen` call and the buttons stay On.
    - _Requirements: 1.1, 1.5, 2.6, 4.1, 4.2, 8.7_

  - [x] 3.5 Write tests in `tests/taskbar.fullscreen.test.js`
    - The System_Tray order is `.taskbar__fullscreen`, `.taskbar__calm`, `.taskbar__clock`. `taskbar.destroy()` releases the button and leaves no document fullscreen listeners when it was the last mount.
    - An open Start_Menu stays open, and no window or dialog changes, when a `fullscreenchange` flips the state to off.
    - _Requirements: 1.3, 1.5, 6.2, 7.2, 8.7_

  - [x] 3.6 Write tests in `tests/startMenu.fullscreen.test.js`
    - The Start_Menu footer contains exactly one `.fullscreen-toggle`, reached through `mountControls`, between the Calm toggle and Reset.
    - _Requirements: 1.1, 1.2_

- [x] 4. Checkpoint: full suite
  - Run `npm test` (`node --test`). Every existing test file must pass without changes, including `tests/taskbar.test.js`, `tests/startMenu.test.js` and `tests/imports.test.js`, together with every new test. Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 8.3, 8.4_

- [x] 5. Documentation
  - [x] 5.1 Update `README.md`
    - Add a short "Full screen" section: the button appears in the Shared_Controls on the Boot_Screen, Lock_Screen and Start_Menu and in the Taskbar System_Tray; full screen is not saved across page loads; the button is hidden where the browser does not support full screen.
    - Add `src/os/fullscreen.js`, `tests/fakeFullscreen.js` and the new test files to the file map. In credits, state that the Full Screen button adds no sound or image files; keep the other credits accurate.
    - _Requirements: 9.1, 9.2, 9.3_

  - [x] 5.2 Update `docs/manual-qa.md`
    - Add a "Full screen" section with every check from R9.4: entering and leaving full screen from the Boot_Screen, the Lock_Screen, the Start_Menu and the System_Tray; leaving with Esc and with browser controls, with the button updating; full screen staying on across screen changes and "Reset game"; the button hidden without support or in a frame without permission; a rejected request announcing "Full screen is not available here."; keyboard-only use with Tab, Enter and Space; a screen reader reading "Full screen" and the pressed state; Esc in the Start_Menu, an Access Denied dialog and a Quest_Toast while in full screen; 1280x720 and 1920x1080.
    - Include the manual-only checks from design.md: visible focus ring, 4.5:1 contrast in both states, and no animation on state change.
    - _Requirements: 5.2, 5.5, 5.6, 5.8, 5.9, 6.3, 9.4_

- [x] 6. Final checkpoint
  - Run `npm test`. All tests must pass. Ensure all tests pass, ask the user if questions arise.

## Notes

- No task is optional. All test sub-tasks are required, as the user asked.
- Sub-tasks 1.3 and 1.5 edit the same file as 1.1, so they run in separate waves. Tests 1.6 to 1.9 need the helper from 1.2.
- `src/main.js`, `src/os/startMenu.js`, `src/os/boot.js` and `src/os/lockscreen.js` have no tasks, because they reach the button through `mountControls`.
- Existing `tests/taskbar.test.js` and `tests/startMenu.test.js` use a fake document without fullscreen members, so the button there is `hidden` with no listeners, and their assertions still match.
- Saving full screen, a keyboard shortcut, F11 detection, orientation lock and per-window full screen are out of scope and have no tasks.
- Each task references requirement clauses for traceability. Property sub-tasks reference the design property number.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2"] },
    { "id": 1, "tasks": ["1.3"] },
    { "id": 2, "tasks": ["1.5"] },
    { "id": 3, "tasks": ["1.4", "1.6", "1.7", "1.8", "1.9", "1.10"] },
    { "id": 4, "tasks": ["2"] },
    { "id": 5, "tasks": ["3.1", "3.2", "3.3"] },
    { "id": 6, "tasks": ["3.4", "3.5", "3.6"] },
    { "id": 7, "tasks": ["4"] },
    { "id": 8, "tasks": ["5.1", "5.2"] },
    { "id": 9, "tasks": ["6"] }
  ]
}
```
