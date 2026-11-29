# Design Document

## Overview

This feature adds Chapters 4, 5, and 6 and the two endings of "Searching for the Developer That Doesn't Exist". It reuses the data-driven chapter pattern of `hallowin-chapters-2-3`:

1. **Chapters are data.** Each new chapter is a Puzzle_Definition plus its Reward_Lines in a pure file under `src/chapters/`. The Desktop picks the definition, the save key, the reward window, and the follow-up effects from frozen tables keyed by `puzzleId`.
2. **One unlock path.** Every locked Late_File opens the existing Puzzle_Dialog inside the shared Unlock_Dialog. The Not_Available_Dialog and the new Ending_Choice_Dialog are also built on `openUnlockDialog`.
3. **Pure logic first.** The chapter chain, the Countdown state machine, the trace line builder, the ending reducer, and the save merge rule are pure modules with injected time. The DOM layers are thin and call them.
4. **Additive changes.** Existing exports keep their names. Their behavior stays the same except for the changes the requirements ask for (for example, `puzzleFor` now also covers Chapters 4 to 6). New behavior comes through new table entries, new exports, and new optional `mountDesktop` options.

### Findings from reading the code

- **`FILES` and `listFiles` are pinned by tests.** `tests/files.*`, `tests/explorer.test.js`, and `tests/startMenu.test.js` build their expectations from `FILES` and assume four entries. The Late_Files therefore go in a separate frozen `LATE_FILES` list, and a new `listStoryFiles` feeds the File_Explorer (R1.1 to R1.3, R1.13).
- **`getFileStatus` already has the right shape.** It returns `locked` when the level is one below the file's chapter. The only new rule is that a file without a puzzle (`send_evidence.exe`) is never `locked` (R1.6).
- **`puzzleFor` grows to six chapters.** `tests/desktop.chapters.test.js` asserts `puzzleFor("chapter4") === null` today. R19.2j changes that one assertion to `puzzleFor("chapter7") === null`, and nothing else in the file. The `PUZZLES` table therefore gains the three new definitions, and the single exported `puzzleFor` keeps its own-property lookup (R11.1, R11.15).
- **`chapter4Pending` is `chapterLevel(p) >= 3` today.** The existing tests only feed three flags, so changing it to `chapterLevel(p) === 3` keeps them green. The change is needed: without it, the `desktopShown` catch-up at Chapter_Level 4 to 6 would also queue `private-folder` (R15.2, R15.11).
- **`progress.js` may import only `quests.js`.** `tests/imports.test.js` enforces this. The Ending_Rank merge rule therefore lives inside `progress.js`, not in a shared module.
- **`files.js`, `quests.js`, and the chapter files import nothing.** `tests/chapters.static.test.js` and `tests/imports.test.js` check this. The trace line builder lives in `chapter6.js` with no imports (R18.8).
- **The Atmosphere already has one toast slot and a generic `requestScare(name)` with one retry.** The Corvin_Second_Toast is one more registered scare name. The Sign_In_Toast is one more toast kind shown without `fireScare` (R7.2, R14.2).
- **The Quest_Notifier treats every Atmosphere toast as the "wallpaper" hold.** `main.js` maps `onToastChange` to `wallpaperShown` and `wallpaperClosed`, and `isWallpaperToastVisible` to `isToastVisible()`. New toast kinds get the same Hold_Condition with no notifier change (R7.12).
- **The fake DOM has no `insertBefore` and no `visibilityState`.** The Taskbar inserts the Countdown_Display with `tray.replaceChildren(...)`, and the Countdown controller receives `isHidden` and a visibility subscription by injection.
- **`wm.open({ render })` runs the returned cleanup when the window closes.** The Mira_Message_Window uses this to learn that the player closed it before typing ended (R13.8).
- **The Taskbar clock always shows "Oct 31"** (`clockText.js`). Only the time comes from the clock. The Trace_Window follows the same rule: the date is October 31 of the clock's year, and the time is the clock's local time (R10.3).

### Key decisions

| Decision | Choice | Reason |
|---|---|---|
| Late file list | Separate frozen `LATE_FILES`, plus `listStoryFiles` | Keeps `FILES`, `listFiles`, and every test built on them unchanged (R1.1, R19.5). |
| Puzzle lookup | One `PUZZLES` table with `chapter1` to `chapter6`, read by the existing `puzzleFor` with an own-property lookup | One lookup for every puzzle Route (R11.1). `puzzleFor("chapter7")` and every other value give `null` (R11.15). The only test edit is the `chapter4` to `chapter7` assertion in `desktop.chapters.test.js` (R19.2j). |
| Sign_In_Toast and Calm_Mode | Shown under Calm_Mode, without sound, and without the Scare_Gate | It is part of the ending the player chose, not a scare (R14.2, R14.4, R14.10). |
| Success_Flow follow-ups | `SOLVE_FLOWS` entries gain optional `afterReward` and `onSolve` names | Chapter 5 requests the Corvin_Second_Toast and starts the Countdown; Chapter 6 stops it. Chapters 1 to 3 keep their entries (R11.12). |
| Countdown | Pure `src/game/countdown.js` reducer plus a DOM controller `src/os/countdownClock.js` that the Desktop creates only when needed | Testable pause rules (R8.17), and no listeners or timers in Desktops that never reach Chapter 5. |
| Reduced_Motion and the Countdown | The Countdown_Display never animates in any mode | R8.9 needs no transition under Reduced_Motion; having none at all is the simplest way to meet it. |
| Endings | Pure `src/game/ending.js` reducer that returns effect lists; the Desktop runs the effects | One save per choice, no effects after destroy, and the Calm/Reduced_Motion branches are all testable without the DOM. |
| Ending_Rank merge | `mergeProgress` keeps the higher rank (`null` < `"B"` < `"A"`) | An older or stale save can never remove Ending_A. Only Reset clears it (R16.9). |
| Trace lines | `buildTraceLines(date)` in `chapter6.js`, called with the Desktop's injected clock each time the Trace_Window opens | Pure and testable for any year (R10.2 to R10.5). |
| Progress version | Version 5 with seven new fields, the Desktop as owner | Same pattern as version 4. |

## Architecture

```mermaid
flowchart TB
  subgraph Pure["Pure modules (node --test, no DOM)"]
    files["game/files.js<br/>FILES, LATE_FILES, chapterLevel 0-6,<br/>getFileStatus, routeOpen, listFiles,<br/>listStoryFiles, prerequisiteLine"]
    ch4["chapters/chapter4.js<br/>CHAPTER4_PUZZLE, DESIGN_FILE_LINES"]
    ch5["chapters/chapter5.js<br/>CHAPTER5_PUZZLE, DOOR_LOG_LINES"]
    ch6["chapters/chapter6.js<br/>CHAPTER6_PUZZLE, buildTraceLines"]
    cd["game/countdown.js<br/>createCountdown, reduceCountdown,<br/>formatCountdown"]
    endg["game/ending.js<br/>createEndingState, reduceEnding,<br/>typedPrefix, creditsLines"]
    quests["game/quests.js<br/>QUEST_CATALOG, RELEVANCE,<br/>QUEST_TRIGGERS"]
    engine["game/questEngine.js<br/>applyEvent + countdownEnded"]
    progress["game/progress.js<br/>v5, migrate, mergeProgress"]
    restore["game/teamRestore.js<br/>shouldRestoreMira"]
  end
  subgraph DOM["DOM modules"]
    desktop["os/desktop.js<br/>tables, handleSolved, openFile,<br/>ending effects, countdown owner"]
    clock["os/countdownClock.js<br/>controller"]
    taskbar["os/taskbar.js<br/>showCountdown / hideCountdown"]
    atm["os/atmosphere.js<br/>corvinSecond scare, showSignIn"]
    notes["apps/notes.js<br/>renderNotes"]
    explorer["apps/explorer.js (no change)"]
    unlock["game/unlockDialog.js (no change)"]
    notifier["os/questNotifier.js (no change)"]
    team["vellum-labs/team.js<br/>restoreTeamPage"]
    main["main.js wiring"]
  end
  desktop --> files & ch4 & ch5 & ch6 & endg & progress
  desktop --> clock --> cd
  clock --> taskbar
  desktop --> notes & explorer & unlock
  main --> desktop & atm & notifier
  notifier --> engine --> quests
  progress --> quests
  team --> restore --> progress
```

### Chapter 5 Success_Flow

```mermaid
sequenceDiagram
  participant P as Player
  participant PD as Puzzle_Dialog
  participant D as Desktop
  participant S as Progress_Store
  participant A as Atmosphere
  participant C as countdownClock
  participant Q as Quest_Notifier
  P->>PD: Run (prints "ALERT")
  PD->>D: onSolved
  D->>D: persist({ chapter5Complete: true })
  D->>S: save (once, merged)
  D->>PD: Lock_Break_Animation, Success_Chime
  D->>D: refreshFileStates()
  Note over D: after 900 ms (500 ms if Calm or Reduced_Motion)
  D->>PD: close (onDialogClose)
  D->>D: open Door_Log_Window
  D->>Q: onFileOpenedAfterSolve("door_log.csv")
  D->>A: requestCorvinSecond() (Scare_Gate decides)
  D->>C: start at 10:00
  C-->>P: Live_Region "A countdown started: 10:00."
```

Chapter 4 runs the same flow with `chapter4Complete`, the Design_File_Window, `onFileOpenedAfterSolve("Private/")`, and no scare. Chapter 6 runs it with `chapter6Complete`, stops the Countdown right after the save, opens the Trace_Window, reports `onFileOpenedAfterSolve("trace.exe")`, and requests no scare.

### Ending flow

```mermaid
stateDiagram-v2
  [*] --> idle
  idle --> choice: open (send_evidence.exe unlocked)
  choice --> idle: cancel (Escape)
  choice --> aTyping: choose A [save "A"]
  choice --> bSignIn: choose B [save "B"]
  aTyping --> aWaitCredits: typingDone / messageClosed
  aWaitCredits --> idle: timer credits (2000 ms) [open Credits_Window]
  bSignIn --> bScreen: timer screen (2000 ms) [show Ending_B_Screen]
  bScreen --> idle: tryAgain / Escape
  idle --> destroyed: destroy
  choice --> destroyed: destroy
  aTyping --> destroyed: destroy
  aWaitCredits --> destroyed: destroy
  bSignIn --> destroyed: destroy
  bScreen --> destroyed: destroy
```

Under Calm_Mode or Reduced_Motion, choosing A shows the full message at once and goes straight to `aWaitCredits`. Choosing B shows the Sign_In_Toast without sound and later shows the Ending_B_Screen without the fade.

### New files

```
src/chapters/chapter4.js      pure data, no imports
src/chapters/chapter5.js      pure data, no imports
src/chapters/chapter6.js      pure data + buildTraceLines, no imports
src/game/countdown.js         pure Countdown_Model, no imports
src/game/ending.js            pure ending reducer, no imports
src/os/countdownClock.js      Countdown controller (DOM via the Taskbar API)
styles/endings.css            Countdown_Display, Ending_Choice_Dialog, Ending_B_Screen
```

`src/os/` and `src/game/` already hold modules beyond the folder list in the project rules (for example `atmosphere.js` and `questEngine.js`), so these follow existing practice.

### Changes to existing modules

| Module | Change | Kind |
|---|---|---|
| `game/files.js` | `LATE_FILES`, six-flag `chapterLevel`, "no puzzle, no lock" rule, `listStoryFiles`, four Prerequisite_Lines, `opens: "ending"` | Additive; `FILES` and `listFiles` unchanged |
| `os/desktop.js` | `PUZZLES` + 3 entries (so `puzzleFor` covers `chapter1` to `chapter6`), three `SOLVE_FLOWS` entries, three `NOTES_CONTENT` entries, `DESKTOP_FIELDS` + 7, `ending` route, Ending_Choice_Dialog, ending effects, Countdown owner, Explorer gets Story_Files, new optional options | Additive, plus the requested `puzzleFor` scope change |
| `os/atmosphere.js` | `corvinSecond` scare, `showSignIn`, new constants, toast kinds `corvinSecond` and `signIn` | Additive |
| `os/taskbar.js` | `showCountdown`, `setCountdown`, `hideCountdown` | Additive; tray unchanged until called |
| `apps/notes.js` | No signature change; `renderNotes` already returns the article. The Desktop updates the one paragraph for the typing effect. | None |
| `game/quests.js` | `countdownEnded` trigger, three Relevance_Conditions, six-flag `chapterLevel`, `chapter4Pending` as `=== 3`, `private-folder` text, seven appended Quest_Definitions | Additive plus the two requested changes |
| `game/questEngine.js` | `applyEvent` case `countdownEnded` | Additive |
| `game/progress.js` | Version 5, seven fields, v4 migration branch, `endingChosen` validation and merge | Requested version bump |
| `game/teamRestore.js` | `shouldRestoreMira` reads `endingChosen === "A"`; new `DANIEL_RESTORED_ROLE` | Requested rule change |
| `vellum-labs/team.js` | Also sets Daniel's role text after Ending_A | Requested rule change |
| `main.js` | Wires `requestCorvinSecond`, `showSignInToast`, `onCountdownEnded`, `onEndingChosen` | Additive |
| `styles/main.css` | `@import "endings.css"` | Additive |
| `explorer.js`, `startMenu.js`, `unlockDialog.js`, `puzzleDialog.js`, `puzzle.js`, `scares.js`, `questNotifier.js`, `windowManager.js`, `team.html`, `chapter1.js` to `chapter3.js` | No change | None |

## Components and Interfaces

### game/files.js (pure, no imports)

```js
export const LATE_FILES = Object.freeze([
  Object.freeze({ id: "Private/", name: "Private/", kind: "folder", puzzleId: "chapter4", phase: 4, chapter: 4, opens: "notes" }),
  Object.freeze({ id: "door_log.csv", name: "door_log.csv", kind: "csv", puzzleId: "chapter5", phase: 4, chapter: 5, opens: "notes" }),
  Object.freeze({ id: "trace.exe", name: "trace.exe", kind: "exe", puzzleId: "chapter6", phase: 4, chapter: 6, opens: "notes" }),
  Object.freeze({ id: "send_evidence.exe", name: "send_evidence.exe", kind: "exe", puzzleId: null, phase: 4, chapter: 6, opens: "ending" }),
]);

const CHAPTER_FLAGS = Object.freeze([
  "chapter1Complete", "chapter2Complete", "chapter3Complete",
  "chapter4Complete", "chapter5Complete", "chapter6Complete",
]);

const PREREQUISITE_LINES = Object.freeze({
  "messages.db": "Solve mira_diary.txt first.",
  "contacts.zip": "Solve messages.db first.",
  "Private/": "Solve contacts.zip first.",
  "door_log.csv": "Solve Private/ first.",
  "trace.exe": "Solve door_log.csv first.",
  "send_evidence.exe": "Solve trace.exe first.",
});
```

- **`findFile(id)`** searches `FILES`, then `LATE_FILES`, by `===` on `id`. Non-strings give `null`.
- **`chapterLevel(progress)`** keeps its loop and `try`, now over six flags, so it returns 0 to 6 (R1.4, R1.12). A throwing getter stops the count at the last good flag. A throw-all Proxy gives 0.
- **`getFileStatus(fileId, progress)`** keeps its logic and adds one condition. `locked` now needs `file.puzzleId` to be a string:

  ```js
  if (level >= file.chapter) return "unlocked";
  if (level === file.chapter - 1 && typeof file.puzzleId === "string") return "locked";
  return "unavailable";
  ```

  For the Early_Files every `puzzleId` is a string or the chapter is `null`, so their results do not change (R1.11). `send_evidence.exe` is `unavailable` below level 6 and `unlocked` at 6 (R1.5, R1.6).
- **`routeOpen(fileId, progress)`** is unchanged in code. For an unlocked file it returns `{ kind: file.opens, fileId }`, which is `notes` for the three reward files and `ending` for `send_evidence.exe` (R1.7 to R1.10).
- **`listFiles(progress)`** is unchanged: the four Early_Files (R1.1).
- **`listStoryFiles(progress)`** (new) returns `[...FILES, ...LATE_FILES]` mapped to `{ ...file, status }` (R1.3). `FILES` order already matches the Story_Files order.
- **`prerequisiteLine(fileId)`** is unchanged in code. The table gains four entries (R2.1, R2.2).

### chapters/chapter4.js (pure data, no imports)

```js
export const CHAPTER4_FRAGMENTS = Object.freeze(["designs/", "hallowin", "_draft", ".png"]);

export const CHAPTER4_PUZZLE = {
  id: "chapter4",
  fileId: "Private/",
  lesson: ["A for loop repeats code for each item in a list."],
  prompt: "Mira split a file path into pieces. Fill in the blank so the loop joins the pieces and prints the path.",
  starterCode:
    'fragments = ["designs/", "hallowin", "_draft", ".png"]\n' +
    'path = ""\n' +
    "for part in fragments:\n" +
    "    path = ___\n" +
    "print(path)",
  expectedOutput: "designs/hallowin_draft.png",
  hints: ["Each loop adds one fragment to path.", "Join path and part with +.", "path = path + part"],
  successText: "Access granted. Private/ is open.",
  wrongText: "That is not the right path. Private/ stays locked.",
  hintKey: "chapter4HintLevel",
};

export const DESIGN_FILE_LINES = Object.freeze([
  "File: hallowin_draft.png",
  "Path: Private/designs/hallowin_draft.png",
  "Author: Mira Hale",
  "Created: June 14, 2025",
  "Note: On September 30, 2025, the Vellum Labs investor pitch credited this design to Daniel Corvin.",
]);
```

Tests compute the expected output as `CHAPTER4_FRAGMENTS.join("")` (R20.2b).

### chapters/chapter5.js (pure data, no imports)

```js
export const CHAPTER5_ENTRY = "unknown";

export const CHAPTER5_PUZZLE = {
  id: "chapter5",
  fileId: "door_log.csv",
  lesson: ["if runs code only when something is true.", "== checks if two things are equal."],
  prompt: "The door log marks one entry as unknown. Fill in the blank so the script prints ALERT.",
  starterCode:
    'entry = "unknown"\n' +
    "if entry == ___:\n" +
    '    print("ALERT")\n' +
    "else:\n" +
    '    print("ok")',
  expectedOutput: "ALERT",
  hints: ["Compare entry with the word in the log.", "Text needs quotes.", 'if entry == "unknown":'],
  successText: "Access granted. door_log.csv is open.",
  wrongText: "No alert. door_log.csv stays locked.",
  hintKey: "chapter5HintLevel",
};

export const DOOR_LOG_LINES = Object.freeze([
  "October 31, 2025",
  "10:02 PM  front door locked",
  "10:40 PM  living room motion",
  "11:15 PM  living room lights off",
  "11:47 PM  front door unknown entry",
  "11:48 PM  hallway motion",
  "11:49 PM  bedroom window sensor opened",
  "11:50 PM  no more events",
]);
```

The log says only what sensors saw. The open bedroom window after the unknown entry implies that Mira got out, with no violent or injury words (R6.4).

### chapters/chapter6.js (pure data and builder, no imports)

```js
export const CHAPTER6_SOURCE = "mira-laptop";

export const CHAPTER6_PUZZLE = {
  id: "chapter6",
  fileId: "trace.exe",
  lesson: ["A function is a named block of code.", "return sends a result back."],
  prompt: "trace.exe needs a function that names the login source. Fill in the blank so the script prints where the login came from.",
  starterCode:
    "def find_source(ip):\n" +
    '    return "login from " + ___\n' +
    'print(find_source("mira-laptop"))',
  expectedOutput: "login from mira-laptop",
  hints: ["The function gets the source as ip.", "Use the parameter name.", 'return "login from " + ip'],
  successText: "Access granted. trace.exe is open.",
  wrongText: "That is not the login source. trace.exe stays locked.",
  hintKey: "chapter6HintLevel",
};

export const TRACE_HEADING = "Remote login history";
export const TRACE_FINAL_LINE = "She is still logging in.";
export const TRACE_FIXED_LOGINS = Object.freeze([
  Object.freeze({ date: "2025-11-01", time: "02:14" }),
  Object.freeze({ date: "2025-11-04", time: "03:02" }),
  Object.freeze({ date: "2025-11-12", time: "01:37" }),
]);
// Used when the injected clock is not a valid Date or its year is outside 1000..9999.
export const TRACE_FALLBACK = Object.freeze({ year: 2026, hours: 23, minutes: 52 });

// "YYYY-MM-DD HH:MM  login from mira-laptop" (two spaces before "login").
export function traceLoginLine(date, time) { /* ... */ }

// Lines for the Trace_Window. Pure, never throws.
export function buildTraceLines(clock) { /* ... */ }
```

`buildTraceLines(clock)`:

1. Reads `year`, `hours`, and `minutes` from `clock` with `getFullYear`, `getHours`, and `getMinutes` (local time), inside a `try`. If `clock` is not a valid `Date`, or the year is outside 1000 to 9999, it uses `TRACE_FALLBACK`.
2. Sets `today = \`${year}-10-31\`` and `time = HH:MM` with two-digit padding (R10.3).
3. Keeps each fixed login whose `date < today`. With four-digit years the ISO strings compare in date order (R10.4).
4. Returns `[TRACE_HEADING, ...kept.map(line), traceLoginLine(today, time), TRACE_FINAL_LINE]`.

Every login line names `CHAPTER6_SOURCE` (R10.5). At clock year 2025 all three fixed lines are dated after October 31, 2025 and are left out. From 2026 on, all three are kept.

### game/countdown.js (pure Countdown_Model, no imports)

```js
export const COUNTDOWN_MS = 600_000;           // 10:00
export const COUNTDOWN_TICK_MS = 250;          // controller update period (R8.5: at least once per second)

// state: { remainingMs, lastAt, dialog, hidden, calm, reducedMotion, endReported }
export function createCountdown({ now, dialog = false, hidden = false, calm = false, reducedMotion = false, durationMs = COUNTDOWN_MS } = {}) {}

// True when the remaining time may decrease (Countdown_Running without the "shown" part).
export function isCountdownRunning(state) {}   // !dialog && !hidden && !calm && remainingMs > 0

// event: { type: "tick", now }
//      | { type: "dialog", open, now } | { type: "hidden", hidden, now }
//      | { type: "calm", on, now }     | { type: "reducedMotion", on, now }
// Returns { state, ended } where ended is true exactly once, on the event that reaches 0.
export function reduceCountdown(state, event) {}

export function formatCountdown(ms) {}         // "MM:SS", seconds rounded up, clamped to 00:00..10:00
export function countdownLabel(ms) {}          // "Countdown: 09:59 left"
```

`reduceCountdown` works in two steps for every event:

1. **Settle elapsed time with the old flags.** `elapsed = now - lastAt` when `now` is a finite number greater than `lastAt`, else 0. If `isCountdownRunning(state)` held before the event, `remainingMs = max(0, remainingMs - elapsed)`. Then `lastAt = max(lastAt, now)`. Time that passed while paused is dropped, so time spent hidden or in a dialog never counts later (R8.6 to R8.8).
2. **Apply the event.** `dialog`, `hidden`, and `calm` set their flag. `reducedMotion` only records its flag and never changes `isCountdownRunning` (R8.9). `tick` changes no flag.

`ended` is `true` when `remainingMs` becomes 0 in this call and `endReported` was `false`; `endReported` is then set (R8.10). Malformed state or events return `{ state, ended: false }`, and the whole function is wrapped in `try` (R8.17). The model never reads a clock: `now` comes in with each event.

### os/countdownClock.js (Countdown controller)

```js
export function createCountdownClock({
  taskbar,                 // { showCountdown(text, label), setCountdown(text, label), hideCountdown() }
  announce = () => {},
  now = () => Date.now(),
  setTimer, clearTimer,    // default globalThis.setInterval / clearInterval
  isCalm = () => false,
  onCalmModeChange = () => () => {},
  isHidden = () => false,
  onVisibilityChange = () => () => {},
  dialogOpen = false,
  onEnded = () => {},
}) -> { setDialogOpen(open), stop(), destroy(), getState() }
```

- **Start.** Creates the model at `now()` with the current dialog, hidden, and calm flags, calls `taskbar.showCountdown("10:00", ...)`, announces "A countdown started: 10:00." once (R8.16), subscribes to Calm_Mode and visibility, and starts one interval of `COUNTDOWN_TICK_MS`.
- **Each tick** sends `{ type: "tick", now: now() }` and calls `taskbar.setCountdown` only when the `MM:SS` text changes. On `ended`, it announces "The countdown stopped at 00:00.", calls `onEnded()` once, and clears the interval. The display stays at "00:00" (R8.10).
- **Pauses.** `setDialogOpen`, the Calm_Mode subscription, and the visibility subscription each send their event with `now()` and re-render. The interval keeps running while paused; the model ignores the paused time.
- **`stop()` and `destroy()`** clear the interval, unsubscribe, and call `taskbar.hideCountdown()`. Both are idempotent (R8.12, R8.13).
- **Cosmetic only.** The controller has no access to Progress, files, or windows (R8.11).

### os/taskbar.js (additive)

```js
showCountdown(text, label)   // creates span.taskbar__countdown[role=timer] once and places it before the clock
setCountdown(text, label)    // updates textContent and aria-label
hideCountdown()              // removes the element
```

`showCountdown` rebuilds the tray with `tray.replaceChildren(fsButton, calmEl, countdownEl, clockEl)`, which works on the fake DOM, and `hideCountdown` restores `tray.replaceChildren(fsButton, calmEl, clockEl)` (R8.14, R8.15). Until `showCountdown` is called, the tray is built exactly as today, so `taskbar.test.js` stays green. The element has `role="timer"` and `aria-label` from `countdownLabel(ms)`, which contains the `MM:SS` text (R8.16). `destroy()` drops it with the bar.

### game/ending.js (pure, no imports)

```js
export const ENDING_CHOICES = Object.freeze(["A", "B"]);
export const MIRA_MESSAGE = "You found me. Now they can't say I don't exist.";
export const MIRA_TITLE = "mira.txt";
export const TYPE_INTERVAL_MS = 40;
export const CREDITS_DELAY_MS = 2000;           // inside R13.6's 1 to 3 seconds
export const CREDITS_TITLE = "Credits";
export const SIGN_IN_HOLD_MS = 2000;            // R14.3
export const FADE_MS = 1500;                    // R14.3, used by the CSS animation
export const ENDING_B_TIME = "11:52 PM";
export const ENDING_B_DATE = "October 31";
export const CHOICE_TITLE = "send_evidence.exe";
export const CHOICE_MESSAGE = "Mira's evidence is ready. What do you do?";
export const CHOICE_SEND = "Send the evidence";
export const CHOICE_CLOSE = "Close the laptop";

export function typedPrefix(message, count) {}     // message.slice(0, clamp(count))
export function creditsLines(gameTitle) {}         // [gameTitle, "All characters are fictional."]
export function createEndingState() {}             // { phase: "idle", choice: null, reduced: false }
export function reduceEnding(state, event) {}      // -> { state, effects }
```

`reduceEnding` events and effects:

| Phase | Event | Next phase | Effects (in order) |
|---|---|---|---|
| `idle` | `open` | `choice` | `openChoice` |
| `choice` | `cancel` | `idle` | `closeChoice` |
| `choice` | `choose` `{ choice: "A", reduced }` | `aTyping`, or `aWaitCredits` when `reduced` | `save("A")`, `closeChoice`, `reportChoice("A")`, `openMessage({ instant: reduced })`, and when `reduced`: `schedule("credits", CREDITS_DELAY_MS)` |
| `choice` | `choose` `{ choice: "B", reduced }` | `bSignIn` | `save("B")`, `closeChoice`, `reportChoice("B")`, `showSignIn({ silent: reduced })`, `schedule("screen", SIGN_IN_HOLD_MS)` |
| `aTyping` | `typingDone` or `messageClosed` | `aWaitCredits` | `stopTyping`, `schedule("credits", CREDITS_DELAY_MS)` |
| `aWaitCredits` | `timer` `credits` | `idle` | `openCredits` |
| `bSignIn` | `timer` `screen` | `bScreen` | `showEndingB({ fade: !reduced })` |
| `bScreen` | `tryAgain` | `idle` | `removeEndingB` |
| any but `destroyed` | `destroy` | `destroyed` | `cancelAll` |
| any other pair | any | unchanged | none |

`reduced` is taken once, at choice time, as Calm_Mode or Reduced_Motion. The reducer never throws and returns the same state with no effects for unknown input. A `choose` with a value outside `"A"` and `"B"` is ignored. `open` is accepted only in `idle`, so the choice dialog can be opened again after either ending but not during one (R12.9).

### os/desktop.js

New imports: the three chapter modules, `listStoryFiles` and `chapterLevel` from `files.js`, `ending.js`, `createCountdownClock`, `GAME_TITLE` from `boot.js` (a constant export; `boot.js` registers nothing at import time), and `createFocusTrap` for the Ending_B_Screen.

**Tables.**

```js
const DESKTOP_FIELDS = Object.freeze([
  'chapter1Complete', 'chapter1HintLevel',
  'chapter2Complete', 'chapter2HintLevel',
  'chapter3Complete', 'chapter3HintLevel',
  'chapter4Complete', 'chapter4HintLevel',
  'chapter5Complete', 'chapter5HintLevel',
  'chapter6Complete', 'chapter6HintLevel',
  'endingChosen',
]);

// Puzzle_Definition per puzzle Route, chapter1 to chapter6 (R11.1).
const PUZZLES = Object.freeze({
  chapter1: CHAPTER1_PUZZLE,
  chapter2: CHAPTER2_PUZZLE,
  chapter3: CHAPTER3_PUZZLE,
  chapter4: CHAPTER4_PUZZLE,
  chapter5: CHAPTER5_PUZZLE,
  chapter6: CHAPTER6_PUZZLE,
});

// Unchanged code: own-property lookup through ownValue, so "chapter7",
// "constructor", "__proto__", undefined, and non-strings give null (R11.15).
export function puzzleFor(puzzleId) {
  return ownValue(PUZZLES, puzzleId);
}

const SOLVE_FLOWS = Object.freeze({
  chapter1: /* unchanged */, chapter2: /* unchanged */, chapter3: /* unchanged */,
  chapter4: Object.freeze({ completeKey: 'chapter4Complete', rewardFileId: 'Private/', scare: null }),
  chapter5: Object.freeze({ completeKey: 'chapter5Complete', rewardFileId: 'door_log.csv', scare: 'requestCorvinSecond', afterReward: 'startCountdown' }),
  chapter6: Object.freeze({ completeKey: 'chapter6Complete', rewardFileId: 'trace.exe', scare: null, onSolve: 'stopCountdown' }),
});

const NOTES_CONTENT = Object.freeze({
  /* note.txt, mira_diary.txt, messages.db unchanged */
  'Private/': Object.freeze({ lines: DESIGN_FILE_LINES, handwriting: false, focusable: true, label: 'Private/' }),
  'door_log.csv': Object.freeze({ lines: DOOR_LOG_LINES, handwriting: false, focusable: true, label: 'door_log.csv' }),
  'trace.exe': Object.freeze({ build: buildTraceLines, handwriting: false, focusable: true, label: 'trace.exe' }),
});
```

**New `mountDesktop` options** (all optional; without them the Desktop behaves as before, R11.11):

| Option | Use |
|---|---|
| `now` | `() => Date`, default `() => new Date()`. Injected clock for the Trace_Window and the Countdown. |
| `requestCorvinSecond` | Scare request after the Chapter 5 reward. |
| `showSignInToast({ silent })` | Shows the Sign_In_Toast for Ending_B. |
| `onCountdownEnded` | Called once when the Countdown reaches 00:00. |
| `onEndingChosen(choice)` | Called once per choice with `"A"` or `"B"` (R12.8). |
| `onCalmModeChange`, `isHidden`, `onVisibilityChange` | Injectable subscriptions for the Countdown. Defaults: `controls.js` `onCalmModeChange`, `doc.visibilityState === 'hidden'`, and a `visibilitychange` listener on `doc`. |

**Changes in existing functions.**

- `openPuzzle` is unchanged in code. It still calls `puzzleFor(route.puzzleId)`, which now finds the Chapter 4 to 6 definitions. Missing definitions still open the Not_Available_Dialog (R11.2).
- `openNotesWindow` reads `content.build ? content.build(clock()) : content.lines`, where `clock()` calls `opts.now` inside a `try` and falls back to `new Date()`. The Trace_Window therefore uses the clock at the moment it opens (R10.3).
- `opensFor` searches `listStoryFiles`-style over `FILES` and `LATE_FILES`. `openRewardWindow` handles `notes` and `contacts` as before.
- `openFile` routes `kind === 'ending'` to `ending('open')`.
- The File_Explorer gets `listStoryFiles(progress)` at render and in `refreshFileStates`. The Start_Menu keeps `listFiles(progress)` (R1.13 to R1.15).
- `handleSolved` keeps its steps. After `persist`, it runs `runFlowStep(flow.onSolve)`. After the scare request inside the `later` callback, it runs `runFlowStep(flow.afterReward)` (R8.1, R8.12). `runFlowStep` knows only `'startCountdown'` and `'stopCountdown'`. Chapters 1 to 3 have neither field (R11.12).
- `reportDialogOpen` and `closeActiveDialog` also call `countdown?.setDialogOpen(true/false)`. The Ending_B_Screen does the same (R8.6).
- `markShown` starts the Countdown when `chapterLevel(progress) === 5`, after `onDesktopShown` (R8.2).
- `destroy` sends `destroy` to the ending reducer, runs `cancelAll`, and calls `countdown?.destroy()` before `wm.destroy()`, so window cleanups after destroy cause no effects (R8.13, R13.9, R14.9).

**Countdown owner.** `startCountdown()` creates one `createCountdownClock` if none exists and Chapter_Level is 5, passing the taskbar, `announce`, `() => clock().getTime()`, `isCalm`, the subscriptions, the current dialog state, and `onEnded: () => fireHook('onCountdownEnded')`. `stopCountdown()` calls `stop()` and drops it. A second start on the same Desktop does nothing, so `countdownEnded` is reported at most once per Desktop (R8.10).

**Ending_Choice_Dialog.** `openChoice` builds `p.unlock-dialog__message` and two `button.unlock-dialog__choice` elements, "Send the evidence" then "Close the laptop", and opens them with `openUnlockDialog(dialogLayer, { title: CHOICE_TITLE, content, initialFocus: sendBtn, onEscape: () => ending('cancel'), fallbackFocus: focusIconGrid, doc })`. It sets `activeDialog`, makes the Desktop inert, and reports `onDialogOpen` (R12.1 to R12.3, R12.7). The buttons send `choose` with `reduced: isCalm() || prefersReducedMotion()`.

**Ending effects.** `ending(type, payload)` runs `reduceEnding` and executes the effects in order:

| Effect | Desktop action |
|---|---|
| `openChoice` | Opens the Ending_Choice_Dialog. |
| `closeChoice` | `closeActiveDialog()`: closes, returns focus, reports `onDialogClose` (R12.4). |
| `save(choice)` | `persist({ endingChosen: choice })`, so exactly one merged save (R12.5, R12.6). |
| `reportChoice(choice)` | `fireHook('onEndingChosen', choice)`. |
| `openMessage({ instant })` | Opens window `file:mira.txt` titled "mira.txt" through `wm.open`, rendered by `renderNotesFn` with `lines: [instant ? MIRA_MESSAGE : ""]`, `handwriting: false`, `focusable: true`. Announces `MIRA_MESSAGE` once. When not instant, starts a `later` chain every `TYPE_INTERVAL_MS` that sets the paragraph text to `typedPrefix(MIRA_MESSAGE, i)` and sends `typingDone` after the last character. The render cleanup sends `messageClosed`. |
| `stopTyping` | Cancels the pending typing timer. |
| `schedule(name, ms)` | `later(() => ending('timer', { name }), ms)`. |
| `openCredits` | Opens window `ending:credits` titled "Credits" with `creditsLines(GAME_TITLE)` (R13.7). |
| `showSignIn({ silent })` | Calls `opts.showSignInToast({ silent })` inside a `try`. |
| `showEndingB({ fade })` | Builds the Ending_B_Screen in `dialogLayer` (below). |
| `removeEndingB` | Removes the screen, releases the trap, clears inert, reports `onDialogClose`, focuses the icon grid (R14.7). |
| `cancelAll` | Clears typing and ending timers and removes the Ending_B_Screen without callbacks. |

Typing changes only `textContent`. It sends no keyboard events and never calls `noteKeystroke`, so the Scare_Gate and the Quest_Engine see no player keystrokes (R13.5). The Mira paragraph sits in an article with `aria-label="mira.txt"`; the single Live_Region announcement carries the full message, so no typed character is announced (R13.4).

**Ending_B_Screen.** A `div.ending-b` with `role="dialog"`, `aria-modal="true"`, `aria-labelledby` pointing to the time line, containing `p.ending-b__time` "11:52 PM", `p.ending-b__date` "October 31", and `button.ending-b__retry` "Try again". With `fade`, it gets the class `ending-b--fade`. It is appended to `dialogLayer`, gets a `createFocusTrap`, makes the Desktop inert, focuses "Try again", and reports `onDialogOpen` (R14.5, R14.6). The button and Escape send `tryAgain`. `send_evidence.exe` stays `unlocked`, because nothing changes the chapter flags (R14.8).

### os/atmosphere.js (additive)

```js
export const CORVIN_SECOND_SCARE_NAME = 'corvinSecond';
export const CORVIN_SECOND_MESSAGE = "You're looking for someone who doesn't exist. Turn it off.";
export const CORVIN_SECOND_ANNOUNCEMENT = `${CORVIN_SENDER}: ${CORVIN_SECOND_MESSAGE}`;
export const SIGN_IN_TEXT = 'New sign-in from an unknown device';
```

- `buildCorvinToast(message = CORVIN_MESSAGE)` takes the message as a parameter. Called with no argument it builds the same DOM as today (R7.13).
- `show(kind)` handles `'corvinSecond'` like `'corvin'`, with the second message and announcement and no dimming (R7.3, R7.8, R7.9). `toastKind` becomes `'corvinSecond'`.
- `registerScare(CORVIN_SECOND_SCARE_NAME, () => show('corvinSecond'))`, and `requestCorvinSecond = () => requestScare(CORVIN_SECOND_SCARE_NAME)`. The existing `requestScare` gives the single retry after `RETRY_DELAY_MS` (R7.2, R7.4 to R7.6).
- `showSignIn({ silent = false } = {})` returns `false` after destroy. Otherwise it calls `clearEffect()`, builds `div.toast.toast--signin` with `role="group"`, `aria-label="Sign-in notice"`, the text, and the shared close button, and sets `toastKind = 'signIn'`. It calls `onToastChange(true)`, appends the toast, announces `SIGN_IN_TEXT` once, plays the notification sound unless `silent`, and starts the 8 second hide timer. It never calls `fireScare` and does not read Calm_Mode, so it shows under Calm_Mode too. The Desktop passes `silent: true` under Calm_Mode or Reduced_Motion (R14.1, R14.2, R14.4, R14.10).
- The Calm_Mode subscription still calls `cancel()`, which removes any visible toast, including both new kinds, and clears retries (R7.7). `destroy()` also registers a no-op for `corvinSecond` (R7.14).
- One `toastEl` slot serves every kind, so at most one Atmosphere Toast exists (R7.11).

### game/quests.js and game/questEngine.js

- `QUEST_TRIGGERS` gains `'countdownEnded'`. `checkTrigger` needs no target field for it (R15.3).
- The private `CHAPTER_FLAGS` gains `chapter4Complete` to `chapter6Complete`, so its `chapterLevel` matches `files.js` for levels 0 to 6.
- A private `endingIsA(p)` reads `p.endingChosen === "A"` in a `try` and returns `false` on a throw or a non-object (R15.7).
- `RELEVANCE` changes and additions:

  ```js
  chapter4Pending: (p) => chapterLevel(p) === 3,
  chapter5Pending: (p) => chapterLevel(p) === 4,
  chapter6Pending: (p) => chapterLevel(p) === 5,
  evidencePending: (p) => chapterLevel(p) === 6 && !endingIsA(p),
  ```

- `private-folder` gets the text "Join the path pieces with a for loop." (R15.1). The seven new Quest_Definitions are appended in the R15.4 order (see Data Models).
- `questEngine.js` `applyEvent` gains `case "countdownEnded": return offerAll(state, triggerIs("countdownEnded"), progress);` (R15.8). `fileOpenedAfterSolve` already matches by `fileId` (R15.9). Every other rule applies unchanged (R15.10).

### game/progress.js (version 5)

- `PROGRESS_VERSION = 5`. `PROGRESS_KEYS` and `defaultProgress` gain the seven fields in the R16.2 order.
- New validators: `isEnding(v)` is `v === "A" || v === "B" || v === null`. `hasValidV5Fields(p)` is `hasValidV4Fields(p)` plus booleans `chapter4Complete`, `chapter5Complete`, `chapter6Complete`, hint levels `chapter4HintLevel`, `chapter5HintLevel`, `chapter6HintLevel`, and `isEnding(p.endingChosen)`.
- `buildV5(p, ch1, ch23, ch456, shownQuestIds)` replaces `buildV4`. `LATE_DEFAULTS` holds the seven defaults.
- `tryMigrate`: version 1, 2, and 3 keep their rules with `LATE_DEFAULTS`. Version `4` (a literal now) with `hasValidV4Fields` keeps every field and adds `LATE_DEFAULTS`. Version 5 with `hasValidV5Fields` copies every field. Anything else gives `null`, then defaults (R16.3 to R16.7).
- `validV5OrDefault(stored)` replaces `validV4OrDefault`.
- `mergeProgress`: `FLAG_KEYS` gains the three flags, and `LEVEL_KEYS` gains the three levels. One new rule:

  ```js
  const ENDING_RANK = Object.freeze({ null: 0, B: 1, A: 2 }); // read through a small function
  if (hasField(patch, 'endingChosen') && isEnding(patch.endingChosen)) {
    if (endingRank(patch.endingChosen) > endingRank(base.endingChosen)) base.endingChosen = patch.endingChosen;
  }
  ```

  Values outside `"A"`, `"B"`, and `null` are ignored (R16.9, R16.10).
- `resetProgressObject` already returns `defaultProgress(calmMode)`, which now includes the seven defaults (R16.12).
- Nothing about the Countdown, typing, or open screens is ever saved (R16.13).

### game/teamRestore.js and vellum-labs/team.js

```js
export const DANIEL_RESTORED_ROLE = 'Senior Developer';

export function shouldRestoreMira(raw) {
  try {
    if (typeof raw !== 'string') return false;
    return deserializeProgress(raw).endingChosen === 'A';
  } catch {
    return false;
  }
}
```

Saves of versions 1 to 4 migrate with `endingChosen: null`, so they never restore (R17.1 to R17.3). `restoreTeamPage` keeps its Mira steps. After `card.classList.add('team-card--restored')`, a separate `try` finds `[data-card="daniel"] .team-card__role` in two `querySelector` steps and sets its text to `DANIEL_RESTORED_ROLE`. A missing card or role element, or a throw there, leaves the result `true` (R17.4 to R17.6). The `false` path returns before touching either card (R17.7). `team.html` does not change (R17.9).

### main.js wiring (R11.13)

```js
requestCorvinSecond: () => atmosphere && atmosphere.requestCorvinSecond(),
showSignInToast: (o) => atmosphere && atmosphere.showSignIn(o),
onCountdownEnded: () => notify({ type: 'countdownEnded' }),
onEndingChosen: () => atmosphere && atmosphere.cancel(),
```

`onEndingChosen` clears any visible Atmosphere Toast and pending scare retry, so an older retry cannot fire during an ending. The Desktop runs it before `openMessage` or `showSignIn`, so the Sign_In_Toast is not affected. The `installAtmosphere` and `installQuestNotifier` calls stay as they are.

### Styles (`styles/endings.css`, imported from `main.css`)

- `.taskbar__countdown`: `font-size: 1rem`, `font-variant-numeric: tabular-nums`, `color: #ff9e8a` on the taskbar `#10162a` (about 9:1), no `transition` and no `animation` in any mode (R8.9, R18.1).
- `.unlock-dialog__choice`: the same look as `.unlock-dialog__close`, `font-size: 1rem`.
- `.ending-b`: `position: fixed; inset: 0; background: #000; color: #f2f5fa` (about 18:1), centered column, `z-index` above the taskbar. `.ending-b__time` at 3rem, `.ending-b__date` and `.ending-b__retry` at 1rem or larger.
- `.ending-b--fade`: `animation: ending-b-fade 1.5s ease-in both` from `opacity: 0` to `1`. `.calm-mode .ending-b--fade` and `@media (prefers-reduced-motion: reduce)` set `animation: none` as a second guard (R14.4).
- `.toast--signin` reuses the `.toast` look.

The reward windows reuse `.notes-article`, which is already 16px or larger and scrolls. No sound, image, or font file is added (R18.7).

## Data Models

### Story_Files

| id | kind | puzzleId | chapter | opens | Prerequisite_Line |
|---|---|---|---|---|---|
| `mira_diary.txt` | text | chapter1 | 1 | notes | `null` |
| `messages.db` | db | chapter2 | 2 | notes | "Solve mira_diary.txt first." |
| `contacts.zip` | zip | chapter3 | 3 | contacts | "Solve messages.db first." |
| `note.txt` | text | `null` | `null` | notes | `null` |
| `Private/` | folder | chapter4 | 4 | notes | "Solve contacts.zip first." |
| `door_log.csv` | csv | chapter5 | 5 | notes | "Solve Private/ first." |
| `trace.exe` | exe | chapter6 | 6 | notes | "Solve door_log.csv first." |
| `send_evidence.exe` | exe | `null` | 6 | ending | "Solve trace.exe first." |

Status at Chapter_Level `L` for a file with chapter `c`: `unlocked` when `c` is `null` or `L >= c`; `locked` when `L === c - 1` and the file has a puzzle; `unavailable` otherwise. This gives exactly the R1.5 table.

### Puzzle_Definitions

| Field | Chapter 4 | Chapter 5 | Chapter 6 |
|---|---|---|---|
| `fileId` | `Private/` | `door_log.csv` | `trace.exe` |
| Lesson lines | 1 | 2 | 2 |
| Starter lines | 5 | 5 | 3 |
| `expectedOutput` | `designs/hallowin_draft.png` | `ALERT` | `login from mira-laptop` |
| JS oracle in tests | `CHAPTER4_FRAGMENTS.join("")` | `CHAPTER5_ENTRY === "unknown" ? "ALERT" : "ok"` | `"login from " + CHAPTER6_SOURCE` |
| `hintKey` | `chapter4HintLevel` | `chapter5HintLevel` | `chapter6HintLevel` |

Answers are checked only by `checkOutput(stdout, expectedOutput)` (R3.9, R5.9, R9.9).

### Trace_Window lines

| Clock (local) | Lines |
|---|---|
| 2025-03-02 14:05 | heading, `2025-10-31 14:05  login from mira-laptop`, final |
| 2025-12-01 09:30 | heading, `2025-10-31 09:30  login from mira-laptop`, final |
| 2026-01-15 00:07 | heading, the three fixed lines, `2026-10-31 00:07  login from mira-laptop`, final |
| Invalid Date | heading, the three fixed lines, `2026-10-31 23:52  login from mira-laptop`, final |

### Countdown_Model state

| Field | Type | Meaning |
|---|---|---|
| `remainingMs` | integer 0 to 600000 | Time left |
| `lastAt` | number | Clock value of the last settled event |
| `dialog`, `hidden`, `calm` | boolean | Pause reasons |
| `reducedMotion` | boolean | Recorded only; never pauses |
| `endReported` | boolean | `ended` was already returned |

### Ending reducer state

`{ phase: "idle" | "choice" | "aTyping" | "aWaitCredits" | "bSignIn" | "bScreen" | "destroyed", choice: "A" | "B" | null, reduced: boolean }`

### Quest_Definitions (appended after the existing nine)

| id | kind | title | text | trigger | action | relevance |
|---|---|---|---|---|---|---|
| `private-folder` (changed text) | quest | New Quest: Private/ | Join the path pieces with a for loop. | afterNotification `contacts-unlocked` | none | chapter4Pending |
| `private-unlocked` | complete | Quest complete: Private/ | Look at the design file's details. | fileOpenedAfterSolve `Private/` | openFile `Private/` | none |
| `door-log` | quest | New Quest: door_log.csv | Find the entry that needs an alert. | afterNotification `private-unlocked` | openFile `door_log.csv` | chapter5Pending |
| `door-log-unlocked` | complete | Quest complete: door_log.csv | Read what happened on Halloween night. | fileOpenedAfterSolve `door_log.csv` | openFile `door_log.csv` | none |
| `trace-exe` | quest | New Quest: trace.exe | Write a function that returns the login source. | afterNotification `door-log-unlocked` | openFile `trace.exe` | chapter6Pending |
| `countdown-ended` | quest | Hint: trace.exe | The timer stopped. Open trace.exe to see who keeps logging in. | countdownEnded | openFile `trace.exe` | chapter6Pending |
| `trace-unlocked` | complete | Quest complete: trace.exe | See where every login came from. | fileOpenedAfterSolve `trace.exe` | openFile `trace.exe` | none |
| `send-evidence` | quest | New Quest: Send the evidence | Open send_evidence.exe and choose what to do. | afterNotification `trace-unlocked` | openFile `send_evidence.exe` | evidencePending |

Catch-up on `desktopShown` (R15.11): `onDesktopShown` offers every `afterNotification` entry. At most one chapter quest is relevant at each level: `private-folder` at 3, `door-log` at 4, `trace-exe` at 5, and `send-evidence` at 6 until Ending_A.

### Progress version 5

```js
{
  version: 5,
  bootSeen: false, stickyDismissed: false, hintLevel: 0, tutorialComplete: false,
  chapter1Complete: false, chapter1HintLevel: 0,
  chapter2Complete: false, chapter2HintLevel: 0,
  chapter3Complete: false, chapter3HintLevel: 0,
  chapter4Complete: false, chapter4HintLevel: 0,
  chapter5Complete: false, chapter5HintLevel: 0,
  chapter6Complete: false, chapter6HintLevel: 0,
  endingChosen: null,
  shownQuestIds: [],
  calmMode: false,
}
```

**Field ownership.** The Desktop owns every chapter flag, every chapter hint level, and `endingChosen` (`DESKTOP_FIELDS`). The Quest_Notifier owns `shownQuestIds`, the controls own `calmMode`, and the lock screen flow owns `bootSeen`, `stickyDismissed`, `hintLevel`, and `tutorialComplete`, as today.

**How saves merge.**

| Field | Rule |
|---|---|
| Boolean flags (13) | OR |
| Hint levels (7) | Maximum of valid integers 0 to 3 |
| `endingChosen` | Higher Ending_Rank (`null` < `"B"` < `"A"`) of valid values |
| `shownQuestIds` | Ordered union, catalog ids only |
| `calmMode` | Replace |

One consequence, kept on purpose: choosing "Close the laptop" after an earlier "Send the evidence" plays Ending_B but keeps `endingChosen: "A"` saved, because the evidence stays sent. The team page stays restored, and only Reset clears it. The README says so (R21.7).

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Properties 1 to 11 map one-to-one to the R20.3 items a to k. Properties 12 and 13 cover the two other pure modules of this feature, the trace line builder and the ending reducer. Everything that is fixed data or one DOM scenario is covered by examples in the Testing Strategy.

The reflection step removed these overlaps:

- The R1.3, R1.5 to R1.12 file checks are one property (Property 1), because a single model level decides every status and every Route.
- Key order (R16.2) and invalid-input defaults (R16.6) are part of the totality property (Property 2) and are not a separate property.
- The merge rules for flags, hint levels, and `endingChosen` (R16.9 to R16.11, R11.9) are one reference-model property (Property 3).
- The Countdown pause, rate, floor, and single-report rules (R8.5 to R8.10, R8.17) are one timeline property (Property 4).
- Calm, typing, retry, and single-slot rules for the Corvin_Second_Toast (R7.2, R7.4 to R7.7, R7.11) are one timeline property (Property 5).

### Property 1: Chapter order is never skipped

*For any* Progress value, including `fc.anything()`, records of arbitrary values for the six chapter flags (any of them missing), objects whose flag getters throw, and a throw-all Proxy, `getFileStatus`, `routeOpen`, `listFiles`, and `listStoryFiles` never throw, and:

- with the model level `L` written from the Glossary (`c1 = chapter1Complete === true`, `cN = c(N-1) && chapterNComplete === true`, a throwing read counts as `false` for that flag and every later one), every Story_File status equals the R1.5 table at `L`;
- `listStoryFiles` returns the eight Story_Files in order with those statuses, and `listFiles` returns exactly the four Early_Files;
- `routeOpen` of every Story_File is `{ kind: "puzzle", puzzleId, fileId }` when `locked`, `{ kind: "unavailable", fileId }` when `unavailable`, and `{ kind: opens, fileId }` when `unlocked`, where `opens` is `notes`, `contacts`, or `ending` from the catalog;
- a Late_File is never `locked` or `unlocked` while `L` is below its chapter minus one or below its chapter, and `send_evidence.exe` is never `locked`.

**Validates: Requirements 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 1.10, 1.11, 1.12**

### Property 2: Migration never throws and gives valid version 5 Progress

*For any* input to `migrateProgress`, and *for any* string input to `deserializeProgress`, the call never throws and returns valid version 5 Progress whose keys are exactly `PROGRESS_KEYS` in the R16.2 order. The inputs include `fc.anything()`, arbitrary JSON strings, valid version 1 to 5 objects, valid version 5 objects with one field removed, retyped, or out of range (including `endingChosen` values such as `"a"`, `"C"`, `""`, `0`, and `false`), versions 6 and higher, and objects whose getters throw. For every input that is not a valid version 1 to 5 save, the result deep-equals `defaultProgress()`.

**Validates: Requirements 16.2, 16.6, 16.7**

### Property 3: Saves never downgrade `endingChosen` or revert the new chapter fields

*For any* interleaving of writer saves through `updateProgress` on a fake store, the stored Progress after every step matches a reference model. The interleaving mixes the Desktop writer sending `pick(sessionCopy, DESKTOP_FIELDS)` from possibly stale snapshots, the other existing writers, patches with invalid values for the seven new fields (such as `"true"`, `1`, `4`, `-1`, `1.5`, `null` for flags and levels, and `"a"`, `"C"`, `0`, `undefined` for `endingChosen`), saves that throw, and `resetProgress` calls. In the model:

- `chapter4Complete`, `chapter5Complete`, and `chapter6Complete` are the OR of their valid writes since the last Reset;
- `chapter4HintLevel`, `chapter5HintLevel`, and `chapter6HintLevel` are the maximum of their valid writes since the last Reset;
- `endingChosen` is the highest Ending_Rank (`null` < `"B"` < `"A"`) of its valid writes since the last Reset, so it never moves to a lower rank except through Reset;
- every version 4 field keeps its existing rule.

**Validates: Requirements 11.9, 16.9, 16.10, 16.11**

### Property 4: The Countdown never runs while paused, whatever Reduced_Motion says

*For any* timeline of events fed to `reduceCountdown`, made of `tick`, `dialog` open and close, `hidden` changes, `calm` changes, and `reducedMotion` changes, each with a non-decreasing `now`, plus a few malformed events and non-finite or backward `now` values, starting from `createCountdown`:

- `reduceCountdown` never throws;
- across any event, if a Desktop_Dialog was open, the page was hidden, or Calm_Mode was on before the event, `remainingMs` does not change;
- otherwise `remainingMs` decreases by exactly `min(remainingMs, now - lastAt)` for valid forward times, whatever the `reducedMotion` flag is;
- `remainingMs` never goes below 0 or above 600000;
- `ended` is `true` at most once in the whole timeline, and only on the event where `remainingMs` first becomes 0;
- `formatCountdown(remainingMs)` always matches `/^(0\d|10):[0-5]\d$/` and is "00:00" only when `remainingMs` is 0.

**Validates: Requirements 8.4, 8.5, 8.6, 8.7, 8.8, 8.9, 8.10, 8.17**

### Property 5: The Corvin_Second_Toast obeys the Scare_Gate

*For any* timeline of keystrokes, Calm_Mode changes, `requestCorvinSecond` calls, `requestWallpaperScare` and `requestCorvinMessage` calls, close-button clicks, and time advances, run on a fake clock with the real `createScareGate`, `setScareGate`, and `installAtmosphere` on a fake DOM:

- the Corvin_Second_Toast never appears while Calm_Mode is on or while `isTyping()` is true;
- each appearance time equals the time of a `requestCorvinSecond` call or that time plus `RETRY_DELAY_MS`, and each call leads to at most one appearance;
- no Corvin_Second_Toast is visible at any point while Calm_Mode is on;
- the toast host never holds more than one Atmosphere Toast.

**Validates: Requirements 7.2, 7.4, 7.5, 7.6, 7.7, 7.11**

### Property 6: The new puzzles accept the right output from any program and reject every near miss

*For each* of the Chapter_4_Puzzle, the Chapter_5_Puzzle, and the Chapter_6_Puzzle, and *for any* template program that prints the answer, the template's known stdout (computed in JavaScript from `CHAPTER4_FRAGMENTS`, `CHAPTER5_ENTRY`, or `CHAPTER6_SOURCE`) is accepted by `checkOutput(stdout, expectedOutput)` with and without one trailing newline. *For any* single-character insertion, deletion, or substitution of the expected text, with and without one trailing newline, `checkOutput` rejects it. "ok" is always rejected for the Chapter_5_Puzzle.

**Validates: Requirements 3.9, 3.10, 5.9, 5.10, 9.9, 9.10**

### Property 7: Older saves migrate to version 5 without losing a field

*For any* valid version 4 object, `migrateProgress` returns every version 4 field value, with `shownQuestIds` equal to `normalizeShownIds` of the input, `version: 5`, and the seven new fields at their defaults. *For any* valid version 1, 2, or 3 object, it returns the same result as the existing migration rule for that version, with `version: 5` and the seven new fields at their defaults.

**Validates: Requirements 16.3, 16.4**

### Property 8: Version 5 Progress round-trips

*For any* valid version 5 Progress, with `shownQuestIds` a shuffled subarray of `QUEST_IDS` and `endingChosen` from `fc.constantFrom("A", "B", null)`, `deserializeProgress(serializeProgress(p))` deep-equals `p`, and `serializeProgress(deserializeProgress(serializeProgress(p)))` equals `serializeProgress(p)`.

**Validates: Requirements 16.5, 16.8**

### Property 9: Reset keeps only Calm_Mode

*For any* valid version 5 Progress, `resetProgressObject` returns `defaultProgress(p.calmMode)`: every chapter flag is `false`, every hint level is `0`, `endingChosen` is `null`, and `shownQuestIds` is `[]`.

**Validates: Requirements 16.12**

### Property 10: Late quests show once and only while relevant

*For any* timeline run through `tests/questSim.js` with quest events (`desktopShown`, `fileOpenedAfterSolve` with every Story_File id and unknown ids, `countdownEnded`), dialog and Atmosphere toast holds, keystrokes, reloads, Progress changes that move forward through the six chapter flags and set `endingChosen` to `"B"` or `"A"` (plus a few backward flips at low weight), toast closes, and time advances:

- no Notification_Id appears twice in the show log;
- `door-log` shows only while `chapter5Pending` holds, `trace-exe` and `countdown-ended` only while `chapter6Pending` holds, and `send-evidence` only while `evidencePending` holds, each evaluated on the Progress at show time;
- `private-unlocked`, `door-log-unlocked`, and `trace-unlocked` show only after a `fileOpenedAfterSolve` event with their own `fileId`, and `countdown-ended` only after a `countdownEnded` event.

**Validates: Requirements 15.2, 15.5, 15.8, 15.9, 15.10**

### Property 11: The team page restores Mira exactly after Ending_A

*For any* raw save, drawn from arbitrary strings, arbitrary JSON, valid version 1 to 4 saves, valid version 5 saves with `endingChosen` from `fc.constantFrom("A", "B", null)` and arbitrary chapter flags, and version 5 saves with an invalid `endingChosen`, plus non-string values, `shouldRestoreMira` never throws and returns `true` exactly when the value is a string and `deserializeProgress(raw).endingChosen === "A"`.

**Validates: Requirements 17.1, 17.2, 17.3**

### Property 12: Trace lines put Today last and keep only earlier logins

*For any* `Date` built from a year between 1000 and 9999, any month, day, hour, and minute, and also for invalid Dates, `buildTraceLines` never throws and returns lines where:

- the first line is "Remote login history" and the last line is "She is still logging in.";
- the second-to-last line is `${Y}-10-31 ${HH}:${MM}  login from mira-laptop`, with `Y`, `HH`, and `MM` from the clock's local `getFullYear`, `getHours`, and `getMinutes` (or from `TRACE_FALLBACK` for an invalid Date);
- the other lines are exactly the `TRACE_FIXED_LOGINS` whose date is before `${Y}-10-31`, in their fixed order;
- every login line matches `/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}  login from mira-laptop$/`.

**Validates: Requirements 10.2, 10.3, 10.4, 10.5**

### Property 13: An ending saves once per choice and does nothing after destroy

*For any* sequence of ending events (`open`, `cancel`, `choose` with any value and any `reduced` flag, `typingDone`, `messageClosed`, `timer` with any name, `tryAgain`, `destroy`, and malformed events) fed to `reduceEnding` from `createEndingState()`:

- the reducer never throws;
- a `save` effect appears only for a `choose` with `"A"` or `"B"` received in phase `choice`, exactly one per such event, and is followed in the same effect list by exactly one `reportChoice` with the same value;
- a `cancel` produces no `save`;
- every accepted `choose("A")` that is not followed by `destroy` before its credits timer produces exactly one `openCredits`, also when `messageClosed` arrives before `typingDone`;
- after a `destroy` event, every later event returns no effects.

**Validates: Requirements 12.4, 12.5, 12.6, 12.8, 12.10, 13.8, 13.9, 14.9**

## Error Handling

| Situation | Behavior |
|---|---|
| `getFileStatus`, `routeOpen`, `listFiles`, or `listStoryFiles` gets a non-object, wrongly typed flags, throwing getters, or a hostile Proxy | `chapterLevel` stops at the first flag that is not `true` or that throws. Nothing throws, and nothing unlocks early (R1.12). |
| A puzzle Route has no definition in `PUZZLES` | `puzzleFor` returns `null`; the Desktop opens the Not_Available_Dialog (R11.2, R11.15). |
| A correct run arrives after `destroy()` or Reset | `handleSolved` returns at once: no save, window, hook, scare, or Countdown change (R11.10). |
| A choice arrives after `destroy()` or Reset | The reducer is in phase `destroyed` and returns no effects; `persist` also returns early (R12.10). |
| `saveProgress` throws on a solve or a choice | `persist` already updated the session copy, so the file stays open and the ending plays. The next successful save re-sends every Desktop field. |
| The injected clock throws or returns an invalid Date | `clock()` falls back to `new Date()`. `buildTraceLines` uses `TRACE_FALLBACK` for an invalid Date. The Countdown uses `Date.now()` when `now()` throws. |
| `now` moves backward or is not finite | `reduceCountdown` counts zero elapsed time and keeps `lastAt` (Property 4). |
| `document.visibilityState` is missing (fake DOM, old browsers) | `isHidden()` returns `false`, so only dialogs and Calm_Mode pause the Countdown. |
| A Desktop_Dialog is open when the Countdown starts | The controller starts with `dialog: true`, so the display shows 10:00 and waits. |
| The Countdown reaches 00:00 | It stays at "00:00", announces once, reports `onCountdownEnded` once, and clears its interval. Progress, files, and windows do not change (R8.10, R8.11). |
| Corvin_Second_Toast blocked by Calm_Mode or typing | One retry after `RETRY_DELAY_MS`, then dropped. No announcement or sound for a blocked request (R7.6). |
| Calm_Mode turns on while the Corvin_Second_Toast or the Sign_In_Toast is visible | `cancel()` removes the toast and clears retries (R7.7). The Ending_B timer keeps running, so the Ending_B_Screen still appears, without fade. |
| `opts.showSignInToast` is missing or throws | Ignored. The Ending_B_Screen still appears after `SIGN_IN_HOLD_MS`. |
| The player closes the Mira_Message_Window during typing | The render cleanup sends `messageClosed`; typing stops and the Credits_Window opens after `CREDITS_DELAY_MS` (R13.8). |
| `wm.destroy()` runs window cleanups during Desktop teardown | The ending reducer is already `destroyed`, so `messageClosed` produces nothing. |
| The player opens `send_evidence.exe` during an ending | `openFile` is blocked while a dialog is open, and the reducer accepts `open` only in `idle`, so nothing opens until the ending finishes. |
| Choosing B after an earlier A | Ending_B plays. The saved `endingChosen` stays `"A"` by the Ending_Rank merge, and the team page stays restored. |
| Saved data is version 1 to 4 | Migrated to version 5 with defaults for the seven new fields (R16.3, R16.4). |
| Saved data is corrupt, has an invalid `endingChosen`, or has version 6 or higher | `defaultProgress()`; `loadProgress` applies the reduced-motion Calm default (R16.6). |
| `restoreTeamPage` finds no Daniel card or role element, or the lookup throws | Mira's card is still restored and the function returns `true` (R17.6). |
| A `countdownEnded` event arrives when no definition is relevant | `offer` drops it through `isRelevant`, as for every other trigger. |

## Testing Strategy

All tests run with `npm test` (`node --test`) as a single run, with the existing `fast-check` dev dependency. No dependency is added. DOM tests use `tests/fakeDom.js` (extended only with new helpers if needed), and timers use `node:test` `mock.timers` or injected `setTimer`, `clearTimer`, and `now`. Every test listed here is required; none is optional (R20.5).

PBT fits the core of this feature: the chapter chain over arbitrary Progress values, output checking over arbitrary text, migration and merge over arbitrary saves, and the Countdown, Scare_Gate, quest, and ending logic over arbitrary timelines. Window rendering, dialog DOM, focus, and styles are checked with examples and static checks.

### Property-based tests

- Each correctness property has a single property test in its own file under `tests/`, with `numRuns` of at least 100. Timeline properties (4, 5, 10, 13) use 200 to 300 runs (R20.4).
- Each file starts with `// Feature: hallowin-chapters-4-6-ending, Property N: <property text>` and `// **Validates: Requirements X.Y**`.
- Generators that would trip throwing getters yield descriptors and build the hostile objects inside the property, as `quests.relevanceChain.property.test.js` does.
- New file names avoid the prefixes of the unchanged file groups in R19.5 (`desktop*`, `corvin*`, `atmosphere*`, `scares*`, `questEngine.*`, `teamRestore*`).

| File | Property | R20.3 item |
|---|---|---|
| `late.chapterOrder.property.test.js` | 1 | a |
| `progress.v5.migrate.property.test.js` | 2 | b |
| `progress.v5.merge.property.test.js` | 3 | c |
| `countdown.pause.property.test.js` | 4 | d |
| `secondToast.gate.property.test.js` | 5 | e |
| `puzzle.late.property.test.js` | 6 | f |
| `progress.v5.legacy.property.test.js` | 7 | g |
| `progress.v5.roundtrip.property.test.js` | 8 | h |
| `progress.v5.reset.property.test.js` | 9 | i |
| `late.quests.property.test.js` (uses `tests/questSim.js` unchanged) | 10 | j |
| `restore.ending.property.test.js` | 11 | k |
| `trace.lines.property.test.js` | 12 | extra |
| `ending.reducer.property.test.js` | 13 | extra |

### Example-based unit tests (new files)

- **`chapter4.test.js`, `chapter5.test.js`, `chapter6.test.js`** (R20.2a to c): each definition passes `validatePuzzleDefinition` with `[]`; exact `id`, `fileId`, `hintKey`, lesson lines (and their one-space join for Chapters 5 and 6), starter code string, hints in order, prompt, success text, and wrong text; `expectedOutput` equals the JavaScript oracle and is accepted with and without `"\n"`. Reward data: `DESIGN_FILE_LINES` exact and containing the R4.4 facts; `DOOR_LOG_LINES` exact, the two required lines in order with two spaces, and no word from the gore and threat lists; `buildTraceLines` for the four clocks in the Data Models table.
- **`files.late.test.js`** (R20.2d): the R1.5 table for every level 0 to 6 and every Story_File, built from minimal Progress objects; the Route of every Late_File at every level; `send_evidence.exe` never `locked`; `LATE_FILES` fields; `listFiles` still four files; `prerequisiteLine` for every Late_File, the two existing values, and `mira_diary.txt`, `note.txt`, `"__proto__"`, `""`, `42`, `null`, `undefined`, `{}`.
- **`lateChapters.flow.test.js`** (fake DOM, mocked timers; R20.2e, f): the Not_Available_Dialog for each Late_File below its level, with the message line, the Prerequisite_Line, and Close, and no runner call or window; for each of Chapters 4 to 6 at the right level: lesson before prompt, wrong text, hint saved and shown on reopen, one save with the chapter flag, padlock state under normal and Calm_Mode, the reward window `file:<id>` with its lines and `focusable`, `onFileOpenedAfterSolve` once with the file id, `onDialogOpen` and `onDialogClose` once each, File_Explorer statuses after the solve, reopening focuses the window and reports nothing; Chapter 5 calls `requestCorvinSecond` once and then shows the Countdown_Display; Chapter 4 and 6 request no scare; Chapter 6 removes the Countdown_Display; `puzzleFor` returns the matching definition for `chapter1` to `chapter6` and `null` without throwing for `"chapter7"`, `"__proto__"`, `"constructor"`, `""`, `undefined`, `null`, and `42` (R11.1, R11.15); a late correct run after `destroy()` saves nothing; the File_Explorer lists eight rows and the Start_Menu four; reward windows fit at 1280x720 and 1920x1080; the Trace_Window uses the injected `now`.
- **`secondToast.test.js`** (fake DOM, injected timers; R20.2g): exact sender and message; one announcement of `CORVIN_SECOND_ANNOUNCEMENT`; close button; removal after 8000 ms; no dim class; one sound; blocked under Calm_Mode; blocked while typing, then shown once by the retry, or dropped if still typing; Calm_Mode on removes it and clears the retry; replacing and being replaced by the other kinds keeps one toast; `visibleToastKind()` is `'corvinSecond'`; destroy removes it; `buildCorvinToast()` with no argument still builds the Phase 2-3 DOM. `showSignIn`: text, one announcement, sound unless `silent`, no `fireScare` (shows even with a blocking gate), shown while Calm_Mode is on and silent when called with `silent: true` (R14.10), replaces a visible toast, `visibleToastKind()` is `'signIn'`.
- **`countdown.test.js`** (pure; R20.2h): `createCountdown` at 600000; `formatCountdown` at 600000, 599001, 599000, 1000, 1, 0, and out-of-range values; running decrease; no change while `dialog`, `hidden`, or `calm`; time spent hidden not counted after it becomes visible; `reducedMotion` changes nothing; one `ended`.
- **`countdownClock.test.js`** (fake DOM, fake clock; R20.2h): the tray order with and without the Countdown_Display; `role="timer"` and an `aria-label` that contains the time; the start announcement once; update at least once per second; pause on `setDialogOpen(true)`, on the visibility subscription, and on Calm_Mode; counting under a Reduced_Motion `matchMedia` stub; stop at "00:00" with one `onEnded` and one end announcement, still visible; `stop()` and `destroy()` remove the element and leave no interval; the stylesheet rule for `.taskbar__countdown` declares no `transition` or `animation`. A Desktop-level check: `markShown` at level 5 shows "10:00"; at levels 0 to 4 and 6 no Countdown_Display; running to zero changes no Progress field and closes no window; `onCountdownEnded` once.
- **`endings.test.js`** (fake DOM, mocked timers; R20.2i): `send_evidence.exe` at level 6 opens the Ending_Choice_Dialog with the title, message, two buttons in order, focus on "Send the evidence", the Desktop inert, and `onDialogOpen` once; Escape closes with no save and focus back on the opener; Ending_A: one save with `endingChosen: "A"`, `onEndingChosen("A")` once, `file:mira.txt` typing one character per 40 ms, full message at the end, one Live_Region announcement, no `noteKeystroke` call, Credits_Window 2000 ms later with `GAME_TITLE` and "All characters are fictional."; Ending_A under Calm_Mode and under Reduced_Motion: full message at once; closing the message window early still opens the credits; Ending_B: one save with `"B"`, `showSignInToast` called with `silent: false` (and `true` under Calm_Mode or Reduced_Motion), the Ending_B_Screen after 2000 ms with "11:52 PM", "October 31", "Try again", the fade class only in normal mode, focus on "Try again", `onDialogOpen` once; "Try again" and Escape remove it, call `onDialogClose` once, and focus the icon grid; `send_evidence.exe` opens the choice again after either ending; `destroy()` during typing or before the screen leaves no timers and no screen. Pure checks of `reduceEnding` for every row of the transition table.
- **`quests.late.test.js`** (R20.2j): each new and changed Quest_Definition deep-equals its expected object and passes `validateQuestDefinition`; the full catalog order; `countdownEnded` in `QUEST_TRIGGERS`; every Relevance_Condition at every level 0 to 6 with each `endingChosen` value; `chapter4Pending` false at levels 4 to 6; `fileOpenedAfterSolve` with each Late_File id offers only its own quest; `countdownEnded` offers only `countdown-ended`; the `desktopShown` catch-up queues `door-log`, `trace-exe`, or `send-evidence` at levels 4, 5, and 6, and nothing at level 6 once `endingChosen` is `"A"`; no new `reminder`; texts free of HTML, links, brand, gore, and threat words; `normalizeShownIds` keeps the new ids.
- **`progress.v5.test.js`** (R20.2k): `PROGRESS_VERSION === 5`; defaults; key order; one valid example each of version 1, 2, 3, and 4 migrated; `{"version":6}` gives defaults; an invalid `endingChosen` gives defaults; `mergeProgress` examples for `endingChosen` (`null`+`"B"`, `"B"`+`"A"`, `"A"`+`"B"`, invalid values); Reset keeps only `calmMode`; the serialized save after a Countdown and an ending contains only `PROGRESS_KEYS`.
- **`restore.ending.test.js`** (R20.2l): `shouldRestoreMira` for version 5 saves with `"A"`, `"B"`, and `null`, and for valid version 1 to 4 saves; `restoreTeamPage` on a fake page fills Mira's card and sets Daniel's role to "Senior Developer"; on a page without a Daniel card it still restores Mira and returns `true`; with no restore both cards stay unchanged; storage is never written.
- **`late.static.test.js`** (R11.13, R18.1, R18.5, R18.7, R18.8): `chapter4.js` to `chapter6.js`, `countdown.js`, and `ending.js` have no imports; `main.js` passes `requestCorvinSecond`, `showSignInToast`, `onCountdownEnded`, and `onEndingChosen` to `mountRealDesktop`; every `assets/` path in the new and changed sources is already known; every `font-size` in `styles/endings.css` is at least 1rem; `main.css` imports `endings.css`; no new visible string contains a brand word or "Notepad"; `vellum-labs/team.html` keeps Daniel's static role text and both removal comments.

### Edits to existing tests (R19)

Only the files and edit kinds listed in R19.2 and R19.3 change:

- the fifteen progress test files: version 4 becomes 5, the seven new fields are added to fixtures, generators, key lists, merge tables, and validity oracles, the newer-version example becomes 6, and `endingChosen` merges by Ending_Rank in the reference models;
- `quests.test.js` and `quests.chapters.test.js`: the `private-folder` text and the seven appended definitions in the expected lists;
- `quests.relevanceChain.property.test.js`: `RELEVANCE_KEYS` gains `chapter5Pending`, `chapter6Pending`, and `evidencePending`, and the "five keys" test name may say eight. Its assertions stay green because its generator never sets `chapter4Complete`, so `chapterLevel(p) === 3` and `c3` agree;
- the six team page and Restore_Decision files: fixtures tie the restore to `endingChosen === "A"` in a valid version 5 save;
- `progress.v4.test.js`: besides its version-bump edits, only the test "shouldRestoreMira follows chapter1Complete for serialized v4 saves" changes under edit kind i. It expects `shouldRestoreMira` to return `true` exactly for a valid version 5 save with `endingChosen: "A"`, and `false` for valid version 5 saves with `"B"` and `null`, so it still checks both a restoring and a non-restoring save (R19.4). Its name may name Ending_A and version 5. Nothing else in the file changes;
- `desktop.chapters.test.js`: the one assertion `assert.equal(puzzleFor("chapter4"), null)` becomes `assert.equal(puzzleFor("chapter7"), null)`, and nothing else in the file changes (R19.2j).

Every other existing test stays unchanged and green.

### Manual QA and documentation

`docs/manual-qa.md` and `README.md` get the R21 additions and updates. Contrast ratios and scrolling with mouse and keyboard are confirmed manually at 1280x720 and 1920x1080.

The README states that, after Ending_A, choosing "Close the laptop" plays Ending_B while the evidence stays sent: the saved `endingChosen` stays `"A"` under the Ending_Rank merge, so the team page stays restored (R21.7). It also states that the Sign_In_Toast is part of Ending_B, so it shows under Calm_Mode without sound.
