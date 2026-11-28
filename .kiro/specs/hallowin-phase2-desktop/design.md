# Design Document
## Overview
Phase 2 replaces `placeholderDesktop.js` with a real desktop (wallpaper, icons, taskbar, start menu, window manager), adds a File Explorer, one data-driven puzzle component, Chapter 1, a progress migration to version 2, and one gated scare.
Three design rules drive the structure:
1. **Pure core, thin DOM shell.** Window geometry, z-order, focus, file status, puzzle definitions, output checking, progress migration, icon navigation, clock text, and file-open routing are pure functions or plain-data modules. The DOM modules only translate events into calls on those and render the result. This is what lets `node --test` and fast-check cover them.
2. **Reuse, then extend additively.** `unlockDialog`, `focusTrap`, `liveRegion`, `PythonRunner`, `progress`, `scares`, and `controls` keep their public API. The few edits are small and listed under "Changes to existing modules".
3. **One puzzle component.** Everything a puzzle needs is in the Puzzle_Definition. The Phase 1 tutorial and Chapter 1 differ only by data.
## Architecture
```mermaid
flowchart TB
    subgraph Pure[Pure modules - node --test]
        WM[windowModel]
        PD[puzzle.js: validate + output check]
        FS[files.js: catalog, status, open routing]
        PR[progress.js: v2 + migrate]
        NAV[iconGrid + clockText]
    end
    subgraph DOM[DOM modules]
        MAIN[main.js]
        DESK[os/desktop.js]
        TASK[os/taskbar.js]
        START[os/startMenu.js]
        WMGR[os/windowManager.js]
        EXP[apps/explorer.js]
        NOTES[apps/notes.js]
        PDLG[game/puzzleDialog.js]
        CH1[chapters/chapter1.js]
        TUT[chapters/tutorial.js]
        ATM[os/atmosphere.js]
    end
    subgraph Existing[Phase 1, reused]
        UD[unlockDialog]
        FT[focusTrap]
        LR[liveRegion]
        RUN[PythonRunner]
        SG[scares gate]
        CTRL[controls]
    end
    MAIN --> DESK
    DESK --> TASK & START & WMGR & ATM
    DESK -- open file --> FS
    FS -- locked --> PDLG
    FS -- unlocked --> NOTES
    FS -- unavailable --> UD
    EXP --> WMGR
    NOTES --> WMGR
    WMGR --> WM
    PDLG --> UD & RUN & PD
    PDLG --> CH1
    TUT --> PDLG
    PDLG -- solved --> PR
    PDLG -- solved --> ATM
    ATM --> SG
    START --> CTRL
    START --> FT
    TASK --> CTRL
```
### Folder layout (follows project-rules.md)
```
src/os/
  boot.js, lockscreen.js              (existing)
  desktop.js        Desktop shell: wallpaper, icon grid, mounts taskbar/start/windows
  taskbar.js        Taskbar, Task_Buttons, System_Tray (clock, Calm_Indicator)
  startMenu.js      Start_Menu (Pinned_Apps, Recommended, Shared_Controls)
  windowManager.js  DOM for Windows: drag, resize, buttons, keyboard move mode
  windowModel.js    PURE geometry, z-order, focus
  iconGrid.js       PURE arrow-key navigation for the icon grid and explorer list
  clockText.js      PURE clock formatting (date fixed to "Oct 31")
  atmosphere.js     Wallpaper_Scare registration and toast
  successTransition.js   runSuccessTransition (moved from placeholderDesktop.js)
src/apps/
  explorer.js       File_Explorer window content (also Recycle Bin view)
  notes.js          existing sticky note + new Notes window content
src/game/
  puzzle.js         PURE: validatePuzzleDefinition, checkOutput
  puzzleDialog.js   Puzzle_Dialog (DOM) on top of unlockDialog
  files.js          PURE: file catalog, getFileStatus, routeOpen
  chime.js          playSuccessChime (moved from placeholderDesktop.js)
  answerChecker.js  checkAnswer now delegates to checkOutput
src/chapters/
  tutorial.js       existing; becomes a thin wrapper if practical
  chapter1.js       Chapter_1_Puzzle definition, diary text, lesson
assets/images/wallpaper.svg   original artwork
styles/desktop.css, taskbar.css, startMenu.css, windows.css, explorer.css, puzzle.css
```
`styles/main.css` imports the new partials. Window CSS is split per area to keep files small.
### Changes to existing modules
| Module | Change | Why |
|---|---|---|
| `progress.js` | `PROGRESS_VERSION = 2`, add `chapter1Complete`, `chapter1HintLevel`, add pure `migrateProgress(data)`. `deserializeProgress` calls it. `loadProgress` stops re-validating the raw JSON separately and uses the migrated result. | Keep the Phase 1 save valid. |
| `answerChecker.js` | `checkAnswer(stdout)` imports `checkOutput` from `puzzle.js` and calls it with `"open"`. Its signature and results do not change. | One checker, Phase 1 behavior unchanged. |
| `unlockDialog.js` | Add optional `onClose` and `fallbackFocus` options. On `close()`, if the previously focused element is no longer in the document, focus `fallbackFocus()`. Add optional `onEscape`. Nothing else changes. | Start Menu items vanish when the menu closes, so the saved focus target can be gone. |
| `scares.js` | No change. A document-level keydown listener in `main.js` calls `gate.noteKeystroke()` for keystrokes outside the code box too. | R13.3: "any keystroke". |
| `controls.js` | No change. The bar is mounted in the Start_Menu footer. | Avoid covering window buttons at the top right. |
| `tutorial.js` | Keep every export (`buildFeedback`, `FEEDBACK`, `HINT_TEXTS`, `nextHintLevel`, `visibleHints`, `handleCodeBoxKeydown`, `showTutorialProblem`, `connectRunner`, `connectHints`). Internals move to `puzzleDialog.js` only if all Phase 1 tests still pass unchanged. | R8.10. |
| `placeholderDesktop.js` | Delete. `playSuccessChime` and constants move to `game/chime.js`; `runSuccessTransition` moves to `os/successTransition.js` and mounts the real Desktop. `tests/screens.test.js` import paths are updated. | R1.6. |
| `main.js` | `showDesktop` uses `mountDesktop`. A document keydown listener feeds the gate. | Wiring. |
## Components and Interfaces
### windowModel.js (pure)
State is a plain object, and every function returns a new state (no mutation, no DOM).
```js
// screen: { width, height }   taskbarHeight is a constant (48)
// Window: { id, title, x, y, w, h, minimized, maximized, restoreRect | null }
// State:  { windows: { [id]: Window }, order: string[] /* bottom -> top */, focusedId: string | null }
export const TASKBAR_HEIGHT = 48;
export const MIN_W = 320, MIN_H = 200, STEP = 16, CASCADE = 32;
export function workArea(screen)                 // { x:0, y:0, w, h: screen.height - TASKBAR_HEIGHT } (h >= 0)
export function clampRect(rect, area)            // size first (min, then <= area), then position inside area
export function createState()
export function openWindow(state, { id, title, w, h }, screen)  // cascaded, on top, focused; same id -> focusWindow
export function focusWindow(state, id)           // restores if minimized, moves to top, sets focusedId
export function closeWindow(state, id)
export function minimizeWindow(state, id)        // refocuses topmost non-minimized
export function toggleMaximize(state, id, screen)// stores/restores restoreRect
export function moveWindow(state, id, dx, dy, screen)
export function resizeWindow(state, id, edge, dx, dy, screen)  // edge: 'n','s','e','w','ne',...
export function setRect(state, id, rect, screen) // used by drag: absolute rect, clamped
export function reclampAll(state, screen)        // viewport resize
export function taskbarClick(state, id)          // returns next state following R3.3
export function topmostVisibleId(state)
```
Invariants maintained by every function:
- `order` is a permutation of `Object.keys(windows)`.
- `focusedId` is `null` or equals the last id in `order` whose window is not minimized.
- Every non-maximized, non-minimized window rect is inside `workArea(screen)` and at least `min(MIN_W, area.w)` by `min(MIN_H, area.h)`.
- A maximized window rect equals the work area. Unknown ids are a no-op (return the same state).
Clamping order: compute the minimum size (`min(MIN_*, area)`), clamp width and height to `[min, area]`, then clamp `x` to `[0, area.w - w]` and `y` to `[0, area.h - h]`. Resizing from `n` or `w` edges moves the opposite edge as the anchor, so a window cannot be pushed by shrinking it.
### windowManager.js (DOM)
```js
export function createWindowManager({ layer, taskbar, screen: () => ({width,height}), announce, doc })
// returns {
//   open({ id, title, render(contentEl, win) -> cleanup?, w?, h? }),  // same id focuses existing
//   focus(id), close(id), minimize(id), toggleMaximize(id),
//   getState(), setInert(boolean), destroy()
// }
```
- Holds the current Window_Model state in a variable and re-renders affected windows after each call. It writes `left/top/width/height` and `z-index` (index in `order`) from the model, and sets `hidden` on minimized windows.
- Pointer drag and resize: `pointerdown` on the title bar or a handle calls `setPointerCapture`, `pointermove` computes the absolute rect from the start rect and the pointer delta and calls `setRect`/`resizeWindow`, `pointerup` and `pointercancel` release. Title bar buttons do not start a drag.
- Title bar: `tabindex="0"`, `role="group"` with `aria-label` of the title. Enter or Space toggles move mode (a flag on the Window controller). In move mode, arrows call `moveWindow(±STEP)`, Shift+arrows call `resizeWindow`, Enter/Escape leave. The key handler stops propagation in move mode so the Start_Menu and desktop handlers do not see them.
- Each Window is `role="dialog"` with `aria-label` but **not** `aria-modal` (windows are non-modal). The modal Access Denied dialog is the only `aria-modal` element.
- `setInert(true)` sets `inert` and `aria-hidden="true"` on the desktop root container (icons, windows, taskbar, start menu). The Unlock_Dialog is mounted in a sibling `#dialog-layer` so it is not inside the inert subtree. The existing focus trap keeps Tab inside the dialog. `inert` also blocks pointer drags, which satisfies R6.7 without extra guards.
- Focus after close/minimize: the manager focuses the first focusable of the next focused Window (its title bar if none), or the icon grid when no Window is left.
### desktop.js
`mountDesktop(root, { wm?, progress, openFile, ... })` builds, in DOM order: icon grid, windows layer, taskbar, start menu, toast host, wallpaper-dim overlay, dialog layer. Returns `{ element, destroy, wm, openApp, openFile, refreshFileStates }`.
- Icon grid: a `role="listbox"` container with roving `tabindex`. Items are `role="option"` with `aria-selected`. Arrow keys call the pure `moveIndex` from `iconGrid.js`. Enter opens. Single click selects, double click opens, background click clears.
- `openApp('explorer' | 'notes' | 'recycle')` goes through `wm.open` with a stable id (`app:explorer`, `app:notes`, `app:recycle`), so duplicates focus the existing Window (R2.9).
- `openFile(fileId)` calls the pure `routeOpen(fileId, state)`, see files.js.
### iconGrid.js (pure)
```js
export function moveIndex(index, key, { count, rows })   // column-major layout; clamps at edges
export function gridRows(heightPx, cellPx)                // rows that fit; at least 1
```
Layout is column-major (top to bottom, then left to right). `ArrowDown` is `+1` unless it would leave the column, `ArrowRight` is `+rows` if it exists. Result is always in `[0, count - 1]`. `count = 0` returns `-1`.
### taskbar.js, startMenu.js, clockText.js
- `clockText.js`: `formatClock(date, { hour12 })` returns `{ time: "9:41 PM", dateText: "Oct 31", iso: "10-31" }`. The month and day are constants. Only the time uses `date`. Invalid dates return `time: "--:--"`.
- Taskbar: left spacer, centered group (Start_Button, pinned app buttons, Task_Buttons), right System_Tray. Task_Button has `aria-pressed` for active. The clock is `aria-hidden="false"` but has no live region, and updates every 15 s by `setInterval`, cleared in `destroy`. The Calm_Indicator subscribes with `onCalmModeChange` and unsubscribes in `destroy`.
- Start_Menu: `role="dialog"` non-modal popup (`aria-label="Start"`), opens above the Taskbar, `border-radius: 12px`. Escape closes, `pointerdown` on `document` outside closes (listener added on open, removed on close). Uses `createFocusTrap` while open. Footer hosts `mountControls`. Opening a file or app closes the menu first, then calls `openFile`.
### files.js (pure)
```js
export const FILES = [
  { id: 'mira_diary.txt', name: 'mira_diary.txt', kind: 'text', puzzleId: 'chapter1', phase: 2 },
  { id: 'messages.db',    name: 'messages.db',    kind: 'db',   puzzleId: null,       phase: 3 },
  { id: 'contacts.zip',   name: 'contacts.zip',   kind: 'zip',  puzzleId: null,       phase: 3 },
  { id: 'note.txt',       name: 'note.txt',       kind: 'text', puzzleId: null,       phase: 1 },
];
export function getFileStatus(fileId, progress)   // 'unlocked' | 'locked' | 'unavailable'
export function routeOpen(fileId, progress)       // { kind: 'notes', fileId } | { kind: 'puzzle', puzzleId, fileId } | { kind: 'unavailable', fileId }
export function listFiles(progress)               // [{ ...file, status }]
```
Rules: `note.txt` is always `unlocked`. `mira_diary.txt` is `unlocked` iff `progress.chapter1Complete`, else `locked`. Anything with `puzzleId === null` that is not `note.txt`, and any unknown id, is `unavailable`. `routeOpen` never throws. Non-object `progress` is treated as default progress.
The session keeps an in-memory `progress` object that is updated first and saved second. If `saveProgress` fails, the in-memory value still has `chapter1Complete: true` (R11.8).
### puzzle.js (pure)
```js
export function validatePuzzleDefinition(def)   // string[] of problems; [] when valid; never throws
export function checkOutput(stdout, expectedOutput)  // { correct: boolean }
```
`checkOutput` strips exactly one trailing `\n` and compares with `===`. `checkAnswer(stdout)` in `answerChecker.js` becomes `checkOutput(stdout, 'open')`. The Phase 1 answer checker tests stay valid unchanged.
Puzzle_Definition:
```js
{
  id: 'chapter1',
  fileId: 'mira_diary.txt',
  lesson: [ '...', '...', '...' ],            // optional, 1-3 strings
  prompt: "Mira's script is broken. Fill in the blank so it prints her last message.",
  starterCode: 'message = "I think someone is following me"\nprint(___)',
  expectedOutput: 'I think someone is following me',
  hints: [ '...', '...', 'print(message)' ],  // exactly 3
  successText: 'Access granted. mira_diary.txt is open.',
  wrongText: "That is not Mira's last message. The laptop stays locked.", // optional
  hintKey: 'chapter1HintLevel',               // progress field for the hint level
}
```
### puzzleDialog.js (DOM)
```js
export function openPuzzleDialog({
  parent, definition, runner,
  noteKeystroke, announce, load, save,   // load/save default to progress store
  onSolved,                              // called once with { stdout }
  onCancel,                              // optional; enables Cancel button and Escape
  fallbackFocus, doc,
}) -> { dialog, close, dispose }
```
Reuses, in this order: `openUnlockDialog` (shell, modal, focus trap), the Phase 1 code box handlers (`handleCodeBoxKeydown`), `connectRunner` (loading/running/error states and runner status chaining), and `connectHints`. Phase 1 `connectRunner` calls the hard-coded `checkAnswer`, so it gets three additive options: `check(stdout)` (default `checkAnswer`), `wrongText` (default `FEEDBACK.wrong`), and `successText` (defaults to the Phase 1 success feedback, `buildFeedback({ type: 'success' })`). `connectHints` gets `hints` and `hintKey` options (defaults `HINT_TEXTS` and `'hintLevel'`). Phase 1 callers pass nothing and behave the same.
Layout inside the dialog body: intro line, optional lesson block (`<ul>` or paragraphs, `aria-label="Lesson"`), prompt, code box, button row (Run Code, Hint, Cancel), status, feedback, hints.
Late results: `dispose()` sets a `disposed` flag. `connectRunner`'s `onSuccess` wrapper checks it, so a result that arrives after Cancel does nothing (R8.11). `dispose` also calls `connection.dispose()` to restore `runner.onStatusChange`.
Success flow (`onSolved` in chapter code, run by `desktop.js`):
1. Update in-memory progress and `saveProgress({ ...load(), chapter1Complete: true })`.
2. Play the Lock_Break_Animation in the dialog (or the static state in Calm Mode or reduced motion), start `playSuccessChime()` (failure ignored), announce `successText`.
3. After the animation (max 1.2 s) close the dialog, open the Notes Window with the Diary_Entry, call `refreshFileStates()`.
4. Request the Wallpaper_Scare (see below).
### Lock_Break_Animation
CSS-only: the padlock SVG in the dialog gets class `is-breaking` (two halves slide apart and fade, 900 ms). When `document.documentElement` has `.calm-mode` or `matchMedia('(prefers-reduced-motion: reduce)')` matches, the class is `is-unlocked` instead (open padlock icon, no motion) and the sequence continues after 500 ms. A `prefers-reduced-motion` CSS rule also disables the animation as a second safeguard.
### explorer.js
`renderExplorer(contentEl, { files, onOpen, announce })` draws the list from `listFiles(progress)`: icon (padlock or file), name, status text. Roving tabindex, arrow keys through `moveIndex` (single column, `rows = count`), Enter opens, click selects, double click opens. `update(files)` re-renders in place without losing the selected item. The Recycle Bin view is the same module with an empty list and the "Recycle Bin is empty." message.
### notes.js
Keeps `showStickyNote` and `NOTE_LINES`. Adds `renderNotes(contentEl, { lines })` (read-only `<article>` with one `<p>` per line, handwriting font only for `note.txt`). The Notes icon uses `lines = ['Nothing here yet.']`.
### chapter1.js
Exports `CHAPTER1_PUZZLE` (the definition above) and `DIARY_LINES` (7 lines):
```
October 30. I keep telling myself I'm being silly.
Someone from work keeps messaging me after midnight. Same few words, every night.
The username is odd: n_corvin. Nobody on my team has ever heard of it.
I don't think he wants my code. I think he wants what I found.
So I hid it. Not in the cloud. Inside the computer, where only a patient person will look.
If you're reading this, you were patient. Thank you.
Next, open messages.db. Some of what I kept is in there. If I stop writing, don't stop looking. - M
```
Lesson:
```
print() shows text on the screen.
A variable is a name that holds a value. Here, message holds Mira's last text.
Put the variable's name inside print(...), without quotation marks, and Python prints what it holds.
```
Hints: `"The first line stores Mira's message in a variable called message."`, `"Replace ___ with the name of that variable. Do not use quotation marks."`, `"print(message)"`.
### atmosphere.js (Wallpaper_Scare)
```js
export function installAtmosphere({ desktopEl, toastHost, announce, isCalmMode, setTimer, ... })
// registers scare 'wallpaperToast' with registerScare
// returns { requestWallpaperScare(), cancel(), destroy() }
```
- `requestWallpaperScare()` calls `fireScare('wallpaperToast')`. If it returns `false`, it schedules **one** retry after `TYPING_WINDOW_MS + 100` ms and then stops. If Calm Mode is on at retry time, `fireScare` returns `false` again and the scare is dropped. The scare is never persisted, so reload cannot replay it.
- The scare effect adds class `is-dimmed` to the wallpaper overlay (opacity `0.35`, `transition: opacity 1.5s`, none under reduced motion) and appends the Toast (`role="status"`, text `1 new message from n_corvin`, close button). It then calls `announce(text)`. A timer removes both after 8 s.
- `onCalmModeChange(true)` calls `cancel()`, which clears timers, the overlay class, and the Toast immediately.
- `destroy()` unregisters the listener and clears timers (called by `desktop.destroy()` and on Reset).
- A document-level `keydown` listener in `main.js` calls `gate.noteKeystroke()` so keystrokes in windows, the Start_Menu, and the code box all count. The listener is added once at startup.
### successTransition.js and the tutorial
`runSuccessTransition` is moved as-is, with `mountPlaceholderDesktop` replaced by an injected `mountDesktop(root)` so `tests/screens.test.js` can pass a fake. It still saves `tutorialComplete: true` and fades the lock screen. The tutorial is migrated to `openPuzzleDialog` only when R8.10 holds.
## Data Models
### Progress v2
```js
{
  version: 2,
  bootSeen: boolean,
  stickyDismissed: boolean,
  hintLevel: 0..3,
  tutorialComplete: boolean,
  chapter1Complete: boolean,   // new
  chapter1HintLevel: 0..3,     // new
  calmMode: boolean,
}
```
`migrateProgress(data)` (pure, never throws):
1. If `data` is not a plain object, return defaults.
2. If `data.version === 1` and all v1 fields are valid, return `{ ...v1 fields, version: 2, chapter1Complete: false, chapter1HintLevel: 0 }`.
3. If `data.version === 2` and all v2 fields are valid, return the object with only known fields.
4. Anything else (invalid fields, unknown or newer version, wrong types) returns defaults.
Defaults for a missing `calmMode` follow the existing reduced-motion rule in `loadProgress`. `serializeProgress` writes the fixed key order above. A valid-v1 save with `tutorialComplete: true` therefore boots straight to the Desktop with Chapter 1 locked.
Edge cases: a v2 object that has `chapter1Complete: true` but `tutorialComplete: false` is accepted as stored (the game only needs `tutorialComplete` to choose the screen, and the player cannot reach this state in normal play).
### File catalog
See `files.js`. The status is derived from progress, never stored.
### Window_Model state
See `windowModel.js`. Not persisted (R12.6).
## Correctness Properties
Properties are numbered after the 19 Phase 1 properties. Each is a fast-check test in its own file.
- **Property 20: Z-order is a permutation.** For any sequence of open, focus, close, minimize, maximize, move, resize, and taskbar-click operations, `order` contains each open id exactly once. *Validates R5.6.*
- **Property 21: Rectangles stay inside the Work_Area.** After any operation sequence (including `reclampAll` with a random screen size from 320x240 up to 3840x2160), every visible non-maximized window is inside the work area with size at least `min(MIN, area)`. *Validates R5.2, R5.3, R5.11.*
- **Property 22: Focus matches stacking.** `focusedId` is the topmost non-minimized id or `null`. *Validates R5.5, R5.7, R5.10.*
- **Property 23: Maximize round trip.** `toggleMaximize` twice returns the same rect (when the screen did not change in between). *Validates R5.8.*
- **Property 24: Progress migration never throws and always yields valid v2.** For arbitrary JSON values and arbitrary strings, `deserializeProgress` returns an object that passes the v2 validity check. *Validates R12.4.*
- **Property 25: v1 to v2 migration keeps fields.** For any valid v1 object, migration keeps every v1 value and sets the new fields to defaults. *Validates R12.3.*
- **Property 26: Reset keeps only Calm Mode (v2).** `resetProgressObject` on any v2 object returns defaults with the same `calmMode`. *Validates R12.7.*
- **Property 27: Output check is exact.** `checkOutput(s, E)` is true iff `s === E` or `s === E + "\n"`, for arbitrary strings `s` and the Chapter 1 `E`. *Validates R8.8, R10.5.*
- **Property 28: Valid programs that print the right text unlock.** A generator builds Python programs from templates (`print(message)`, `print("<E>")`, `print('<E>')`, `print(f"{message}")`, `print(message + "")`, `print(message, end="\n")`, and a program that first assigns the text to a differently named variable). Each template has a known stdout in JS. Every generated program's stdout is accepted by `checkOutput`, and every mutation that changes one character is rejected. *Validates R10.5.* Note: Node tests cannot run Python (no Pyodide in the test dependencies). The test therefore verifies the checker against known template outputs. The real end-to-end check (Pyodide produces that output) is a manual QA item.
- **Property 29: Icon navigation stays in bounds.** For any `count >= 1`, `rows >= 1`, start index, and key sequence, `moveIndex` returns an index in `[0, count - 1]`. *Validates R2.5, R7.4.*
- **Property 30: Wallpaper_Scare obeys the gate.** With a fake clock and fake Calm Mode, `requestWallpaperScare` never runs the effect while Calm Mode is on or within 3000 ms of a keystroke, runs it at most once per request, and the retry runs only after the window has passed. *Validates R13.3, R13.4, R13.8.*
- **Property 31: File routing is total.** For any string id and any progress-like value, `routeOpen` returns one of the three route kinds and never throws; `unavailable` is returned for every id not in the catalog. *Validates R7.8, R7.10.*
- **Property 32: Puzzle definition validation is total.** `validatePuzzleDefinition` never throws for any input, returns `[]` for the Chapter 1 and tutorial definitions, and returns a problem for any definition whose `hints` length is not 3. *Validates R8.2, R8.3.*
## Error Handling
- **Storage blocked or full:** save is a no-op, in-memory progress keeps the session correct (R11.8). Load returns defaults.
- **Corrupt save or newer version:** defaults, no throw (R12.4).
- **Audio blocked:** `playSuccessChime` resolves `false`. The unlock continues.
- **Runner load error, timeout, overflow, Python error:** unchanged Phase 1 feedback, the dialog stays open.
- **Unknown file id or missing puzzle:** "Not available yet" dialog (R7.10). The dialog uses the Unlock_Dialog shell with a single "Close" button and takes initial focus on it.
- **Cancel during a run:** the late result is ignored (R8.11). The runner finishes or times out by itself, the next dialog shows the real runner status, and Run is disabled until the status is `ready`.
- **Viewport smaller than minimum window size:** windows shrink to the work area (R5.2).
- **Window opened while the Start_Menu is open:** the menu is closed first.
- **Reset while windows are open:** `resetToBoot` calls the desktop `destroy()`, which destroys the window manager, timers, listeners, and the scare registration.
## Testing Strategy
- `node --test` with fast-check, one property per file, `numRuns >= 100`.
- New test files:
  - `tests/windowModel.zorder.property.test.js`, `windowModel.bounds.property.test.js`, `windowModel.focus.property.test.js`, `windowModel.maximize.property.test.js`, `windowModel.test.js` (examples: cascade, min size, tiny screen)
  - `tests/progress.migrate.property.test.js`, `progress.v1.property.test.js`, `progress.reset.v2.property.test.js`, `progress.migrate.test.js` (examples: Phase 1 sample save, newer version, `null`)
  - `tests/puzzle.output.property.test.js`, `puzzle.programs.property.test.js`, `puzzle.validate.property.test.js`, `puzzle.test.js`
  - `tests/chapter1.test.js` (definition valid, 3 hints, expected text, diary 6-8 lines, mentions `n_corvin`, `messages.db`, and "inside the computer", no forbidden gore words)
  - `tests/files.test.js`, `tests/files.route.property.test.js`
  - `tests/iconGrid.property.test.js`, `tests/clockText.test.js`
  - `tests/atmosphere.gate.property.test.js`, `tests/atmosphere.test.js` (retry once, Calm cancel, fake DOM)
- Existing tests that hard-code `version: 1` (`progress.corrupt`, `progress.reset`, `progress.roundtrip`) are updated for v2 without weakening them. `tests/screens.test.js` import paths change for the moved chime and transition.
- DOM modules (`windowManager`, `desktop`, `startMenu`, `taskbar`, `puzzleDialog`, `explorer`) stay thin. Where cheap, they get small tests with the same fake-DOM approach as Phase 1 (`tests/screens.test.js`). Pointer drag, real focus order, animation, and sound are covered by `docs/manual-qa.md`.
- Full Phase 1 suite must pass at every checkpoint.
## Decisions and assumptions
- **Recycle Bin** has no specified behavior. It opens an empty explorer view. Change if you want a story item in it.
- **Chapter 1 hint level is saved** in `chapter1HintLevel`, because Phase 1 saves the tutorial hint level. The brief only requires `chapter1Complete`.
- **Chapter 1 wrong-answer text** differs from the tutorial ("Wrong password...") because the password wording does not fit. Error, timeout, and overflow texts are shared.
- **Shared controls live in the Start_Menu footer** and the tray shows a read-only Calm indicator, because a top-right control bar would cover window close buttons.
- **Scare retry:** a blocked Wallpaper_Scare retries once after the typing window instead of being lost, because the player has usually just typed the answer.
- **Wallpaper scare after Reset:** Reset tears down the desktop, so nothing from the old session can fire.
