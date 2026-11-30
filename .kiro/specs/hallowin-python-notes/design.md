# Design Document

## Overview

Python Notes adds a study-notes app to HalloWin, the fake Windows 11 style OS in
"Searching for the Developer That Doesn't Exist". Mira left seven short notes,
one per Python concept the puzzles teach, plus a Scratchpad for free practice. A
note unlocks the moment the player solves the puzzle that teaches its concept.

The feature is additive. It reuses the existing frozen-data pattern (like
`src/game/quests.js` and `src/game/thoughts.js`), the existing Window_Manager,
the existing shared Python_Runner, the existing Quest_Engine and Quest_Notifier,
and the existing shared "Access Denied" dialog (`openUnlockDialog`). It changes
existing modules only by adding to them: a fourth pinned app, seven new quests
with seven new relevance names, and a `PROGRESS_VERSION` bump from 6 to 7 with a
one-time note catch-up during migration.

Key design facts drawn from the current code:

- **Unlock state is derived, not stored.** The unlock rule reads only
  `tutorialComplete` and the six chapter flags through the same chain rule as
  `chapterLevel` in `src/game/files.js`. No new saved field is needed
  (Requirement 2.6, 10.1).
- **The Desktop mounts before `tutorialComplete` is saved, so its session copy
  is stale.** On a fresh tutorial finish, `runSuccessTransition` mounts the
  Desktop first and only then saves `{ ...load(), tutorialComplete: true }`
  (`src/os/successTransition.js`). The Desktop's Session_Progress was read at
  mount time and keeps `tutorialComplete: false`, and nothing in the same
  session refreshes it. When `markShown()` fires the Desktop_Shown_Event after
  the fade, the Quest_Engine checks `note1Unlocked` against that stale copy,
  refuses `note-print`, and never offers it again in that session. Without a
  fix the toast appears only after a reload. The fix is one new Desktop method,
  `markTutorialComplete()`, called by `runSuccessTransition` right after its
  save attempt (Requirement 11.11 to 11.18). See "Fresh tutorial finish" under
  Architecture for the verified sequence.
- **Every Note_Unlock_Rule requires Tutorial_Done.** This keeps the notes in
  order for chapter-only saves, and keeps every existing engine/notifier test
  green, because their progress objects never set `tutorialComplete`.
- **The Quest_Engine catch-up fires on every Desktop_Shown_Event.**
  `onDesktopShown` offers every relevant `afterNotification` def regardless of
  whether its Leader was shown. A version 6 save at Chapter_Level 5 would queue
  six "New note" toasts at once on first load after the update. The migration
  therefore records the already-unlocked Note_Quest ids in `shownQuestIds`, which
  is the reason for `PROGRESS_VERSION` 7 (Requirement 10.4, 12.3f).
- **Note_Quests use the kind `learn`.** `activeQuestId` considers only kind
  `quest`, so a note toast never becomes the Active_Quest and never changes the
  idle reminder (Requirement 9.13).
- **`progress.js` keeps importing only `./quests.js` and `./thoughts.js`**
  (checked by `tests/imports.test.js` and `tests/thoughts.wiring.test.js`). The
  note catch-up reads the Note_Quest ids and their Note_Relevance from
  `quests.js`; the Note_Catalog module stays import-free. The unlock rule lives
  in two copies (one in the Note_Catalog, one as Note_Relevance in `quests.js`),
  like the two copies of `chapterLevel` in `files.js` and `quests.js`; a property
  test checks they agree (Requirement 9.2, 12.3d).

### Baseline test result

Before any design work, the full suite was run once with the project's command,
`npm test` (which runs `node --test`), in non-watch mode. It passed:

```
ℹ tests 1136
ℹ pass 1136
ℹ fail 0
ℹ duration_ms ≈ 6221
```

No source or test files were changed to reach this result. This is the green
baseline that Requirement 13 ("every earlier test keeps passing") is measured
against.

## Architecture

### Module graph

New modules (all under existing folders, per Requirement 11.9):

| Module | Kind | Imports |
|---|---|---|
| `src/game/pythonNotesCatalog.js` | pure leaf: Note_Catalog + unlock rule | none |
| `src/apps/pythonNotes.js` | DOM: Notes_Folder_Window + Note_Window | catalog, `renderNotes`, `moveIndex` |
| `src/apps/pythonEditor.js` | DOM: Scratchpad | `handleCodeBoxKeydown`, `STATUS_TEXT`, `RUN_BUTTON_LABEL`, `RETRY_BUTTON_LABEL`, `buildFeedback` from tutorial.js |
| `styles/pythonNotes.css` | styles | imported by `styles/main.css` |

Changed existing modules (additive only):

| Module | Change |
|---|---|
| `src/os/startMenu.js` | `PINNED_APPS` gains a fourth entry `pythonNotes` after `recycle`. `RECOMMENDED_IDS` unchanged. |
| `src/game/quests.js` | Seven Note_Quests appended to `QUEST_CATALOG`; seven Note_Relevance added to `RELEVANCE`; new export `NOTE_QUEST_IDS`. Still no imports. |
| `src/game/progress.js` | `PROGRESS_VERSION` 6 → 7; migration appends Note_Catch_Up_Ids to `shownQuestIds`; new pure export `isCurrentProgress(value)` used by `markTutorialComplete`. Imports unchanged. |
| `src/os/desktop.js` | Registers the `pythonNotes` app; routes the seven Note_File_Names in `openFile`; opens the Notes_Folder_Window, Note_Window, and Scratchpad; refreshes note rows in the Success_Flow; tears them down on destroy/reset. Returns one new method, `markTutorialComplete()` (Requirement 11.11, 11.12). `DESKTOP_FIELDS` and every existing method stay unchanged (Requirement 11.18). |
| `src/os/successTransition.js` | One added step: after the save attempt, call `desktop.markTutorialComplete()` when it is a function, inside try/catch (Requirement 11.13 to 11.16). Saved object, call order, `FADE_MS`, parameters, imports, and return value unchanged. |
| `src/main.js` | Unchanged (Requirement 11.4, 11.18). The existing `noteKeystroke`, `runner`, quest callbacks, and `done.then(() => desktop.markShown())` carry the feature. |

Unchanged on purpose: `src/game/questEngine.js`, `src/os/questNotifier.js`
(Requirement 9.14, 11.18), `src/game/files.js`, `routeOpen`, the Thought_Catalog,
and the Thought_Engine (Requirement 11.7).

```mermaid
graph TD
  subgraph pure["Pure leaf (Node-importable, no DOM)"]
    CAT[pythonNotesCatalog.js]
    Q[quests.js]
    FIL[files.js]
    TH[thoughts.js]
  end
  PROG[progress.js] --> Q
  PROG --> TH
  QE[questEngine.js] --> Q
  DESK[os/desktop.js] --> CAT
  DESK --> PROG
  DESK --> FIL
  DESK --> PNOTES[apps/pythonNotes.js]
  DESK --> PEDIT[apps/pythonEditor.js]
  DESK --> WM[windowManager.js]
  PNOTES --> CAT
  PNOTES --> NOTES[apps/notes.js]
  PEDIT --> TUT[chapters/tutorial.js]
  MAIN[main.js] --> DESK
  MAIN --> SUCC[os/successTransition.js]
  SUCC --> PROG
  SUCC -. "calls desktop.markTutorialComplete() (no import)" .-> DESK
  QN[os/questNotifier.js] --> QE
  QN --> Q
```

`successTransition.js` reaches the Desktop only through the object that its
injected `mountDesktop` returns, so it gains no import (Requirement 11.16).

The Note_Catalog is a pure leaf with no imports, no DOM, no storage, no timers,
so `node --test` imports it directly. `pythonNotes.js` and `pythonEditor.js` are
DOM modules mounted by the Desktop; they never import `scares.js`, `puzzle.js`,
`answerChecker.js`, or `progress.js`, and never touch `localStorage`
(Requirement 7.4, 12.3g).

### How the Desktop wires the app

`mountDesktop` already owns the Window_Manager, the one Python_Runner
(`getRunner()`), the `noteKeystroke` passthrough, the shared dialog layer, and
the Success_Flow. The feature extends it with:

- an app entry `pythonNotes` in `APP_CONFIG` with window id `app:pythonNotes`,
  title "Python Notes", whose renderer mounts the Notes_Folder_Window;
- an `openFile` branch that handles the seven Note_File_Names before `routeOpen`
  (mirroring how `thoughts.txt` is handled today, Requirement 5.8–5.10);
- a `refreshNotesWindow()` call added to the existing `refreshFileStates()` path,
  so a Success_Flow unlock updates an open folder row in place (Requirement
  3.12);
- the Scratchpad opened on demand (from a Note_Window Try_It_Button) using
  `getRunner()`, never a new worker (Requirement 6.16).

- a new returned method `markTutorialComplete()` that the Success_Transition
  calls after it saves `tutorialComplete: true`, so the Session_Progress is not
  stale at the Desktop_Shown_Event (Requirement 11.11 to 11.18).

The Desktop already guards every window open with `if (activeDialog) return`,
which gives Requirement 7.1 (no Python Notes window opens while a Desktop_Dialog
is open) for free, as long as the new openers go through the same guard.

### Fresh tutorial finish: stale session progress and the fix

**Verified sequence today (without the fix).** This was checked against the
code (Requirements, "Findings from the codebase"):

1. `showLock` in `src/main.js` runs the tutorial. Its `onSuccess` calls
   `runSuccessTransition`, which calls `mountDesktop(root)` (the `src/main.js`
   wrapper) **before** `save({ ...load(), tutorialComplete: true })`.
2. The wrapper calls the real `mountDesktop`, which sets
   `let progress = opts.progress || loadProgressFn()`. The stored
   `tutorialComplete` is still `false` at that moment. The wrapper installs the
   Quest_Notifier with `getProgress: () => desktop.getProgress()`, which returns
   that same Session_Progress.
3. Nothing in the session copies the saved flag into the Session_Progress:
   `persist` merges only puzzle patches and saves only `DESKTOP_FIELDS`,
   `refreshFileStates()` without an argument keeps the copy, and
   `setShownThoughtIds` changes only `shownThoughtIds`.
4. After the 2000 ms fade, `done.then` calls `desktop.markShown()`, which fires
   `onDesktopShown` once per Desktop. The Quest_Engine offers `find-diary`, then
   its `afterNotification` followers through `canEnqueue`, which checks
   `isRelevant` against the Session_Progress. `note1Unlocked` needs
   Tutorial_Done, so `note-print` is refused. The catch-up walk in the same
   handler refuses it again.
5. No later event offers `note-print` again in that session: only
   `onDesktopShown` walks `afterNotification` triggers, it fires once per
   Desktop, and `find-diary` cannot be re-offered once shown. The toast appears
   only after a reload. The same stale copy also shows every Note as locked and
   drops `note-variables` to `note-functions` for the rest of the session.

**The fix.** Two additive changes, nothing else:

- `mountDesktop` returns a new method `markTutorialComplete()` that sets
  `tutorialComplete: true` in the Session_Progress only (see Components).
- `runSuccessTransition` calls `desktop.markTutorialComplete()` right after its
  save attempt, in the same synchronous run, before it returns. This happens
  before the fade timer fires, so before `markShown()` and before the
  Quest_Engine checks `note-print`.

The Quest_Engine, the Quest_Notifier, `src/main.js`, and `DESKTOP_FIELDS` stay
unchanged. The Success_Transition stays the only writer of the stored
`tutorialComplete`; the new method saves nothing (Requirement 11.18).

```mermaid
sequenceDiagram
  autonumber
  participant Main as main.js (showLock onSuccess)
  participant ST as runSuccessTransition
  participant D as Desktop (mountDesktop)
  participant Store as Progress_Store
  participant QN as Quest_Notifier
  participant QE as Quest_Engine

  Main->>ST: runSuccessTransition({ mountDesktop, load, save, ... })
  ST->>D: mountDesktop(root)
  D->>Store: loadProgress()
  Store-->>D: tutorialComplete: false (Session_Progress)
  Note over D,QN: wrapper installs Quest_Notifier with getProgress = desktop.getProgress
  ST->>ST: fade starts (opacity 0, FADE_MS 2000)
  ST->>Store: save({ ...load(), tutorialComplete: true })
  ST->>D: markTutorialComplete() (new, try/catch, also after a throwing save)
  Note over D: Session_Progress.tutorialComplete = true. No save, no hook, no focus move
  ST-->>Main: { desktop, done }
  Note over ST: 2000 ms fade timer fires, done resolves
  Main->>D: markShown()
  D->>QN: onDesktopShown
  QN->>QE: desktopShown (progress = Session_Progress)
  QE->>QE: offer find-diary (chapter1Incomplete)
  QE->>QE: offer follower note-print (note1Unlocked is true now)
  Note over QE: queue = [find-diary, note-print]
  QE-->>QN: show find-diary
  QN-->>QN: Quest_Toast "New Quest: Find Mira's diary"
  Note over QN: closed by button or auto-dismiss
  QN->>QE: toastClosed
  QE-->>QN: show note-print (relevance checked again: true)
  QN-->>QN: Quest_Toast "New note: print()"
  QN->>Store: shownQuestIds = ["find-diary", "note-print"]
```

**Why the order cannot flip.** `note-print` enters the queue only in two ways:
as the follower that `offer` appends directly after `find-diary`, or in the
catch-up walk that runs after the `desktopShown` triggers. `find-diary` is the
first Quest_Catalog entry and is offered first. The Quest_Notifier shows one
Quest_Toast at a time from the head of the queue. So "New note: print()" always
comes after the `find-diary` toast, and Shown_Quest_Ids blocks a second showing
(Requirement 9.16).

**Chapter 1 in the same session.** After the fix the Session_Progress holds
`tutorialComplete: true`. The Chapter 1 Success_Flow's `persist` merges
`chapter1Complete: true` with `mergeProgress`, which ORs flags, so both stay
true. When the reward offers `diary-unlocked`, its follower `note-variables`
is relevant and queues after the existing Chapter 1 quests (Requirement 9.17).

**No other behavior changes.** No existing Relevance_Condition, File_Catalog
rule, or `listFiles` result reads `tutorialComplete`. The Thought_Engine offers
`t-desktop` on the Desktop_Shown_Event whatever `tutorialComplete` is. The
Desktop never saves `tutorialComplete`.

### Dependency direction (kept intact)

`progress.js → quests.js, thoughts.js` only. The note catch-up imports the
Note_Quest ids and Note_Relevance from `quests.js` (not from the Note_Catalog),
so `progress.js` gains no new import. `quests.js` keeps importing nothing, so no
cycle forms. The Note_Catalog's unlock rule and the Note_Relevance in
`quests.js` are two copies of one rule, verified equal by a property test
(Requirement 12.3d).

## Components and Interfaces

### Note_Catalog module (`src/game/pythonNotesCatalog.js`)

Pure, frozen, no imports. Exports:

```js
// Frozen list of the seven Notes in order (Requirement 1.1).
export const PYTHON_NOTES;            // ReadonlyArray<Note>
// Note_File_Name -> Note, own properties only, null otherwise (Requirement 1.8).
export function getNote(fileName);    // (string|any) => Note | null
// Note_Status for a Note object and a Progress (Requirement 2.2, 2.3).
export function noteStatus(note, progress); // => "unlocked" | "locked"
// All seven Notes with their status, in order (Requirement 2.2).
export function listNotes(progress);  // => Array<{ note: Note, status }>
// Note_File_Names in order, frozen (helper for the Desktop routing).
export const NOTE_FILE_NAMES;
```

Internal helpers mirror the existing code so behaviour matches exactly:

- `tutorialDone(progress)`: true only when `progress.tutorialComplete === true`,
  reading safely; a throwing getter, missing field, wrong value, or non-object
  all count as not done (copied from `thoughts.js`).
- `chapterLevel(progress)`: the 0–6 chain rule copied verbatim from `files.js`
  (stops at the first flag that is not exactly `true`, a throwing read stops the
  count, a non-object gives 0).
- `noteStatus(note, progress)`: `tutorialDone(progress)` and
  `chapterLevel(progress) >= note.unlockChapter` where `unlockChapter` is 0 for
  the print note (tutorial only) and 1–6 for the chapter notes. Never throws
  (wrapped in try/catch returning `"locked"`).

Because every rule requires `tutorialDone` and uses the monotone
`chapterLevel`, the set of unlocked notes is always a prefix of the catalog
order (Requirement 2.4).

### Notes_Folder_Window and Note_Window (`src/apps/pythonNotes.js`)

Two render functions, both injectable with `doc` for tests and both returning a
small controller so the Desktop can update and tear down.

```js
// Folder listing. Returns { element, update(progress), focusRow(fileName), destroy }.
export function renderPythonNotes(contentEl, {
  progress,           // current Progress (for status)
  onOpenNote,         // (fileName) => void  -> Desktop opens the Note_Window
  onLockedNote,       // (fileName, rowEl) => void -> Desktop opens Not_Available_Dialog
  announce, doc,
});

// One note. Returns { element } (read-only article + Try_It_Button).
export function renderNoteWindow(contentEl, {
  note,               // the Note object
  onTryIt,            // () => void  -> Desktop opens/updates the Scratchpad
  announce, doc,
});
```

The folder reuses the File_Explorer keyboard model: it builds a `role="listbox"`
with `aria-label="Python Notes"`, one row per note in `role="option"`, a single
row in the Tab order (roving `tabindex`), and `moveIndex` from `iconGrid.js` for
ArrowUp/Down/Left/Right/Home/End (rows is the row count, so, as in the
File_Explorer, Left/Right keep the current row in this one-column list). A
single click selects; Enter or double click activates.
Activating an unlocked row calls `onOpenNote(fileName)`;
activating a locked row calls `onLockedNote(fileName, rowEl)`.

Row contents:

- **Unlocked** (Requirement 3.7): the Note title and the status text "Unlocked".
  Accessible name `"<fileName>, <title>, unlocked"`.
- **Locked** (Requirement 3.8): a padlock glyph (an original inline SVG marked
  `aria-hidden="true"`, or the lock glyph already used by the explorer) and the
  text "Solve a puzzle to unlock."; no part of the note content other than the
  Note_File_Name is in the DOM. Accessible name
  `"<fileName>, locked. Solve a puzzle to unlock."`.

`update(progress)` recomputes each row's status and rewrites only the changed
rows, without rebuilding the list or moving focus, so a Success_Flow unlock
updates the row live (Requirement 3.12). The Note content is never injected for a
locked row, so the shared Not_Available_Dialog remains the only path to "open" a
locked note (Requirement 3.8, 3.10, steering: one shared Access Denied dialog).

The Note_Window renders, in order (Requirement 5.1): the title, the explanation
lines, the label "Example", the example code, the label "Output", the example
output, the Try_It_Line, the Closing_Line, then the Try_It_Button. Title,
explanation lines, Try_It_Line and Closing_Line go through the existing
`renderNotes` (Notes_Renderer). Example code and example output render in a
monospace block with every space and line break preserved, written through
`textContent` only (no HTML parsing, no auto-linking; Requirement 5.3, 5.4). The
article is focusable with an accessible name equal to the Note_File_Name
(Requirement 5.5).

### Scratchpad (`src/apps/pythonEditor.js`)

```js
// Returns { element, setCode(text), focusCodeBox, dispose }.
export function renderScratchpad(contentEl, {
  runner,             // the shared PythonRunner (Desktop getRunner())
  noteKeystroke,      // Scare_Gate passthrough from the Desktop
  announce,           // Live_Region (Desktop announce), suppressed while a dialog is open
  isDialogOpen,       // () => boolean, so announcements pause while a Desktop_Dialog is open
  doc,
});
```

Layout: a labelled multi-line Code_Box (`aria-label="Python code"`), a
Run_Button (`RUN_BUTTON_LABEL` = "Run Code"), a status line, and an Output_Area
(`aria-label="Output"`). Behaviour:

- **Keys** go through `handleCodeBoxKeydown` from `tutorial.js`: every key calls
  `noteKeystroke`, Ctrl+Enter runs, Tab moves focus without inserting a tab
  (Requirement 6.5). Keystrokes in the Code_Box count as typing for the
  Scare_Gate because `noteKeystroke` is called (steering: no scares while
  typing).
- **Run** (button or Ctrl+Enter) only when `runner.status === "ready"`: clears
  the Output_Area, then calls `runner.run(codeBox.value)` once with the exact,
  unchanged text (Requirement 6.4). A monotone `runToken` is captured per run.
- **Status subscription** wraps `runner.onStatusChange` the same way
  `connectRunner` does, calling the previous handler first and restoring it on
  `dispose`, so the Puzzle_Dialog's handler is never dropped for any open/close
  order (Requirement 6.12). While status is not `ready`, the Run_Button is
  disabled, Ctrl+Enter is ignored, and the matching `STATUS_TEXT` is shown
  ("Loading Python..." / "Running...") (Requirement 6.6).
- **Results**: `stdout` shows with spaces and line breaks kept; empty `stdout`
  shows "The program printed nothing."; `error`, `timeout`, and `output-overflow`
  show `buildFeedback(err)` (the same Friendly_Messages as the puzzles);
  `load-error` shows `buildFeedback({type:'load-error'})` plus a button labelled
  `RETRY_BUTTON_LABEL` ("Try again") that calls `runner.restart()`; `not-ready`
  and `superseded` change nothing (Requirement 6.7–6.11).
- **Stale guard**: a resolved/rejected run whose `runToken` is no longer current
  (window closed, a newer run started, or a Try_It_Button replaced the code)
  changes nothing (Requirement 6.13).
- **No answer logic, no persistence**: never calls `checkOutput`/`checkAnswer`,
  shows no hint, writes nothing to `localStorage` or Progress (Requirement 6.14).
- **Announcements**: on finish, announce the Output_Area text once, or
  "The program printed <n> lines." when that text exceeds 500 characters;
  announce `loading` and `ready` status once each, never `running`; make no
  Live_Region announcement while a Desktop_Dialog is open (Requirement 7.2,
  8.3, 8.4).

`setCode(text)` replaces the Code_Box value exactly, clears the Output_Area, and
invalidates any in-flight run (so a late result is ignored); the Desktop uses it
for the Try_It_Button prefill into an already-open Scratchpad (Requirement 5.7,
6.13).

### Desktop wiring (`src/os/desktop.js`)

- `APP_CONFIG.pythonNotes = { id: 'app:pythonNotes', title: 'Python Notes' }`.
- `openApp('pythonNotes')` opens or focuses the Notes_Folder_Window and reports
  the new open through the existing `onAppOpened('pythonNotes')`; the
  Quest_Engine queues nothing for that app id because no quest has an
  `appOpened` trigger for it (Requirement 11.3).
- `openFile(fileName)`: if `getNote(fileName)` is non-null, handle it here before
  `routeOpen` (like `thoughts.txt`): when unlocked, open/focus the Note_Window;
  when locked, open the Not_Available_Dialog of Requirement 3.10. Every other id
  (including `thoughts.txt`, the Story_Files, unknown ids) keeps its current
  result (Requirement 5.8–5.10).
- The Not_Available_Dialog reuses `openUnavailableDialog`-style construction on
  the shared `openUnlockDialog` with title "Not available yet", message
  "<fileName> is not available yet." and the line "Solve a puzzle to unlock.".
  On close it returns focus to the row that opened it (Requirement 3.11).
- `refreshFileStates()` also calls the folder controller's `update(progress)` so
  an open folder updates live after a Success_Flow (Requirement 3.12). The
  Success_Flow itself is unchanged: no new hook, same steps and order
  (Requirement 11.1, 11.2).
- `destroy()` and the "Reset game" path close the Notes_Folder_Window, every
  Note_Window and the Scratchpad, ignore later Run_Results (via the stale
  guard), and keep no Python Notes state (Requirement 11.5).
- New returned method `markTutorialComplete()` (the Tutorial_Session_Update,
  Requirement 11.11, 11.12):

  ```js
  // Sets tutorialComplete in the Session_Progress only. Never saves (the
  // Success_Transition saves), fires no hook, moves no focus. No-op after destroy.
  function markTutorialComplete() {
    if (destroyed) return;
    try {
      progress = isCurrentProgress(progress)
        ? mergeProgress(progress, { tutorialComplete: true })
        : { ...progress, tutorialComplete: true }; // plain copy, like setShownThoughtIds
    } catch {
      return; // a hostile session object: keep it as it is
    }
    try { if (notesFolder) notesFolder.update(progress); } catch { /* display only */ }
  }
  ```

  - For a valid Session_Progress, the result equals
    `mergeProgress(sessionProgress, { tutorialComplete: true })`. For any other
    session object, a plain copy with `tutorialComplete: true` keeps every
    other field, so an unusual object is never replaced with defaults.
  - "Valid" uses a new pure export of `src/game/progress.js`,
    `isCurrentProgress(value)`: true exactly when `value` is a plain object with
    `version === PROGRESS_VERSION` and the version 7 fields, the same test
    `mergeProgress` applies internally (today `validV6OrDefault`). It never
    throws (a throwing read gives `false`). This adds one name to the existing
    `progress.js` import line of `desktop.js`. `progress.js` itself gains no
    import (Requirement 10.12), and no existing test lists the `progress.js`
    exports.
  - Saves nothing and does not call `persist`. `DESKTOP_FIELDS` stays
    unchanged, so the Desktop never writes `tutorialComplete`.
  - Fires no hook and moves no focus. If the Notes_Folder_Window is open, it
    calls the folder controller's `update(progress)`, so `01_print.txt` turns
    unlocked in place (Requirement 3.12).
  - After `destroy()` it returns without changing anything or throwing.
  - It is added to the object `mountDesktop` returns. No existing returned key
    changes.

### Success_Transition change (`src/os/successTransition.js`)

One step is added after the existing save block. Everything else stays as it is
(Requirement 11.13 to 11.16):

```js
  // The desktop is displayed now, so record completion.
  try {
    save({ ...load(), tutorialComplete: true });
  } catch {
    // Persistence failures are ignored.
  }

  // New: the Desktop mounted before the save, so tell its session copy too.
  // Runs even when the save threw. A missing or throwing method changes nothing.
  try {
    if (desktop && typeof desktop.markTutorialComplete === 'function') {
      desktop.markTutorialComplete();
    }
  } catch {
    // Session update failures are ignored; the fade and timer go on.
  }
```

- The call runs in the same synchronous run, after the save attempt, before
  the `done` promise is built and before the function returns. `markShown()`
  can only run after the `FADE_MS` timer, so the Session_Progress already holds
  `tutorialComplete: true` at the Desktop_Shown_Event (Requirement 11.13,
  11.17).
- When `save` throws, the call still happens, so the Notes and Note_Quests work
  for the rest of the session, the same way the Desktop already stays unlocked
  for the session when storage is blocked (Requirement 11.14).
- A Desktop without the method (for example the fake `{ element, destroy }` in
  `tests/screens.test.js`) or a method that throws leaves the fade, the timer,
  and the `{ desktop, done }` result exactly as before (Requirement 11.15).
- The saved object `{ ...load(), tutorialComplete: true }`, the call order
  (feedback text, announce, chime, Desktop mount, fade start, save), `FADE_MS`,
  the parameters, the imports, and the return value stay the same. The header
  comment may mention the new step (Requirement 11.16).

### Pinned app and icon (`src/os/startMenu.js`, taskbar, desktop)

`PINNED_APPS` gains a fourth frozen entry after `recycle`:

```js
Object.freeze({ id: 'pythonNotes', label: 'Python Notes', glyph: <inline-SVG-or-glyph> })
```

The Desktop icon grid, the Taskbar pinned app buttons, and the Start_Menu Pinned
section are all built from `PINNED_APPS`, so each automatically gains the fourth
entry (Requirement 3.1, 3.2). The Start_Menu Recommended list is driven by the
separate `RECOMMENDED_IDS`, which is unchanged, so it stays at its four files
(Requirement 3.4). The Python_Notes_Icon is an original inline SVG built in code,
marked `aria-hidden="true"`, with no image/font file and no Microsoft or Python
logo (Requirement 3.3). Because the existing icon markup renders `app.glyph` as
`textContent` in a span, the icon is provided as a small inline-SVG builder used
by the Desktop/taskbar/start-menu icon slots for this app, keeping the three
existing entries' glyphs unchanged.

### Quest wiring (`src/game/quests.js`)

Seven Note_Quests appended to `QUEST_CATALOG` in order, each kind `learn`, each
an `afterNotification` follower of an existing quest, each with an `openFile`
action and a Note_Relevance (see Data Models). `NOTE_QUEST_IDS` exported as a
frozen list in catalog order. Seven Note_Relevance functions added to
`RELEVANCE`, each returning the same boolean as the Note_Unlock_Rule of the note
its quest opens, reading progress safely (Requirement 9.1, 9.2, 9.5). The
Quest_Engine and Quest_Notifier are not touched (Requirement 9.14).

## Data Models

### Note

```js
/**
 * @typedef {Object} Note
 * @property {string}   id            // "print", "variables", ... unique
 * @property {string}   fileName      // "01_print.txt", ... unique
 * @property {number}   unlockChapter // 0 for the tutorial note, 1..6 for chapters
 * @property {string}   title
 * @property {string[]} explanation   // explanation lines
 * @property {string[]} exampleCode   // example code lines (4-space indent, no tabs)
 * @property {string[]} exampleOutput // expected stdout lines (no trailing newline here)
 * @property {string}   tryItLine
 * @property {string}   closingLine
 */
```

`unlockChapter` is 0 for `01_print.txt` (Tutorial_Done only) and 1..6 for the
rest, so `noteStatus` is `tutorialDone(p) && chapterLevel(p) >= unlockChapter`.
Example_Stdout (what the Python_Runner returns) is
`exampleOutput.join("\n") + "\n"`.

The catalog is deeply frozen (object, each field, nested arrays), so no
assignment changes a note or the list (Requirement 1.6). Each note has 4–8 lines
of explanation + tryItLine + closingLine together, each line ≤ 100 chars, and
1–6 example code lines (Requirement 1.5).

### The seven Notes (exact content)

All example code and example output are verbatim from Requirement 1.3 (indented
lines use exactly four spaces, no tab characters). The example output below is
shown as lines; the runner adds one trailing newline per line. The explanation,
Try_It, and Closing lines are the proposed wording of Requirement 1.4.

**1. `01_print.txt` — "print() shows text"** (unlockChapter 0)

- Explanation:
  - "print() shows text on the screen."
  - "Put the text inside quotation marks, inside the brackets."
  - "Each print() starts a new line."
- Example code:
  ```python
  print("Hello from the laptop")
  print("Halloween is coming")
  ```
- Example output: `Hello from the laptop` / `Halloween is coming`
- Try it: "Change the words inside the quotes, then run it."
- Closing: "Every program I ever wrote started with one print(). - M"

**2. `02_variables.txt` — "Variables store values"** (unlockChapter 1)

- Explanation:
  - "A variable is a name that holds a value."
  - "The = sign stores the value on the right in the name on the left."
  - "Use the name without quotes to get the value back."
- Example code:
  ```python
  pumpkin = "orange"
  count = 3
  print(pumpkin)
  print(count)
  ```
- Example output: `orange` / `3`
- Try it: "Store your own word in pumpkin and run it again."
- Closing: "Names matter. Give your variables good ones. - M"

**3. `03_slicing.txt` — "Strings and slicing"** (unlockChapter 2)

- Explanation:
  - "A string is text: a sequence of characters."
  - "word[0] is the first character. Counting starts at 0."
  - "word[1:4] takes the characters from index 1 up to, but not including, 4."
  - "word[::-1] reads the whole string backwards."
- Example code:
  ```python
  word = "lantern"
  print(word[0])
  print(word[1:4])
  print(word[::-1])
  ```
- Example output: `l` / `ant` / `nretnal`
- Try it: "Put a name of your own in word and read it backwards."
- Closing: "Some things only make sense when you read them the other way. - M"

**4. `04_lists.txt` — "Lists and indexing"** (unlockChapter 3)

- Explanation:
  - "A list holds items in order, inside square brackets."
  - "Counting starts at 0, so the first item is [0]."
  - "[1] is the second item, and [-1] is the last one."
  - "len() tells you how many items a list has."
- Example code:
  ```python
  candles = ["red", "white", "black"]
  print(candles[0])
  print(candles[-1])
  print(len(candles))
  ```
- Example output: `red` / `black` / `3`
- Try it: "Add a fourth color to the list and print it."
- Closing: "I keep lists of everything. People, dates, files. - M"

**5. `05_loops.txt` — "for loops"** (unlockChapter 4)

- Explanation:
  - "A for loop repeats code once for each item in a list."
  - "The loop variable holds the current item."
  - "The indented lines under the for line run each time."
- Example code:
  ```python
  total = 0
  for step in [1, 2, 3]:
      total = total + step
      print(step)
  print("total:", total)
  ```
- Example output: `1` / `2` / `3` / `total: 6`
- Try it: "Put more numbers in the list and see the total grow."
- Closing: "Patience is just a loop that doesn't give up. - M"

**6. `06_if_else.txt` — "if and else"** (unlockChapter 5)

- Explanation:
  - "if runs its indented block only when the condition is True."
  - "else runs when the condition is False."
  - "== checks if two values are equal. One = stores a value."
- Example code:
  ```python
  moon = "full"
  if moon == "full":
      print("Stay inside")
  else:
      print("Go for a walk")
  ```
- Example output: `Stay inside`
- Try it: "Change moon to \"new\" and run it again."
- Closing: "Every choice I made started with an if. - M"

**7. `07_functions.txt` — "Functions and return"** (unlockChapter 6)

- Explanation:
  - "def makes a function: a named block of code you can use again."
  - "The names in the brackets are parameters. They hold the values you pass in."
  - "return sends a result back to the code that called the function."
- Example code:
  ```python
  def greet(name):
      return "Hello, " + name
  print(greet("Iris"))
  print(greet("Tomas"))
  ```
- Example output: `Hello, Iris` / `Hello, Tomas`
- Try it: "Call greet() with your own name."
- Closing: "Write it once, use it forever. That's what I wanted my work to be. - M"

**Content-rule compliance (Requirement 4).** None of the note text contains a
puzzle's Starter_Code as a substring, nor a Chapter_Puzzle Answer_Code
(case-insensitive), nor a Chapter_Puzzle Answer_Text as a whole word/phrase
("I think someone is following me", "n_corvin", "Daniel Corvin",
"designs/hallowin_draft.png", "ALERT", "login from mira-laptop"). No example line
equals a Starter_Code line after trimming except `else:`. No `___` placeholder.
No Brand_Words, Dark_Words, or Threat_Words as whole words (the explanations say
"indented block", never "loop body" or "function body", so the banned word
"body" never appears). No "F12" or "console"; no "debugger", "outerWidth", or
"outerHeight". No HTML and no link. No text matches the
Tutorial_Answer_Code_Pattern `print\s*\(\s*(?:"open"|'open')\s*\)`, and no
Example_Stdout equals "open" after the Tutorial_Answer_Checker normalization. The
word "open" is allowed in prose (titles, explanations, Try_It, Closing) and does
not appear in any example that would trip Requirement 4.12/4.13.

### Note_Quests (appended to `QUEST_CATALOG`)

Exact definitions, in this order (Requirement 9.1):

| id | kind | title | text | trigger | action | relevance |
|---|---|---|---|---|---|---|
| `note-print` | learn | "New note: print()" | "Mira left a note about this." | `{ type: "afterNotification", afterId: "find-diary" }` | `{ type: "openFile", fileId: "01_print.txt" }` | `note1Unlocked` |
| `note-variables` | learn | "New note: variables" | "Mira left a note about this." | `afterId: "diary-unlocked"` | `openFile 02_variables.txt` | `note2Unlocked` |
| `note-slicing` | learn | "New note: slicing" | "Mira left a note about this." | `afterId: "messages-unlocked"` | `openFile 03_slicing.txt` | `note3Unlocked` |
| `note-lists` | learn | "New note: lists" | "Mira left a note about this." | `afterId: "contacts-unlocked"` | `openFile 04_lists.txt` | `note4Unlocked` |
| `note-loops` | learn | "New note: for loops" | "Mira left a note about this." | `afterId: "private-unlocked"` | `openFile 05_loops.txt` | `note5Unlocked` |
| `note-if-else` | learn | "New note: if and else" | "Mira left a note about this." | `afterId: "door-log-unlocked"` | `openFile 06_if_else.txt` | `note6Unlocked` |
| `note-functions` | learn | "New note: functions" | "Mira left a note about this." | `afterId: "trace-unlocked"` | `openFile 07_functions.txt` | `note7Unlocked` |

Each passes `validateQuestDefinition` (kind `learn` is already a valid
`QUEST_KINDS` value; `afterNotification` and `openFile` are already valid; titles
and texts contain no HTML, link, Brand/Dark/Threat word, "F12", or "console").
All are deeply frozen by the existing `deepFreeze` wrapper.
`NOTE_QUEST_IDS = Object.freeze(["note-print", ..., "note-functions"])`.

### Note_Relevance (added to `RELEVANCE` in `quests.js`)

Seven functions `note1Unlocked`..`note7Unlocked`, each the Note_Unlock_Rule of
the note its quest opens, using the `chapterLevel` and a local `tutorialDone`
already defined in `quests.js` (a `tutorialDone` helper is added, mirroring
`thoughts.js`):

```js
note1Unlocked: (p) => tutorialDone(p),                        // 01_print
note2Unlocked: (p) => tutorialDone(p) && chapterLevel(p) >= 1, // 02_variables
note3Unlocked: (p) => tutorialDone(p) && chapterLevel(p) >= 2, // 03_slicing
note4Unlocked: (p) => tutorialDone(p) && chapterLevel(p) >= 3, // 04_lists
note5Unlocked: (p) => tutorialDone(p) && chapterLevel(p) >= 4, // 05_loops
note6Unlocked: (p) => tutorialDone(p) && chapterLevel(p) >= 5, // 06_if_else
note7Unlocked: (p) => tutorialDone(p) && chapterLevel(p) === 6, // 07_functions
```

`chapterLevel(p) >= 6` and `=== 6` are equivalent (6 is the maximum), matching
`noteStatus` for `unlockChapter 6`. These are the second copy of the rule; a
property test checks each equals its `noteStatus` for any Progress (Requirement
9.2, 12.3d). Existing engine/notifier tests use progress objects without
`tutorialComplete`, so every Note_Relevance is false in them and no Note_Quest
becomes relevant, keeping those tests green.

### Progress version 7 and the note catch-up

`PROGRESS_VERSION` becomes 7. `PROGRESS_KEYS`, their order, and every default
value stay the same (only the `version` number changes). A valid version 7 save
is exactly a valid version 6 save with `version: 7`
(`hasValidV7Fields === hasValidV6Fields` on the fields). Migration:

- A valid version 7 save: return a cleaned copy (ids normalized) with no added
  catch-up ids (Requirement 10.3).
- A valid version 1–6 save: apply the existing per-version migration rules
  (`shownThoughtIds` set by the existing thought catch-up for v1–v5, kept as
  stored for v6), set `version` to 7, then append to `shownQuestIds` every
  Note_Catch_Up_Id not already present, in Quest_Catalog order (Requirement 10.4,
  10.5, 10.6).
- Anything else: default Progress, never throwing (Requirement 10.7, 10.8).

Note_Catch_Up_Ids are computed from the migrated Progress: for each Note_Quest in
`NOTE_QUEST_IDS` order, include its id when the note it opens is unlocked by the
Note_Unlock_Rule. The migration reads this through `quests.js` (the Note_Relevance
and `NOTE_QUEST_IDS`), so `progress.js` imports nothing new. Because every rule
requires Tutorial_Done, a migrated save with chapter flags but no
`tutorialComplete` catches up nothing, so no Note_Quest is recorded for it. A
save at Chapter_Level N with Tutorial_Done records the first N+1 Note_Quest ids,
so the Desktop_Shown_Event catch-up queues none of them (Requirement 12.3f).

`mergeProgress` keeps its existing per-field rules including the ordered union of
`shownQuestIds` (Requirement 10.10). Reset keeps only `calmMode`, so every note
locks again and every Note_Quest can show again (Requirement 10.11). Deserialize
then serialize equals serialize alone for any valid v7 Progress (Requirement
10.9). The module keeps importing only `./quests.js` and `./thoughts.js`
(Requirement 10.12). No Scratchpad code, Run_Result, or window state is saved
(Requirement 10.13). `teamRestore.js` is unaffected: it reads `endingChosen`
through `deserializeProgress`, which now returns v7 but with the same
`endingChosen`, so its result is unchanged for every stored value (Requirement
10.14).

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all
valid executions of a system — essentially, a formal statement about what the
system should do. Properties serve as the bridge between human-readable
specifications and machine-verifiable correctness guarantees.*

Python Notes is partly a pure-logic feature (the Note_Catalog unlock rule, the
Note_Relevance, the Scratchpad's code forwarding, the Progress migration) and
partly a UI feature (the folder window, the note window, the styles). The
pure-logic parts carry universal "for all inputs" statements and are covered by
the property-based tests below. The UI/DOM and static parts are covered by
example-based unit tests and integration-style fake-DOM tests in the Testing
Strategy, because they have no meaningful "for all inputs" statement (rendering
a fixed catalog, a fixed window layout, fixed CSS).

Each property below is implemented by a single fast-check property test in its
own file, with `numRuns >= 100`, tagged
`Feature: hallowin-python-notes, Property N: <text>`.

### Property 1: Note status matches the unlock-rule oracle

*For all* Progress values — including `fc.anything()`, records with arbitrary
`tutorialComplete` and chapter-flag values, objects with throwing getters, and
Proxies whose traps throw — and for every Note in the catalog, `noteStatus(note,
progress)` equals an independent oracle (`tutorialDone(progress) &&
chapterLevel(progress) >= note.unlockChapter`), and no call throws. The oracle
depends only on `tutorialComplete` and the six chapter flags, so this also shows
the rule ignores every other field.

**Validates: Requirements 2.1, 2.2, 2.3, 2.5**

### Property 2: Unlocked notes form a prefix of the catalog order

*For all* Progress values, the statuses from `listNotes(progress)` are a run of
`unlocked` followed by a run of `locked`, with no locked note appearing before an
unlocked note. A note is never unlocked while an earlier note is locked.

**Validates: Requirements 2.4**

### Property 3: Note_Relevance equals the Note_Unlock_Rule

*For all* Progress values (including the hostile inputs of Property 1), each
Note_Relevance function `note1Unlocked`..`note7Unlocked` in `quests.js` returns
the same boolean as `noteStatus(note, progress) === "unlocked"` for the note its
Note_Quest opens, and never throws. This checks the two independent copies of the
rule agree.

**Validates: Requirements 9.2**

### Property 4: The Scratchpad forwards code unchanged and ignores stale results

*For all* strings placed in the Code_Box — empty text, spaces, tabs, line breaks,
quotes, backslashes, and non-ASCII characters, set either by typing or by a
Try_It_Button prefill — each run (triggered by the Run_Button or by Ctrl+Enter
while the fake runner is `ready`) passes exactly that string, unchanged, to the
fake Python_Runner `run` exactly once; and any Run_Result that arrives after the
Scratchpad closed, after a newer run started, or after a Try_It_Button replaced
the code changes nothing in the Output_Area.

**Validates: Requirements 6.4, 6.13**

### Property 5: Migration keeps every field and catches up note quests without flooding

*For all* valid version 1–6 saves, `migrateProgress` returns a valid version 7
Progress that keeps every existing field, sets `shownThoughtIds` by the existing
thought rules (catch-up for v1–v5, kept as stored for v6), and sets
`shownQuestIds` to the cleaned stored ids followed by exactly the missing
Note_Catch_Up_Ids computed by an independent oracle of the Requirement 2.1 table,
in Quest_Catalog order; *for all* valid version 7 saves, migration adds no
catch-up ids; and *for all* other inputs, migration returns default Progress
without throwing. Consequently, *for all* valid version 1–6 saves, a fresh
Quest_Engine state built from the migrated `shownQuestIds` queues no Note_Quest
on the Desktop_Shown_Event.

**Validates: Requirements 10.4, 10.5, 10.6, 10.8, 12.3**

### Property 6: Version 7 progress round-trips

*For all* valid version 7 Progress, deserializing then serializing produces the
same string as serializing alone (`serialize(deserialize(serialize(p))) ===
serialize(p)`).

**Validates: Requirements 10.9**

### Property 7: markTutorialComplete changes only tutorialComplete in the session copy

*For any* Session_Progress passed to `mountDesktop` as `opts.progress` (any
valid version 7 Progress, and unusual plain objects with extra keys, missing
keys, or wrongly typed fields), calling `markTutorialComplete()` leaves
`desktop.getProgress()` equal to `mergeProgress(p, { tutorialComplete: true })`
when `isCurrentProgress(p)` holds, and equal to `{ ...p, tutorialComplete: true }`
otherwise. Every field other than `tutorialComplete` keeps its value, the call
makes zero `saveProgress` calls, fires zero Desktop hooks, and leaves
`document.activeElement` unchanged. When a generated flag says the Desktop was
destroyed first, the call returns without throwing and `getProgress()` is
unchanged.

**Validates: Requirements 11.11, 11.12**

## Error Handling

- **Hostile Progress.** `noteStatus`, `listNotes`, and every Note_Relevance wrap
  their reads in try/catch and treat any failure (throwing getter, throwing
  Proxy trap, non-object) as "locked"/not-unlocked, never throwing (Requirement
  2.3, 9.2). This mirrors the existing `chapterLevel` and `tutorialDone` guards.
- **Migration.** `migrateProgress` is pure and total: invalid data, versions
  newer than 7, and throwing inputs all return default Progress (Requirement
  10.7, 10.8). `loadProgress` applies the reduced-motion Calm_Mode default on the
  fallback path, as today.
- **Python_Runner outcomes in the Scratchpad.** `error`, `timeout`, and
  `output-overflow` show the shared Friendly_Messages via `buildFeedback`;
  `load-error` shows its message plus a "Try again" button calling
  `runner.restart()`; `not-ready` and `superseded` are ignored (Requirement
  6.9–6.11). The status subscription restores the previous `onStatusChange` on
  dispose so the Puzzle_Dialog never loses updates (Requirement 6.12).
- **Stale results.** A per-run `runToken` guards against a result arriving after
  the window closed, a newer run started, or a Try_It prefill replaced the code;
  such a result changes nothing (Requirement 6.13).
- **Desktop isolation.** A throwing renderer or injected callback must not break
  the Desktop or other windows; the Desktop already wraps hook calls in
  try/catch (`fireHook`) and window cleanup in try/catch (Window_Manager
  `removeController`), and the new openers reuse those paths (Requirement 11.6).
- **Dialog guard.** Every Python Notes opener checks `if (activeDialog) return`
  and the Scratchpad suppresses Live_Region announcements while a Desktop_Dialog
  is open (Requirement 7.1, 7.2).
- **Session update in the Success_Transition.** The save and the
  `markTutorialComplete()` call sit in separate try/catch blocks, so a throwing
  save still updates the session copy, and a missing or throwing method still
  lets the fade, the `FADE_MS` timer, and the `{ desktop, done }` result run as
  today (Requirement 11.14, 11.15). Inside the method, a hostile session object
  whose spread throws is kept as it is, and a throwing folder `update` is
  ignored because it is display only. After `destroy()` the method is a no-op
  (Requirement 11.12).
- **Storage.** The feature saves no Scratchpad state and adds no field; existing
  `saveProgress`/`loadProgress` error handling (blocked or full storage) is
  unchanged (Requirement 10.13).

## Testing Strategy

The feature uses a dual approach: fast-check property tests for the universal
rules (Properties 1–7), and example-based unit/integration tests for the fixed
catalog, the DOM windows, the styles, and the wiring. Property-based testing is
appropriate for the pure logic (unlock rule, relevance, code forwarding,
migration) because those have large input spaces and clear "for all inputs"
statements. It is **not** appropriate for the window rendering, the CSS, or the
fixed seven-note catalog content, which are covered by example and snapshot-style
checks instead (rendering a fixed layout, scanning fixed strings and CSS has no
meaningful "for all inputs" statement). All tests run under `npm test`
(`node --test`) in a single, non-watch run with no browser, Pyodide, storage, or
real timers; DOM tests use the shared `tests/fakeDom.js`, runner tests use a fake
Python_Runner, and quest-sequencing tests use the existing `tests/questSim.js`.

### Property tests (one per file, `numRuns >= 100`)

| File (new) | Property | Validates |
|---|---|---|
| `tests/pythonNotes.status.property.test.js` | P1 status = oracle, never throws | 2.1, 2.2, 2.3, 2.5 |
| `tests/pythonNotes.prefix.property.test.js` | P2 unlocked notes are a prefix | 2.4 |
| `tests/pythonNotes.relevance.property.test.js` | P3 Note_Relevance = unlock rule | 9.2 |
| `tests/pythonNotes.scratchpad.property.test.js` | P4 forwards exact code once, ignores stale | 6.4, 6.13 |
| `tests/progress.v7.migrate.property.test.js` | P5 migration keeps fields, catches up, no flood | 10.4, 10.5, 10.6, 10.8, 12.3 (c.f) |
| `tests/progress.v7.roundtrip.property.test.js` | P6 v7 round trip | 10.9 |
| `tests/pythonNotes.markTutorialComplete.property.test.js` | P7 session update changes only `tutorialComplete`, matches `mergeProgress` or the plain-copy oracle, no save, no hook, no focus move, no-op after destroy | 11.11, 11.12 |

Property 7 mounts the real `mountDesktop` on `tests/fakeDom.js` with
`opts.progress` set to the generated value, a counting `saveProgress`, counting
hook callbacks, and a fake runner. It is an extra property beyond the six that
Requirement 12.3 lists; it follows the same rules of Requirement 12.4.

Each property test is tagged with a header comment in the existing style, e.g.
`// Feature: hallowin-python-notes, Property 1: <text>` and `**Validates:
Requirements ...**`, and uses fast-check (already a dev dependency; no PBT is
written from scratch). Generators reuse the hostile-input patterns of the
existing progress/quest property tests (`fc.anything()`, records with arbitrary
flags, throwing getters, throwing Proxies).

### Example-based unit tests (new files)

- `tests/pythonNotes.catalog.test.js` — Requirement 12.2a: exact ids, file
  names, order, unlock chapters, titles, example code and output (1.1, 1.3);
  unique ids/file names; line counts and lengths (1.5); deep freeze (1.6); no
  imports (1.7, static); `getNote` on file names, unknown strings, `"__proto__"`,
  `"constructor"`, non-strings (1.8).
- `tests/pythonNotes.content.test.js` — Requirement 12.2b: every Note_Text scanned
  for Starter_Code, Chapter_Puzzle Answer_Code (case-insensitive), Chapter_Puzzle
  Answer_Text (whole word/phrase), Starter_Code lines other than `else:`, `___`,
  Brand/Dark/Threat words, "F12"/"console", "debugger"/"outerWidth"/"outerHeight",
  HTML/link (4.1–4.9, 4.11); and the tutorial-answer rules (4.12–4.14): no
  Tutorial_Answer_Code_Pattern match in any Note_Text; `checkAnswer` rejects each
  Example_Stdout with and without its last newline; the pattern matches
  `print("open")`, `print('open')`, `print( "open" )`, `print ("open")` and not
  `print("OPEN")`, `print("opened")`, or "Double click a note to open it."; and
  "open" is allowed in prose.
- `tests/pythonNotes.output.test.js` — Requirement 12.2c: each example output
  equals an independent JavaScript model of its example code (e.g.
  `Array.from("lantern").reverse().join("")` for `03_slicing.txt`), lines joined
  by newlines.
- `tests/pythonNotes.folder.test.js` — Requirement 12.2d: folder on the fake DOM
  at each Chapter_Level 0–6 with and without Tutorial_Done — row order, unlocked
  rows (title + "Unlocked"), locked rows (padlock + "Solve a puzzle to unlock."),
  accessible names, keyboard model (Arrow/Home/End/Enter/double click/single-click
  select), Not_Available_Dialog for a locked row with focus return, and the live
  update after a Success_Flow.
- `tests/pythonNotes.window.test.js` — Requirement 12.2e: Note_Window part order,
  monospace code with kept spaces, `textContent` only, accessible name, and the
  Try_It_Button prefill into a closed and an already-open Scratchpad (output
  cleared, focus in the Code_Box).
- `tests/pythonNotes.scratchpad.test.js` — Requirement 12.2f: Scratchpad with a
  fake runner — run by button and Ctrl+Enter, exact code passed, Tab focus,
  `noteKeystroke` on every key, disabled Run_Button while loading/running,
  `stdout` with kept spaces, empty-output text, `error` (with and without a line
  number), `timeout`, `output-overflow` messages, `load-error` text with "Try
  again" calling `restart`, `not-ready`/`superseded` ignored, stale results
  ignored after close/newer run/prefill, the Requirement 8.3/8.4 announcements, no
  announcement while a Desktop_Dialog is open, and the Puzzle_Dialog status
  updates kept for both open and close orders.
- `tests/pythonNotes.scratchpad.static.test.js` — Requirement 12.2g: the
  `pythonEditor.js` module never calls `checkOutput`, `checkAnswer`, `canFire`,
  `fireScare`, `registerScare`; never imports `scares.js`, `puzzle.js`,
  `answerChecker.js`, or `progress.js`; never references `localStorage`.
- `tests/pythonNotes.apps.test.js` — Requirement 12.2h: four Pinned_Apps in
  order; fourth Desktop icon, Taskbar button, and Start_Menu button named "Python
  Notes" with an inline SVG icon marked `aria-hidden="true"`; unchanged
  Recommended list; Notes_Folder_Window open-and-focus behaviour.
- `tests/pythonNotes.openFile.test.js` — Requirement 12.2i: `openFile` for each
  Note_File_Name unlocked and locked, and unchanged results for `thoughts.txt`, a
  Story_File, and an unknown id.
- `tests/pythonNotes.dialogGuard.test.js` — Requirement 12.2j / 7.1: with each
  kind of Desktop_Dialog open, no Python Notes window opens and no Code_Box
  changes.
- `tests/pythonNotes.quests.test.js` — Requirement 12.2k: the exact Note_Quest
  definitions (9.1), validation, freezing, `NOTE_QUEST_IDS`; `note-print` queued
  after `find-diary` on a fresh save; each chapter's Note_Quest queued after the
  existing quests of its Success_Flow event; each note quest shown once across a
  reload; the reload catch-up (9.8); the Quest_Toast action opening the
  Note_Window; and no Note_Quest queued after a migrated v1–6 save's
  Desktop_Shown_Event at every Chapter_Level (via `questSim`).
- `tests/progress.v7.test.js` — Requirement 12.2l: `PROGRESS_VERSION` is 7,
  unchanged key order and defaults, the note catch-up for one valid v1, v3, v5,
  and v6 save each (literal expected `shownQuestIds`), a v6 save without
  Tutorial_Done (no catch-up), a save with chapter flags out of order, a valid v7
  save with no catch-up, a newer version 8 (defaults), and Reset (every note
  relocks, note quest ids leave `shownQuestIds`).
- `tests/pythonNotes.styles.test.js` — Requirement 12.2m: every font size in
  `styles/pythonNotes.css` is at least 1rem, a system monospace stack for code
  and output, contrast ≥ 4.5:1 for the declared text/background pairs (status
  text, locked row text, focus indicator), no animation or transition under
  `.calm-mode` and under `prefers-reduced-motion: reduce`, and the `@import` from
  `styles/main.css`.
- `tests/pythonNotes.layout.test.js` — Requirement 12.2n: the Notes_Folder_Window,
  a Note_Window, and the Scratchpad opened through the Window_Manager fit inside
  the Work_Area at 1280x720, 1366x768, 1600x900, and 1920x1080; at 1280x720 the
  Scratchpad shows the Code_Box, Run_Button, status line, and at least four
  Output_Area lines without page scroll.
- `tests/pythonNotes.wiring.test.js` — Requirement 11: `onAppOpened('pythonNotes')`
  fires on a new folder open and the engine queues nothing for it; the
  Success_Flow fires no new hook (existing hook-order tests remain the guard); a
  throwing renderer/callback leaves the Desktop and other windows working; no new
  file under `assets/`; new code in the correct folders.
- `tests/pythonNotes.tutorialFlow.test.js` (required) — Requirement 12.2o and
  12.2p, Requirement 9.16, 9.17, 11.11 to 11.17.
  - **Setup (12.2o).** One fake store shared by every `load` and `save`, fresh
    save. The real `runSuccessTransition` gets a `mountDesktop` built like the
    `src/main.js` wrapper: the real `mountDesktop` of `src/os/desktop.js` with a
    fake Python_Runner, plus the real `installQuestNotifier` with
    `getProgress: () => desktop.getProgress()`, on `tests/fakeDom.js`, with a
    fake clock and timer queue. No browser, Pyodide, real storage, or real
    timers. The test calls `desktop.markShown()` after the fade timer, as
    `done.then` does in `src/main.js`.
  - **Integration checks (12.2o):** the Desktop mounts while the stored
    `tutorialComplete` is still `false`; after `runSuccessTransition` returns,
    the store and `desktop.getProgress()` both have `tutorialComplete: true`;
    after the fade and `markShown`, the `find-diary` toast shows first; after it
    closes (case A: close button, case B: auto-dismiss), "New note: print()"
    shows in the same session with no reload and no second Desktop; it shows
    exactly once through later `tick`, `activity`, and dialog events; the stored
    Shown_Quest_Ids end as `["find-diary", "note-print"]`; the
    Notes_Folder_Window shows `01_print.txt` as unlocked; solving Chapter 1 with
    the fake runner shows "New note: variables" after the existing Chapter 1
    toasts.
  - **Method checks (12.2p):** `markTutorialComplete()` sets only
    `tutorialComplete`, saves nothing, fires no hook, keeps an unusual session
    object's other fields, and does nothing after `destroy()` (example
    companions to Property 7). The Success_Transition calls it exactly once,
    after the save attempt and before it returns (checked with a shared call
    log of `load`, `save`, `mountDesktop`, and the method), and still calls it
    when `save` throws. With a Desktop that has no such method (the
    `{ element, destroy }` shape of `tests/screens.test.js`) or a method that
    throws, the fade (opacity `0`), the 2000 ms timer, the saved object
    `{ ...load(), tutorialComplete: true }`, and the `{ desktop, done }` result
    are as before.

Unit-test balance: example tests cover concrete examples, edge cases (empty
output, stale results, hostile ids), and integration points (Desktop routing,
quest sequencing); the seven property tests cover the universal rules so the
example suite stays small. Property tests run ≥ 100 iterations each.

### Existing-test edits (Requirement 13 — the only allowed edits)

Applied exactly as listed; each edited test keeps checking the same behaviour
with the same or larger `numRuns` (Requirement 13.7).

App-list edits (13.3):

- `tests/late.static.test.js` — in "the pinned app list is still File Explorer,
  Notes, and Recycle Bin": expected id list becomes
  `["explorer", "notes", "recycle", "pythonNotes"]`; the `DESKTOP_ICONS ===
  PINNED_APPS` and Recommended checks stay; the test name may name Python Notes.
- `tests/thoughts.wiring.test.js` — `EXISTING_APP_IDS` becomes
  `["explorer", "notes", "recycle", "pythonNotes"]`; the two test names using it
  may name Python Notes.
- `tests/desktop.test.js` — in "single click selects an icon without opening a
  window" and "arrow keys move selection and focus following moveIndex": each
  expected `aria-selected` list gains a fourth `"false"`, the expected element
  after End becomes `f.icons[3]`, and the three `f.icons[2]` references in the
  bottom-edge block become `f.icons[3]`.

Quest_Catalog edits (13.4):

- `tests/quests.test.js` — the `EXPECTED` list gains the seven Note_Quest
  definitions of Requirement 9.1, appended in order.
- `tests/quests.chapters.test.js` — `CATALOG_ORDER` gains the seven Note_Quest
  ids, appended in order.
- `tests/quests.late.test.js` — `CATALOG_ORDER` gains the seven Note_Quest ids
  after `send-evidence`; the test name that checks it may mention them.
- `tests/quests.relevanceChain.property.test.js` — `RELEVANCE_KEYS` gains the
  seven Note_Relevance names; the key test name may say fifteen keys.

Version 7 edits (13.5), only where a check would otherwise fail, only on the
files listed in 13.6:

- Change the current version 6 → 7 in expected values, version checks, and valid
  current-version fixtures/generators.
- Treat valid v6 saves as older saves: expected migration results of valid v1–6
  saves have `version` 7 and `shownQuestIds` equal to the cleaned stored ids
  followed by the missing Note_Catch_Up_Ids (literal list in example tests,
  independent oracle in property tests).
- "unknown or newer version" example 7 → 8; generated invalid version ranges that
  start at 7 start at 8; the value 7 leaves lists of invalid versions.
- Per-version validity oracles gain a v7 entry with the v6 fields.
- Test names/comments saying "v6"/"version 6" for the current version may say
  "v7"/"version 7".

These apply to the 21 files named in 13.6, plus the five merge/round-trip files
(`progress.merge.property.test.js`, `progress.roundtrip.property.test.js`,
`progress.v4.merge.property.test.js`, `progress.v5.merge.property.test.js`,
`progress.v6.merge.property.test.js`) only if a check fails because of the bump,
and `tests/thoughts.catchUp.test.js` only its `version` check of 6. Every other
existing test file stays unchanged (Requirement 13.8), including
`tests/imports.test.js` (the import graph is preserved) and
`tests/fakeDom.js` (which may only gain helpers).

The session progress fix needs no edit to any existing test (Requirement 13.9):

- `tests/screens.test.js` calls `runSuccessTransition` with a fake Desktop
  `{ element, destroy }` that has no `markTutorialComplete`. The
  `typeof ... === 'function'` guard skips the call, so `saved[0].tutorialComplete`,
  the opacity, and the 2000 ms timer checks pass (Requirement 11.15, 11.16).
- `tests/imports.test.js` pins only the imports of `progress.js`,
  `questEngine.js`, and `questNotifier.js`, and the set of files that import
  `questNotifier.js`. `successTransition.js` adds no import, and the new
  `isCurrentProgress` name joins the existing `progress.js` import line of
  `desktop.js`, which that test does not pin.
- `tests/progress.v6.test.js`, `tests/progress.v6.merge.property.test.js`, and
  the other merge tests read `DESKTOP_FIELDS` from the source of
  `src/os/desktop.js` and treat the Success_Transition as the writer of
  `tutorialComplete`. `DESKTOP_FIELDS` is unchanged and the new method saves
  nothing (Requirement 11.18).
- No existing test lists the keys of the object that `mountDesktop` returns, so
  the added method needs no edit.
- The `src/main.js` checks in `tests/chapters.static.test.js` and
  `tests/late.static.test.js` look at the `mountRealDesktop` call, and
  `src/main.js` stays unchanged.

`tests/screens.test.js` and `tests/boot.title.test.js` stay unchanged under
Requirement 13.8.

### Documentation (Requirement 14)

The README gains a Python Notes section (the app on the Desktop, Taskbar, and
Start_Menu; the seven notes and when each unlocks; locked rows and the
Not_Available_Dialog; the Note_Window and Try_It_Button; the Scratchpad with its
limits and Friendly_Messages; that it checks and saves nothing; the "New note"
toasts; Calm_Mode and Reduced_Motion behaviour), a note that saved progress moved
to version 7 with no new field and that v1–6 saves migrate automatically with
already-unlocked notes recorded as shown, the new files in the file map and the
new/edited tests with reasons, and a Credits line that Python Notes adds no
sound, image, or font file and the icon is drawn in code. `docs/manual-qa.md`
gains a Python Notes section and updates its Desktop icon/Taskbar/Start_Menu and
saved-progress items for the four Pinned_Apps and version 7.

The Python Notes section of `docs/manual-qa.md` covers every item of
Requirement 14.5, including this fresh-save item: clear the saved progress,
finish the tutorial, wait for the fade, close the "New Quest: Find Mira's
diary" toast, and confirm that "New note: print()" appears in the same session
without a reload, exactly once, and that Python Notes shows `01_print.txt` as
unlocked. The section also covers a version 6 save migrating with no toast
flood, and the window sizes at 1280x720 and 1920x1080.
