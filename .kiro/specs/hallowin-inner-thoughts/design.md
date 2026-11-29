# Design Document

## Overview

This feature adds the player character's inner thoughts. A thought is one italic line shown in a quiet Thought_Bubble at the bottom center of the Desktop after the player discovers a clue. Every shown thought is also listed in a new, always-unlocked file `thoughts.txt`. Three story texts change so the ARG clues match the thoughts.

The design copies the Phase 3 quest pattern, which already solves the same problem for Quest_Toasts:

1. **A frozen catalog in a pure leaf module.** `src/game/thoughts.js` holds the twelve Thoughts, their ids, their catch-up rule, and a validator. It imports nothing, like `src/game/quests.js`.
2. **A pure reducer.** `src/game/thoughtEngine.js` owns the Thought_Queue, the holds, the Bubble_Pause, and all timing. It gets time, typing state, and progress through a `ctx` argument and page visibility through events. It has no DOM, storage, or timers, like `src/game/questEngine.js`.
3. **A thin DOM shell.** `src/os/thoughtBubble.js` turns every input into one engine step, renders or removes the bubble, saves `shownThoughtIds` through `updateProgress`, and keeps one wake timer at `nextWakeAt()`, like `src/os/questNotifier.js`.
4. **Additive wiring.** `src/main.js` installs the bubble next to the Atmosphere and the Quest_Notifier and forwards the existing Desktop callbacks to both. The Desktop gains the `thoughts.txt` path, the nine-file Explorer list, and a method to receive the session thought ids. No Success_Flow step changes.

### Findings from reading the code

- **The Quest_Notifier loop fits as is.** `installQuestNotifier` runs `step(state, event, ctx)`, applies `showId` and `closedId` to the DOM, saves, and reschedules a single wake timer at `nextWakeAt(state, ctx)`. The thought shell uses the same loop with its own engine, so the two never share state or timers (R12.6).
- **The Quest_Notifier reads `document.visibilityState` itself.** R3.15 forbids that for the thought modules. The Visibility_Source is therefore built in `src/main.js` and injected. The engine receives page visibility only as `{ type: "visibility", hidden }` events.
- **The notifier forces `typing: true` on its own keydown.** Its capture-phase keydown step runs before `main.js` calls `gate.noteKeystroke()`, so `isTyping()` would still read `false` there. The bubble runs no step on page keystrokes. It runs steps on wake timers, Desktop events, visibility reports, and its own pointer, focus, click, and key events. A key event on the bubble only closes it, and the 1000 ms Thought_Gap keeps the next start away from it. Every start therefore reads `isTyping()` after the gate has seen the keystroke, and the bubble needs no document keydown listener.
- **`views` in the Desktop get `update(files)` on every refresh.** `refreshFileStates` calls `update(listStoryFiles(progress))` on every view in the `views` map. The Thoughts_Window is therefore not put in `views`. It keeps its own article reference.
- **`routeOpen` must stay unchanged for `thoughts.txt`.** `tests/files.route.property.test.js` expects `unavailable` for ids outside `FILES`. The Desktop's `openFile` checks for `thoughts.txt` before it calls `routeOpen` (R6.6).
- **`files.js` must import nothing.** `tests/chapters.static.test.js` checks this. The Thoughts_File entry is plain data in `files.js`. It does not import the Thought_Catalog.
- **`progress.js` may import only `quests.js` today.** `tests/imports.test.js` pins this. R14.2l allows exactly one edit: the allowed set becomes `./quests.js` and `./thoughts.js`.
- **No stacking context sits between the windows and the Desktop root.** `.desktop-root` is `position: fixed` (a stacking context). `.desktop` and `.desktop__windows` have no `z-index`. Windows get inline `z-index` 1 to N (`windowManager.js` sets `index + 1`). The Start_Menu is 900, the Toast_Host 950, `#dialog-layer` 2000, and the Taskbar 9000. A bubble at `z-index: 800` inside `.desktop` is above every window and below the Start_Menu, the toasts, the dialogs, and the Taskbar (R5.4).
- **The Toast_Host is `right: 12px; bottom: 56px`, and a Toast is at most `min(440px, 100vw - 24px)` wide.** This gives the Toast_Area of the Glossary. The bubble width rule in "Styles" is derived from it.
- **The fake DOM (`tests/fakeDom.js`) has no `transitionend`, `matchMedia`, or `visibilityState`.** The bubble ends its fade with a timer of `THOUGHT_FADE_MS`, and reads Reduced_Motion and visibility through injected functions.
- **The Desktop saves the session copy before it reports an ending.** In the ending effects, `save(choice)` runs before `reportChoice(choice)`. So `getProgress().endingChosen` is already set when the Ending_Event reaches the bubble.
- **The Sticky_Note already scrolls.** `.sticky-note` has `max-height: calc(100vh - 32px)` and `overflow-y: auto`, and its button is inside the scrolling window. A ninth line fits at 1280x720 (about 600px of content in 688px), so no CSS change is needed (R10.3).

### Key decisions

| Decision | Choice | Reason |
|---|---|---|
| Who owns the Thought_Visible_Time | The engine. Pointer, focus, and visibility arrive as events, and the engine reports the expiry time through `nextWakeAt` | The pause and restart rules (R4.2 to R4.4, R3.10) become pure and property-testable (R15.3c). The quest notifier keeps its dismiss timer in the shell, which works there because it has no hidden-page pause. |
| Close time with a fade | The engine closes the Thought at the moment the fade-out starts. The shell keeps a non-interactive fading element for `THOUGHT_FADE_MS` | R4.8 defines the close time as the fade-out start, so Thought_Gap and Follower Due_Times are counted from it. Thought_Gap (1000 ms) is longer than the fade (300 ms), so two bubbles never overlap. |
| Page visibility input | Events only, from the injected Visibility_Source | R3.15 and R3.16. The shell reads `isPageHidden()` once at install and passes each subscription report at once. |
| `t-choice` after an ending | `t-choice` is recorded without a bubble whenever it would be queued while an ending is known (an Ending_Event in this session, or `endingChosen` of the session Progress is `"A"` or `"B"`) | R2.14 covers the queued case. Its stated aim, "never shows after the choice is made", also needs the case where `t-trace` is still queued when the choice is made, and the case of a reload. One rule covers all three. |
| Thoughts_Window data | The Desktop keeps the session Shown_Thought_Ids. It starts from `progress.shownThoughtIds` and receives updates through a new `setShownThoughtIds(ids)` method | The Desktop works without the bubble (R12.7) and never saves `shownThoughtIds` itself (R7.12). |
| Where the bubble lives | Inside `.desktop`, after the Toast_Host, created only while a Thought shows. The Desktop exposes the parent as `thoughtHost` | A Desktop without the bubble keeps its exact DOM (R12.7). Being inside `.desktop` puts the bubble below `#dialog-layer` (R5.4). |
| Thoughts_File list | A separate frozen `THOUGHTS_FILE` and a new `listExplorerFiles(progress)` | `FILES`, `LATE_FILES`, `listFiles`, `listStoryFiles`, `getFileStatus`, and `routeOpen` keep every result (R6.2). Same pattern as `LATE_FILES`. |
| Catch-up for old saves | Computed in `migrateProgress` from the migrated object, through `catchUpIds` of the pure catalog | Pure and total (R8.9). Fields a version does not have are at their defaults, so stray extra keys in an old save never add thoughts. |
| Bubble width | `max-width: min(36rem, max(18rem, calc(100vw - 944px)))`: shrinks with the viewport to stay out of the Toast_Area, never below 18rem (288px), never above 36rem (576px) | From 1280 to 1920 pixels wide the `100vw - 944px` term keeps the bubble out of the Toast_Area (R5.3). The 18rem floor keeps the text readable on narrower windows, where the term alone would shrink toward zero. Below about 1232px the floor wins and the bubble may reach the Toast_Area's horizontal band, which R5.3 allows because it covers only 1280x720 to 1920x1080. |
| Thought_Fade | 300 ms CSS animation on a class that the shell adds only outside Calm_Mode and Reduced_Motion. CSS turns it off again under `.calm-mode` and the reduced-motion media query | The JS rule is testable on the fake DOM. The CSS rule is a second guard, as `.quest-toast` already has. |

## Architecture

```mermaid
flowchart TB
  subgraph Pure["Pure modules (node --test, no DOM)"]
    thoughts["game/thoughts.js<br/>THOUGHT_CATALOG, THOUGHT_IDS, getThought,<br/>followerOf, validateThought, catchUpHolds, catchUpIds"]
    engine["game/thoughtEngine.js<br/>createThoughtState, reduceThought, holdReason,<br/>takeNext, nextWakeAt, stepThought"]
    files["game/files.js<br/>+ THOUGHTS_FILE, listExplorerFiles"]
    progress["game/progress.js<br/>v6, shownThoughtIds, catch-up migration, merge"]
    quests["game/quests.js (no change)"]
  end
  subgraph DOM["DOM modules"]
    bubble["os/thoughtBubble.js<br/>installThoughtBubble"]
    desktop["os/desktop.js<br/>thoughts.txt path, Thoughts_Window,<br/>setShownThoughtIds, thoughtHost"]
    notes["apps/notes.js<br/>renderNotes + thought option, NOTE_LINES + P.S."]
    explorer["apps/explorer.js (no change)"]
    notifier["os/questNotifier.js (no change)"]
    main["main.js wiring + Visibility_Source"]
    live["game/liveRegion.js (no change)"]
    gate["game/scares.js (isTyping only)"]
  end
  engine --> thoughts
  progress --> thoughts
  progress --> quests
  bubble --> engine & thoughts & progress & live
  desktop --> files & thoughts & notes & explorer & progress
  main --> desktop & bubble & notifier
  main -. "isTyping" .-> gate
```

Dependency rules (checked by the new wiring test):

- `thoughts.js` imports nothing.
- `thoughtEngine.js` imports only `./thoughts.js`.
- `progress.js` imports only `./quests.js` and `./thoughts.js`, and `thoughts.js` never imports `progress.js`, so there is no cycle.
- `thoughtBubble.js` imports only the engine, the catalog, `progress.js`, and `liveRegion.js`. It does not import `scares.js`.
- Only `src/main.js` imports `thoughtBubble.js`.

### Event flow

```mermaid
sequenceDiagram
  participant D as Desktop
  participant M as main.js
  participant Q as Quest_Notifier
  participant B as Thought_Bubble shell
  participant E as Thought_Engine (pure)
  participant S as Progress_Store
  D->>M: onFileOpenedAfterSolve("messages.db")
  M->>Q: notify({ type: "fileOpenedAfterSolve", fileId })
  M->>B: notify({ type: "fileOpenedAfterSolve", fileId })
  B->>E: stepThought(state, event, { now, typing, progress })
  E-->>B: { state, showId: null, closed: null, recordedIds: [] }
  B->>B: wake timer at nextWakeAt (now + 1000)
  Note over B: 1000 ms later, no hold
  B->>E: stepThought(state, tick, ctx)
  E-->>B: { showId: "t-messages" }
  B->>B: render bubble, announce text once
  B->>S: updateProgress({ shownThoughtIds })
  B->>D: onShownChange(ids) -> desktop.setShownThoughtIds(ids)
  B->>B: wake timer at expiry (now + 7000)
```

### Thought lifecycle

```mermaid
stateDiagram-v2
  [*] --> queued: trigger (due = t + 1000)<br/>or Leader closed (due = close + 1000, front)<br/>or Desktop_Shown catch-up
  queued --> visible: due, gap passed, no bubble,<br/>no dialog, not typing, page visible
  queued --> recorded: Ending_Event (t-choice only)
  visible --> paused: pointer in / focus in / page hidden
  paused --> visible: last pause ends<br/>(new full 7000 ms)
  visible --> closed: 7000 ms passed / click / Enter / Escape
  visible --> closed: Desktop_Dialog opens<br/>(no fade)
  paused --> closed: click / Enter / Escape / Desktop_Dialog opens
  closed --> [*]: id stays in shownIds;<br/>Follower queued at front
  recorded --> [*]: id in shownIds, no bubble
```

A Thought enters `shownIds` when it becomes visible or recorded, and never leaves it except through Reset. Every path to a bubble checks `shownIds` first, so each Thought shows at most once per save (R2.13, R3.5).

### New files

```
src/game/thoughts.js        pure catalog, ids, validation, catch-up rule; no imports
src/game/thoughtEngine.js   pure reducer; imports only ./thoughts.js
src/os/thoughtBubble.js     DOM shell; installThoughtBubble
styles/thoughts.css         Thought_Bubble and Thought_Voice styles
```

### Changes to existing modules

| Module | Change | Kind |
|---|---|---|
| `game/files.js` | `THOUGHTS_FILE`, `listExplorerFiles` | Additive. Every existing export returns the same results |
| `game/progress.js` | `PROGRESS_VERSION` 6, `shownThoughtIds` in keys, defaults, validation, `buildV6`, migration catch-up, merge union, serialization; new `normalizeShownThoughtIds`; imports `./thoughts.js` | Requested version bump |
| `os/desktop.js` | `thoughts.txt` check in `openFile`, `openThoughtsWindow`, `setShownThoughtIds`, `thoughtHost`, Explorer gets `listExplorerFiles` | Additive |
| `apps/notes.js` | `NOTE_LINES` gains the ninth line; `renderNotes` gains `thought = false` | Requested text change plus an additive option |
| `chapters/chapter1.js` | Last `DIARY_LINES` entry replaced | Requested text change |
| `game/devConsole.js` | `CONSOLE_LINES` gains one line before "— M" | Requested text change |
| `main.js` | Visibility_Source, `installThoughtBubble`, a `think` forwarder in six callbacks, destroy order | Additive |
| `styles/main.css` | `@import url("thoughts.css");` before `a11y.css` | Additive |
| `explorer.js`, `startMenu.js`, `questNotifier.js`, `questEngine.js`, `quests.js`, `atmosphere.js`, `scares.js`, `liveRegion.js`, `unlockDialog.js`, `windowManager.js`, `vellum-labs/*`, `.github/workflows/pages.yml` | No change | None |

## Components and Interfaces

### game/thoughts.js (pure, no imports)

```js
export const THOUGHT_TRIGGERS = Object.freeze(["desktopShown", "diaryOpenedAfterSolve", "fileOpenedAfterSolve"]);

// The Thought whose bubble never shows after an ending is chosen (R2.14).
export const ENDING_THOUGHT_ID = "t-choice";

// Text of the Thoughts_Window while nothing has been shown (R6.8).
export const THOUGHTS_EMPTY_TEXT = "Nothing yet.";

// Twelve Thoughts in story order (R1.1). `level` is the Earliest_Level.
export const THOUGHT_CATALOG = deepFreeze([
  { id: "t-desktop", trigger: { type: "desktopShown" }, level: 0, text: "Someone's laptop, still logged in. Nobody's touched it in a year... except someone has." },
  { id: "t-diary", trigger: { type: "diaryOpenedAfterSolve" }, level: 1, text: 'She knew someone was watching her. And she hid something "inside the computer." For whoever found it. For me?' },
  { id: "t-teamlink", after: "t-diary", level: 1, text: "/vellum-labs/team... that's part of a web address. The page might be on this same site." },
  { id: "t-messages", trigger: { type: "fileOpenedAfterSolve", fileId: "messages.db" }, level: 2, text: "nivroc_n backwards is n_corvin. The same name that just messaged me. That's not a coincidence." },
  { id: "t-underneath", after: "t-messages", level: 2, text: "Developers never trust what's on the screen. They look underneath." },
  { id: "t-contacts", trigger: { type: "fileOpenedAfterSolve", fileId: "contacts.zip" }, level: 3, text: "Daniel Corvin never replied. And her own card is blank, like someone erased her." },
  { id: "t-checkaddress", after: "t-contacts", level: 3, text: "A blank card, just like she said about the team page. I should check that address from her diary." },
  { id: "t-private", trigger: { type: "fileOpenedAfterSolve", fileId: "Private/" }, level: 4, text: "She made this in June. The pitch was in September. It was hers first. He took it." },
  { id: "t-lookdeeper", after: "t-private", level: 4, text: "Where would a developer hide something? Not in a file... in the page itself." },
  { id: "t-doorlog", trigger: { type: "fileOpenedAfterSolve", fileId: "door_log.csv" }, level: 5, text: "Someone came in at 11:47. Her window opened at 11:49. She didn't wait for them. She got out." },
  { id: "t-trace", trigger: { type: "fileOpenedAfterSolve", fileId: "trace.exe" }, level: 6, text: "Every login comes from her laptop. The last one is today. She's still out there." },
  { id: "t-choice", after: "t-trace", level: 6, text: "I could send all of this. Or close the laptop and pretend I never saw any of it." },
]);

export const THOUGHT_IDS = Object.freeze(THOUGHT_CATALOG.map((t) => t.id));

export function getThought(id) {}              // own lookup by id, null for anything else
export function followerOf(id) {}              // the Thought whose `after` is id, or null
export function validateThought(value) {}      // -> string[] (one message per problem), never throws
export function catchUpHolds(id, progress) {}  // Catch_Up_Condition of one Thought (R8.1), never throws
export function catchUpIds(progress) {}        // ids whose condition holds, catalog order (R8.9)
```

- **Texts.** Every text uses ASCII apostrophes, three ASCII periods for each ellipsis, and ASCII double quotes around `inside the computer.` (R1.2). The `t-diary` text is the only one written with single quotes in source, because it contains double quotes.
- **`level`** is the Earliest_Level column of R1.1. The content test uses it for the Answer_Text rule (R13.2), and the catch-up rule uses it for every Thought except `t-desktop`.
- **`deepFreeze`** is a local copy of the helper in `quests.js`, because the module imports nothing (R1.5, R1.6).
- **`validateThought(value)`** wraps all reads in `try` and returns a list such as `["id must be a non-empty string", "needs exactly one of trigger or after", "unknown trigger type", "fileOpenedAfterSolve needs a fileId", "text must be a non-empty string"]`. A non-object gives `["thought must be an object"]`. A throwing getter gives `["thought could not be read"]` (R1.7). Module-level checks (unique ids, `after` names an earlier Trigger_Thought, at most one Follower per Leader, R1.3 and R1.4) live in the catalog unit test, which checks the frozen data.
- **`catchUpHolds(id, progress)`** reads the six chapter flags with the same chain rule as `files.js` `chapterLevel` (a private copy, as `quests.js` has). For `t-desktop` it returns `tutorialComplete === true || level >= 1`. For every other Thought it returns `level >= thought.level`. It reads no other field (R8.4). A throwing getter stops the chain at the last good flag. A throwing `tutorialComplete` read counts as `false`. A non-object gives level 0 and `false` for `t-desktop`.
- **`catchUpIds(progress)`** is `THOUGHT_IDS.filter((id) => catchUpHolds(id, progress))` inside a `try` that returns `[]` (R8.9).

### game/thoughtEngine.js (pure, imports only ./thoughts.js)

```js
export const THOUGHT_DELAY_MS = 1000;        // trigger -> Due_Time (R2.1 to R2.3)
export const THOUGHT_GAP_MS = 1000;          // close -> next start, and Follower Due_Time (R2.6, R2.7)
export const THOUGHT_VISIBLE_MS = 7000;      // unpaused bubble lifetime (R4.2)
export const THOUGHT_TYPING_RECHECK_MS = 250; // longest gap between isTyping() reads (R2.8, R3.13)

export function createThoughtState({ shownIds = [], now = 0 } = {}) {}
export function reduceThought(state, event, ctx) {}  // -> state
export function holdReason(state, ctx) {}            // -> null | "empty" | "visible" | "dialog" | "hidden" | "typing" | "gap" | "due"
export function takeNext(state, ctx) {}              // -> { state, showId }
export function nextWakeAt(state, ctx) {}            // -> number | null
export function stepThought(state, event, ctx) {}    // -> { state, showId, closed, recordedIds }
```

`ctx = { now, typing, progress }`. `now` is a finite number, `typing` is the shell's `isTyping()` reading, and `progress` is the session Progress (used for the catch-up and the `t-choice` rule). Every exported function reads `ctx` and `state` inside `try`. Malformed input returns the state unchanged, `null`, or an empty result, and never throws (R2.15).

**Events.**

| Event | Effect |
|---|---|
| `{ type: "desktopShown" }` | Offers `t-desktop` with `dueAt = now + THOUGHT_DELAY_MS` (R2.1). Then runs the catch-up of R8.7 (below). |
| `{ type: "diaryOpenedAfterSolve" }` | Offers `t-diary` (R2.2). |
| `{ type: "fileOpenedAfterSolve", fileId }` | Offers the Trigger_Thought whose `trigger.fileId === fileId`. A non-string or unknown `fileId` offers nothing (R2.3, R2.4). |
| `{ type: "endingChosen", choice }` | Sets `endingSeen`. If `t-choice` is in the queue, removes it and appends it to `shownIds` (R2.14). |
| `{ type: "dialogOpened" }` | Closes a visible Thought with reason `"dialog"` (R3.4), then sets `dialogOpen`. |
| `{ type: "dialogClosed" }` | Clears `dialogOpen`. |
| `{ type: "visibility", hidden }` | Sets `hidden` when `hidden` is a boolean. Updates the pause (below). |
| `{ type: "pointer", inside }` | Sets `pointerInside` while a Thought is visible. Updates the pause. |
| `{ type: "focus", inside }` | Sets `focusInside` while a Thought is visible. Updates the pause. |
| `{ type: "dismiss" }` | Closes a visible Thought with reason `"dismiss"` (R4.5, R4.6). |
| `{ type: "tick" }` | Closes a visible Thought with reason `"timeout"` when its run has reached `THOUGHT_VISIBLE_MS` (R4.2). |
| any other value | State unchanged. |

**Offer rule (R2.5).** `offer(state, id, dueAt)` does nothing when `id` is unknown, in `shownIds`, in the queue, or visible. Otherwise it appends `{ id, dueAt }` to the queue. Trigger offers append; Follower offers go to the front (below).

**Ending rule.** `endingKnown(state, progress)` is `state.endingSeen || progress.endingChosen === "A" || progress.endingChosen === "B"` (read in `try`). When an offer of `ENDING_THOUGHT_ID` happens while `endingKnown` holds, the id is appended to `shownIds` instead of queued, so it is listed in the Thoughts_Window and never shows as a bubble. The `endingChosen` event applies the same rule to a queued `t-choice`.

**Close rule.** `closeVisible(state, now, reason, progress)`:

1. Sets `visible = null`, `lastCloseAt = now`, `pointerInside = false`, `focusInside = false`, and `lastClose = { id, reason }`.
2. Finds `followerOf(id)`. If it exists and is not in `shownIds`, not queued, and not visible, it is either recorded by the ending rule or placed at the front of the queue as `{ id, dueAt: now + THOUGHT_GAP_MS }` (R2.6, R3.7).

The close time is the same for every reason, so a forced close by a dialog counts like any other close for R2.6 and R2.7. A forced close leaves the id in `shownIds`, and nothing ever removes it, so the Thought never starts again as a bubble in the same save (R3.5).

**Desktop_Shown catch-up (R8.7, R8.8).** After offering `t-desktop`, the engine walks `THOUGHT_CATALOG` in order, skipping `t-desktop`. For each Thought that is not in `shownIds`, not queued, and not visible, whose `catchUpHolds(id, progress)` is true, it offers the Thought at the back of the queue with `dueAt = now + THOUGHT_DELAY_MS` when:

- it is a Trigger_Thought, or
- it is a Follower_Thought whose Leader is in `shownIds` and is not visible. A visible Leader brings its Follower on close instead.

Offers of `t-choice` follow the ending rule. Because a fresh engine starts with the saved `shownThoughtIds`, and a migrated save has all its Catch_Up_Ids there, a migrated save gets no bubbles (R8.5). A version 6 save that lost a Thought to a reload during its delay gets it back here.

**Bubble_Pause (R4.2 to R4.4, R3.10).** While a Thought is visible, `visible.runFrom` is the start of the current unpaused run, or `null` while `pointerInside || focusInside || hidden`. After every event the engine recomputes this:

- paused and `runFrom !== null`: set `runFrom = null`;
- not paused and `runFrom === null`: set `runFrom = now`, a new full Thought_Visible_Time.

The `tick` handler closes with `"timeout"` only when `runFrom !== null && now >= runFrom + THOUGHT_VISIBLE_MS`. Typing, Calm_Mode, Reduced_Motion, and toasts never pause or close a visible bubble (R3.9, R3.19).

**Holds.** `holdReason(state, ctx)` returns the first that applies:

| Order | Reason | Condition |
|---|---|---|
| 1 | `"empty"` | queue is empty |
| 2 | `"visible"` | a Thought is visible (R2.11) |
| 3 | `"dialog"` | `dialogOpen` (R3.1) |
| 4 | `"hidden"` | `hidden` (R3.3) |
| 5 | `"due"` | `now < head.dueAt` (R2.7) |
| 6 | `"gap"` | `now < lastCloseAt + THOUGHT_GAP_MS` (R2.7) |
| 7 | `"typing"` | `ctx.typing` (R3.2) |
| — | `null` | the head may start now |

Typing is checked last on purpose. `nextWakeAt` can then wait for the exact due or gap time first, and poll typing only once nothing else blocks.

**`takeNext(state, ctx)`.** When `holdReason` is `null`, it removes the head. A head that is unknown or already in `shownIds` is dropped and the next head is tried (defensive; only the ending rule can cause it). The started Thought becomes `visible = { id, startedAt: now, runFrom: now }`, and its id is appended to `shownIds` (R2.12). Calm_Mode is not an input, so it cannot stop a start (R4.10).

**`nextWakeAt(state, ctx)`.** The minimum of:

- the expiry `visible.runFrom + THOUGHT_VISIBLE_MS`, when a Thought is visible and not paused;
- for a non-empty queue with no bubble: `null` for `"dialog"` and `"hidden"` (event-driven, R3.10, R3.12); `max(head.dueAt, lastCloseAt + THOUGHT_GAP_MS)` for `"due"` and `"gap"`; `now + THOUGHT_TYPING_RECHECK_MS` for `"typing"`; `now` for `null`.

This loop meets R2.7 to R2.10: a Thought never starts before its Due_Time, its gap, or the end of every hold. When only typing blocks, the shell reads `isTyping()` at least every 250 ms, so the start comes at most 250 ms after the earliest allowed time. The recheck time is only a wake time. A wake re-reads typing, and `takeNext` starts nothing while `typing` is true, so passing 250 ms never starts a Thought by itself.

**`stepThought(state, event, ctx)`** runs `reduceThought(event)`, then `reduceThought(tick)`, then `takeNext`, like the quest `step`. It returns:

- `showId`: the Thought that started, or `null`;
- `closed`: `{ id, reason }` when this step closed the visible Thought, else `null`;
- `recordedIds`: ids appended to `shownIds` in this step other than `showId` (the ending rule).

### os/thoughtBubble.js (DOM shell)

```js
export const THOUGHT_FADE_MS = 300;

export function installThoughtBubble({
  host,                                    // parent element (desktop.thoughtHost)
  doc = globalThis.document,
  announce = (text) => getSharedLiveRegion(doc).announce(text),
  isTyping = () => false,                  // Scare_Gate isTyping, read only (R3.18)
  visibility = { isPageHidden: () => false, subscribe: () => () => {} }, // Visibility_Source (R3.15)
  isCalm = () => false,                    // Calm_Mode, used only to skip the fade (R4.9)
  prefersReducedMotion = defaultReducedMotion(doc),
  getProgress = () => loadProgress(),      // session Progress (desktop.getProgress)
  loadProgress = defaultLoad,
  saveProgress = defaultSave,
  onShownChange = () => {},                // (ids) => desktop.setShownThoughtIds(ids)
  focusFallback = () => {},                // desktop.focusIconGrid
  now = () => Date.now(),
  setTimer = (fn, ms) => globalThis.setTimeout(fn, ms),
  clearTimer = (id) => globalThis.clearTimeout(id),
} = {}) -> { notify(event), destroy(), getState() }
```

**Loop.** `run(event)` builds `ctx = { now: readNow(), typing: readTyping(), progress: readProgress() }`, calls `stepThought`, applies `closed`, then `showId`, then saves when `showId` or `recordedIds` is set, then reschedules the one wake timer at `nextWakeAt`. A wake sends `{ type: "tick" }`. `notify(event)` is `run(event)` and is what `main.js` calls.

**Safe reads.**

- `readTyping()` returns `true` when `isTyping()` throws (R3.14).
- `readHidden()` returns `false` when `isPageHidden()` throws (R3.17).
- `readNow()` falls back to `Date.now()`.
- `readProgress()` returns `undefined` on a throw. The engine then treats the save as level 0 with no ending.
- Every injected callback (`announce`, `onShownChange`, `focusFallback`, `saveProgress`, `loadProgress`) runs inside `try` (R12.9).

**Install.** Reads `loadProgress().shownThoughtIds` once (cleaned again by the engine), creates the state, sends `{ type: "visibility", hidden: readHidden() }`, subscribes with `visibility.subscribe((hidden) => run({ type: "visibility", hidden: typeof hidden === "boolean" ? hidden : readHidden() }))` (R3.16), and adds one document `focusin` listener that remembers the last focused element outside the bubble.

**Render on `showId`.**

```html
<div class="thought-bubble [thought-bubble--fade]" role="note" tabindex="0"
     aria-label="Thought: <text>" data-thought-id="<id>">
  <p class="thought-bubble__text"><text></p>
</div>
```

- Text is set through `textContent`. No image, icon, link, title, or close button (R4.13, R5.7).
- `tabindex="0"` puts it in the Tab order, and `aria-label` contains the text (R5.8). It has no `role="status"` and no `aria-live` (R4.12).
- The shell appends it to `host` without calling `focus()` (R4.1), then calls `announce(text)` exactly once (R4.11).
- It adds `thought-bubble--fade` only when `!isCalm() && !prefersReducedMotion()` (R4.8, R4.9).
- It plays no sound (R5.7).
- Listeners on the element: `click` sends `dismiss`; `keydown` with Enter (after `preventDefault`) or Escape sends `dismiss` (R4.5, R4.6); `pointerenter` and `pointerleave` send `pointer`; `focusin` sends `focus` with `inside: true`; `focusout` sends `focus` with `inside: false` unless `relatedTarget` is inside the bubble. Every listener first checks that its element is still the current bubble. Escape is not stopped, so `main.js` still sees the keystroke, as with the Quest_Toast.

**Close on `closed`.**

1. If focus is inside the element, the shell returns focus to the remembered element when it is still connected and takes focus, otherwise it calls `focusFallback()` (R4.7). A dialog already holds focus when `dialogOpened` arrives, so nothing moves in that case.
2. With reason `"dialog"`, or when the fade is off, the element is removed at once (R3.4, R4.9).
3. Otherwise the element gets `is-leaving`, `aria-hidden="true"`, and `tabindex="-1"`, loses its listeners' effect (they check `current`), and is removed by a timer after `THOUGHT_FADE_MS`. The engine already counted the close at this moment (R4.8).
4. A `dialogOpened` event while a fading element exists removes it at once and cancels its timer (R3.8). The engine's close time is not touched.

**Save.** `updateProgress({ shownThoughtIds: state.shownIds }, { load: loadProgress, save: saveProgress })`, then `onShownChange([...state.shownIds])`. A failing save leaves the engine state, so the session never shows a Thought twice (R12.8). The patch holds only `shownThoughtIds` (R7.12).

**Destroy (R4.14).** Sets `destroyed`, clears the wake timer and the fade timer, removes the visible and the fading element without moving focus, removes the document `focusin` listener, calls the unsubscribe function from `visibility.subscribe` inside `try`, and drops the state. After that, `notify` and every timer callback return at once, so nothing is saved.

**Scare_Gate.** The module never imports `scares.js`, and it calls only the injected `isTyping`. The names `canFire`, `fireScare`, `registerScare`, and `noteKeystroke` do not appear in it (R3.18).

### os/desktop.js (additive)

New imports: `THOUGHTS_FILE` and `listExplorerFiles` from `files.js`, and `getThought`, `THOUGHT_IDS`, and `THOUGHTS_EMPTY_TEXT` from `thoughts.js`.

- **Session ids.** `let thoughtIds = cleanThoughtIds(progress.shownThoughtIds)`, where `cleanThoughtIds` keeps catalog ids once in order.
- **`setShownThoughtIds(ids)`** (new, returned on the API): ignores calls after `destroy()` and non-arrays. It cleans `ids`. If the old list is a prefix of the new list, it appends the new lines to an open Thoughts_Window. Otherwise it re-renders the article. It also sets `progress = { ...progress, shownThoughtIds: cleaned }` so `getProgress()` stays current. A plain copy is used instead of `mergeProgress`, so an unusual session object passed in by a test is never replaced with defaults. `persist` still saves only `DESKTOP_FIELDS` (R7.12).
- **`openFile(fileId)`** gains a first branch after `startMenu.close`:

  ```js
  if (fileId === THOUGHTS_FILE.id) {
    if (!activeDialog) openThoughtsWindow();
    return { kind: 'thoughts', fileId: THOUGHTS_FILE.id };
  }
  ```

  No `routeOpen`, no puzzle, no Unlock_Dialog, and no `fireHook` call (R6.6, R6.10). The File_Explorer's `onOpen` already calls `openFile`.
- **`openThoughtsWindow()`** calls `wm.open({ id: 'file:thoughts.txt', title: 'thoughts.txt', render })`. `wm.open` focuses the window if it is already open (R6.6). `render` calls `renderNotesFn(contentEl, { lines, handwriting: false, focusable: true, label: 'thoughts.txt', thought: true, doc })`. `lines` is the list of texts, or `[THOUGHTS_EMPTY_TEXT]` when there are none (R6.7, R6.8). It keeps the returned article and a rendered count. The returned cleanup clears them when the window closes.
- **Live update (R6.9).** Appending creates `p.notes-article__line` elements with `textContent` and `article.append(p)`. Before the first line, it removes the "Nothing yet." paragraph. Focus is not touched.
- **File_Explorer.** `openAppWindow` passes `files: listExplorerFiles(progress)`, and `refreshFileStates` calls `v.update(listExplorerFiles(progress))` (R6.4). The Start_Menu keeps `listFiles(progress)` (R6.5). The Recycle Bin view ignores updates as before.
- **`thoughtHost: desk`** is added to the returned object. The Desktop never adds a bubble element itself.

Without the bubble, `setShownThoughtIds` is never called. The Thoughts_Window then lists `progress.shownThoughtIds` from the loaded save, and the rest of the Desktop works as before, apart from the nine-file Explorer (R12.7).

### game/files.js (additive)

```js
// Thoughts_File: always unlocked, no puzzle, no chapter, opened by the Desktop
// itself (never through routeOpen). Kept apart so every existing list is unchanged.
export const THOUGHTS_FILE = Object.freeze({
  id: "thoughts.txt", name: "thoughts.txt", kind: "text", puzzleId: null, phase: 5, chapter: null, opens: "thoughts",
});

// Inserts thoughts.txt, always unlocked, directly after note.txt.
function withThoughtsFile(storyFiles) {
  const out = [];
  for (const file of storyFiles) {
    out.push(file);
    if (file.id === "note.txt") out.push({ ...THOUGHTS_FILE, status: "unlocked" });
  }
  return out;
}

// Explorer_Files: the eight Story_Files plus thoughts.txt, nine in total (R6.3). Never throws.
export function listExplorerFiles(progress) {
  try {
    return withThoughtsFile(listStoryFiles(progress));
  } catch {
    return withThoughtsFile(listStoryFiles(null)); // level 0
  }
}
```

`findFile` does not know `THOUGHTS_FILE`, so `getFileStatus("thoughts.txt")` stays `unavailable` and `routeOpen("thoughts.txt")` stays `{ kind: "unavailable", fileId: "thoughts.txt" }` (R6.2). The Thoughts_File gets `unlocked` without reading `progress` (R6.3). `listStoryFiles` never throws today, so the `catch` is a second guard.

### apps/notes.js

- `NOTE_LINES` gains `"P.S. Not everything I left is on the screen."` as the ninth entry. `NOTE_TEXT` follows from it. The Sticky_Note and the `note.txt` Notes window both read `NOTE_LINES`, so both show nine lines (R10.1, R10.2).
- `renderNotes(contentEl, { lines, handwriting, focusable, label, thought = false, doc })`. With `thought: true` the article class becomes `notes-article notes-article--thought`. With the default `false` the DOM is exactly as today (R6.11).

### chapters/chapter1.js and game/devConsole.js

- `DIARY_LINES[7]` becomes `"They took my name off our team page. If you need proof I existed, it's still there: /vellum-labs/team"`. The first seven lines stay, and the length stays 8 (R9.1, R9.2). The Notes renderer sets `textContent`, so the address is plain text with no link (R9.3).
- `CONSOLE_LINES` becomes `["If you can read this, you're already learning.", "They erased me from the team page. Look at what's left.", "I'm not where they think I am.", "\u2014 M"]`. `logConsoleMessage` is unchanged: one `log` call per plain string, once per page load, never throwing (R11.1, R11.2, R11.6).
- The game has no developer tools detection, and this feature adds none (R11.5).

### game/progress.js (version 6)

- `import { QUEST_IDS } from './quests.js'; import { THOUGHT_IDS, catchUpIds } from './thoughts.js';`
- `PROGRESS_VERSION = 6`. `PROGRESS_KEYS` gains `'shownThoughtIds'` directly after `'shownQuestIds'`. `defaultProgress` gains `shownThoughtIds: []` in the same place (R7.1, R7.2).
- `normalizeShownThoughtIds(list)` (new export) mirrors `normalizeShownIds` with `THOUGHT_IDS`: catalog ids only, first occurrence, stored order, `[]` for any non-array or throw (R7.3).
- `hasValidV6Fields(p)` is `hasValidV5Fields(p) && isStringArray(p.shownThoughtIds)`.
- `buildV6(p, ch1, ch23, ch456, shownQuestIds, shownThoughtIds)` replaces `buildV5` and writes the fields in `PROGRESS_KEYS` order.
- `tryMigrate(data)`:
  - versions 1 to 5 keep their existing branches with `buildV6(..., [])`. A second step then sets `shownThoughtIds = catchUpIds(built)` on the built object (R7.5, R8.5);
  - `version === 6 && hasValidV6Fields(data)` copies every field, with `normalizeShownIds` and `normalizeShownThoughtIds`, and adds no catch-up (R7.4, R8.6);
  - anything else gives `null`, so `migrateProgress` returns `defaultProgress()` and `loadProgress` applies the reduced-motion Calm default (R7.6).
- `validV6OrDefault` replaces `validV5OrDefault`.
- `applyPatch` gains:

  ```js
  if (hasField(patch, 'shownThoughtIds') && isStringArray(patch.shownThoughtIds)) {
    base.shownThoughtIds = normalizeShownThoughtIds([...base.shownThoughtIds, ...patch.shownThoughtIds]);
  }
  ```

  `mergeProgress` copies `shownThoughtIds` before patching, as it does for `shownQuestIds` (R7.9). Every version 5 rule stays (R7.10).
- `serializeProgress` normalizes `shownThoughtIds` like `shownQuestIds`.
- `resetProgressObject` already returns `defaultProgress(calmMode)` (R7.13).

Every writer keeps stored thought ids (R7.11). `updateProgress` and the Desktop's `persist` merge onto the latest stored object, which keeps its ids. `setCalmMode`, the tutorial hint save, `markBootSeen`, and the Sticky_Note save `{ ...loadProgress(), ... }`, which carries the stored ids.

### main.js wiring

```js
import { installThoughtBubble } from './os/thoughtBubble.js';

// Visibility_Source for the Thought_Bubble (R12.3). The bubble never reads the document itself.
const visibilitySource = Object.freeze({
  isPageHidden: () => document.visibilityState === 'hidden',
  subscribe(fn) {
    const handler = () => fn(document.visibilityState === 'hidden');
    document.addEventListener('visibilitychange', handler);
    return () => document.removeEventListener('visibilitychange', handler);
  },
});
```

Inside `mountDesktop(parent)`:

```js
let thoughts = null;
const think = (event) => { if (thoughts) thoughts.notify(event); };
// Each forwarded callback sends the same event to both listeners (R12.1):
onDesktopShown: () => { notify({ type: 'desktopShown' }); think({ type: 'desktopShown' }); },
onDiaryOpenedAfterSolve: () => { notify({ type: 'diaryOpenedAfterSolve' }); think({ type: 'diaryOpenedAfterSolve' }); },
onFileOpenedAfterSolve: (fileId) => { notify({ type: 'fileOpenedAfterSolve', fileId }); think({ type: 'fileOpenedAfterSolve', fileId }); },
onDialogOpen: () => { notify({ type: 'dialogOpened' }); think({ type: 'dialogOpened' }); },
onDialogClose: () => { notify({ type: 'dialogClosed' }); think({ type: 'dialogClosed' }); },
onEndingChosen: (choice) => {
  if (atmosphere) atmosphere.cancel();
  notify({ type: 'endingChosen', choice });
  think({ type: 'endingChosen', choice });
},
```

After `installQuestNotifier`:

```js
thoughts = installThoughtBubble({
  host: desktop.thoughtHost,
  announce,
  isTyping: () => gate.isTyping(),
  visibility: visibilitySource,
  isCalm: isCalmMode,
  getProgress: () => desktop.getProgress(),
  onShownChange: (ids) => desktop.setShownThoughtIds(ids),
  focusFallback: desktop.focusIconGrid,
  doc: document,
});
```

The destroy wrapper becomes `thoughts.destroy(); quests.destroy(); atmosphere.destroy(); destroyDesktop();`, so the bubble goes first on teardown and on "Reset game", which runs through `resetToBoot` and `teardown()` (R12.4).

The Quest_Engine's `reduce` returns the state unchanged for the unknown `endingChosen` type. The extra `notify` only runs one more step, which is the same as any wake or activity step, so quest texts, triggers, and timing do not change (R12.6). `onAppOpened` and `onCountdownEnded` stay quest-only.

### Styles (`styles/thoughts.css`, imported from `main.css`)

```css
/* Thought_Bubble: bottom center, clear of the Taskbar, and clear of the
   Toast_Area at viewport widths from 1280 to 1920 (narrower may touch it).
   #e6e9f2 on #0f1424 is about 15:1. No title, no close button, no sound. */
.thought-bubble {
  position: absolute;
  left: 50%;
  bottom: 64px;                                   /* 48px Taskbar + 16px (R5.2) */
  transform: translateX(-50%);                    /* centered (R5.1) */
  box-sizing: border-box;
  width: max-content;
  max-width: min(36rem, max(18rem, calc(100vw - 944px))); /* 288px floor; clear of the Toast_Area from 1280 to 1920 (R5.3) */
  margin: 0;
  padding: 12px 18px;
  background: #0f1424;
  color: #e6e9f2;
  border: 1px solid #3a4666;
  border-radius: 14px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.5);
  font-style: italic;
  font-size: 1.0625rem;                           /* 17px (R5.6) */
  font-weight: 400;
  line-height: 1.45;
  text-align: center;
  white-space: normal;
  overflow-wrap: break-word;                      /* wraps every text (R5.9) */
  z-index: 800;                                   /* above windows, below #dialog-layer (R5.4) */
  cursor: pointer;
}
.thought-bubble__text { margin: 0; }
.thought-bubble:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
.thought-bubble.is-leaving { pointer-events: none; }

.thought-bubble--fade { animation: thought-in 300ms ease-out both; }
.thought-bubble--fade.is-leaving { animation: thought-out 300ms ease-in both; }
@keyframes thought-in { from { opacity: 0; } to { opacity: 1; } }
@keyframes thought-out { from { opacity: 1; } to { opacity: 0; } }

/* Second guard: the shell already skips the fade class in these modes (R4.9). */
.calm-mode .thought-bubble { animation: none; transition: none; }
@media (prefers-reduced-motion: reduce) {
  .thought-bubble { animation: none; transition: none; }
}

/* Thought_Voice in the Thoughts_Window: the Notes colors, in italics (R6.13). */
.notes-article--thought { font-style: italic; font-size: 1rem; }
```

**The width rule.** With 1rem = 16px (the root font size the styles use), the largest bubble width at viewport width `vw` is `W(vw) = min(576, max(288, vw - 944))`:

| Viewport width | Which term wins | `W(vw)` |
|---|---|---|
| below 1232 | the 18rem floor | 288px |
| 1232 | `vw - 944` equals the floor (`1232 - 944 = 288`) | 288px |
| 1232 to 1520 | `100vw - 944px` | `vw - 944`, from 288 to 576px |
| 1280 (example) | `100vw - 944px`, above the floor | 336px |
| 1520 and wider | the 36rem cap | 576px |

`W(vw)` is never below 288px for any viewport width, because the `min` takes 576 or a value of at least 288.

**Why the width rule keeps the bubble out of the Toast_Area from 1280 to 1920.** The Toast_Area's left edge is at `vw - 12 - 440 = vw - 452`. R5.3 needs the bubble's right edge at or before `vw - 468`. The right edge of a centered bubble is `vw / 2 + width / 2`:

- for `vw` from 1280 to 1520, `vw - 944` is between 336 and 576, so the floor does not apply and `W(vw) = vw - 944`. The right edge is at most `vw - 472`, 20px clear;
- for `vw` above 1520, `W(vw) = 576`, so the right edge is at most `vw / 2 + 288`, which is at most `vw - 472` for every `vw >= 1520`.

At 1280x720 the bubble is at most 336px wide. Its right edge is at 808, and the Toast_Area starts at 828. The 4px margin over the required 16px absorbs the 1px centering tolerance of R5.1. At 1920x1080 it is at most 576px wide, with the right edge at 1248.

**Below 1280 pixels wide.** The same `vw - 472` bound holds down to 1232. Below 1232 the floor keeps the bubble 288px wide, so its right edge is at most `vw / 2 + 144`. The 16px gap to the Toast_Area holds down to 1224 (`vw / 2 + 144 <= vw - 468`), and below 1192 the bubble's horizontal band overlaps the Toast_Area (`vw / 2 + 144 > vw - 452`). A visible toast and a bubble can then sit side by side or overlap slightly. This is acceptable: R5.3 covers only viewports from 1280x720 to 1920x1080, and the floor keeps the thought readable instead of squeezing it to a few characters per line. The bubble (`z-index: 800`) draws below the Toast_Host (950), so a toast stays fully readable where the two meet.

**Fit at 1280x720.** At 336px wide, the content area is about 298px, which holds about 36 italic characters of 17px per line. The longest text, `t-diary` at 110 characters, wraps to 4 lines, about 100px plus padding. That fits between the 64px bottom offset and the top of the screen (R5.9). `bottom: 64px` with the 48px Taskbar leaves 16px, more than the 12px of R5.2. At the 288px floor the content area is about 252px, about 30 characters per line, so `t-diary` wraps to 4 or 5 lines, about 150px with padding. That still fits on any screen at least 320px tall.

**Start_Menu overlap.** The Start_Menu is also bottom centered (`bottom: 56px`, z-index 900). It draws above the bubble, so an open menu is never covered.

## Data Models

### Thought_Catalog

| id | Trigger or Leader | level | Follower |
|---|---|---|---|
| `t-desktop` | `desktopShown` | 0 | none |
| `t-diary` | `diaryOpenedAfterSolve` | 1 | `t-teamlink` |
| `t-teamlink` | after `t-diary` | 1 | none |
| `t-messages` | `fileOpenedAfterSolve` `messages.db` | 2 | `t-underneath` |
| `t-underneath` | after `t-messages` | 2 | none |
| `t-contacts` | `fileOpenedAfterSolve` `contacts.zip` | 3 | `t-checkaddress` |
| `t-checkaddress` | after `t-contacts` | 3 | none |
| `t-private` | `fileOpenedAfterSolve` `Private/` | 4 | `t-lookdeeper` |
| `t-lookdeeper` | after `t-private` | 4 | none |
| `t-doorlog` | `fileOpenedAfterSolve` `door_log.csv` | 5 | none |
| `t-trace` | `fileOpenedAfterSolve` `trace.exe` | 6 | `t-choice` |
| `t-choice` | after `t-trace` | 6 | none |

Texts are exactly those of R1.1 (see the catalog source above).

### Thought_Engine state

| Field | Type | Meaning |
|---|---|---|
| `shownIds` | string[] | Shown_Thought_Ids, catalog ids, oldest first |
| `queue` | `{ id, dueAt }[]` | Thought_Queue, head first |
| `visible` | `null` or `{ id, startedAt, runFrom }` | The visible Thought. `runFrom` is `null` while paused |
| `pointerInside`, `focusInside` | boolean | Bubble_Pause reasons, reset on every close |
| `hidden` | boolean | Page_Hidden, from `visibility` events |
| `dialogOpen` | boolean | A Desktop_Dialog is open |
| `lastCloseAt` | number | Close time of the last bubble, `-Infinity` at start |
| `lastClose` | `null` or `{ id, reason }` | Read by `stepThought` to report `closed` |
| `endingSeen` | boolean | An Ending_Event arrived in this session |

None of this is saved except `shownIds`, through the shell (R7.14).

### Explorer_Files

| # | id | kind | status |
|---|---|---|---|
| 1 | `mira_diary.txt` | text | by chapter |
| 2 | `messages.db` | db | by chapter |
| 3 | `contacts.zip` | zip | by chapter |
| 4 | `note.txt` | text | `unlocked` |
| 5 | `thoughts.txt` | text | `unlocked` for every Progress value |
| 6 | `Private/` | folder | by chapter |
| 7 | `door_log.csv` | csv | by chapter |
| 8 | `trace.exe` | exe | by chapter |
| 9 | `send_evidence.exe` | exe | by chapter |

### Progress version 6

```js
{
  version: 6,
  bootSeen: false, stickyDismissed: false, hintLevel: 0, tutorialComplete: false,
  chapter1Complete: false, chapter1HintLevel: 0,
  chapter2Complete: false, chapter2HintLevel: 0,
  chapter3Complete: false, chapter3HintLevel: 0,
  chapter4Complete: false, chapter4HintLevel: 0,
  chapter5Complete: false, chapter5HintLevel: 0,
  chapter6Complete: false, chapter6HintLevel: 0,
  endingChosen: null,
  shownQuestIds: [],
  shownThoughtIds: [],
  calmMode: false,
}
```

**Field ownership.** The Thought_Bubble owns `shownThoughtIds`. Every other owner is unchanged: the Desktop owns `DESKTOP_FIELDS`, the Quest_Notifier `shownQuestIds`, the controls `calmMode`, and the lock screen flow `bootSeen`, `stickyDismissed`, `hintLevel`, and `tutorialComplete`.

**Merge rules.**

| Field | Rule |
|---|---|
| Boolean flags (9) | OR |
| Hint levels (7) | Maximum of valid integers 0 to 3 |
| `endingChosen` | Higher Ending_Rank |
| `shownQuestIds` | Ordered union, quest catalog ids |
| `shownThoughtIds` | Ordered union, thought catalog ids; a patch that is not an array of strings is ignored |
| `calmMode` | Replace |

### Catch-up on migration

| Saved Chapter_Level (chain rule) | `tutorialComplete` | Catch_Up_Ids |
|---|---|---|
| 0 | `false` | `[]` |
| 0 | `true` | `t-desktop` |
| 1 | any | + `t-diary`, `t-teamlink` |
| 2 | any | + `t-messages`, `t-underneath` |
| 3 | any | + `t-contacts`, `t-checkaddress` |
| 4 | any | + `t-private`, `t-lookdeeper` |
| 5 | any | + `t-doorlog` |
| 6 | any | + `t-trace`, `t-choice` (all twelve) |

Each row includes the rows above it (from level 1, `t-desktop` is always included). A save with `chapter3Complete: true` and `chapter2Complete: false` has level 1, so it catches up only through `t-teamlink` (R8.3).

Example: a valid version 5 save with `tutorialComplete: true` and Chapters 1 to 3 complete migrates to `shownThoughtIds: ["t-desktop", "t-diary", "t-teamlink", "t-messages", "t-underneath", "t-contacts", "t-checkaddress"]`. The Thoughts_Window lists seven lines, and no bubble shows on load.

### GitHub Pages address of the Team_Page

`.github/workflows/pages.yml` copies `index.html`, `src`, `styles`, `assets`, and `vellum-labs` into `_site`, so the published project site holds `<Site_Base>vellum-labs/team.html`, `team.css`, and `team.js` next to the game. The workflow does not change (R9.4).

- `<Site_Base>vellum-labs/team.html` is a plain static file.
- `<Site_Base>vellum-labs/team` relies on GitHub Pages serving `team.html` for the path without the extension. Community examples document this, for example the [gh-pages-no-extension demo](https://rsp.github.io/gh-pages-no-extension/) and a [GitHub community thread](https://github.com/orgs/community/discussions/22999) on extensionless links. One thread reported a short outage of this behavior, so the manual QA step on the live site (R16.6) is the real check. Netlify serves extensionless paths too, through its default Pretty URLs.
- `team.html` uses relative paths: `href="team.css"`, `src="team.js"`, and `src="../assets/images/team-*.svg"`. For both `.../vellum-labs/team` and `.../vellum-labs/team.html` the base folder is `.../vellum-labs/`, so the styles, script, and avatars load from the same files.
- The diary text starts with a slash. The player is meant to add `vellum-labs/team` to the game's own address. The host root `https://<owner>.github.io/vellum-labs/team` is outside the repository site and is out of scope.

If the live check fails, the fix would be a new file such as `vellum-labs/team/index.html`. R9.5 does not forbid a new file, but that would be a change to the requirements' scope, so the design does not include it.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Properties 1 to 6 map one-to-one to the R15.3 items a to f. Properties 7 to 9 cover the other pure functions of this feature: the Explorer_Files list, the catch-up rule with id cleaning, and the catalog validator. Fixed data, single DOM scenarios, styles, and wiring are covered by the example and static tests in the Testing Strategy.

The reflection step merged these overlaps:

- R2.5, R2.13, R3.5, R12.8, and the `t-choice` part of R2.14 all say "a Thought id never starts twice and never starts after it was recorded". They are one timeline property (Property 1).
- R2.1 to R2.3, R2.6, R2.7, R2.11, R3.7, R3.12, and R8.8 are all lower bounds and ordering rules on start times. They are one property (Property 2).
- The start holds (R3.1 to R3.3, R2.9, R2.10, R3.11), the visible-time rules (R4.2 to R4.4, R3.10), and the "no hold" rules (R3.19, R4.10) all constrain the same show and close log. They are one property (Property 3).
- Key order (R7.2) and invalid-input defaults (R7.6) are part of the migration property (Property 4).
- Catch-up ids on migration (R7.5, R8.5) are checked inside Property 4 against the same oracle that Property 8 checks directly. Property 8 adds the inputs that are not saves (non-objects, throwing getters).

### Property 1: A Thought is never shown twice

*For any* timeline run on the real Thought_Bubble shell (fake DOM, fake clock, real `createScareGate` with the fake clock, a fake Visibility_Source, and a fake store) made of Thought_Triggers (`diaryOpenedAfterSolve`, `fileOpenedAfterSolve` with every Story_File id, `"thoughts.txt"`, unknown strings, and non-strings), `desktopShown`, `endingChosen` with `"A"` and `"B"`, dialog opens and closes, keystrokes, visibility changes, pointer and focus in and out, clicks, Enter, Escape, time advances, saves that throw, reloads (destroy, then a new shell from the stored Progress), malformed events, and Progress changes that move forward through the six chapter flags and `endingChosen`:

- no call throws;
- no Thought id appears twice in the log of bubble starts since the last Reset, across all shells of the timeline;
- no Thought starts while its id is already in the shell's session Shown_Thought_Ids;
- `t-choice` never starts after an `endingChosen` event, or while the session Progress has `endingChosen` set, and after such an event `t-choice` is in the session Shown_Thought_Ids whenever it was queued;
- after every successful save, the stored `shownThoughtIds` equals the session list of the shell that saved, and a failed save leaves the session list unchanged.

**Validates: Requirements 2.5, 2.12, 2.13, 2.14, 2.15, 3.5, 8.7, 12.8**

### Property 2: Thoughts start in queue order and never early

*For any* timeline fed to `stepThought` through the same wake loop the shell uses (`tests/thoughtSim.js`), made of the events of Property 1 at the engine level plus `tick`, with Progress changes through the six chapters, and with the simulator computing every Due_Time on its own from event times and close times:

- `stepThought`, `nextWakeAt`, and `holdReason` never throw;
- at most one Thought is visible at any time;
- every Trigger_Thought starts at or after its trigger time plus 1000 ms, and every caught-up Thought at or after its Desktop_Shown_Event plus 1000 ms;
- every start is at least 1000 ms after the previous close;
- every Follower_Thought starts after its Leader closed, at or after that close plus 1000 ms, and before every Thought that was queued after the Leader closed or was waiting behind the Leader;
- apart from Followers, Thoughts start in the order their triggers were accepted.

**Validates: Requirements 2.1, 2.2, 2.3, 2.4, 2.6, 2.7, 2.11, 3.7, 3.12, 8.8**

### Property 3: Holds are respected and the visible time pauses

*For any* timeline run on the real shell with a fake Visibility_Source and the real Scare_Gate on the fake clock, made of Thought_Triggers, dialog opens and closes, keystrokes, visibility changes, pointer and focus in and out, Calm_Mode changes, Reduced_Motion changes, and time advances:

- no bubble starts while a Desktop_Dialog is open, while `isTyping()` returns `true`, or while the fake Visibility_Source reports hidden;
- a `dialogOpened` event leaves no bubble element in the DOM, including a fading one;
- no bubble closes by timeout while the page is hidden, while the pointer or focus is inside it, or less than 7000 ms after the later of its start and the end of its last Bubble_Pause;
- a keystroke never closes a visible bubble;
- a Thought that is due while a hold applies starts only after every hold has ended;
- while typing is the only hold and a Thought is past its Due_Time, the gap between two `isTyping()` calls never exceeds 250 ms;
- a timeline that differs only in Calm_Mode and Reduced_Motion changes produces the same start and close times (Calm_Mode and Reduced_Motion change only the fade).

**Validates: Requirements 2.9, 2.10, 3.1, 3.2, 3.3, 3.4, 3.9, 3.10, 3.11, 3.13, 3.19, 4.2, 4.3, 4.4, 4.10**

### Property 4: Migration never throws and keeps every field

*For any* input to `migrateProgress`, and *for any* string input to `deserializeProgress`, the call never throws and returns valid version 6 Progress whose keys are exactly `PROGRESS_KEYS` in the R7.2 order. The inputs include `fc.anything()`, arbitrary JSON strings, valid version 1 to 6 objects, valid version 6 objects with one field removed, retyped, or out of range (including `shownThoughtIds` values such as `"t-desktop"`, `[1]`, `[null]`, sparse arrays, and `{}`), versions 7 and higher, and objects whose getters throw. Also:

- *for any* valid version 1 to 5 save, every existing field has the value the version 5 migration gives it, and `shownThoughtIds` equals the oracle Catch_Up_Ids of the migrated fields;
- *for any* valid version 6 save, `shownThoughtIds` equals the stored list with unknown ids and repeats removed;
- every other input deep-equals `defaultProgress()`.

**Validates: Requirements 7.2, 7.4, 7.5, 7.6, 7.7, 8.5, 8.6**

### Property 5: Saves never remove a shown thought id

*For any* interleaving of saves through `updateProgress` on a fake store, the stored Progress after every step matches a reference model. The interleaving mixes the thought writer sending `{ shownThoughtIds }` from possibly stale session lists, the Desktop writer sending `pick(sessionCopy, DESKTOP_FIELDS)`, the Quest_Notifier writer, full-object writers (`{ ...load(), calmMode }`), patches with invalid `shownThoughtIds` (non-arrays, arrays with non-strings, unknown ids), saves that throw, and `resetProgress` calls. In the model:

- `shownThoughtIds` is the ordered union of every valid thought id written since the last Reset, cleaned to catalog ids, so no id is lost except through Reset;
- every version 5 field keeps its existing rule (OR, maximum, Ending_Rank, ordered union, replace).

**Validates: Requirements 7.9, 7.10, 7.11, 7.13**

### Property 6: Version 6 Progress round-trips

*For any* valid version 6 Progress, with `shownQuestIds` a shuffled subarray of `QUEST_IDS` and `shownThoughtIds` a shuffled subarray of `THOUGHT_IDS`, `deserializeProgress(serializeProgress(p))` deep-equals `p`, and `serializeProgress(deserializeProgress(serializeProgress(p)))` equals `serializeProgress(p)`.

**Validates: Requirements 7.4, 7.8**

### Property 7: The Explorer_Files are the Story_Files plus an always-unlocked thoughts.txt

*For any* Progress value, including `fc.anything()`, records of arbitrary chapter flags, objects with throwing getters, and a throw-all Proxy, `listExplorerFiles` never throws and returns nine files where:

- removing `thoughts.txt` gives exactly `listStoryFiles` of the same value (same ids, order, and statuses);
- `thoughts.txt` is the fifth entry, directly after `note.txt`, with status `unlocked`, kind `text`, `puzzleId: null`, and `chapter: null`;
- `getFileStatus("thoughts.txt", p)` is `unavailable`, `routeOpen("thoughts.txt", p)` is `{ kind: "unavailable", fileId: "thoughts.txt" }`, and `listFiles(p)` still lists the four early files.

**Validates: Requirements 6.2, 6.3**

### Property 8: Catch-up ids follow the table, and id cleaning is total

*For any* value, including `fc.anything()`, records with arbitrary values for the six chapter flags and `tutorialComplete`, out-of-order flags, objects with throwing getters, and a throw-all Proxy:

- `catchUpIds` never throws and equals an independent oracle of the R8.1 table: compute the chain level from exactly-`true` flags (a throwing read stops the chain), then list every Thought whose condition holds, in catalog order;
- changing `endingChosen`, `shownQuestIds`, `shownThoughtIds`, any hint level, `bootSeen`, `stickyDismissed`, or `calmMode` never changes the result;
- `normalizeShownThoughtIds` never throws, returns only catalog ids, each once, in first-occurrence order, and returns `[]` for every non-array.

**Validates: Requirements 7.3, 8.1, 8.2, 8.3, 8.4, 8.9**

### Property 9: Thought validation is total

*For any* value passed to `validateThought`, including `fc.anything()`, catalog Thoughts with one field removed or retyped, both `trigger` and `after` set, neither set, unknown trigger types, `fileOpenedAfterSolve` without a `fileId`, and objects whose getters throw, the call never throws and returns an array of strings. The array is empty for every catalog Thought and non-empty for every broken variant.

**Validates: Requirements 1.7, 1.8**

## Error Handling

| Situation | Behavior |
|---|---|
| `isTyping()` throws | `readTyping()` returns `true`. Thoughts wait, and the shell keeps polling every 250 ms (R3.14). |
| `isPageHidden()` throws | `readHidden()` returns `false`, so a broken source cannot block Thoughts or freeze a visible bubble (R3.17). |
| The Visibility_Source reports a non-boolean | The shell reads `isPageHidden()` instead. |
| `visibility.subscribe` is missing, throws, or returns a non-function | The shell keeps working with the install-time reading, and `destroy` skips the unsubscribe. |
| `now()` throws or returns a non-finite value | `readNow()` uses `Date.now()`. The engine ignores events whose `now` is not finite. |
| `getProgress()` throws or returns a non-object | `ctx.progress` is `undefined`. The catch-up sees level 0, and the ending rule sees only `endingSeen`. |
| `loadProgress()` throws at install | The engine starts with `[]`. `updateProgress` saves nothing when its own load throws, so stored data is not overwritten. |
| `saveProgress()` throws | `updateProgress` ignores it. The session list keeps the id, so the Thought never shows twice in the session (R12.8). |
| `announce`, `onShownChange`, or `focusFallback` throws | Ignored. The bubble still shows or closes, and the Desktop keeps working (R12.9). |
| An unknown or malformed event | `reduceThought` returns the state unchanged. The step still runs a tick, which is harmless. |
| A `fileOpenedAfterSolve` event with an unknown or non-string `fileId` | No Thought is queued (R2.4). |
| A second trigger for a shown, queued, or visible Thought | Ignored (R2.5). |
| A Desktop_Dialog opens while a bubble is visible | Closed at once with no fade. The id stays shown, and the Follower is queued at the front (R3.4, R3.5, R3.7). |
| A Desktop_Dialog opens during a fade-out | The fading element is removed at once. The close time stays the fade start (R3.8). |
| The focused element of the player is gone when the bubble closes | Focus goes to the Desktop icon grid through `focusFallback` (R4.7). |
| `t-choice` would be queued after an ending is known | Recorded in Shown_Thought_Ids without a bubble. |
| The player opens `thoughts.txt` while a dialog is open | `openFile` returns `{ kind: "thoughts" }` and opens nothing, like every other file while a dialog is open. |
| `setShownThoughtIds` gets a non-array or unknown ids | Non-arrays are ignored. Unknown ids are dropped. |
| `setShownThoughtIds` arrives after the Thoughts_Window closed | Only the session list updates. The next open renders the full list. |
| The Desktop is destroyed or "Reset game" is confirmed | `main.js` destroys the bubble first: timers cleared, elements removed, listeners and subscription removed. Late timer callbacks and `notify` calls return at once and save nothing (R4.14, R12.4). |
| Saved `shownThoughtIds` is not an array of strings in a version 6 save | The whole save is invalid. `loadProgress` returns defaults with the reduced-motion Calm default (R7.6). |
| A version 6 save holds unknown thought ids | They are dropped on load, merge, and serialize (R7.3). |
| A version 1 to 5 save has chapter flags out of order | The chain rule stops at the first missing flag, so later chapters' Thoughts are not caught up (R8.3). |
| Saved data has version 7 or higher | Defaults (R7.6). |
| `<Site_Base>vellum-labs/team` fails on the live site | Found by the manual QA step. `team.html` still works. See "GitHub Pages address of the Team_Page". |

## Testing Strategy

All tests run with `npm test` (`node --test`) as a single run, with the existing `fast-check` dev dependency. No dependency is added. DOM tests use `tests/fakeDom.js`, which may gain new helpers only. Timers use an injected `setTimer`, `clearTimer`, and `now` driven by a small virtual clock. Every test listed here is required, and none is optional (R15.5).

PBT fits this feature's core: the engine is a pure reducer over arbitrary event timelines, and migration, merge, catch-up, and the file list are pure functions over arbitrary data. Rendering, focus, styles, and wiring are checked with examples and static source checks.

### Property-based tests

- Each correctness property has a single property test in its own file under `tests/`, with `numRuns` of at least 100. The timeline properties (1, 2, 3, 5) use 200 to 300 runs (R15.4).
- Each file starts with `// Feature: hallowin-inner-thoughts, Property N: <property text>` and `// **Validates: Requirements X.Y**`.
- Generators that would trip throwing getters yield descriptors and build the hostile objects inside the property, as `quests.relevanceChain.property.test.js` does.
- `tests/thoughtSim.js` (new helper) holds the virtual clock, a fake store with optional failing saves, a fake Visibility_Source with a `set(hidden)` method that calls subscribers, a shell runner (`installThoughtBubble` on a fake DOM with reload support), and an engine runner (the `stepThought` and `nextWakeAt` loop). It records starts, closes, `isTyping()` call times, and the independent Due_Times.
- New file names avoid the prefixes of the files R14.5 keeps unchanged (`files*`, `desktop*`, `quest*`, `questEngine.*`, `atmosphere*`, `corvin*`, `scares*`, `secondToast*`, `teamPage*`, `teamRestore*`, `restore.ending*`).

| File | Property | R15.3 item |
|---|---|---|
| `thoughts.once.property.test.js` | 1 | a |
| `thoughts.order.property.test.js` | 2 | b |
| `thoughts.holds.property.test.js` | 3 | c |
| `progress.v6.migrate.property.test.js` | 4 | d |
| `progress.v6.merge.property.test.js` | 5 | e |
| `progress.v6.roundtrip.property.test.js` | 6 | f |
| `thoughts.explorerFiles.property.test.js` | 7 | extra |
| `thoughts.catchUp.property.test.js` | 8 | extra |
| `thoughts.validate.property.test.js` | 9 | extra |

### Example-based unit tests (new files)

- **`thoughts.catalog.test.js`** (R15.2a): the exact ids, order, triggers, Leaders, `level` values, and texts of R1.1 as one literal table; ASCII-only texts and the quote positions in `t-diary`; unique non-empty ids; exactly one of `trigger` or `after`; every `after` names an earlier Trigger_Thought; at most one Follower per Leader; `followerOf` for every Leader and `null` otherwise; `THOUGHT_IDS` order; deep freezing; no imports (static); `validateThought` returns `[]` for every catalog Thought and the expected messages for a non-object, a missing id, both `trigger` and `after`, neither, an unknown trigger type, a missing `fileId`, an empty text, and a throwing getter.
- **`thoughts.content.test.js`** (R15.2b, R13, R11.3, R11.4): no Answer_Code (last hint of `CHAPTER1_PUZZLE` to `CHAPTER6_PUZZLE`) in any text, ignoring case; no Answer_Text of a puzzle whose chapter is greater than the Thought's `level`; no Brand_Words, Dark_Words, or Thought_Threat_Words as whole words in the texts and "Nothing yet."; no key names (`F1` to `F12`, "Shift", "Ctrl", "Control", "Alt", "Option", "Cmd", "Command", "Meta", "Enter", "Return", "Escape", "Esc", "Tab", "Space") in the Story_Texts (Thought texts, "Nothing yet.", `DIARY_LINES`, `NOTE_LINES`, `CONSOLE_LINES`); and no "F12" and no "console" in any letter case in the Player_Visible_Text. That set is the Story_Texts plus the existing visible strings these tests can import (quest titles and texts, puzzle fields, reward lines, Atmosphere and ending constants, file names, Prerequisite_Lines, `MOVE_MODE_TEXT`), plus the visible text of `vellum-labs/team.html` and the strings in `vellum-labs/team.js`. It also checks that every Trigger_Thought uses `desktopShown`, `diaryOpenedAfterSolve`, or `fileOpenedAfterSolve` with a reward file id, and that every Follower's Leader does (R13.3).
- **`thoughtBubble.test.js`** (fake DOM, virtual clock; R15.2c). It checks:
  - Thought_Delay: no bubble at 999 ms, a bubble at 1000 ms. Thought_Gap: the next start is 1000 ms after a close.
  - Chaining: `t-diary`, then `t-teamlink` 1000 ms after the close. First-in first-out for two file triggers.
  - Holds: the dialog hold; the typing hold with `isTyping()` calls at most 250 ms apart; a Thought that waits through a 5000 ms typing hold and starts only after it ends (R2.9, R2.10).
  - Forced close: a dialog that opens over a visible bubble removes it with no `is-leaving` class. That Thought never starts again, after the dialog closes, after a reload, or after a new `desktopShown`, and it is still listed in the Thoughts_Window (R3.5, R3.6). The Follower of a force-closed Leader is due 1000 ms after the forced close and starts once the dialog has closed, whichever is later (R2.7, R3.7). A dialog during a fade-out removes the fading element at once.
  - Hidden page with a fake Visibility_Source: a Thought queued while hidden starts only once the page is visible and no other hold applies. A bubble visible while hidden stays past 7000 ms, and after the page becomes visible it closes exactly 7000 ms later. `isPageHidden()` throwing counts as visible.
  - The bubble: 7000 ms visible time; pause and full restart on `pointerenter` and `pointerleave`, and on `focusin` and `focusout`; close by click, Enter, and Escape; focus returns to the remembered element, or to `focusFallback` when that element is disconnected; the text is announced exactly once per Thought; no `role="status"` and no `aria-live`; `tabindex="0"` and an `aria-label` containing the text; no `img`, `a`, or button inside; no `toast` class, and not inside the Toast_Host.
  - Motion: the `thought-bubble--fade` class and a 300 ms removal outside Calm_Mode and Reduced_Motion; instant show and hide under each of them; Thoughts still shown under Calm_Mode.
  - The `t-choice` rule of R2.14: an `endingChosen` event while `t-choice` is queued gives no bubble, and `onShownChange` receives `t-choice`.
  - Destroy: the element is removed, no timers are left, the document `focusin` listener is gone, the Visibility_Source unsubscribe ran, and nothing is saved after a late timer.
  - Errors: a throwing `isTyping` blocks starts; throwing `announce`, `onShownChange`, and `saveProgress` leave the loop working; a failed save never shows the same Thought twice.
- **`thoughts.styles.test.js`** (R15.2d, R5, R6.13): `styles/thoughts.css` declares `font-style: italic` for `.thought-bubble` and `.notes-article--thought`; every `font-size` is at least 1rem; `bottom: 64px` (at least 48 + 12); `left: 50%` with `transform: translateX(-50%)`; the exact declaration `max-width: min(36rem, max(18rem, calc(100vw - 944px)))`, evaluated by a test helper `bubbleMaxWidth(vw) = min(576, max(288, vw - 944))` (1rem = 16px); for every integer viewport width from 1280 to 1920 the computed right edge `vw / 2 + bubbleMaxWidth(vw) / 2` is at most `vw - 452 - 16`; for every integer viewport width from 1 to 3840, including every width below 1232, `bubbleMaxWidth(vw)` is at least 288 and at most 576; the worked values `bubbleMaxWidth(1000) === 288`, `bubbleMaxWidth(1231) === 288`, `bubbleMaxWidth(1232) === 288`, `bubbleMaxWidth(1280) === 336`, `bubbleMaxWidth(1520) === 576`, and `bubbleMaxWidth(1920) === 576`; `z-index: 800`, which is greater than every window z-index the Window_Manager uses for up to 50 windows and less than the Start_Menu (900), the Toast_Host (950), and `#dialog-layer` (2000); `.calm-mode .thought-bubble` and the reduced-motion media rule set `animation: none`; `styles/main.css` imports `thoughts.css`.
- **`thoughts.file.test.js`** (fake DOM; R15.2e, R6): `listExplorerFiles` order and statuses at every Chapter_Level 0 to 6; `thoughts.txt` always `unlocked`; `routeOpen("thoughts.txt")` unchanged; `THOUGHTS_FILE` fields and freezing; the File_Explorer shows nine rows with `thoughts.txt` after `note.txt`, also after `refreshFileStates`; the Start_Menu still has the four Recommended files; `openFile("thoughts.txt")` and a double-click in the File_Explorer open `file:thoughts.txt` titled "thoughts.txt" and a second open focuses it; "Nothing yet." when empty; lines in Shown_Thought_Ids order; `setShownThoughtIds` appends lines while open without moving focus and replaces "Nothing yet."; opening it calls no `onFileOpenedAfterSolve`, `onDiaryOpenedAfterSolve`, or `onAppOpened`, and `routeOpen` is not reached (checked with a spy renderer and the returned `kind: "thoughts"`); the article has `notes-article--thought`, `tabindex="0"`, and `aria-label="thoughts.txt"`; `renderNotes` without `thought` renders the old class; the window fits the work area at 1280x720 and 1920x1080; a Desktop without the bubble lists the saved `shownThoughtIds` (R12.7).
- **`thoughts.catchUp.test.js`** (R15.2f, R8): the Catch_Up_Ids of one valid version 1, 2, 3, 4, and 5 save each, written as literal lists; a version 4 save with `chapter3Complete: true` and `chapter2Complete: false`; a version 6 save at level 2 with `t-messages` missing gets it queued and shown 1000 ms after `desktopShown`; a version 6 save with `t-messages` shown and `t-underneath` missing gets `t-underneath` back; a Follower whose Leader is not shown is not caught up; a migrated version 5 save at level 6 shows no bubble on load and lists twelve lines.
- **`progress.v6.test.js`** (R15.2g, R7): `PROGRESS_VERSION === 6`; defaults; key order with `shownThoughtIds` after `shownQuestIds`; `{"version":7}` gives defaults; `shownThoughtIds: "t-desktop"` and `[1]` give defaults; unknown ids are dropped; merge examples (union order, stale list, invalid patch ignored); Reset keeps only `calmMode`; the serialized save after a session with a queued Thought contains only `PROGRESS_KEYS`; the bubble's save patch has the single key `shownThoughtIds`, and `DESKTOP_FIELDS` is unchanged.
- **`story.changes.test.js`** (R15.2h, R9 to R11): the exact last diary line, the unchanged first seven lines, and eight lines in total; the `mira_diary.txt` window shows `/vellum-labs/team` as the `textContent` of a `p` with no `a` element and no click listener; `NOTE_LINES` is the eight old lines plus the P.S. line; the Sticky_Note and the `note.txt` window show nine lines with the P.S. after "- Mira"; `CONSOLE_LINES` is the four lines and `logConsoleMessage` logs each as a plain string; `.github/workflows/pages.yml` still copies `vellum-labs` into `_site`; no file under `src/` or `vellum-labs/` contains a `debugger` statement, `outerWidth`, or `outerHeight`, and a fake logger passed to `logConsoleMessage` receives only `typeof === "string"` arguments, one per call (R11.5, R11.6).
- **`thoughts.wiring.test.js`** (static; R15.2i, R12): `src/main.js` calls `installThoughtBubble` with `isTyping`, `visibility`, `getProgress`, and `onShownChange`; the six callbacks `onDesktopShown`, `onDiaryOpenedAfterSolve`, `onFileOpenedAfterSolve`, `onDialogOpen`, `onDialogClose`, and `onEndingChosen` each call both `notify(` and `think(`; `main.js` builds the Visibility_Source from `document.visibilityState` and `visibilitychange`; the destroy wrapper calls `thoughts.destroy()` before `destroyDesktop()`; `thoughtBubble.js` and `thoughtEngine.js` contain neither `visibilityState` nor `visibilitychange`; `thoughtBubble.js` contains none of `canFire`, `fireScare`, `registerScare`, and `noteKeystroke`, and does not import `scares.js`; the import rules of the Architecture section (using the parser of `tests/imports.test.js`, copied); no new file under `assets/`, and no new pinned app, Desktop icon, or Start_Menu entry (R13.7).

### Edits to existing tests (R14)

Only these files change, and only with the edit kinds of R14.2. Each edited test keeps checking the same kinds of behavior, with the same or larger `numRuns` (R14.4).

| File | Edit kinds | Reason |
|---|---|---|
| `tests/progress.merge.property.test.js` | a, b, e, g | Version 6, new field, thought writer in the merge model |
| `tests/progress.migrate.property.test.js` | a, b, c, d, f, g | Version 6, catch-up oracle, invalid range starts at 7 |
| `tests/progress.migrate.test.js` | a, b, c, d, g | Literal Catch_Up_Ids in expected migrations, `{"version":7}` |
| `tests/progress.reset.property.test.js` | a, b, g | Default `[]` in reset objects |
| `tests/progress.roundtrip.property.test.js` | a, b, g | `fc.shuffledSubarray(THOUGHT_IDS)` in generators |
| `tests/progress.shownIds.property.test.js` | a, b, g | Current-version fixtures gain the field |
| `tests/progress.v1.property.test.js` | a, b, c, g | Migration results gain Catch_Up_Ids |
| `tests/progress.v2tov3.property.test.js` | a, b, c, g | Same |
| `tests/progress.v3.test.js` | a, b, c, d, g | Same |
| `tests/progress.v4.legacy.property.test.js` | a, b, c, g | Same |
| `tests/progress.v4.merge.property.test.js` | a, b, e, g | Thought writer in the model |
| `tests/progress.v4.migrate.property.test.js` | a, b, c, d, f, g | Version 6 validity oracle |
| `tests/progress.v4.reset.property.test.js` | a, b, g | Default `[]` |
| `tests/progress.v4.roundtrip.property.test.js` | a, b, g | Generator field |
| `tests/progress.v4.test.js` | a, b, c, d, g | Literal Catch_Up_Ids |
| `tests/progress.v5.legacy.property.test.js` | a, b, c, g | Migration results gain Catch_Up_Ids |
| `tests/progress.v5.merge.property.test.js` | a, b, e, g | Thought writer in the model |
| `tests/progress.v5.migrate.property.test.js` | a, b, c, d, f, g | Version 6 validity oracle, range from 7 |
| `tests/progress.v5.reset.property.test.js` | a, b, g | Default `[]` |
| `tests/progress.v5.roundtrip.property.test.js` | a, b, g | Generator field |
| `tests/progress.v5.test.js` | a, b, c, d, g | Literal Catch_Up_Ids, `{"version":7}` |
| `tests/chapter1.test.js` | h | New last diary line; length 8 and the line before stay |
| `tests/screens.test.js` | i | Last Sticky_Note line is the P.S., the one before is "- Mira" |
| `tests/devConsole.test.js` | j | Four console lines |
| `tests/lateChapters.flow.test.js` | k | Explorer rows gain `thoughts.txt` after `note.txt` |
| `tests/imports.test.js` | l | `progress.js` may import `./quests.js` and `./thoughts.js` |

The edit kinds listed per file are the ones that can apply. An implementer applies only the kinds whose patterns are present in that file. The oracle for kind c in property tests is an independent copy of the R8.1 table, not `catchUpIds` itself. Every other existing test file stays unchanged and green (R14.5), including `tests/devConsole.once.property.test.js`, `tests/chapter1.flow.test.js`, every `tests/files*` file, `tests/explorer.test.js`, `tests/startMenu.test.js`, every `tests/desktop*` file, every quest and Atmosphere test, the team page tests, `tests/late.static.test.js`, `tests/chapters.static.test.js`, `tests/progress.corrupt.property.test.js`, `tests/progress.reset.v2.property.test.js`, `tests/progress.calmDefault.property.test.js`, `tests/questSim.js`, and `tests/fakeDom.js`.

### Manual QA and documentation

`README.md` and `docs/manual-qa.md` get the R16 additions and updates: the bubble, its holds and timing, Calm_Mode and Reduced_Motion, `thoughts.txt`, the catch-up rules, the three story changes, the address `<Site_Base>vellum-labs/team` with and without `.html`, the new files and tests, the edited test files with reasons, version 6, and the credits note that no sound, image, or font file was added. These are checked manually: contrast at 1280x720 and 1920x1080, the bubble position next to a visible toast, the bubble keeping its 288px minimum width and readable wrapping in a window narrower than 1232px (where touching the Toast_Area is allowed), scrolling the Thoughts_Window with mouse and keyboard, one screen reader announcement per Thought, and both team page addresses on the live GitHub Pages site.
