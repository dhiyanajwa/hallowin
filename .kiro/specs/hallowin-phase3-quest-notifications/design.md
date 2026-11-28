# Design Document

## Overview

Phase 3 adds Quest Notifications: one text-only Quest_Toast at a time in the existing Toast_Host, telling the player what to do next. Quests are frozen data, a pure Quest_Engine decides what is due and when it may show, and a thin DOM component (the Quest_Notifier) renders the toast, runs its action, and reports events back.

The design follows the same three rules as Phase 2:

1. **Pure core, thin DOM shell.** The Quest_Catalog, `validateQuestDefinition`, the Quest_Engine (queue, relevance, holds, idle) and the progress migration and merge are pure. Time is always passed in (`now`), so `node --test` and fast-check run them with a fake clock and no real timers.
2. **Additive changes only.** Existing exports keep their names, signatures and behavior. New behavior comes in through optional callbacks with no-op defaults. The one non-additive change is the Progress_Store version bump (R9).
3. **Help, not a scare.** The Quest_Notifier reads `gate.isTyping()` only. It never calls `canFire()` or `fireScare`, so Calm_Mode never hides quests and no scare changes (R5.10, R5.11).

This document also answers two questions the user raised during requirements review. Each has its own section:

- [How saves merge](#how-saves-merge-no-module-overwrites-anothers-fields): a field-ownership rule and a pure `mergeProgress` helper, so that a save from one module never reverts another module's newer fields.
- [Dependency direction](#dependency-direction-between-progressjs-and-the-quest-catalog): the import graph, with `src/game/quests.js` as a leaf and no cycle.

### Findings from reading the code

These findings shaped the design:

- `desktop.js` loads progress once at mount (`let progress = opts.progress || loadProgressFn()`) and later saves a spread of that copy (`saveProgressFn({ ...progress, chapter1Complete: true })`, and the puzzle `save: (next) => { progress = next; saveProgressFn(next); }`, where `next` is `{ ...load(), chapter1HintLevel }` with `load = () => progress`).
- `runSuccessTransition` calls `mountDesktop(root)` first and then saves `{ ...load(), tutorialComplete: true }`. The Desktop's copy was loaded before that save, so it still has `tutorialComplete: false`. Solving Chapter 1 in the same session therefore writes `tutorialComplete: false` back to storage. The same stale copy reverts a Calm_Mode change made from the Start_Menu (`setCalmMode` saves `{ ...loadProgress(), calmMode }`, then the Desktop's next save writes the old `calmMode`). This is an existing Phase 2 bug, and R9.9 requires fixing it before a third writer (`shownQuestIds`) is added.
- Every other writer does a synchronous load, spread and save of the latest stored value. These call sites are `markBootSeen` in `lockscreen.js`, `persistDismissed` in `notes.js`, `runSuccessTransition`, `setCalmMode` and `connectHints` (on the lock screen it uses the real `loadProgress`). JavaScript runs them without interleaving, so they cannot overwrite a newer value.
- `installAtmosphere` builds its Toast internally (`div.toast[role=status]` > `span.toast__text` + `button.toast__close`) and has no way to tell anyone when the Toast appears or disappears.
- `.toast` in `styles/desktop.css` animates with `toast-in` and turns the animation off only under `prefers-reduced-motion`, not under `.calm-mode`.
- `#f2f5fa` text on the `#161c30` Toast background has a contrast ratio of about 15:1. The Toast font size is `1.15rem` (about 18px).
- `desktop.destroy()` neither disposes an open Puzzle_Dialog nor blocks later saves. A Python run that resolves after Reset could still reach `handleSolved` and save `chapter1Complete: true`.

## Architecture

```mermaid
flowchart TB
    subgraph Pure[Pure modules - node --test]
        Q[game/quests.js<br/>catalog + validateQuestDefinition]
        QE[game/questEngine.js<br/>queue, relevance, holds, idle]
        PR[game/progress.js<br/>v3, migrate, mergeProgress]
    end
    subgraph DOM[DOM modules]
        MAIN[main.js]
        QN[os/questNotifier.js]
        DESK[os/desktop.js]
        ATM[os/atmosphere.js]
    end
    subgraph Reused[Reused unchanged]
        LR[game/liveRegion.js]
        SG[game/scares.js gate]
        UD[game/unlockDialog.js]
    end
    PR --> Q
    QE --> Q
    QN --> QE & Q & PR & LR
    MAIN --> QN & DESK & ATM
    DESK -- onAppOpened / onDialogOpen / onDialogClose / onDiaryOpenedAfterSolve / onDesktopShown --> MAIN
    ATM -- onToastChange --> MAIN
    MAIN -- notify(event) --> QN
    QN -- isTyping --> SG
    QN -- openApp / openFile --> DESK
    DESK --> UD
```

Events flow one way. The Desktop and the Wallpaper_Scare call optional callbacks. `main.js` forwards those calls to `questNotifier.notify(event)`. The notifier passes each event to the pure engine, renders whatever the engine allows, and saves `shownQuestIds`.

### New files (project-rules.md folder structure)

```
src/game/quests.js         PURE leaf: QUEST_CATALOG, QUEST_IDS, getQuest, validateQuestDefinition
src/game/questEngine.js    PURE: createQuestState, reduce, holdReason, takeNext, nextWakeAt, activeQuestId
src/os/questNotifier.js    DOM: installQuestNotifier (renders Quest_Toasts in the Toast_Host)
styles/desktop.css         + .quest-toast rules (additive, same file as .toast)
tests/quests.*.test.js, tests/questEngine.*.property.test.js, tests/questNotifier.test.js,
tests/progress.v3*.property.test.js, tests/progress.merge.property.test.js
```

### Changes to existing modules

| Module | Change | Kind |
|---|---|---|
| `game/progress.js` | `PROGRESS_VERSION = 3`, field `shownQuestIds` (default `[]`), v2 to v3 and v3 validation in `tryMigrate`, new key order in `serializeProgress`. New exports `mergeProgress`, `updateProgress`, `normalizeShownIds`, `PROGRESS_KEYS`. Imports `QUEST_IDS` from `./quests.js`. | R9 version bump (allowed), plus additive exports |
| `os/desktop.js` | New optional callbacks `onDesktopShown`, `onAppOpened(appId)`, `onDiaryOpenedAfterSolve`, `onDialogOpen`, `onDialogClose`. New returned members `markShown()` and `getProgress()`. Desktop saves go through one `persist(patch)` that merges the owned fields onto the latest stored progress and does nothing after `destroy()`. `handleSolved` returns early when destroyed. | Additive, plus the R9.9 save fix |
| `os/atmosphere.js` | New optional `onToastChange(visible)` (default no-op), called right before the Toast is appended and right after it is removed. New returned method `isToastVisible()`. | Additive |
| `main.js` | Installs the Quest_Notifier next to `installAtmosphere`, wires the callbacks, calls `desktop.markShown()` in `showDesktop` and after the lock screen fade (`done.then`), and destroys the notifier in `desktop.destroy`. | Wiring |
| `styles/desktop.css` | `.quest-toast*` rules and `.calm-mode .quest-toast { animation: none; }`. | Additive |
| `scares.js`, `liveRegion.js`, `unlockDialog.js`, `taskbar.js`, `windowManager.js`, `controls.js`, `notes.js`, `lockscreen.js`, `successTransition.js`, `puzzleDialog.js`, `tutorial.js` | No change. | None |

## Dependency direction between progress.js and the quest catalog

R9.4 requires that loading a version 3 save keeps only Notification_Ids that exist in the Quest_Catalog. Both `progress.js` and the quest engine need the catalog's ids, so the import direction has to be chosen so that no cycle appears.

### Options considered

| Option | Where unknown ids are filtered | Pros | Cons |
|---|---|---|---|
| **A. `progress.js` imports `QUEST_IDS` from the leaf `quests.js`** | Inside `tryMigrate` (Progress_Store) | Satisfies R9.4 literally: "the Progress_Store SHALL ... keep only Notification_Ids that exist in the Quest_Catalog". Storage never holds unknown ids after the next save. "Valid v3 progress" has one definition, so the migration and round-trip properties (R12.2 i, l) test one function. | `progress.js` depends on quest data. |
| B. `progress.js` only checks "array of strings, dedupe, keep order"; the engine filters at load | Quest_Engine | `progress.js` stays quest-agnostic. | R9.4 is met by a second module, not the Progress_Store. Unknown ids round-trip through storage. A "valid v3" object in `progress.js` tests is not the same thing the game uses. |

**Decision: Option A.** The cost is one import of a frozen string array from a module that imports nothing, so the coupling is to data and cannot create a cycle. Later chapters add quests by editing `quests.js` only, and `progress.js` picks the new ids up automatically. The engine still ignores unknown ids (R3.7) as a defensive second check, but correctness does not depend on it.

### Import graph

```mermaid
flowchart LR
    quests[game/quests.js<br/>no imports]
    progress[game/progress.js]
    engine[game/questEngine.js]
    notifier[os/questNotifier.js]
    live[game/liveRegion.js]
    main[main.js]
    progress --> quests
    engine --> quests
    notifier --> engine
    notifier --> quests
    notifier --> progress
    notifier --> live
    main --> notifier
```

Rules (each one is checked by a small static test that reads the files' `import` lines, see Testing Strategy):

- `src/game/quests.js` imports nothing. In particular, it never imports `progress.js`.
- `src/game/questEngine.js` imports only `./quests.js`. It has no DOM, storage, timer or `progress.js` imports. Progress comes in as a plain argument.
- `src/game/progress.js` imports only `./quests.js`. It never imports `questEngine.js` or the notifier.
- `src/os/questNotifier.js` imports `questEngine.js`, `quests.js`, `liveRegion.js` and `progress.js`. `progress.js` supplies the default `loadProgress`, `saveProgress` and `updateProgress`. Only `main.js` imports the notifier.

The existing progress tests still import only `progress.js`. `quests.js` loads with it, and it is pure data, so the tests are unaffected. The round-trip test is the one file that needs the ids for its generator. Under R11.8 it imports `QUEST_IDS` from `../src/game/quests.js` and builds `shownQuestIds` with `fc.shuffledSubarray(QUEST_IDS)`, which gives unique, catalog-valid arrays in any order.

## How saves merge (no module overwrites another's fields)

### Field ownership

Each field has exactly one owner module. Only the owner puts that field in a save patch.

| Field | Owner (call site) | Kind | Merge rule |
|---|---|---|---|
| `bootSeen` | `lockscreen.js` `markBootSeen` | monotonic flag | `stored \|\| patch` |
| `stickyDismissed` | `notes.js` `persistDismissed` | monotonic flag | `stored \|\| patch` |
| `hintLevel` | `tutorial.js` `connectHints` (lock screen) | monotonic level 0..3 | `max(stored, patch)` |
| `tutorialComplete` | `successTransition.js` | monotonic flag | `stored \|\| patch` |
| `chapter1Complete` | `desktop.js` `handleSolved` | monotonic flag | `stored \|\| patch` |
| `chapter1HintLevel` | `desktop.js` puzzle `save` (from `puzzleDialog` > `connectHints`) | monotonic level 0..3 | `max(stored, patch)` |
| `shownQuestIds` | `questNotifier.js` | grow-only ordered set | stored order first, then the patch's new ids in patch order. Only catalog ids, no duplicates. |
| `calmMode` | `controls.js` `setCalmMode` | setting | patch replaces stored |
| `version` | `progress.js` | constant | always `PROGRESS_VERSION` |
| all fields | `controls.js` Reset via `resetProgress()` | reset | replaces everything with `resetProgressObject` (only `calmMode` kept) |

All game flags and hint levels only move forward during a save's lifetime. They go back only through Reset. Merging them with OR and max therefore makes a stale snapshot harmless: re-sending an old `false` or a lower hint level never reverts a newer value.

### New pure helpers in progress.js (additive)

```js
// Known fields in serialized order.
export const PROGRESS_KEYS = Object.freeze(['version', 'bootSeen', 'stickyDismissed', 'hintLevel',
  'tutorialComplete', 'chapter1Complete', 'chapter1HintLevel', 'shownQuestIds', 'calmMode']);

// Any value -> catalog ids only, first occurrence kept, order kept. Never throws.
export function normalizeShownIds(list) // non-array -> []

// Pure. `stored` is valid v3 progress (as from loadProgress); anything else counts as defaultProgress().
// Applies only known, correctly typed patch fields, using the rules in the ownership table.
// Unknown keys, `version`, and wrongly typed values in `patch` are ignored. Never throws.
export function mergeProgress(stored, patch)

// Impure convenience: read the latest stored progress, merge, save, return the merged object.
// `load` and `save` are injectable; save errors are swallowed (R9.10).
export function updateProgress(patch, { load = loadProgress, save = saveProgress } = {})
```

`mergeProgress` has these properties:

- **Idempotent:** `merge(merge(s, p), p)` equals `merge(s, p)`.
- **Never reverts:** every monotonic field of the result is greater than or equal to the stored value, and `stored.shownQuestIds` is a prefix of the result's `shownQuestIds`.
- **Owner-scoped:** a patch that leaves out a field keeps the stored value of that field exactly.

### Which call sites change

- **Must switch: the two Desktop save sites.** They are the only writers that save from a long-lived in-memory copy. Both go through one internal function:

  ```js
  const DESKTOP_FIELDS = ['chapter1Complete', 'chapter1HintLevel'];
  function persist(patch) {
    if (destroyed) return;                               // Reset wins (see below)
    progress = mergeProgress(progress, patch);           // session copy first (R9.10)
    const owned = pick(progress, DESKTOP_FIELDS);        // re-send owned state: self-healing after a failed save
    try { saveProgressFn(mergeProgress(loadProgressFn(), owned)); } catch { /* stay unlocked */ }
  }
  ```

  `handleSolved` calls `persist({ chapter1Complete: true })`. The puzzle `save: (next) => persist(pick(next, DESKTOP_FIELDS))` keeps only the hint level and chapter flag from the object `connectHints` builds and drops its stale `calmMode` and `tutorialComplete`. The Desktop's `load: () => progress` for the puzzle stays as it is, so the hint level is restored from the session copy.

- **Unchanged:** `markBootSeen`, `persistDismissed`, `runSuccessTransition`, `setCalmMode`, lock-screen `connectHints` and `resetProgress`. Each does a synchronous read of the latest stored value, changes only its own field, and saves before control returns to the event loop. That is equivalent to `updateProgress({ field })`, so these sites and their tests stay as they are.

- **New writer:** the Quest_Notifier calls `updateProgress({ shownQuestIds: state.shownIds }, { load, save })` with its injected functions. It always sends the full in-memory list, and union merging makes that safe.

### Compatibility with existing tests

- The `saveProgress` option of `mountDesktop` keeps its signature, `(progressObject) => void`. `handleSolved` still makes exactly one call per solve, and that object has `chapter1Complete: true`. This keeps `tests/chapter1.flow.test.js` ("progress is saved with chapter1Complete true", `saves.length === 1`) green (R11.11).
- If `saveProgressFn` throws, `persist` has already updated the session copy, so the "a failing saveProgress still unlocks for the session" test passes.
- Tests that inject `progress` but not `loadProgress` get the real `loadProgress`. Under Node there is no `localStorage`, so it returns defaults, and the merge produces defaults plus the Desktop fields. No existing test checks other fields of the saved object.
- The Quest_Notifier never calls the `saveProgress` passed to `mountDesktop` (R11.12).

### Reset wins

Reset runs synchronously inside one click handler:

1. `resetProgress()` removes the key and saves the reset object.
2. `applyCalmMode(fresh.calmMode)` runs.
3. `onReset` (`resetToBoot`) calls `teardown()`, then `desktop.destroy()`, which destroys the Quest_Notifier, the atmosphere and the Desktop.

No timer, promise callback or event handler can run between steps 1 and 3. After step 3 there are no writers with pre-reset state left:

- The Desktop and the notifier each set `destroyed = true`. `persist` and the notifier's save return early after that, and `handleSolved` returns early too, which covers a Python run that resolves late.
- The notifier clears its timers and its document listeners. Its in-memory `shownIds` is dropped with the instance.
- A new Desktop and notifier mount only after the tutorial is solved again. They load the reset progress, so `shownQuestIds` is `[]`.

The other writers (lock screen, sticky note, success transition, Calm_Mode toggle) save from a fresh read, so they cannot bring back cleared values.

### Storage failure (R9.10)

- `loadProgress` and `saveProgress` already never throw. With blocked storage, `loadProgress` returns defaults and `saveProgress` does nothing.
- The Quest_Engine state is the session's source of truth for `shownIds`. The notifier reads storage once, at install, and never again. So each Notification_Id still shows at most once for the rest of the session.
- The Desktop's `progress` copy stays the source of truth for `chapter1Complete`, as in Phase 2.
- Every owner re-sends its full owned state on each save. A value lost to one failed save reaches storage on that owner's next successful save.

## Components and Interfaces

### game/quests.js (pure leaf)

```js
export const QUEST_KINDS = Object.freeze(['quest', 'learn', 'complete', 'reminder']);
export const QUEST_TRIGGERS = Object.freeze(['desktopShown', 'appOpened', 'diaryOpenedAfterSolve', 'afterNotification', 'idle']);
export const RELEVANCE = Object.freeze({
  chapter1Incomplete: (p) => !(p && p.chapter1Complete === true),
  chapter1Complete:   (p) => !!(p && p.chapter1Complete === true),
});
export const QUEST_CATALOG   // frozen array of frozen Quest_Definitions (deep-frozen, R1.5)
export const QUEST_IDS       // frozen array of ids, catalog order
export function getQuest(id) // definition or null, never throws
export function validateQuestDefinition(value) // -> string[] problems; [] when valid; never throws
```

`validateQuestDefinition` checks the following and returns one message per problem:

- The value is a plain object.
- `id`, `title` and `text` are non-empty strings.
- `title` and `text` contain no `<`, `>`, `http://`, `https://` or `www.` (R1.6).
- `kind` is in `QUEST_KINDS` and `trigger.type` is in `QUEST_TRIGGERS`.
- An `appOpened` trigger has a string `appId`, and an `afterNotification` trigger has a string `afterId`.
- `action` is absent, `{ type: 'openApp', appId: string }`, or `{ type: 'openFile', fileId: string }`.
- `relevance` is absent or a key of `RELEVANCE`.
- `questId` is a string when `kind === 'reminder'`, and is absent otherwise.

Each field read is wrapped in `try`, so getters that throw also count as problems.

### game/questEngine.js (pure)

```js
export const IDLE_PERIOD_MS = 60_000;
export const TOAST_VISIBLE_MS = 8_000;       // used by the notifier
export const NEXT_TOAST_GAP_MS = 300;        // after a close (R4.3: within 500)
export const WALLPAPER_GAP_MS = 1_000;       // after the Wallpaper_Scare_Toast closes (R5.6: 900..1500)
export const WALLPAPER_GAP_MIN_MS = 900;     // R5.7 floor, used by tests
export const WALLPAPER_GAP_MAX_MS = 1_500;
export const TYPING_RECHECK_MS = 250;        // re-poll isTyping() while it is the only hold

export function createQuestState({ shownIds = [], now = 0 } = {}) // -> QuestState
export function reduce(state, event, ctx)    // -> new QuestState; ctx = { now, progress }
export function holdReason(state, ctx)       // -> null | 'visible' | 'dialog' | 'wallpaper' | 'hidden' | 'typing' | 'wallpaperGap' | 'toastGap'
export function takeNext(state, ctx)         // -> { state, showId: string | null }; ctx = { now, progress, typing }
export function nextWakeAt(state, ctx)       // -> number | null (earliest time a decision can change)
export function activeQuestId(state, progress) // -> id | null
export function isRelevant(def, progress)    // relevance absent -> true
// One notifier step: reduce(event), reduce(tick), takeNext. The notifier and the test harness both use it.
export function step(state, event, ctx)      // -> { state, showId: string | null, closedId: string | null }
```

All functions are total. They never throw, never mutate their input, and ignore unknown events and unknown ids (R3.7).

**Events** (`reduce`):

| Event | Effect |
|---|---|
| `{ type: 'desktopShown' }` | Enqueue every catalog def with trigger `desktopShown` (R3.1). Then the catch-up rule (R2.6): enqueue every `afterNotification` def whose relevance holds, so `messages-db` is queued when `chapter1Complete` is already true. |
| `{ type: 'appOpened', appId }` | Enqueue defs with trigger `appOpened` and the same `appId`. Only `explorer` matches in Phase 3 (R3.3). |
| `{ type: 'diaryOpenedAfterSolve' }` | Enqueue defs with this trigger (R3.4). |
| `{ type: 'dialogOpened' }` / `{ type: 'dialogClosed' }` | Set `dialogOpen`. Opening while a toast is visible sets `visibleId = null` and `lastCloseAt = now`, and the id stays in `shownIds` (R5.8). |
| `{ type: 'wallpaperShown' }` / `{ type: 'wallpaperClosed' }` | Set `wallpaperVisible`. Shown closes a visible toast like `dialogOpened` (R5.9). Closed sets `wallpaperClosedAt = now`. |
| `{ type: 'visibility', hidden }` | Set `hidden`. |
| `{ type: 'activity' }` | Restart the idle count (R6.2). |
| `{ type: 'toastClosed' }` | `visibleId = null`, `lastCloseAt = now`. |
| `{ type: 'tick' }` | Idle check only (see below). |

**Enqueue rule** (R3.1, R3.2): a def is appended when it is in the catalog, not in `shownIds`, not in `queue`, not visible, and its relevance holds against `ctx.progress`. After appending id X, every def with trigger `{ type: 'afterNotification', afterId: X }` is offered right away with the same rule. This puts `messages-db` directly after `diary-unlocked`.

**holdReason** checks the following in order and returns the first one that applies:

1. `visible`: a toast is visible (R4.1).
2. `dialog`: an Unlock_Dialog is open (R5.2).
3. `wallpaper`: the Wallpaper_Scare_Toast is visible (R5.3).
4. `hidden`: the page is hidden (R5.4).
5. `typing`: `ctx.typing` is true (R5.1).
6. `wallpaperGap`: `now < wallpaperClosedAt + WALLPAPER_GAP_MS` (R5.6, R5.7).
7. `toastGap`: `now < lastCloseAt + NEXT_TOAST_GAP_MS` (R4.3).

**takeNext**: if `holdReason` is non-null, it returns `showId: null`. Otherwise it pops queue heads. A head that is unknown or no longer relevant is dropped without being added to `shownIds` (R3.6). The first relevant head becomes `visibleId` and is appended to `shownIds` (R4.4).

**nextWakeAt** returns the earliest of these times:

- Queue non-empty and the only hold is `typing`: `now + TYPING_RECHECK_MS`.
- Queue non-empty and the hold is a gap: the end of that gap.
- Queue non-empty and no hold: `now`.
- Idle counting and an Active_Quest with an unshown reminder exists: `idleSince + IDLE_PERIOD_MS`.

It returns `null` when only event-driven holds apply (`dialog`, `wallpaper`, `hidden`, `visible`).

**Wallpaper timing.** After the Wallpaper_Scare_Toast closes at time `c`, the earliest possible show is `c + 1000`. That is at least 900 ms even if another hold ends earlier (R5.7). If no other hold is active, the notifier's single timer fires at exactly `c + 1000`, which is inside 900 to 1500 ms (R5.6). If typing is still going on at `c + 1000`, R5.6 does not apply, and R5.5 takes over: the show happens within 250 ms of typing ending.

**Idle** (R6). `idleSince` is `number | null`. Every `reduce` ends with `syncIdle(state, now)`:

- When a pause state holds (`dialogOpen`, `visibleId !== null`, `queue.length > 0`, or `hidden`), `idleSince = null`. The count is paused (R6.3, R6.4).
- Otherwise, when `idleSince === null`, `idleSince = now`. A full restart happens after a pause ends or when the page becomes visible (R6.3, R6.5).
- `activity` sets `idleSince = now` when there is no pause (R6.2).
- `tick` with `now - idleSince >= IDLE_PERIOD_MS` checks the Active_Quest. If it has a reminder def (`kind === 'reminder' && questId === activeId`) that is not shown or queued, `tick` enqueues it (R6.1, R6.6). Without an Active_Quest or reminder, `tick` does nothing (R6.7).

**Active_Quest**: the last id in `shownIds` whose def has `kind === 'quest'`. That id is active only if its relevance holds against `progress`. Otherwise there is no Active_Quest, and older quests are not used instead.

### os/questNotifier.js (DOM)

```js
export function installQuestNotifier({
  toastHost,                       // desktop.toastHost
  announce = (t) => getSharedLiveRegion(doc).announce(t),
  isTyping = () => false,          // () => gate.isTyping()
  loadProgress = defaultLoad,      // initial shownIds + merge base
  saveProgress = defaultSave,      // persists via updateProgress (R11.12)
  getProgress = loadProgress,      // session progress for relevance (desktop.getProgress)
  openApp = () => {}, openFile = () => {},   // desktop.openApp / desktop.openFile (R7.4)
  focusFallback = () => {},        // desktop.focusIconGrid (R7.10)
  isWallpaperToastVisible = () => false,
  now = () => Date.now(),
  setTimer = (fn, ms) => globalThis.setTimeout(fn, ms),
  clearTimer = (id) => globalThis.clearTimeout(id),
  doc = globalThis.document,
} = {}) // -> { notify(event), destroy(), getState() }
```

**Loop.** `notify(event)` follows the same steps every time:

1. `({ state, showId, closedId } = step(state, event, ctx()))`. `step` runs `reduce(event)`, then `reduce(tick)`, then `takeNext`.
2. If `closedId` is set (the engine closed the visible toast), remove its element.
3. On a new `showId`, render the toast, announce, save.
4. Reschedule one wake timer at `nextWakeAt`. The timer callback calls `notify({ type: 'tick' })`.

`ctx()` is `{ now: now(), progress: getProgress(), typing: isTyping() }`. All event entry points funnel into `notify`, so behavior equals the engine's decisions.

**Listeners** (on `doc`, removed in `destroy`):

- `keydown`, `pointerdown` and `wheel` (capture) send `activity`.
- `visibilitychange` sends `visibility` with `hidden: doc.visibilityState === 'hidden'`.
- `focusin` records the last focused element outside the toast, for focus return.

**DOM structure.** The notifier reuses the existing Toast classes, so the Phase 2 styling applies (R4.7):

```html
<div class="toast quest-toast" role="group" aria-label="Quest notification" data-quest-id="find-diary" data-kind="quest">
  <button type="button" class="quest-toast__body">
    <span class="quest-toast__title">New Quest: Find Mira's diary</span>
    <span class="quest-toast__text">Open File Explorer and solve the Python problem.</span>
  </button>
  <button type="button" class="toast__close" aria-label="Close quest notification">Close</button>
</div>
```

- The toast has no `role="status"` or `aria-live`, so it is not a live region (R8.2). The announcement goes through the shared Live_Region once, as `"<title>. <text>"` (R8.1). Held or dropped ids never reach this code (R8.3).
- Both buttons are native, so they are in the Tab order. The body's accessible name is its text content, which is the title plus the text (R7.6). It uses only `textContent`, never `innerHTML` (R1.6, R8.5).
- Appearing does not move focus (R7.9).

**Interaction:**

| Input | Behavior |
|---|---|
| Body click, or Enter on the body (keydown calls `preventDefault` and runs the same handler) | Run the action if there is one, then close (R7.1, R7.2, R7.7) |
| Close button click | Close without the action (R7.3) |
| Escape with focus inside the toast | Close without the action (R7.8) |
| Unknown action type or target | Close, no throw (R7.5) |

Actions call `openApp(action.appId)` or `openFile(action.fileId)` inside `try`. The Desktop decides between the Unlock_Dialog, the Notes window and focusing an existing window (R7.4). An `openFile` action on a locked file opens the Puzzle_Dialog, which triggers `onDialogOpen`, and the engine closes the toast during the action. The close that follows the action is idempotent.

**Close and focus return** (R7.10). Before removing the element, the notifier checks whether `doc.activeElement` is inside the toast. If so, and the action did not move focus, it focuses the recorded outside element when that element still exists (`isConnected !== false`), and otherwise calls `focusFallback()`.

**Auto-dismiss** (R4.5, R4.6). On show, the notifier starts an 8 s timer. `focusin` or `pointerenter` on the toast sets `focusInside` or `pointerInside` and clears the timer. `focusout` (with `relatedTarget` outside) or `pointerleave` clears the matching flag. When both flags are false again, a full 8 s timer starts.

**Motion** (R8.6, R8.7, R8.8):

- `.calm-mode .quest-toast { animation: none; transition: none; }` covers Calm_Mode. The existing `@media (prefers-reduced-motion: reduce) { .toast { animation: none } }` covers Reduced_Motion.
- Removal is always instant (`element.remove()`).
- The notifier does not subscribe to Calm_Mode changes, so turning Calm_Mode on leaves a visible toast in place.

**destroy()** (R4.9): remove the toast, clear the wake and auto-dismiss timers, remove the listeners, drop the engine state, and set `destroyed`. After that, `notify` and saves do nothing.

### Desktop hooks (additive, os/desktop.js)

| Option / member | Called when |
|---|---|
| `onDesktopShown()` | Called by `desktop.markShown()`, once per Desktop. `main.js` calls `markShown` in `showDesktop`, and in `runSuccessTransition`'s `done.then(...)` once the fade has completed. It does nothing after destroy. |
| `onAppOpened(appId)` | In `openApp`, only when the window `cfg.id` was not already open before `wm.open`. This matches "the File_Explorer window is opened" (R3.3); the engine ignores `notes` and `recycle`. |
| `onDiaryOpenedAfterSolve()` | In `handleSolved`'s delayed callback, right after `openNotesWindow({ fileId: 'mira_diary.txt' })` and before `requestWallpaperScare()`. Later openings of the diary go through `openFile` and never call it (R3.4). |
| `onDialogOpen()` / `onDialogClose()` | After `activeDialog` is set in `openPuzzle` and `openUnavailableDialog`, and in `closeActiveDialog` after `current.close()`. Every Unlock_Dialog on the Desktop opens through these two functions. |
| `getProgress()` | Returns the session `progress` copy (used for relevance). |

Each callback is wrapped in `try`, so a failing listener cannot break the Desktop. Without these options the Desktop behaves as in Phase 2, apart from the merge fix (R10.2).

### Wallpaper_Scare hook (additive, os/atmosphere.js)

- `installAtmosphere({ ..., onToastChange = () => {} })` calls `onToastChange(true)` in `show()` right before `toastHost.append(toastEl)`. The notifier therefore removes its toast synchronously before the Wallpaper_Scare_Toast is attached, and the two are never in the DOM together (R4.8, R5.9).
- `clearEffect()` calls `onToastChange(false)` after it removes a Toast. That covers the timeout, the close button, `cancel()` on Calm_Mode, and `destroy()`.
- The returned object gains `isToastVisible()`. The notifier reads it at install time.
- `registerScare`, `fireScare`, the retry, the text, the sound and the dimming are unchanged (R5.11).

### main.js wiring

```js
function mountDesktop(parent) {
  let atmosphere = null;
  let quests = null;
  const notify = (e) => quests && quests.notify(e);
  const desktop = mountRealDesktop(parent, {
    announce, onReset: resetToBoot, noteKeystroke: () => gate.noteKeystroke(), runner,
    requestWallpaperScare: () => atmosphere && atmosphere.requestWallpaperScare(),
    onDesktopShown: () => notify({ type: 'desktopShown' }),
    onAppOpened: (appId) => notify({ type: 'appOpened', appId }),
    onDiaryOpenedAfterSolve: () => notify({ type: 'diaryOpenedAfterSolve' }),
    onDialogOpen: () => notify({ type: 'dialogOpened' }),
    onDialogClose: () => notify({ type: 'dialogClosed' }),
  });
  atmosphere = installAtmosphere({ dimEl: desktop.dimEl, toastHost: desktop.toastHost, announce, onCalmModeChange,
    onToastChange: (visible) => notify({ type: visible ? 'wallpaperShown' : 'wallpaperClosed' }) });
  quests = installQuestNotifier({
    toastHost: desktop.toastHost, announce,
    isTyping: () => gate.isTyping(),
    getProgress: () => desktop.getProgress(),
    openApp: desktop.openApp, openFile: desktop.openFile, focusFallback: desktop.focusIconGrid,
    isWallpaperToastVisible: () => atmosphere.isToastVisible(),
    doc: document,
  });
  const destroyDesktop = desktop.destroy;
  desktop.destroy = () => { quests.destroy(); atmosphere.destroy(); destroyDesktop(); };
  return desktop;
}
```

`showDesktop()` calls `desktop.markShown()` right after mounting. The tutorial success path calls it in `done.then(() => { lock.destroy(); desktop.markShown(); })`.

## Data Models

### Quest_Definition

```js
{
  id: string,                                   // Notification_Id, unique
  kind: 'quest' | 'learn' | 'complete' | 'reminder',
  title: string,                                // plain text
  text: string,                                 // plain text
  trigger: { type: 'desktopShown' }
         | { type: 'appOpened', appId: string }
         | { type: 'diaryOpenedAfterSolve' }
         | { type: 'afterNotification', afterId: string }
         | { type: 'idle' },
  action?: { type: 'openApp', appId: string } | { type: 'openFile', fileId: string },
  relevance?: 'chapter1Incomplete' | 'chapter1Complete',
  questId?: string,                             // reminders only
}
```

The Phase 3 catalog, in this order:

| id | kind | title | text | trigger | action | relevance |
|---|---|---|---|---|---|---|
| `find-diary` | quest | New Quest: Find Mira's diary | Open File Explorer and solve the Python problem. | desktopShown | openApp explorer | chapter1Incomplete |
| `learn-print` | learn | Learn: print() shows text | Fill in the blank to unlock the file. | appOpened explorer | openFile mira_diary.txt | chapter1Incomplete |
| `diary-unlocked` | complete | Quest complete: Mira's diary unlocked | Read what Mira wrote. | diaryOpenedAfterSolve | openFile mira_diary.txt | none |
| `messages-db` | quest | New Quest: messages.db | Coming soon... | afterNotification diary-unlocked | none | chapter1Complete |
| `find-diary-reminder` | reminder (questId `find-diary`) | Still looking for Mira's diary? | Open File Explorer, then open mira_diary.txt. | idle | openApp explorer | chapter1Incomplete |

### QuestState (engine, in memory only)

```js
{
  shownIds: string[],         // Shown_Ids, first-shown order
  queue: string[],            // Quest_Queue, FIFO
  visibleId: string | null,
  dialogOpen: boolean,
  wallpaperVisible: boolean,
  wallpaperClosedAt: number,  // -Infinity until the first close
  hidden: boolean,
  lastCloseAt: number,        // -Infinity until the first quest toast closes
  idleSince: number | null,   // null while paused
}
```

Only `shownIds` is persisted. The queue, timers and visible toast are never saved (R9.11).

### Progress version 3

```js
{
  version: 3,
  bootSeen: boolean, stickyDismissed: boolean, hintLevel: 0..3,
  tutorialComplete: boolean, chapter1Complete: boolean, chapter1HintLevel: 0..3,
  shownQuestIds: string[],    // catalog ids, unique, first-shown order; default []
  calmMode: boolean,
}
```

`tryMigrate` handles each save version like this:

| Input | Result |
|---|---|
| valid v1 | v3 with `chapter1Complete: false`, `chapter1HintLevel: 0`, `shownQuestIds: []` (R9.3) |
| valid v2 | v3 with every v2 value, `shownQuestIds: []` (R9.2) |
| v3 with valid Phase 2 fields and `shownQuestIds` an array of strings | v3 with `normalizeShownIds(shownQuestIds)` (R9.4) |
| v3 with `shownQuestIds` missing, not an array, or containing non-strings | invalid |
| anything else (null, wrong types, missing fields, unknown or newer version) | invalid |

`migrateProgress` and `deserializeProgress` return `defaultProgress()` for invalid input. `loadProgress` returns the reduced-motion Calm default (R9.5, R9.6). The output never has unknown keys.

`serializeProgress` writes the keys in `PROGRESS_KEYS` order and writes `normalizeShownIds(progress.shownQuestIds)`, so an object without the field still saves as a valid v3 object (R9.7). `defaultProgress()` and `resetProgressObject()` return `shownQuestIds: []` (R9.8). The `resetProgress()` flow is unchanged.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

The engine properties (1 to 9) run on a shared pure harness, `tests/questSim.js`. It is not a test file. It drives `step` and `nextWakeAt` with a fake clock exactly as the notifier loop does. It takes a timeline of events and returns the show and close log, with times.

### Property 1: Each notification shows at most once, across reloads

*For any* sequence of game events, toast closes, time advances and page reloads (a reload serializes then deserializes progress with the current `shownIds` and creates a fresh engine state from it), no Notification_Id appears more than once in the combined show log.

**Validates: Requirements 3.5, 4.4, 9.4, 12.2**

### Property 2: Shown order equals queue order minus drops

*For any* sequence of enqueuing events, relevance changes and closes, the sequence of shown ids equals the sequence of enqueued ids in insertion order, with the ids dropped at show time removed. A dropped id never appears in `shownIds`.

**Validates: Requirements 3.1, 3.2, 4.2, 12.2**

### Property 3: No toast starts inside the Typing_Window

*For any* timeline of keystrokes (fed to a real `createScareGate` on the fake clock) and show attempts, no Quest_Toast starts showing at a time `t` with `t - lastKeystroke < TYPING_WINDOW_MS`.

**Validates: Requirements 5.1, 12.2**

### Property 4: Dialog, Wallpaper_Scare and hidden-page holds

*For any* timeline of dialog open and close, Wallpaper_Scare_Toast show and close, page hidden and visible, and enqueuing events:

- (a) no Quest_Toast starts while a dialog is open, the Wallpaper_Scare_Toast is visible, or the page is hidden;
- (b) no Quest_Toast is visible at the same time as the Wallpaper_Scare_Toast;
- (c) every show after a Wallpaper_Scare_Toast close at `c` starts at or after `c + 900`;
- (d) when the queue is non-empty and no other hold applies, the next show starts no later than `c + 1500`.

**Validates: Requirements 4.8, 5.2, 5.3, 5.4, 5.6, 5.7, 5.9, 12.2**

### Property 5: At most one Quest_Toast is visible

*For any* timeline, the number of shown-but-not-closed toasts is 0 or 1 at every point of the log.

**Validates: Requirements 4.1, 12.2**

### Property 6: Irrelevant queued notifications are never shown

*For any* timeline in which `chapter1Complete` may flip between enqueue and show, every shown id's Relevance_Condition holds against the progress at its show time.

**Validates: Requirements 3.6, 12.2**

### Property 7: Idle reminder timing and uniqueness

*For any* timeline of Player_Activity, dialog, toast and time events, the Idle_Reminder is queued only when an Active_Quest with that reminder exists. It is queued only at a time `t` where the window `[t - 60000, t]` contains no Player_Activity and no pause state. It is queued at most once per Active_Quest over the whole run.

**Validates: Requirements 6.1, 6.2, 6.3, 6.6, 6.7, 12.2**

### Property 8: Hidden time never counts toward the Idle_Period

*For any* timeline with page hidden and visible changes and Player_Activity, an Idle_Reminder is never queued before `max(lastVisibleAt, lastActivityAt) + 60000`.

**Validates: Requirements 6.4, 6.5, 12.2**

### Property 9: Calm_Mode does not change quest behavior, and the engine is deterministic

*For any* event timeline, running the full notifier loop twice, once with a gate whose `isCalmMode()` is `true` and once with `false`, produces identical show logs. Running the same timeline twice with the same settings also produces identical logs.

**Validates: Requirements 3.8, 5.10, 12.2**

### Property 10: validateQuestDefinition is total

*For any* value (`fc.anything()`, plus valid definitions with one field removed, retyped or given HTML or a link), `validateQuestDefinition` returns an array without throwing. The array is empty for every generated valid definition and non-empty for every mutated one.

**Validates: Requirements 1.2, 1.3, 1.6, 12.2**

### Property 11: Migration is total and always yields valid v3

*For any* JSON value or string, `migrateProgress` and `deserializeProgress` return valid version 3 progress with keys in `PROGRESS_KEYS` order.

**Validates: Requirements 9.5, 9.6, 9.7, 12.2**

### Property 12: v2 to v3 migration keeps every field

*For any* valid version 2 object, `migrateProgress` returns the same field values with `version: 3` and `shownQuestIds: []`.

**Validates: Requirements 9.2, 12.2**

### Property 13: v1 to v3 migration keeps every field

*For any* valid version 1 object, `migrateProgress` returns its values with `version: 3`, `chapter1Complete: false`, `chapter1HintLevel: 0` and `shownQuestIds: []`.

**Validates: Requirements 9.3, 12.2**

### Property 14: Reset keeps only Calm_Mode

*For any* valid version 3 progress, `resetProgressObject` returns default progress with the same `calmMode` and `shownQuestIds: []`.

**Validates: Requirements 9.8, 12.2**

### Property 15: Progress round trip is stable

*For any* valid version 3 progress (with `shownQuestIds` a shuffled subarray of `QUEST_IDS`), `deserializeProgress(serializeProgress(p))` deep-equals `p`, and saving twice stores the same string as saving once.

**Validates: Requirements 9.7, 9.11, 12.2**

### Property 16: Loaded shownQuestIds are normalized

*For any* valid version 3 object whose `shownQuestIds` is an array of strings mixing catalog ids, unknown strings and duplicates, the loaded `shownQuestIds` equals the first occurrences of the catalog ids in their original order.

**Validates: Requirements 9.4**

### Property 17: Merged saves never revert another module's fields

*For any* interleaving of writers on a fake store, where each writer saves its owned fields through `updateProgress` from a possibly stale snapshot, some saves fail, and Resets (`resetProgress`) are mixed in, the stored progress after every step equals a reference model:

- each monotonic flag is the OR of all its writes since the last Reset;
- each hint level is the max of its writes since the last Reset;
- `shownQuestIds` is the ordered union of its writes since the last Reset;
- `calmMode` is its last write.

In particular, a save from one module never changes a field owned by another, and `shownQuestIds` never loses an entry except through Reset.

**Validates: Requirements 9.8, 9.9, 9.10**

### Mapping to R12.2 items

| R12.2 item | a | b | c | d | e | f | g | h | i | j | k | l | m | n |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Property | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 9 | 11 | 12, 13 | 14 | 15 | 10 | 8 |

### Mapping to the existing test files

Properties 11, 13, 14 and 15 are implemented by the existing files `progress.migrate.property.test.js`, `progress.v1.property.test.js`, `progress.reset.property.test.js` and `progress.roundtrip.property.test.js`, with only the edits that R11.4 to R11.8 allow. Their existing `Feature:` tags stay, as R11.2 allows no other edits. Properties 1 to 10, 12, 16 and 17 get new files with Phase 3 tags.

## Error Handling

| Situation | Behavior |
|---|---|
| Unknown event type, unknown Notification_Id, malformed event | `reduce` returns the state unchanged (R3.7). |
| `validateQuestDefinition` receives any value, including throwing getters | Returns problems, never throws (R1.3). |
| Corrupt, invalid or newer-version save | `migrateProgress` and `deserializeProgress` return `defaultProgress()`. `loadProgress` returns the reduced-motion Calm default (R9.5, R9.6). |
| v3 save with unknown or duplicate ids | Unknown ids are removed and duplicates collapse to the first occurrence. The rest of the save loads (R9.4). |
| `saveProgress` throws or storage is blocked | Caught in `updateProgress` and `persist`. The engine keeps `shownIds` in memory, and the Desktop keeps `chapter1Complete` in memory (R9.10). |
| `openApp` or `openFile` action throws, or has an unknown type or target | Caught. The toast closes (R7.5). |
| A Desktop or atmosphere callback throws | Caught at the call site. The Desktop and the Wallpaper_Scare continue unchanged. |
| `announce` throws, or the live region is missing | Caught. The toast still shows. |
| `isTyping` throws | Treated as `true` (hold), and re-checked after `TYPING_RECHECK_MS`. Holding is the safe side. |
| Calls after `destroy()` | `notify`, the wake timer and saves are no-ops. The Desktop's `persist`, `markShown` and `handleSolved` return early. |
| Desktop destroyed while the lock screen fade runs | `markShown()` in `done.then` returns early because the Desktop is destroyed. |

## Testing Strategy

All tests run with `npm test` (`node --test`) and use the existing `fast-check` dev dependency. No new dependencies are added. DOM tests use `tests/fakeDom.js` (extended additively only if a helper is missing, for example `isConnected`), and timers use `node:test` `mock.timers` or injected `setTimer`/`now`, as `atmosphere.test.js` already does.

### Property-based tests

- Each correctness property has a single property test, in its own file under `tests/`, with `{ numRuns: 100 }` or more (R12.4).
- Each new file is tagged with a comment in this form: `// Feature: hallowin-phase3-quest-notifications, Property N: <property text>` followed by `// **Validates: Requirements X.Y**`.
- Generators: event timelines are arrays of `{ dt, event }`, where `dt` is between 0 and 70000 ms and the event is one of the engine events. Progress snapshots come from `fc.record` with booleans and levels from 0 to 3. Writers for Property 17 are `fc.constantFrom` the owner table rows. Unknown events and ids are mixed in at a low weight.

| File | Property |
|---|---|
| `questEngine.once.property.test.js` | 1 |
| `questEngine.order.property.test.js` | 2 |
| `questEngine.typing.property.test.js` | 3 |
| `questEngine.holds.property.test.js` | 4 |
| `questEngine.single.property.test.js` | 5 |
| `questEngine.relevance.property.test.js` | 6 |
| `questEngine.idle.property.test.js` | 7 |
| `questEngine.hidden.property.test.js` | 8 |
| `questEngine.calm.property.test.js` | 9 |
| `quests.validate.property.test.js` | 10 |
| `progress.migrate.property.test.js` (existing, R11.6) | 11 |
| `progress.v2tov3.property.test.js` | 12 |
| `progress.v1.property.test.js` (existing, R11.5) | 13 |
| `progress.reset.property.test.js` (existing, R11.7) | 14 |
| `progress.roundtrip.property.test.js` (existing, R11.8) | 15 |
| `progress.shownIds.property.test.js` | 16 |
| `progress.merge.property.test.js` | 17 |

### Example-based unit tests

- **`quests.test.js`:**
  - each catalog entry's exact title, text, kind, trigger, action and relevance (R2.1 to R2.5);
  - unique ids, every entry valid, deep-frozen (R1.4, R1.5);
  - no `<`, `>` or links in titles and texts (R1.6);
  - visible strings contain no Microsoft product names (R8.10).
- **`questEngine.test.js`:**
  - the `messages-db` catch-up on `desktopShown` with `chapter1Complete: true` (R2.6);
  - `diary-unlocked` followed directly by `messages-db` (R3.2);
  - `appOpened` with `notes` or `recycle` enqueues nothing (R3.3);
  - a 300 ms gap after a close (R4.3);
  - an unknown event leaves the state unchanged (R3.7).
- **`questNotifier.test.js`** (fake DOM and fake timers):
  - rendering in the Toast_Host with the `toast quest-toast` classes, with no `role="status"` or `aria-live` (R4.7, R8.2);
  - a body click runs the action and closes; a click on a toast without an action closes (R7.1, R7.2);
  - the close button and Escape close without the action (R7.3, R7.8);
  - Enter on the body (R7.7);
  - an unknown action closes without throwing (R7.5);
  - auto-dismiss at 8 s, the pause on `focusin` and `pointerenter`, and the full restart (R4.5, R4.6);
  - focus left where it was on show (R7.9);
  - focus returned to the previous element, or to `focusFallback` when that element is gone (R7.10);
  - exactly one announcement per show and none for dropped ids (R8.1, R8.3);
  - `dialogOpened` and `wallpaperShown` close a visible toast and keep its id in `shownIds` (R5.8, R5.9);
  - Calm_Mode on keeps a visible toast (R8.8);
  - `destroy` removes the toast, cancels timers and listeners, and allows no later saves (R4.9);
  - a throwing `saveProgress` still shows each id once (R9.10);
  - accessible names include "quest" or "notification" (R7.6, R8.10).
- **`desktop.quests.test.js`:**
  - `onAppOpened('explorer')` fires only on a new window;
  - `onDialogOpen` and `onDialogClose` fire for the puzzle and "Not available yet" dialogs;
  - `onDiaryOpenedAfterSolve` fires once after the solve and not on later `openFile('mira_diary.txt')` calls;
  - `markShown` calls `onDesktopShown` once;
  - with no callbacks, the save count is unchanged (R10.1, R10.2, R11.11);
  - `persist` merges onto the stored progress, so a stored `tutorialComplete: true` and a changed `calmMode` survive a Chapter 1 save (R9.9);
  - no save happens after `destroy()`.
- **`atmosphere.quests.test.js`:**
  - `onToastChange(true)` is called before the Toast is attached;
  - `onToastChange(false)` is called on timeout, close, Calm_Mode cancel and destroy;
  - `isToastVisible()` reflects the Toast's state;
  - the existing behavior is unchanged when the option is absent (R5.11).
- **`progress.v3.test.js`:**
  - `PROGRESS_VERSION === 3` and the default `shownQuestIds: []` (R9.1);
  - a v3 save with `shownQuestIds` that is not an array, or contains non-strings, gives defaults (R9.5);
  - `{ version: 4 }` gives defaults (R9.6).
- **`imports.test.js`** reads the source files and checks the import graph rules from the dependency section: `quests.js` has no imports, the engine imports only `./quests.js`, `progress.js` imports only `./quests.js`, and only `main.js` imports `questNotifier.js` (R12.1, R12.5).

### Existing tests

- Only the five progress files named in R11.4 to R11.8 change, and only in the ways R11.2 lists. The round-trip generator imports `QUEST_IDS` and uses `fc.shuffledSubarray(QUEST_IDS)` for `shownQuestIds`.
- `progress.corrupt.property.test.js` stays unchanged. Its v2 objects with dropped fields are still invalid, and it compares against `defaultProgress()`, which now includes `shownQuestIds: []`.
- `progress.reset.v2.property.test.js` stays unchanged, because it compares against `defaultProgress(p.calmMode)`.
- The `chapter1.flow`, `desktop`, `atmosphere`, `scares` and `screens` tests stay unchanged and must pass (R11.1, R11.9, R11.10, R11.11).

### Manual QA and docs (R13)

- `README.md` gets the following:
  - a "Quest Notifications" section;
  - the new files in the file map;
  - the note that progress moved to version 3, with automatic migration of v1 and v2 saves;
  - a line in the credits section that Quest Notifications add no sound or image files.
- `docs/manual-qa.md` gets a new "Quest Notifications" section with every check listed in R13.3:
  - each toast at its trigger, and the queue order;
  - the 8 s auto-dismiss and its pause on focus or hover;
  - the click and Enter actions, the close button, and Escape;
  - holding while typing, and while an Access Denied dialog is open;
  - a queued toast waiting for the Wallpaper_Scare_Toast and showing about 1 s after it closes;
  - a visible toast closing when the Wallpaper_Scare_Toast appears;
  - the 60 s Idle_Reminder, and its full restart after a hidden tab becomes visible again;
  - show-once across reload, v2 migration, and Reset clearing Shown_Ids;
  - Calm_Mode and Reduced_Motion with no motion;
  - screen reader announcements and keyboard-only use;
  - viewport sizes 1280x720 and 1920x1080.
- In the existing "Saved progress" section of `docs/manual-qa.md`:
  - `"version":2` becomes `"version":3`;
  - the key list gets `shownQuestIds` before `calmMode`;
  - the "Newer version" example `{"version":3}` becomes `{"version":4}` (R13.4).
