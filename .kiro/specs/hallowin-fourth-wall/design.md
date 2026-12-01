# Design Document

## Overview

The Fourth_Wall adds four scares that reach a little past the fake laptop (the
browser tab title, the local hour, the player's absence, and a cursor that is
not theirs) plus two new inner Thoughts. It is built from two new modules and a
new CSS partial, and extends six existing modules only by adding to them.

- `src/game/fourthWallRules.js` (new, pure): the constants and the decision
  functions. No DOM, no storage, no timers, never throws.
- `src/os/fourthWall.js` (new, shell): `installFourthWall(...)` runs the scares
  and the Came_Back check for one Desktop. Imported only by `src/os/desktop.js`.
- `styles/fourthWall.css` (new): the Ghost_Cursor shape and the glitch flicker,
  imported once by `styles/main.css` after `pythonNotes.css`.

The feature is **off by default**. `mountDesktop` installs a Fourth_Wall only
when it receives the opt-in option `fourthWall: true`, which only `src/main.js`
and the new tests pass. Without the option, the Desktop behaves exactly as
before: no new listener, timer, title change, save, hook, request, or element.

The design honors the hard constraints recorded in the requirements:

- `src/main.js` gains **no import**. The Fourth_Wall is imported and installed
  by `src/os/desktop.js`. `src/main.js` only passes new options and forwards new
  hooks, which the wiring tests allow.
- `src/game/progress.js` keeps importing only `./quests.js` and `./thoughts.js`.
  The Scare_Id list is a frozen export of `progress.js` itself (`SCARE_IDS`), and
  the pure rules module reads it from there.
- `canFire()` in `src/game/scares.js` is unchanged. The extra Fourth_Wall_Block
  (Desktop_Dialog open or Ending_Sequence active) is checked by the Fourth_Wall,
  not the gate, so the existing scares are untouched.
- `PROGRESS_VERSION` goes 7 to 8 with safe migration. Reset keeps only Calm Mode.
- `t-cameback` and `t-ghostcursor` never catch up: `catchUpHolds` returns `false`
  for them, so `catchUpIds` and the Desktop_Shown_Event catch-up walk skip them.

### Notes on requirements wording

These design choices read some criteria of `requirements.md` in a specific way.
`requirements.md` is not edited; the notes record the reading.

- **R10.2 ("below the `#dialog-layer`").** The Ghost_Cursor_Element uses
  `z-index: 9500`, which is numerically above `#dialog-layer` (2000). The cursor
  exists only while the Fourth_Wall_Block is false, so `#dialog-layer` is empty
  (it has `pointer-events: none` and no children) whenever the cursor exists, and
  the cursor never covers a Desktop_Dialog. The design meets the intent of R10.2
  (no cursor over a dialog) through R6.9 and the immediate removal described in
  "Stacking", rather than through paint order.
- **R1.1 and R4.3.** R1.1 says the Fourth_Wall starts each Fourth_Wall_Scare from
  its Scare_Registry effect, while R4.3 says the Atmosphere registers `lateNight`.
  The design follows R4.3: the Atmosphere owns the `lateNight` effect, and the
  Fourth_Wall owns only its recording (R4.8) through `onLateNightShown`.
- **R4.7 drop check.** R4.7 needs the Atmosphere to know Page_Hidden and the
  Fourth_Wall_Block. The design passes this as one optional Atmosphere option,
  `isLateNightBlocked`, wired by `src/main.js` to `desktop.isLateNightBlocked()`.

### Research notes that shape the design

- **Scare_Registry gating (`src/game/scares.js`).** `fireScare(name)` runs a
  registered effect only when `activeGate.canFire()` is `true`, and returns
  whether it ran. `canFire()` checks only Calm_Mode and the typing window. The
  Fourth_Wall registers its own effects under `tabTitle`, `fileGlitch`, and
  `ghostCursor`, and calls `fireScare(...)` to reach them. The Atmosphere
  registers the fourth effect, `lateNight` (R4.3). Every Fourth_Wall_Scare
  therefore passes the shared gate, which enforces Calm_Mode and the typing window.
- **Atmosphere retry (`src/os/atmosphere.js`).** `requestScare(name)` fires now,
  and on a gate block schedules exactly one retry after `RETRY_DELAY_MS`
  (`TYPING_WINDOW_MS + 100` = 3100). `mountToast(el, kind, announcement, withSound)`
  fills the single slot, announces once, plays the sound, reports `onToastChange(true)`,
  and starts the `TOAST_TIMEOUT_MS` (8000) close. `cancel()` clears timers and the
  toast. `visibleToastKind()` returns the kind. The Late_Night_Message is added
  here as a new registered scare `lateNight` and a new method `requestLateNightMessage()`.
  The Atmosphere does not own `shownScareIds`. It reports a mounted
  Late_Night_Message through a new optional callback `onLateNightShown`, and the
  Fourth_Wall does the recording (see "Late_Night_Message data flow").
- **Construction order (`src/main.js`).** `mountDesktop` in `src/main.js` calls
  `mountRealDesktop(...)` first and `installAtmosphere(...)` second, and
  `showDesktop` calls `desktop.markShown()` only after both exist. The Atmosphere
  options can therefore close over `desktop`, and the Desktop_Shown_Event request
  always reaches an installed Atmosphere.
- **Desktop hooks (`src/os/desktop.js`).** `fireHook(name, ...args)` calls an
  optional `opts[name]` and swallows listener errors. `markShown()` fires
  `onDesktopShown` once per Desktop. `desktopDialogOpen()` is `true` while
  `activeDialog`, `endingB`, or `titleCard` exists. `clock()` returns the injected
  `opts.now` as a Date, or `new Date()`. The visibility sources `opts.isHidden`
  and `opts.onVisibilityChange` already exist for the Countdown. The Desktop owns
  `openFile`, which routes `note.txt` through the existing window and focus rules.
- **Explorer rows (`src/apps/explorer.js`).** Each row has `data-file-id`, an
  `aria-label` of the form `"<name>, <status>"`, and an `aria-hidden` name span
  with class `explorer__name`. The status class is `explorer__item--<status>`,
  so an unlocked row is `explorer__item--unlocked`.
- **Window state (`src/os/windowModel.js`).** `wm.getState().windows[id]` carries
  `minimized`. Explorer_Visible needs the window `app:explorer` present, not
  minimized, and the page not hidden.
- **Progress merge (`src/game/progress.js`).** `mergeProgress` already merges id
  lists by ordered union and takes OR/max/rank for other fields. The two new
  fields reuse this style: `shownScareIds` by ordered union over `SCARE_IDS`, and
  `lastSeenAt` by maximum. `updateProgress(patch)` loads, merges, saves, and never
  throws.
- **Stacking (read from `styles/*.css` and `src/os/desktop.js`).** `.desktop-root`
  is `position: fixed`, so it forms the stacking context for everything the
  Desktop draws. `.desktop` (the inert subtree) is `position: absolute` with no
  `z-index`, so its children stack directly in the `.desktop-root` context. The
  values in that context are:

  | Layer | Rule | `z-index` |
  | --- | --- | --- |
  | Windows | inline from `windowManager.js` | 1 to the window count |
  | Thought_Bubble | `styles/thoughts.css` | 800 |
  | Start_Menu | `styles/startMenu.css` | 900 |
  | Toast host `.desktop__toasts` | `styles/desktop.css` | 950 |
  | `#dialog-layer` | `styles/desktop.css` | 2000 |
  | Taskbar `.taskbar` (appended to `.desktop`) | `styles/taskbar.css` | 9000 |
  | Title_Card `.title-card` (appended to `.desktop-root`) | `styles/endings.css` | 10000 |
  | Ending_B_Screen `.ending-b`, and `#dialog-layer:has(> .ending-b)` | `styles/endings.css` | 10000 |

  The Ghost_Cursor_Element is appended to `.desktop-root` with `z-index: 9500`.
  9500 is above the Taskbar (9000) and every lower layer, and below the
  Title_Card and the Ending_B_Screen (10000), with 500 of room on each side.
  The cursor does not need to sit under `#dialog-layer`. It exists only while
  the Fourth_Wall_Block is false, which means no Desktop_Dialog is open and no
  Ending_Sequence is active, so `#dialog-layer` is empty whenever the cursor
  exists. The Fourth_Wall removes the cursor at once if the Fourth_Wall_Block
  becomes true while it exists (see `notifyBlockChange` below).

## Architecture

```mermaid
flowchart TD
  main[src/main.js] -->|fourthWall: true,<br/>requestLateNightMessage,<br/>onCameBack, onGhostCursorOpened| desktop[src/os/desktop.js<br/>mountDesktop]
  main -->|onLateNightShown,<br/>isLateNightBlocked| atmosphere[src/os/atmosphere.js]
  desktop -->|requestLateNightMessage via main.js| atmosphere
  atmosphere -->|onLateNightShown via main.js<br/>desktop.recordLateNightShown| desktop
  desktop -->|installFourthWall,<br/>hasShown, recordLateNightShown,<br/>notifyBlockChange| fw[src/os/fourthWall.js]
  fw -->|pure decisions, constants, SCARE_IDS| rules[src/game/fourthWallRules.js]
  fw -->|fireScare/registerScare| scares[src/game/scares.js]
  fw -->|updateProgress| progress[src/game/progress.js]
  rules -->|SCARE_IDS re-read| progress
  atmosphere -->|requestScare lateNight| scares
  desktop -->|onCameBack -> think cameBack| mainthink[main.js think]
  desktop -->|onGhostCursorOpened -> think ghostCursorOpened| mainthink
  mainthink --> bubble[src/os/thoughtBubble.js]
  bubble --> engine[src/game/thoughtEngine.js]
  engine --> thoughts[src/game/thoughts.js]
```

### Late_Night_Message data flow

This is the only path that records `lateNight`. No other module writes
`lateNight` to the Session_Scare_Ids or to `shownScareIds`.

```mermaid
sequenceDiagram
  participant D as Desktop (desktop.js)
  participant FW as Fourth_Wall (fourthWall.js)
  participant M as main.js options
  participant A as Atmosphere (atmosphere.js)
  participant P as Progress_Store
  D->>D: Desktop_Shown_Event (markShown, onDesktopShown)
  D->>FW: hasShown('lateNight')?
  FW-->>D: false
  D->>D: isLateNightHour(clock().getHours())
  D->>M: opts.requestLateNightMessage()
  M->>A: atmosphere.requestLateNightMessage()
  A->>A: requestScare('lateNight') (fire now, one retry on gate block)
  A->>A: effect: drop if isLateNightBlocked() or a toast is visible
  A->>A: mountToast(...)
  A->>M: onLateNightShown() (once, right after mountToast)
  M->>D: desktop.recordLateNightShown()
  D->>FW: fourthWall.recordLateNightShown()
  FW->>FW: add 'lateNight' to Session_Scare_Ids
  FW->>P: updateProgress({ shownScareIds: ['lateNight'] })
```

1. At the Desktop_Shown_Event, the Desktop asks its Fourth_Wall
   `hasShown('lateNight')`. If it is `true`, or the Local_Hour is outside the
   Late_Night_Window, or no Fourth_Wall is installed, the Desktop makes no request.
2. Otherwise the Desktop calls `opts.requestLateNightMessage()`. `src/main.js`
   forwards it to `atmosphere.requestLateNightMessage()`, which uses the existing
   `requestScare` rule.
3. A gate-blocked fire with no successful retry, and an effect run that drops
   (R4.7), mount no toast and call no callback. Nothing is recorded.
4. When the effect mounts the toast, the Atmosphere calls its `onLateNightShown`
   option exactly once, synchronously, right after `mountToast` returns.
   `src/main.js` wires that option to `desktop.recordLateNightShown()`.
5. The Desktop forwards the call to `fourthWall.recordLateNightShown()`, which
   adds `lateNight` to the Session_Scare_Ids and saves
   `{ shownScareIds: ['lateNight'] }` through `updateProgress` (R1.10, R4.8). All
   of this runs before the effect returns.
6. After a reload, the new Fourth_Wall reads `lateNight` from the stored
   `shownScareIds`, so step 1 makes no second request.

### Module responsibilities

- **`src/game/fourthWallRules.js`** holds every constant and every pure decision:
  the timing constants, the thresholds, `SCARE_IDS` re-exported from `progress.js`,
  and functions such as "is this hour in the Late_Night_Window", "is this absence
  at least the threshold", "which unlocked row index to glitch given a random
  number", and "may this once-only scare start given the Session_Scare_Ids". It
  reads only its arguments.
- **`src/os/fourthWall.js`** owns all the side effects: the Player_Input and
  visibility listeners, the idle timers, the document title swap, the Explorer row
  name swap, the Ghost_Cursor element and its drift timers, the install-time and
  hidden-transition saves, and the Session_Scare_Ids. It registers the
  `tabTitle`, `fileGlitch`, and `ghostCursor` effects in the Scare_Registry and
  calls `fireScare(...)` to reach them, so the shared gate enforces Calm_Mode and
  typing. Before each start it also checks the Fourth_Wall_Block (dialog open or
  ending active). It owns the only write of every Scare_Id, including `lateNight`,
  which it records when the Desktop forwards `recordLateNightShown()`. It is
  created and destroyed by the Desktop.
- **`src/os/desktop.js`** installs one Fourth_Wall when `opts.fourthWall === true`,
  gives it the clock, visibility sources, dialog/ending predicates, Explorer and
  cursor hosts, `openFile`, `getProgress`, and the new hooks, and destroys it with
  the Desktop and on Reset. It asks the Fourth_Wall `hasShown('lateNight')` before
  requesting the Late_Night_Message, forwards `recordLateNightShown()` to it, and
  calls `notifyBlockChange()` whenever the Fourth_Wall_Block may have changed.
- **`src/os/atmosphere.js`** registers the `lateNight` scare, exposes
  `requestLateNightMessage()`, which uses the existing `requestScare` retry path,
  and calls the optional `onLateNightShown` once when the toast mounts. It
  records nothing itself.
- **`src/main.js`** passes `fourthWall: true` and `requestLateNightMessage` to the
  Desktop, passes `onLateNightShown` and `isLateNightBlocked` to the Atmosphere,
  and forwards `onCameBack` and `onGhostCursorOpened` to `think(...)`. It adds
  only options and callbacks, never an import.

### Import rules preserved

- `fourthWallRules.js` imports only `../game/progress.js` (for `SCARE_IDS`). It is
  pure and never touches DOM, storage, or timers.
- `fourthWall.js` imports `../game/scares.js`, `../game/fourthWallRules.js`, and
  `../game/progress.js` (for `updateProgress`). It imports neither
  `src/os/thoughtBubble.js` nor `src/os/questNotifier.js`.
- `progress.js` keeps importing only `./quests.js` and `./thoughts.js`. Adding
  `SCARE_IDS` and `normalizeShownScareIds` adds no import.
- `thoughts.js` still imports nothing; `thoughtEngine.js` still imports only
  `./thoughts.js`; `thoughtBubble.js` keeps its four imports.
- `desktop.js` gains one import of `./fourthWall.js`.
- `main.js` gains no import.

## Components and Interfaces

### `src/game/fourthWallRules.js` (new, pure)

```js
// Re-exported from progress.js so progress.js stays the single source of the id list.
export { SCARE_IDS } from './progress.js';

// Timing and thresholds (exact constants; tests use fake timers).
export const GLITCH_IDLE_MS = 3000;
export const GLITCH_DURATION_MS = 400;
export const GHOST_IDLE_MS = 20000;
export const DRIFT_TIME_MS = 2000;
export const GHOST_PAUSE_MS = 500;
export const REDUCED_WAIT_MS = 1000;
export const ABSENCE_THRESHOLD_MS = 43200000; // 12 hours

// User-facing exact text.
export const COME_BACK_TITLE = 'come back...';
export const GLITCH_NAME = 'n_corvin';
export const LATE_NIGHT_MESSAGE = 'Up late again? So was she.';

// Chapter gates.
export const TAB_TITLE_MIN_LEVEL = 2;
export const FILE_GLITCH_MIN_LEVEL = 2;
export const GHOST_MIN_LEVEL = 4;

// Max cancelled Ghost_Attempts before no more start for this Desktop.
export const GHOST_MAX_CANCELLED = 2;

// Local_Hour (0..23) is inside the Late_Night_Window 00:00-03:59.
export function isLateNightHour(hour) { /* hour === 0,1,2,3 */ }

// prev is Previous_Seen_At, now the clock time in ms. True when prev is finite
// and now - prev >= ABSENCE_THRESHOLD_MS.
export function isLongAbsence(prev, now) { /* ... */ }

// Previous_Seen_At from stored progress: a finite number, else null.
export function readPreviousSeenAt(progress) { /* ... */ }

// Index of the unlocked row to glitch, given the count of unlocked rows and a
// Random_Source value in [0, 1). Returns -1 when there are no unlocked rows.
export function pickGlitchIndex(unlockedCount, random) { /* Math.floor(random * n) clamped */ }

// A point on the edge of the Work_Area for the Ghost_Cursor start, from a
// Random_Source value and the area size. Returns { x, y }.
export function ghostStartPoint(random, area) { /* ... */ }

// True when scareId (a Scare_Id) is not already in sessionScareIds.
export function mayStartOnceOnly(scareId, sessionScareIds) { /* ... */ }
```

### `src/os/fourthWall.js` (new, shell)

`installFourthWall(options)` returns
`{ destroy, hasShown, recordLateNightShown, notifyBlockChange }`. Every
dependency is injectable with a browser default so tests run on the fake DOM
with fake timers.

```js
// hasShown(scareId) -> boolean: true when scareId is in the Session_Scare_Ids.
//   Returns false for a non-Scare_Id. After destroy, returns true so that no
//   late request starts from a dead Desktop.
// recordLateNightShown() -> void: the only writer of 'lateNight'. When 'lateNight'
//   is not yet in the Session_Scare_Ids, adds it and saves
//   { shownScareIds: ['lateNight'] } through updateProgress. A second call, or a
//   call after destroy, does nothing.
// notifyBlockChange() -> void: re-reads isBlocked(). On false -> true it ends a
//   File_Name_Glitch (R3.9) and a Ghost_Attempt (R6.9) in the same call. On
//   true -> false it performs an Idle_Reset.
```

```js
export function installFourthWall({
  doc,                 // document for listeners, title, elements
  root,                // the Desktop root element: Ghost_Cursor host
  getExplorer,         // () => ({ rows, listEl }) | null, the live Explorer rows
  openFile,            // (fileId) => void, the Desktop's openFile
  getProgress,         // () => Session_Progress
  clock,               // () => number ms (Desktop clock time)
  isHidden,            // () => boolean (Page_Hidden)
  onVisibilityChange,  // (fn) => unsubscribe; fn(hidden)
  isCalmMode,          // () => boolean
  onCalmModeChange,    // (fn) => unsubscribe; fn(on)
  isTyping,            // () => boolean (Scare_Gate.isTyping)
  isBlocked,           // () => boolean: Fourth_Wall_Block (dialog open or ending active)
  prefersReducedMotion,// () => boolean
  random = Math.random,
  setTimer, clearTimer,// injectable timers (default setTimeout/clearTimeout)
  updateProgress,      // patch => void, defaults to the real store call
  onCameBack,          // () => void, fired once per Desktop after onDesktopShown
  onGhostCursorOpened, // () => void, fired once per completed Ghost_Attempt
} = {}) { /* ... */ }
```

Responsibilities and internal pieces:

- **Session_Scare_Ids**: read `shownScareIds` from stored progress at install
  (cleaned through `normalizeShownScareIds`). A `fileGlitch` or `ghostCursor`
  start appends its id inside the Fourth_Wall's own effect. `lateNight` is
  appended only by `recordLateNightShown()`, which the Atmosphere reaches through
  `onLateNightShown` and the Desktop. Each append saves `{ shownScareIds: [id] }`
  through `updateProgress`, once per id.
- **Previous_Seen_At**: read once at install via `readPreviousSeenAt(getProgress())`,
  then save `{ lastSeenAt: clock() }`. Kept for the Desktop's whole life (R5.9).
- **Idle tracking**: passive listeners for `keydown`, `pointerdown`, `pointermove`,
  `mousedown`, `mousemove`, `wheel`, `touchstart`. Each resets the idle timers.
  Idle also resets at install, on becoming visible (through the visibility
  callback), and when the Fourth_Wall_Block turns false (a dialog closes or an
  ending ends, reported by `notifyBlockChange()`). Two idle timers run: one at
  `GLITCH_IDLE_MS`, one at `GHOST_IDLE_MS`, each re-armed on every Idle_Reset.
- **Ghost_Cursor_Element**: an inline SVG of an original shape, appended to
  `root` (the `.desktop-root` element) with the class `fourth-wall__ghost`, which
  sets `position: fixed`, `z-index: 9500`, `pointer-events: none`, and an opacity
  from 0.3 to 0.6 (see "Stacking" in the research notes and `styles/fourthWall.css`
  below). It exists only while the Fourth_Wall_Block is false. When
  `notifyBlockChange()` sees the block turn true, the Fourth_Wall removes the
  element and clears every timer of the attempt in that same call, and counts a
  cancelled attempt (R6.9, R6.10). Each drift and pause timer callback also
  re-reads `isBlocked()` first and ends the attempt the same way if it holds, so a
  missed notification cannot leave the cursor on screen.
- **Scare starts** go through `fireScare(name)`. Each registered effect first
  re-checks the Fourth_Wall_Block and (for once-only scares) the Session_Scare_Ids;
  if blocked, it does nothing and records nothing (R1.6).
- **destroy()**: restore the title, end any glitch, end any Ghost_Attempt, clear
  timers, remove listeners and elements, save nothing, fire no hook, and ignore
  every later event.

### `src/os/atmosphere.js` additions

Two new optional options of `installAtmosphere`, both defaulting to no-ops:

- `onLateNightShown: () => void`, called exactly once each time the
  Late_Night_Message toast actually mounts, synchronously, right after
  `mountToast` returns. It is never called for a gate-blocked request or a
  dropped effect run. A throwing callback is caught, so the toast stays.
- `isLateNightBlocked: () => boolean`, read when the effect runs. `true` means
  Page_Hidden or the Fourth_Wall_Block holds (R4.7). Missing means `false`.

```js
export const LATE_NIGHT_SCARE_NAME = 'lateNight';
// New registered scare and request method, inside installAtmosphere:
//   registerScare(LATE_NIGHT_SCARE_NAME, () => showLateNight());
//   showLateNight():
//     if isLateNightBlocked() or isToastVisible() -> return (drop, no callback);
//     mountToast(buildMessageToast(CORVIN_SENDER, LATE_NIGHT_MESSAGE),
//                'lateNight', `${CORVIN_SENDER}: ${LATE_NIGHT_MESSAGE}`, true);
//     onLateNightShown();   // the only report of a shown Late_Night_Message
//   requestLateNightMessage(): requestScare(LATE_NIGHT_SCARE_NAME)  // reuses retry
```

The Atmosphere records nothing and does not read `shownScareIds`. The Desktop
decides whether to request (it asks `fourthWall.hasShown('lateNight')`), and the
Fourth_Wall records after `onLateNightShown` reaches it (see "Late_Night_Message
data flow"). `destroy` re-registers `lateNight` as a no-op, like the other scares.
`cancel()` already clears a pending retry, which covers R4.10 from the
`onEndingChosen` callback. A cleared retry mounts nothing, so nothing is recorded.

### `src/os/desktop.js` additions

- New option `fourthWall` (boolean). When `true`, after the DOM and the hooks are
  set up, `mountDesktop` calls `installFourthWall(...)` once and keeps the handle.
- New option `requestLateNightMessage` (function). At the Desktop_Shown_Event,
  after `onDesktopShown`, the Desktop first reads `fourthWall.hasShown('lateNight')`.
  When that is `false` and `isLateNightHour(clock().getHours())` holds, the Desktop
  calls `opts.requestLateNightMessage()`. With no Fourth_Wall installed it never
  calls it. `src/main.js` wires it to the Atmosphere.
- New public methods on the object `mountDesktop` returns:
  - `recordLateNightShown()`: forwards to `fourthWall.recordLateNightShown()`;
    a no-op with no Fourth_Wall or after destroy. `src/main.js` passes it to the
    Atmosphere as `onLateNightShown`.
  - `isLateNightBlocked()`: `isHidden() || desktopDialogOpen() || endingActive()`.
    `src/main.js` passes it to the Atmosphere as `isLateNightBlocked`.
- Block notifications: wherever the Desktop fires `onDialogOpen` or
  `onDialogClose`, and after every Ending_Reducer dispatch, it calls
  `fourthWall.notifyBlockChange()`. This is how the Ghost_Cursor_Element and a
  File_Name_Glitch end at once when a Desktop_Dialog opens or an Ending_Sequence
  starts, and how idle restarts when the block ends.
- New hooks `onCameBack` and `onGhostCursorOpened`, fired through `fireHook`.
  `onCameBack` fires once per Desktop right after `onDesktopShown` when
  `isLongAbsence(previousSeenAt, clock())` holds.
- The install passes the Fourth_Wall its dependencies, including
  `isBlocked: () => desktopDialogOpen() || endingActive()`, where `endingActive()`
  reads the Ending_Reducer phase (one of `aTyping`..`aContinue`, `bSignIn`, `bScreen`).
- Teardown: `destroy()` destroys the Fourth_Wall before `wm.destroy()`; the
  Start_Menu `onReset` handler destroys it in the same place it stops the Countdown.
- `DESKTOP_FIELDS` is unchanged, so the Desktop's own saves never write the new
  fields (R8.17).

### `src/main.js` additions (no new import)

In the `mountRealDesktop(parent, { ... })` options object:

```js
fourthWall: true,
requestLateNightMessage: () => atmosphere && atmosphere.requestLateNightMessage(),
onCameBack: () => think({ type: 'cameBack' }),
onGhostCursorOpened: () => think({ type: 'ghostCursorOpened' }),
```

In the `installAtmosphere({ ... })` options object, which runs after `desktop`
exists:

```js
onLateNightShown: () => desktop.recordLateNightShown(),
isLateNightBlocked: () => desktop.isLateNightBlocked(),
```

These are options and callbacks only; `src/main.js` gains no import and keeps
every binding (R9.4). The two new hooks call only `think(...)`, matching the
wiring test that checks the new hooks forward only to `think(`. The
`onEndingChosen` callback already calls `atmosphere.cancel()`, which clears a
pending Late_Night_Message retry (R4.10).

### `styles/fourthWall.css` (new)

- `.fourth-wall__ghost`: `position: fixed; z-index: 9500; pointer-events: none;`
  an opacity from 0.3 to 0.6, and a `transform` transition of `DRIFT_TIME_MS`
  for the drift. 9500 sits above the Taskbar (9000) and below the Title_Card and
  the Ending_B_Screen (10000). No `cursor` property (R10.4).
- `.explorer__name--glitch`: the flicker animation, at most 400 ms and at most
  three flashes per second.
- `.calm-mode` and `@media (prefers-reduced-motion: reduce)` set
  `animation: none; transition: none;` for both classes (R10.3).

### `src/game/thoughts.js` additions

- Append two Trigger_Thoughts after `t-choice`:
  - `{ id: 't-cameback', trigger: { type: 'cameBack' }, level: 0, text: 'You came back. I knew you would.' }`
  - `{ id: 't-ghostcursor', trigger: { type: 'ghostCursorOpened' }, level: 4, text: "I didn't click that." }`
- Append `cameBack` and `ghostCursorOpened` to `THOUGHT_TRIGGERS`.
- `catchUpHolds(id, progress)` returns `false` for the two new ids, before the
  level check, so `catchUpIds` and the engine catch-up walk never offer them.
- `validateThought` already accepts a trigger whose type is in `THOUGHT_TRIGGERS`
  with no `fileId` requirement unless the type is `fileOpenedAfterSolve`, so both
  pass with an empty problem list. `THOUGHT_IDS` grows to fourteen automatically.

### `src/game/thoughtEngine.js` (no change needed)

The engine routes events by `type` through `applyEvent`. `cameBack` and
`ghostCursorOpened` are Trigger_Thought types, offered by the generic
`offerTriggers`/trigger matching already keyed on `t.trigger.type`. Because the
catalog now contains the two triggers, a `{ type: 'cameBack' }` event offers
`t-cameback` with `now + THOUGHT_DELAY_MS`, and likewise for `ghostCursorOpened`.
Unknown types still return `undefined` (ignored). The catch-up walk calls
`catchUpHolds`, which returns `false` for the two, so no retroactive offer. No code
change is required beyond the catalog and trigger-list additions in `thoughts.js`.

### `src/game/progress.js` additions

- `PROGRESS_VERSION = 8`.
- `PROGRESS_KEYS` gains `shownScareIds` and `lastSeenAt`, in that order, directly
  after `shownThoughtIds`.
- `defaultProgress` returns `shownScareIds: []` and `lastSeenAt: null`.
- `export const SCARE_IDS = Object.freeze(['fileGlitch', 'lateNight', 'ghostCursor']);`
- `export function normalizeShownScareIds(list)` reuses the shared `normalizeIds`
  helper with `SCARE_IDS` as the catalog: keeps only Scare_Ids, first occurrence,
  order; `[]` for a non-array; never throws.
- Validity: a v8 save is valid only when the v7 fields are valid, `shownScareIds`
  is a string array, and `lastSeenAt` is `null` or a finite number.
- Migration: v8 -> cleaned copy; v7 -> v8 with `shownScareIds: []`, `lastSeenAt: null`;
  v1-v6 -> the same result as before plus the two new fields; anything else -> defaults.
- `mergeProgress`: `shownScareIds` by ordered union over `SCARE_IDS`; `lastSeenAt`
  by maximum when the patch is finite, keep stored otherwise, stored `null` lower
  than any finite number.
- `serializeProgress` writes keys in `PROGRESS_KEYS` order with `shownScareIds` cleaned.

## Data Models

### Progress (version 8)

```
{
  version: 8,
  ...all version 7 fields, unchanged...
  shownThoughtIds: string[],   // existing
  shownScareIds: string[],     // NEW: Scare_Ids of started Once_Only_Scares, start order
  lastSeenAt: number | null,   // NEW: last time a Desktop existed, ms, or null
  calmMode: boolean            // existing, stays last
}
```

- `shownScareIds` holds a subset of `SCARE_IDS` in start order, no duplicates.
- `lastSeenAt` is `null` on a fresh or migrated save, otherwise a finite ms value.

### Scare_Id constants

```
SCARE_IDS = ['fileGlitch', 'lateNight', 'ghostCursor']  // frozen, ordered
```

Each Scare_Id is also the name the scare is registered under in the Scare_Registry.
The Tab_Title_Scare is registered under `tabTitle` but is **not** a Scare_Id (it may
repeat and records nothing).

### Fourth_Wall session state (in memory, per Desktop)

```
{
  sessionScareIds: string[],       // stored shownScareIds + ids started this Desktop
                                   // ('lateNight' only via recordLateNightShown)
  previousSeenAt: number | null,   // read once at install
  originalTitle: string | null,    // set when the Come_Back_Title is applied
  glitch: { rowEl, fileName, timer } | null,   // active File_Name_Glitch
  ghost: { el, timers: Set } | null,           // active Ghost_Attempt
  ghostCancelled: number,          // 0..2 cancelled attempts this Desktop
  glitchTimer, ghostTimer,         // idle timers
  destroyed: boolean
}
```

### Thought_Catalog (fourteen entries)

The twelve existing Thoughts keep their ids, order, triggers, leaders, levels, and
texts. Two Trigger_Thoughts are appended:

| id | trigger | level | text |
| --- | --- | --- | --- |
| t-cameback | `{ type: 'cameBack' }` | 0 | You came back. I knew you would. |
| t-ghostcursor | `{ type: 'ghostCursorOpened' }` | 4 | I didn't click that. |

`THOUGHT_TRIGGERS = ['desktopShown', 'diaryOpenedAfterSolve', 'fileOpenedAfterSolve', 'cameBack', 'ghostCursorOpened']`.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

The Fourth_Wall is a good fit for property-based testing: the rules module is a
set of pure functions, the Progress_Store is pure data transformation, and the
shell's observable behavior (starts, title, openFile calls) can be driven by a
generated timeline of events on the fake DOM with fake timers. The following
properties are the reflected, non-redundant set.

### Property 1: No scare starts under any blocking condition

*For any* timeline of Player_Input, keystrokes, Calm_Mode changes, Desktop_Dialog
opens and closes, ending choices and ends, visibility changes, Chapter_Level
changes, Clock values, and time advances, every observed Fourth_Wall_Scare start
happens while Calm_Mode is off, `isTyping()` is false, no Desktop_Dialog is open,
and no Ending_Sequence is active.

**Validates: Requirements 1.2, 1.3, 1.4, 1.5, 1.6**

### Property 2: Each once-only scare starts at most once per save

*For any* timeline that includes reloads (a fresh Fourth_Wall built from the saved
Progress), failed saves, and Desktop_Shown_Events, each Scare_Id
(`fileGlitch`, `lateNight`, `ghostCursor`) starts at most once per save and is
recorded in `shownScareIds` exactly once, except after "Reset game". A start whose
save fails still does not repeat within the same Desktop. For `lateNight`, a start
is a mounted toast: the Session_Scare_Ids and `shownScareIds` gain `lateNight`
exactly when the Atmosphere's `onLateNightShown` reaches
`fourthWall.recordLateNightShown()`, and never for a gate-blocked or dropped
request.

**Validates: Requirements 1.10, 1.11, 1.12, 3.10, 4.8, 6.6**

### Property 3: The tab title equals the Original_Title while visible

*For any* timeline of visibility changes, Chapter_Level changes, Calm_Mode changes,
and destroy, after every event that reports a visible page, after destroy, and
after Calm_Mode turns on, the document title equals the Original_Title whenever the
Fourth_Wall has changed the title before.

**Validates: Requirements 2.3, 2.6, 2.7, 2.11**

### Property 4: The Ghost_Cursor never opens a window after player input in its attempt

*For any* timeline with Player_Input at any time, inside or outside Ghost_Attempts,
no `openFile` call follows a Player_Input within the same Ghost_Attempt, at most two
Ghost_Attempts start per Desktop, and at most one Ghost_Attempt completes per save.

**Validates: Requirements 6.8, 6.9, 6.10, 6.11, 6.12**

### Property 5: Migration never throws and keeps every field

*For any* input, `migrateProgress` and `deserializeProgress` return valid version 8
Progress whose keys are exactly `PROGRESS_KEYS` in order. For any valid version 1
to 7 save, every existing field keeps its expected value and the two new fields are
`[]` and `null`. For any valid version 8 save, every field is kept with
`shownQuestIds`, `shownThoughtIds`, and `shownScareIds` cleaned. Any other input
yields default Progress.

**Validates: Requirements 8.5, 8.6, 8.7, 8.8, 8.9**

### Property 6: Merge never lowers lastSeenAt and never drops a Scare_Id

*For any* interleaving of saves from the Fourth_Wall and the existing writers
through `updateProgress`, including stale snapshots, invalid values, and failed
saves, the stored `lastSeenAt` never decreases and the stored `shownScareIds` never
loses an id, except through "Reset game".

**Validates: Requirements 5.1, 5.2, 8.10, 8.11**

### Property 7: Version 8 Progress round-trips

*For any* valid version 8 Progress value, deserializing the serialized value
produces an equal value, and serializing again produces the same string.

**Validates: Requirements 8.14**

### Property 8: Scare_Id cleaning keeps only known ids, in first-seen order

*For any* value, `normalizeShownScareIds` returns an array containing only Scare_Ids
from `SCARE_IDS`, with the first occurrence kept and order preserved, `[]` for a
non-array, and it never throws.

**Validates: Requirements 8.4**

## Error Handling

- **Pure rules never throw.** `fourthWallRules.js` functions validate their inputs
  (non-finite numbers, non-arrays, out-of-range hours) and return a safe default
  (`false`, `-1`, `null`) rather than throwing, mirroring `thoughts.js` and
  `progress.js`.
- **Saves may fail.** The install-time save, the hidden-transition save, and each
  once-only record go through `updateProgress`, which never throws. If a save
  fails, the Fourth_Wall keeps the Scare_Id in the Session_Scare_Ids and the
  Previous_Seen_At it read, and keeps running (R1.12, R5.8).
- **Dependency failures are isolated.** The Desktop's `fireHook` already swallows
  listener errors. The Fourth_Wall wraps each injected dependency call (clock,
  visibility read, Explorer query, `openFile`) so a throwing dependency skips the
  affected effect and leaves the Desktop working (R9.12). A throwing renderer or a
  missing Explorer row ends the effect with the real name shown and nothing opened
  (R3.8, R6.15).
- **Teardown is idempotent and final.** After `destroy()`, a `destroyed` flag makes
  every later event, timer callback, and public call a no-op (R9.10). `destroy()`
  restores the title, ends a glitch, ends a Ghost_Attempt, clears timers, removes
  listeners and elements, saves nothing, and fires no hook (R9.8).
- **Atmosphere drop path.** The Late_Night_Message effect checks
  `isLateNightBlocked()` (Page_Hidden or the Fourth_Wall_Block) and a visible
  toast at mount time; if any holds, it drops with no toast, announcement, sound,
  or `onLateNightShown` call, so nothing is recorded (R4.7). A gate block whose
  single retry is also blocked ends the same way. A pending retry is cleared by
  the existing `cancel()` on ending choice and on destroy (R4.10), and a cleared
  retry records nothing.
- **Late-night record failures.** `onLateNightShown` runs inside a `try/catch` in
  the Atmosphere, so a throwing Desktop or Fourth_Wall leaves the toast shown.
  `recordLateNightShown()` adds `lateNight` to the Session_Scare_Ids before the
  save, so a failed save still blocks a second request in the same Desktop
  (R1.12). It is a no-op when `lateNight` is already present or after destroy.
- **Ghost_Cursor and the block.** If a Desktop_Dialog opens or an Ending_Sequence
  starts while the Ghost_Cursor_Element exists, `notifyBlockChange()` removes it
  in the same call; each drift and pause timer also re-checks `isBlocked()`. The
  cursor therefore never shares the screen with `#dialog-layer` content, the
  Title_Card, or the Ending_B_Screen.
- **Opt-out safety.** Without `fourthWall: true`, none of the above code paths run,
  so an existing Desktop and every existing test are unaffected (R9.2).

## Testing Strategy

All tests run with `npm test` (`node --test`) as a single run, no watch mode. New
code is importable under Node with no DOM, Pyodide, storage, or real-timer access;
the shell runs on `tests/fakeDom.js` with fake timers and a fake store (R12.1).

### Property-based tests (fast-check, `numRuns` >= 100)

Each property above gets its own test file under `tests/`, tagged
`Feature: hallowin-fourth-wall, Property N: <text>` with the requirements it
validates. One property is implemented by one property-based test.

| File (proposed) | Property |
| --- | --- |
| `tests/fourthWall.sharedRules.property.test.js` | Property 1 |
| `tests/fourthWall.oncePerSave.property.test.js` | Property 2 |
| `tests/fourthWall.tabTitle.property.test.js` | Property 3 |
| `tests/fourthWall.ghost.property.test.js` | Property 4 |
| `tests/progress.v8.migrate.property.test.js` | Property 5 |
| `tests/progress.v8.merge.property.test.js` | Property 6 |
| `tests/progress.v8.roundtrip.property.test.js` | Property 7 |
| `tests/progress.v8.scareIds.property.test.js` | Property 8 |

The timelines for Properties 1, 2, and 4 are generated as arrays of tagged events
(`input`, `keystroke`, `calm`, `dialogOpen`, `dialogClose`, `endingStart`,
`endingEnd`, `visibility`, `levelChange`, `advance(ms)`, `reload`, `failSave`,
`reset`) replayed against a Fourth_Wall harness that records every `fireScare`
start and every `openFile` call. A fast-check model tracks the expected blocking
state and expected Session_Scare_Ids to compare against.

### Example-based unit tests

Example and edge tests cover the concrete behaviors that do not vary meaningfully
with random input (R12.2):

- **Shared rules (a):** for each scare, no start under Calm_Mode; no start inside
  the Typing_Window (keystroke 2999 ms earlier blocks, 3000 ms earlier allows); no
  start while each Desktop_Dialog kind is open (Puzzle_Dialog, Not_Available_Dialog,
  Ending_Choice_Dialog, Ending_B_Screen, Title_Card); no start in each
  Ending_Sequence phase.
- **Once per save (b):** each Once_Only_Scare starts once, records its id once, and
  does not start after a reload with the saved Progress; a failed save keeps it from
  repeating in the same Desktop.
- **Tab_Title_Scare (c):** Come_Back_Title while hidden after Chapter 2; no change at
  Chapter_Level 1; Original_Title restored at once when visible, on destroy, on Reset,
  and when Calm_Mode turns on while hidden; repeat on a second hide; no save.
- **File_Name_Glitch (d):** no glitch at 2999 ms, glitch at 3000 ms; no glitch while
  the Explorer_Window is closed or minimized; Glitch_Name for 400 ms then the real
  name; Accessible_Name and other row attributes unchanged during the glitch; flicker
  class outside Reduced_Motion; instant swap under Reduced_Motion; early restore on
  re-render/close and on Calm/dialog/ending/destroy; once per save.
- **Late_Night_Message (e):** Local_Hour edges 23:59 (no request), 00:00 (request),
  03:59 (request), 04:00 (no request); exact toast DOM from `buildMessageToast`,
  sound, 8000 ms timeout, single announcement; retry after a typing block; the drop
  of R4.7; once per save.
- **Late_Night_Message recording (e, proposed `tests/fourthWall.lateNightRecord.test.js`):**
  a Desktop with `fourthWall: true`, an injected Clock at 01:00, a fake store, and
  a real Atmosphere wired as in `src/main.js` (`onLateNightShown` to
  `desktop.recordLateNightShown`, `isLateNightBlocked` to
  `desktop.isLateNightBlocked`):
  - shown: after the Desktop_Shown_Event the toast mounts, `onLateNightShown` is
    called once, `hasShown('lateNight')` is `true`, and the store received
    `{ shownScareIds: ['lateNight'] }` exactly once;
  - dropped: with another Atmosphere Toast visible, or with a Desktop_Dialog open,
    at the effect run (and with a typing block whose retry is also blocked), no
    toast mounts, `onLateNightShown` is not called, `hasShown('lateNight')` is
    `false`, and the store received no `shownScareIds` patch;
  - reload after shown: a new Desktop built from the saved Progress, at the same
    hour, makes no `requestLateNightMessage` call.
- **Ghost_Cursor block removal (g):** with the Ghost_Cursor_Element on screen,
  opening each Desktop_Dialog kind and starting each Ending_Sequence removes the
  element and its timers in the same call, opens no window, and counts one
  cancelled attempt.
- **lastSeenAt and Came_Back_Thought (f):** install-time save; save on each hidden
  transition; Absence_Threshold edges (43,199,999 ms no hook; 43,200,000 ms hook);
  no hook for a `null` Previous_Seen_At; hook after `onDesktopShown`; `t-cameback`
  shown under Calm_Mode; `t-cameback` listed in the Thoughts_Window; at most once.
- **Ghost_Cursor (g):** no attempt before Chapter_Level 4 or before 20,000 ms idle;
  drift to the `note.txt` row while Explorer_Visible, to the Explorer_Icon otherwise;
  `openFile("note.txt")` after Drift_Time + Ghost_Pause; Reduced_Motion path with
  Reduced_Wait; element attributes of R6.2; cancel on each Player_Input kind during
  drift and during pause with no window opened; single retry after a new full idle;
  no third attempt; `t-ghostcursor` after a completed attempt; once per save.
- **New Thoughts (h):** exact catalog entries, trigger types, freezing, validation,
  the two engine events, and no catch-up for any migrated version.
- **Version 8 Progress (i):** `PROGRESS_VERSION`, key order, defaults, `SCARE_IDS`,
  `normalizeShownScareIds`, invalid `shownScareIds`/`lastSeenAt`, migration of one
  valid v1, v5, v6, and v7 save each with literal expected results, a newer v9, the
  `lastSeenAt` merge by maximum, the `shownScareIds` merge by union, and Reset.
- **Wiring (j):** `mountDesktop` without the opt-in option adds no listener, timer,
  element, title change, save, or hook; `src/main.js` passes the opt-in option and
  forwards the two new hooks only to `think(`; `src/main.js` passes
  `onLateNightShown` and `isLateNightBlocked` to `installAtmosphere` and keeps its
  import statements unchanged; the Fourth_Wall is imported only by
  `src/os/desktop.js`.
- **Static checks (k):** the assets rule (R11.5) against the ten Known_Assets; the
  banned names (R11.7); no `cursor` property in the new partial;
  `.fourth-wall__ghost` declares `z-index: 9500`, which is greater than the
  `.taskbar` value and less than the `.title-card` and `.ending-b` values read
  from `styles/taskbar.css` and `styles/endings.css`; the motion guards
  under `.calm-mode` and `@media (prefers-reduced-motion: reduce)` (R10.3); and the
  content rules (R11.2 to R11.4) over the new text set.

Why property-based testing applies here but not everywhere: the rules module and
the Progress_Store are pure with large input spaces (the migration/merge/round-trip
and the timeline invariants benefit from 100+ generated cases). The DOM wiring,
CSS, import graph, and content scans do not vary meaningfully with input, so they
are example or static tests, not property tests.

### Existing-test edits (confirm by running `npm test`)

The version bump and the two new Thoughts force a known, limited set of edits to
existing tests, listed in Requirement 13.3-13.5. The main kinds:

- current version 7 -> 8 in expected values, version checks, and valid
  current-version fixtures and generators;
- add `shownScareIds` and `lastSeenAt` (defaults `[]` and `null`) to default/reset
  objects, fixtures, generators (`fc.shuffledSubarray(SCARE_IDS)` and
  `null`/finite number), and key-order lists, directly after `shownThoughtIds`;
- expected migration results of valid v1-v7 saves gain `version: 8`,
  `shownScareIds: []`, `lastSeenAt: null`;
- the "unknown or newer version" example 8 becomes 9, invalid version ranges shift,
  and 8 leaves the invalid-version lists;
- per-version validity oracles gain a v8 entry; merge reference tables gain a
  Fourth_Wall writer owning the two fields and the union/maximum merge rules;
- `tests/thoughts.catalog.test.js` `EXPECTED` gains the two entries and the length
  12 becomes 14; `tests/thoughts.content.test.js` `isSafeTrigger` also accepts
  `cameBack` and `ghostCursorOpened`; `tests/thoughts.catchUp.test.js` keeps its
  twelve-id expectation and its `p.version` check moves to 8.

The exact file list is in the requirements; it was derived by reading the code and
must be confirmed by running `npm test` during implementation. Edited tests keep
checking the same kinds of behavior with the same or larger `numRuns`, and no
other existing test file changes (R13.6, R13.7). No spec under `.kiro/specs/` is
edited (R13.8).
