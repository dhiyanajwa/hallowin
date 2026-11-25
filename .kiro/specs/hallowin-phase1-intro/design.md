# Design Document

## Overview

HalloWin Phase 1 is a static, client-only web app: a fake Windows 11 style
desktop shown in the browser, covering boot, lock screen, sticky note,
tutorial Python unlock, success transition, Calm Mode, and saved progress.

The app is plain HTML/CSS/JS. There is no build step requirement and no
backend. Player Python code runs through [Pyodide](https://pyodide.org/),
loaded and executed inside a dedicated Web Worker so the main thread (UI,
animations, timers) never blocks on Python execution or on the one-time
Pyodide download/initialization.

Two design constraints drive most of the architecture:

1. **The Answer_Checker must be a pure, dependency-free function** so it can
   run under Node's built-in test runner (`node --test`) with zero DOM,
   Pyodide, or storage mocking, per Requirement 14.7. This means it lives in
   its own ES module with no side effects and no imports from browser-only
   globals.
2. **The 5-second execution timer is a main-thread concern, not a Pyodide
   concern.** Pyodide itself has no built-in way to preempt a running
   synchronous Python call. The only reliable way to stop runaway player code
   (e.g. `while True: pass`) is for the main thread to track wall-clock time
   from `Execution_Start` and terminate the Worker outright if the limit is
   exceeded, then spin up a replacement Worker. This is reflected in the
   `Python_Runner` design below.

## Architecture

```mermaid
flowchart TB
    subgraph MainThread[Main Thread]
        Boot[Boot_Screen]
        Lock[Lock_Screen]
        Sticky[Sticky_Note]
        Unlock[Unlock_Dialog + Tutorial_Problem]
        Runner[Python_Runner]
        Checker[Answer_Checker - pure module]
        Progress[Progress_Store]
        Calm[Calm Mode controller]
        Scares[Scares module]
        Desktop[Placeholder_Desktop]
    end

    subgraph Worker[Web Worker]
        PyWorker[Python_Worker]
        Pyodide[Pyodide runtime]
    end

    Boot --> Lock --> Sticky --> Unlock
    Unlock -- "run code" --> Runner
    Runner -- postMessage: run code --> PyWorker
    PyWorker -- loads --> Pyodide
    PyWorker -- postMessage: stdout / error --> Runner
    Runner --> Checker
    Checker -- result --> Unlock
    Unlock -- on success --> Desktop
    Progress <-. load/save .-> Lock
    Progress <-. load/save .-> Sticky
    Progress <-. load/save .-> Unlock
    Progress <-. load/save .-> Desktop
    Progress <-. load/save .-> Calm
    Calm --> Scares
    Scares -.-> Boot
    Scares -.-> Lock
    Scares -.-> Unlock
```

### Why a single long-lived Worker instance, replaced on timeout

Loading Pyodide (fetching and initializing the wasm runtime) costs real time
(often 1-3+ seconds). Requirement 5.9 excludes load time from the 5-second
execution budget, and Requirement 5.10 requires terminating and replacing the
Worker on timeout, since a Worker stuck in a hot Python loop cannot be
interrupted any other way. The design therefore:

- Creates one `Python_Worker` at a time, owned by `Python_Runner`.
- Loads Pyodide once per Worker instance, immediately after creation.
- Tracks "ready" state separately from "running" state, so the UI can show
  `Loading Python...` (Requirement 5.4-5.6) independently of execution.
- On a timeout or an Output_Cap overflow (Requirements 5.10-5.12, 5.16-5.17),
  calls `Worker.terminate()`, discards all state tied to that Worker, creates
  a new `Python_Worker`, and begins loading Pyodide again. Both restart paths
  go through the same `restart()` method, which sets the status to `loading`
  so the UI re-shows `Loading Python...` and keeps Run Code disabled until the
  new Worker reports `ready` (Requirement 5.12).
- Pyodide is expected to be served from the browser HTTP cache on a restart
  (Requirement 5.18). The design adds no custom caching layer: the Worker
  loads Pyodide from a fixed, versioned CDN URL (or a self-hosted copy under
  `assets/`) with standard cache headers, so a restart normally costs only
  runtime initialization, not a re-download. If the cache is cold, the restart
  still works, just slower, and the same `Loading Python...` state covers it.
- Every message the Worker sends carries the `runId` of the run it belongs to,
  and the runner drops any message whose `runId` is not the current run's.
  This is how late messages from a killed Worker are discarded (see
  Python_Runner below).

### Module boundaries

The folder structure follows `project-rules.md`:

```
index.html
package.json   ("test" script: node --test; no runtime dependencies,
               fast-check as a devDependency)
src/main.js
src/os/        boot, lockscreen, windowManager, taskbar, startMenu
src/apps/      browser, mail, explorer, notes, taskManager, pythonEditor
src/game/      unlockDialog, answerChecker, scares, progress
src/chapters/  tutorial, chapter1, chapter2, chapter3
styles/main.css
assets/images, assets/sounds, assets/fonts
tests/
```

Phase 1 only needs a subset of this tree. Mapping of Phase 1 responsibilities:

- `src/os/boot.js` - Boot_Screen timing, skip-on-key, Calm Mode flicker gating
- `src/os/lockscreen.js` - Lock_Screen clock, avatar, password box / Tutorial_Problem host
- `src/apps/notes.js` - Sticky_Note window ("note.txt")
- `src/chapters/tutorial.js` - Tutorial_Problem content, hint levels, wiring of Unlock_Dialog
- `src/game/unlockDialog.js` - shared Unlock_Dialog component (Code_Box, Run_Button, Hint_Button, Feedback_Message, live region)
- `src/game/pythonRunner.js` - Python_Runner: owns the Worker lifecycle, the 5s timer, message protocol
- `src/workers/pythonWorker.js` - Python_Worker: loads Pyodide, executes code, posts stdout/error back
- `src/game/answerChecker.js` - Answer_Checker: pure function module (also imported by `tests/`)
- `src/game/scares.js` - Scare effects registry + Calm Mode / typing gate (clock injectable)
- `src/game/progress.js` - Progress_Store: localStorage read/write/versioning/reset
- `src/os/placeholderDesktop.js` - Placeholder_Desktop (empty, Phase 1 only)
- `src/main.js` - boot sequence orchestration, screen routing based on restored progress

`answerChecker.js` and `progress.js`'s pure serialization helpers are written
as standard ES modules with no `window`/`document`/Worker references, so
`tests/*.test.js` can `import` them directly under `node --test` (Node 18+
supports ESM and the built-in test runner natively, satisfying Requirement
14.7 without extra tooling).

`package.json` defines `"scripts": { "test": "node --test" }` so `npm test`
runs every `tests/*.test.js` file (Requirement 14.8). It declares
`"type": "module"` so the `.js` modules and tests load as ESM under Node, and
lists `fast-check` as the only `devDependency`. The shipped game itself has no
npm dependencies and no build step.

## Components and Interfaces

### Python_Runner (`src/game/pythonRunner.js`)

Owns a single `Python_Worker` and exposes an async, promise-based API to the
UI layer so callers don't deal with `postMessage` directly.

```js
class PythonRunner {
  // state: 'loading' | 'ready' | 'running'
  constructor({ onStatusChange }) {}

  // Creates the Worker and begins loading Pyodide.
  // Resolves once the worker posts "ready" or rejects on load failure.
  start() {}

  // Sends code to the worker with a fresh runId, starts the 5s
  // Execution_Start timer, resolves with { stdout } or rejects with
  // { type: 'error', errorType, message, lineNumber? },
  // { type: 'timeout' }, or { type: 'output-overflow' }.
  run(code) {}

  // Terminates the current worker, creates + loads a replacement, and sets
  // status to 'loading' until the replacement reports ready.
  restart() {}
}

export const OUTPUT_CAP = 10000; // characters, Requirement 5.16
```

Internal behavior:

- `start()` / `restart()` post `{ cmd: 'init' }` to a fresh Worker and await
  a `{ type: 'ready' }` message before resolving. Fires `onStatusChange` with
  `'loading'` immediately and `'ready'` on success, or `'load-error'` if the
  worker posts `{ type: 'init-error' }` (Requirement 5.13). `restart()` is
  the single path used after a timeout and after an overflow, so both show
  `Loading Python...` and keep the Run_Button disabled until `'ready'`
  (Requirement 5.12). The UI derives the button's disabled state from the
  runner status (`loading` or `running` means disabled), so it cannot be
  re-enabled early.
- **Run IDs.** The runner keeps a monotonically increasing `currentRunId`.
  `run(code)` increments it, posts `{ cmd: 'run', runId, code }`, and
  remembers the id. Every Worker message about a run (`execution-start`,
  `output-chunk`/`result`, `error`, `output-overflow`) carries `runId`. The
  message handler's first check is `if (msg.runId !== currentRunId) return;`,
  so a message from a terminated Worker, or from any earlier run, is dropped
  without touching the pending promise or the timer. `ready` and
  `init-error` carry no `runId` and are accepted only from the Worker that is
  currently owned by the runner (the handler is bound to the Worker instance
  and ignores events once `this.worker !== thatWorker`). After a timeout or
  overflow, `currentRunId` is incremented again (or set to `null`), so
  nothing a killed Worker posts afterward can match.
- The timer starts only when the Worker acknowledges
  `{ type: 'execution-start', runId }` (posted by the Worker right before it
  calls into Pyodide), which keeps queuing/serialization overhead out of the
  5s budget and satisfies Requirement 5.8-5.9.
- A `setTimeout(5000)` tied to that acknowledgment calls `worker.terminate()`
  and immediately calls `restart()`, then rejects the pending `run()` promise
  with `{ type: 'timeout' }` (Requirement 5.10-5.11).
- **Output cap, main-side guard.** The Worker enforces the cap while
  capturing (see below) and posts `{ type: 'output-overflow', runId }`.
  As a second line of defense, the runner also counts characters in any
  `output-chunk`/`result` payload it receives and treats a total above
  `OUTPUT_CAP` as an overflow itself. This covers a Worker that fails to
  stop in time, or sends a large final `result`. On either signal the runner
  calls `worker.terminate()`, calls `restart()`, and rejects the pending
  `run()` with `{ type: 'output-overflow' }` (Requirements 5.16-5.17). The UI
  then shows "The laptop is overwhelmed. Try again."
- Any message or timer handling that resolves/rejects `run()` clears the
  timer and invalidates `currentRunId`, so a result arriving after
  termination cannot double-resolve.

### Python_Worker (`src/workers/pythonWorker.js`)

Runs inside `new Worker('src/workers/pythonWorker.js', { type: 'module' })`.

- On `{ cmd: 'init' }`: loads the Pyodide script (via `importScripts` or ESM
  dynamic import per Pyodide's worker guidance) and calls `loadPyodide()`.
  Posts `{ type: 'ready' }` on success or `{ type: 'init-error', message }`
  on failure.
- On `{ cmd: 'run', runId, code }`: echoes `runId` on every message it posts
  for this run. It first posts `{ type: 'execution-start', runId }`, then:
  - **Clean namespace (Requirement 5.19).** Creates a new globals dict for
    every run, `const globals = pyodide.globals.get('dict')()`, and executes
    with `pyodide.runPython(code, { globals })`, then destroys the dict
    (`globals.destroy()`) in a `finally` block. Nothing from `__main__` or an
    earlier run is reachable, so earlier variables, functions, and imports
    are absent. (Python's module cache `sys.modules` is shared by the
    interpreter. This is acceptable because the player cannot observe
    variables through it, and the namespace the player's code sees is empty.)
  - **Output capture and cap (Requirement 5.16).** Redirects stdout via
    Pyodide's `setStdout({ batched: ... })`. Counting happens worker-side,
    during capture: the batched handler appends each line to a buffer and
    keeps a running character total (counting the newline Pyodide strips).
    The moment the total would exceed `OUTPUT_CAP` (10,000 characters), the
    worker stops appending, sets an `overflowed` flag, posts
    `{ type: 'output-overflow', runId }`, and raises a `KeyboardInterrupt`-style
    exit from the stdout handler (throwing from the handler aborts the
    running Python call). The worker never posts a `result` for an
    overflowed run. Counting at capture time bounds worker memory, which
    counting a finished string could not do for a print loop.
  - Wraps the call in try/catch and posts either
    `{ type: 'result', runId, stdout }` or
    `{ type: 'error', runId, errorType, message, lineNumber }` (lineNumber
    parsed for `SyntaxError` per Requirement 7.3).
- Pyodide's default worker sandbox has no DOM access and the worker itself
  makes no `fetch`/`XMLHttpRequest` calls on the player's behalf, satisfying
  Requirement 5.15. (Pyodide's own one-time runtime download is a trusted
  asset load, not player-code-triggered network access.)
- Because `terminate()` is called from the main thread on timeout, the Worker
  never needs to self-interrupt; a new Worker instance simply replaces it.

### Answer_Checker (`src/game/answerChecker.js`)

```js
// Pure function. No DOM, no Pyodide, no storage.
export function checkAnswer(stdout) {
  // returns { correct: boolean }
}
```

- Normalizes by stripping exactly one trailing `\n` if present, then compares
  for exact equality with `"open"` (Requirement 6.2-6.3).
- Takes only the captured stdout string as input; the caller never passes
  source code into this function, which structurally guarantees Requirement
  6.1 and 6.8 (source text literally isn't part of the function signature).
- Deterministic by construction (no randomness, no shared mutable state), so
  Requirement 6.7 holds trivially.
- Exported from a standalone ES module with zero imports, so the same file
  is imported by both `src/chapters/tutorial.js` in the browser and
  `tests/answerChecker.test.js` under `node --test`.

### Unlock_Dialog (`src/game/unlockDialog.js`)

Generic shared dialog shell used for every locked item (only the Tutorial
Problem instance is in scope for Phase 1):

- Renders as a modal-like window with a title, body slot, and manages focus
  trapping (Requirement 3.6 for Sticky_Note reuses the same focus-trap
  utility) and initial focus placement (Requirement 3.5, 4.6).
- Exposes slots for arbitrary problem content; the Tutorial_Problem instance
  fills it with the prompt text, `Code_Box`, `Run_Button`, `Hint_Button`, and
  a `Feedback_Message` region.
- Owns one `aria-live` region used for: Pyodide loading/ready status
  (Requirement 5.5-5.6), Feedback_Message announcements (Requirement 7.5),
  and hint announcements (Requirement 8.6). A single live region is reused
  rather than creating several, to keep announcement ordering predictable.

### Tutorial chapter (`src/chapters/tutorial.js`)

- Holds hint level state (0-3) and the fixed hint text table.
- Wires `Run_Button` / Ctrl+Enter (Requirement 5.2) to call
  `pythonRunner.run(code)`, then on resolution calls `checkAnswer(stdout)`,
  then renders the Feedback_Message and, on a correct result, triggers the
  success sequence (chime, fade, Progress_Store save, screen switch).
  On rejection (`timeout` or `error`), renders the matching Feedback_Message
  from Requirement 5.11 / 7.2-7.3.
- Keeps the Code_Box's Tab key inserting focus-move, not a tab character,
  by intercepting `Tab` in the Code_Box's `keydown` handler and manually
  moving focus to the next tabbable control (Requirement 12.4).

### Progress_Store (`src/game/progress.js`)

```js
export const PROGRESS_VERSION = 1;

// Pure helpers (also unit-testable without localStorage):
export function serializeProgress(progress) {}   // -> JSON string
export function deserializeProgress(json) {}      // -> progress object | defaults

// Storage-touching wrapper (browser only):
export function loadProgress() {}  // reads localStorage, falls back to defaults on missing/corrupt data
export function saveProgress(progress) {}
export function resetProgress() {} // clears progress keys, re-saves only calmMode
```

Progress shape:

```js
{
  version: 1,
  bootSeen: boolean,
  stickyDismissed: boolean,
  hintLevel: 0 | 1 | 2 | 3,
  tutorialComplete: boolean,
  calmMode: boolean
}
```

- `serializeProgress`/`deserializeProgress` are pure and round-trip safe,
  backing Requirement 11.12 and enabling a Node-side property test.
- `loadProgress` wraps `deserializeProgress` in a try/catch; any parse
  failure or missing key falls back to the default object, satisfying
  Requirement 11.10.
- `resetProgress` reads the current `calmMode`, clears the stored key, and
  writes back a fresh default object with that `calmMode` preserved
  (Requirement 11.8-11.9).
- Calm Mode default-on-first-load uses
  `window.matchMedia('(prefers-reduced-motion: reduce)').matches` only when
  no saved value exists (Requirement 10.6).

### Scares (`src/game/scares.js`)

- A tiny registry: `registerScare(fn)` / `fireScare(name)`, gated by a
  single `isCalmMode()` check and a typing check. `fireScare` is a no-op
  whenever either is true, which gives one enforcement point for both
  Requirement 10.2-10.3 and the "no scares while typing" project rule /
  Requirement 10.8.
- **Typing definition.** "Typing" means any keystroke in the Code_Box within
  the last 3 seconds (Requirement 10.8), whether or not the Code_Box still
  has focus. The mechanism is a timestamp, not a flag, so nothing needs a
  timer to "clear" it:

  ```js
  export const TYPING_WINDOW_MS = 3000;

  export function createScareGate({ now = () => Date.now(), isCalmMode }) {
    let lastKeystrokeAt = -Infinity;
    return {
      noteKeystroke() { lastKeystrokeAt = now(); },   // called from Code_Box keydown/input
      isTyping() { return now() - lastKeystrokeAt < TYPING_WINDOW_MS; },
      canFire() { return !isCalmMode() && !this.isTyping(); },
    };
  }
  ```

  The Code_Box `keydown` handler calls `noteKeystroke()` for every key. The
  `now` clock and `isCalmMode` are injected, so tests pass a fake clock (a
  mutable number) and advance it without real timers. A keystroke at time
  `t` suppresses scares for `t <= now < t + 3000` and allows them from
  `t + 3000` on.
- `scares.js` has no top-level browser references (it receives `now` and
  `isCalmMode` as arguments, and effects are registered callbacks), so it
  imports cleanly under `node --test`.

### Boot / Lock / Sticky / Placeholder Desktop screens

Straightforward DOM-rendering modules under `src/os/` and `src/apps/`;
no PBT-relevant logic. They read `Progress_Store` on `main.js` startup to
decide which screen to show first (Requirement 11.3-11.5) and call into
`Progress_Store.save*` at the specified transition points.

## Data Models

### Progress object

| Field | Type | Notes |
|---|---|---|
| `version` | number | schema version, currently `1` |
| `bootSeen` | boolean | set true when Lock_Screen first displays |
| `stickyDismissed` | boolean | set true when "OK, I'll help" is activated |
| `hintLevel` | 0\|1\|2\|3 | highest hint level shown |
| `tutorialComplete` | boolean | set true when Placeholder_Desktop displays |
| `calmMode` | boolean | persists independently of reset |

### Python_Runner message protocol (Worker <-> Main thread)

| Direction | Message | Payload |
|---|---|---|
| Main -> Worker | init | `{ cmd: 'init' }` |
| Main -> Worker | run | `{ cmd: 'run', runId: number, code: string }` |
| Worker -> Main | ready | `{ type: 'ready' }` (no runId; accepted only from the current Worker) |
| Worker -> Main | init-error | `{ type: 'init-error', message: string }` (no runId) |
| Worker -> Main | execution-start | `{ type: 'execution-start', runId: number }` |
| Worker -> Main | result | `{ type: 'result', runId: number, stdout: string }` |
| Worker -> Main | error | `{ type: 'error', runId: number, errorType: string, message: string, lineNumber?: number }` |
| Worker -> Main | output-overflow | `{ type: 'output-overflow', runId: number }` |

Every run-scoped Worker message carries `runId`. The runner ignores a message
whose `runId` differs from its current run id. `OUTPUT_CAP` is 10,000
characters.

### Answer_Checker result

`{ correct: boolean }` - intentionally minimal; the caller already has the
stdout and any error details it needs for Feedback_Message composition.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across
all valid executions of a system-essentially, a formal statement about what
the system should do. Properties serve as the bridge between human-readable
specifications and machine-verifiable correctness guarantees.*

Most of Phase 1 is screen rendering, fixed-timing animation, and static
content, which are better covered by example-based and integration tests
than by property-based testing. PBT is applied only to the handful of
components with real input spaces and pure or near-pure logic: the
Answer_Checker, the Progress_Store serialization layer, the Python_Runner's
timing/messaging contract (exercised with a mock Worker), the focus-trap and
scare-gating utilities, and the hint-level state machine.

The prework analysis identified several groups of overlapping properties
that were consolidated during property reflection:

- Requirement 6.2 ("output minus trailing newline equals open -> correct")
  and 6.3 ("anything else -> incorrect") are two halves of one total
  classification rule, merged into **Property 1**.
- Requirement 14.6's explicit "for all strings not open/open\n -> incorrect"
  is the same rule as 6.3 and is validated by **Property 1** as well.
- Requirements 8.1-8.5 (hint levels 1, 2, 3, ceiling behavior, and
  accumulation of previously shown hints) describe one state machine driven
  by a click count, merged into **Property 6**.
- Requirement 8.7 (hint level restored after reload) is the Progress_Store
  round trip applied to one field, so it is covered by **Property 4**
  rather than restated separately.
- Requirements 10.2 and 10.3 (Calm Mode disables scares immediately / while
  enabled) describe the same gating function and are merged into
  **Property 8**. Requirement 10.8 (typing suppresses scares) uses a
  different trigger condition on the same function and is kept as
  **Property 9** so both branches of the gate are independently verified.
- Requirements 11.8 and 11.9 (reset clears progress but keeps Calm Mode)
  are two outcomes of one reset operation, merged into **Property 5**.
- Requirements 5.10 and 5.16 (stale or late messages after a kill) share one
  mechanism, the run-ID check, and are covered by **Property 17**.
  Requirements 5.16-5.17 (cap and overflow outcome) are **Property 18**.
  Requirements 5.12 and 5.14 (Run disabled while loading or running, after a
  restart) are **Property 19**.
- Requirement 5.19 (clean namespace per run) depends on real Pyodide
  behavior, so it is not a property test. It is an integration test with two
  or three concrete examples (see Testing Strategy).
- Requirement 10.8 changed to a 3-second keystroke window, so **Property 9**
  now quantifies over keystroke and attempt times with an injected clock.
- Requirement 5.7 (stdout pass-through) and 5.9 (load time excluded from
  the budget) both exercise the Python_Runner's timer/message handling with
  a mocked Worker and are kept as separate properties (**Property 2** and
  **Property 3**) since they vary different inputs (stdout content vs.
  timing values) and guard against different bug classes.

### Property 1: Answer classification is total and exact

For any string `s`, `checkAnswer(s).correct` is `true` if and only if `s`
is exactly `"open"` or exactly `"open\n"`, and is `false` for every other
string, including strings that merely contain `"open"` as a substring or
differ only in case or surrounding whitespace.

**Validates: Requirements 6.2, 6.3, 6.5, 14.6**

### Property 2: Worker result pass-through

For any stdout string the Python_Worker posts back (including empty
strings, multi-line strings, and strings with unusual characters),
`PythonRunner.run()` resolves with an `stdout` value identical to what the
worker posted, with no truncation or transformation applied by the runner.

**Validates: Requirements 5.7**

### Property 3: Execution budget excludes load time

For any simulated Pyodide load delay `D >= 0` and any simulated execution
delay `E`, if `E` is less than 5000ms, `PythonRunner.run()` resolves
successfully regardless of how large `D` was, because the 5-second timer
only starts counting from the `execution-start` message, not from when
`init`/load began.

**Validates: Requirements 5.8, 5.9**

### Property 4: Progress round-trip and idempotent save

For any valid progress object (version, bootSeen, stickyDismissed,
hintLevel in 0-3, tutorialComplete, calmMode in any combination),
`deserializeProgress(serializeProgress(progress))` produces an object
equal to the original, and calling `saveProgress` twice with the same
object produces the same stored string as calling it once.

**Validates: Requirements 11.12, 11.13, 8.7**

### Property 5: Reset preserves Calm Mode only

For any valid progress object with arbitrary field values, resetting
progress produces a new progress object where `calmMode` equals the
original object's `calmMode` and every other field equals the default
value for a fresh game (bootSeen=false, stickyDismissed=false,
hintLevel=0, tutorialComplete=false).

**Validates: Requirements 11.8, 11.9**

### Property 6: Hint progression is monotonic and capped

For any number of Hint_Button activations `n >= 0`, the set of hint levels
displayed equals the prefix `{1, ..., min(n, 3)}` (empty when `n` is 0),
no previously displayed hint level is ever removed, and activations beyond
the third leave the displayed set and current level unchanged at `3`.

**Validates: Requirements 8.1, 8.2, 8.3, 8.4, 8.5**

### Property 7: Focus stays trapped while a modal dialog is open

For any sequence of Tab and Shift+Tab key presses, while the Sticky_Note
or Unlock_Dialog is open, focus after each key press is always one of the
dialog's own focusable elements, never an element outside the dialog.

**Validates: Requirements 3.6**

### Property 8: Calm Mode suppresses every registered scare

For any registered scare identifier and for any attempt to fire it while
Calm Mode is enabled, the scare produces no visual or audio effect.

**Validates: Requirements 10.2, 10.3**

### Property 9: Recent keystrokes suppress every registered scare

For any registered scare identifier, any keystroke time `t`, and any
attempt time `now` (read from an injected fake clock) with
`t <= now < t + 3000` ms, firing the scare produces no visual or audio
effect, regardless of the current Calm Mode value. For `now >= t + 3000`
with Calm Mode off and no later keystroke, the scare fires.

**Validates: Requirements 10.8**

### Property 10: Corrupt or missing saved data falls back to defaults

For any string that is not valid JSON, or is valid JSON missing one or
more required progress fields, `loadProgress` (backed by
`deserializeProgress`) returns the default progress object and never
throws.

**Validates: Requirements 11.10**

### Property 11: Calm Mode default follows reduced-motion preference

For any boolean value `r` reported by the reduced-motion media query, when
no saved Calm Mode setting exists, the computed default Calm Mode value
equals `r`.

**Validates: Requirements 10.6**

### Property 12: Tab in the Code_Box never inserts a tab character

For any existing Code_Box text content and cursor position, pressing Tab
leaves the text content byte-for-byte unchanged (no `\t` inserted) and
moves focus to the next control.

**Validates: Requirements 12.4**

### Property 13: Code_Box preserves arbitrary multi-line input

For any string containing one or more newline characters typed into the
Code_Box, the Code_Box's value equals that string exactly, with no
newlines collapsed, added, or otherwise altered.

**Validates: Requirements 4.4**

### Property 14: Run request forwards code unmodified

For any code string entered in the Code_Box, activating Run_Button (or
Ctrl+Enter) causes `PythonRunner.run()` to be called with that exact
string as its argument, with no trimming or escaping applied before it
reaches the worker message.

**Validates: Requirements 5.1**

### Property 15: Error feedback includes type, message, and line number

For any Python error payload with an arbitrary `errorType` and `message`,
the resulting Feedback_Message contains both the `errorType` and the
`message` text; additionally, for any `SyntaxError` payload carrying a
`lineNumber`, the Feedback_Message contains that line number.

**Validates: Requirements 7.2, 7.3**

### Property 16: Every Feedback_Message is announced verbatim

For any Feedback_Message text set by the game, the shared live region's
announced content equals that text exactly.

**Validates: Requirements 7.5**

### Property 17: Messages with a non-current run ID are ignored

For any sequence of Worker messages (`execution-start`, `result`, `error`,
`output-overflow`) in which each message carries an arbitrary `runId`,
including messages posted by a Worker that was terminated after a timeout or
overflow, the Python_Runner's pending `run()` promise, timer, and status are
affected only by messages whose `runId` equals the current run's id. Every
other message leaves them unchanged.

**Validates: Requirements 5.10, 5.16**

### Property 18: Output over the cap stops the run

For any stdout text written in any chunking, if its total length is at most
10,000 characters the run resolves with that text, and if its total length
exceeds 10,000 characters the run rejects with `output-overflow`, the worker
is terminated and replaced, and no `result` is delivered for that run. This
holds for the Worker-side counter and, independently, for the runner's
main-side guard when handed an oversized `result`.

**Validates: Requirements 5.16, 5.17**

### Property 19: Restart always re-enters loading and disables Run

For any run that ends in a timeout or an output overflow, the runner status
becomes `loading` immediately after the restart, the Run_Button's derived
disabled state is true for as long as the status is not `ready`, and it
becomes enabled only after the replacement Worker's `ready` message.

**Validates: Requirements 5.12, 5.14**


## Error Handling

| Failure | Detection | Handling |
|---|---|---|
| Pyodide fails to load (network/init error) | `Python_Worker` posts `init-error` or the Worker's own `onerror` fires | `Python_Runner` reports `load-error` status; UI shows "The laptop can't think right now. Check your connection and reload." and a retry button that calls `restart()` (Requirement 5.13) |
| Player code runs longer than 5s | `setTimeout` started at `execution-start` fires before a `result`/`error` message arrives | `Python_Runner` calls `worker.terminate()`, discards the stale worker, calls `restart()`, rejects the pending `run()` with `{ type: 'timeout' }`; UI shows "The laptop is stuck in a loop. Try again." and re-shows "Loading Python..." until the new worker is ready (Requirements 5.10-5.12) |
| Player code raises a Python exception | Worker catches the exception from `pyodide.runPython` and posts `{ type: 'error', errorType, message, lineNumber? }` | UI shows "The laptop is resisting you." followed by `errorType` and `message`; for `SyntaxError`, `lineNumber` is appended (Requirements 7.2-7.3) |
| Captured output exceeds 10,000 characters | Worker-side counter during capture posts `output-overflow`; the runner's main-side guard also checks any `result`/chunk length | Runner terminates the worker, calls `restart()`, rejects `run()` with `{ type: 'output-overflow' }`; UI shows "The laptop is overwhelmed. Try again." and "Loading Python..." with Run Code disabled until ready (Requirements 5.12, 5.16-5.17) |
| A stale worker's message arrives after it was already terminated/replaced | Every Worker message carries a `runId`; the runner compares it to its current run id and, for `ready`/`init-error`, to the current Worker instance | Non-matching messages are dropped before touching the promise, timer, or status, so a late message cannot double-resolve a run already settled by the timeout or overflow path |
| Browser cache is cold on a worker restart | Not detected separately | Pyodide is re-downloaded; the same `Loading Python...` state covers the longer wait (Requirement 5.18 is an expectation, not a guarantee) |
| Variables from an earlier run leak into the next | Prevented by construction | Each run uses a fresh globals dict that is destroyed afterward (Requirement 5.19) |
| localStorage is unavailable (disabled, quota, private mode) or contains unparseable/incomplete JSON | `loadProgress` wraps `JSON.parse` and shape validation in try/catch | Falls back to the default progress object; the game continues running from the Boot_Screen with defaults (Requirement 11.10); `saveProgress` failures are caught and silently ignored so a write failure never crashes the game |
| Audio playback blocked by the browser (autoplay policy) | `HTMLAudioElement.play()` rejects its promise | The fade from Lock_Screen to Placeholder_Desktop proceeds on schedule; the chime is simply skipped (Requirement 9.6) |
| Reset confirmed while a run is in flight | `resetProgress` is only reachable through a UI action gated behind the confirm dialog | Any in-flight `run()` promise is left to settle normally; the screen transition to Boot_Screen happens after confirmation regardless of pending Python execution, since the worker being torn down is not required for data reset (progress keys are independent of the worker lifecycle) |

## Testing Strategy

**Dual approach.** Unit/example tests cover fixed scenarios, static
content, and UI wiring. Property tests cover the modules with real,
generative input spaces, listed in Correctness Properties above.

**Property-based testing setup**

- Library: [fast-check](https://fast-check.dev/) for JavaScript, run under
  Node's built-in test runner (`node --test`) alongside plain `assert`
  based unit tests, matching the project's "no backend / no extra
  tooling" constraint and Requirement 14.7 (single command, no browser).
- Command: `package.json` has `"scripts": { "test": "node --test" }`, so
  `npm test` runs all `tests/*.test.js` files (Requirement 14.8). The
  Answer_Checker tests import only `answerChecker.js`, so they need neither
  fast-check nor any other install to be meaningful beyond the property test.
  A unit test reads `package.json` and asserts the `test` script equals
  `node --test`.
- Each property test runs a minimum of 100 iterations (fast-check's
  default `numRuns` is 100, which satisfies this without extra config;
  tests set it explicitly for clarity).
- Each test file includes a comment tag directly above the test matching
  the format `Feature: hallowin-phase1-intro, Property {number}: {property
  text}`, referencing the corresponding design property.
- Properties 2, 3, 7, 8, 9, 12, 13, 14, 15, 16, 17, 18, 19 exercise DOM/Worker-adjacent
  code through lightweight fakes (a fake `Worker` class with scripted
  `postMessage`/`onmessage` timing, a minimal JSDOM-free fake DOM node for
  focus-trap/live-region tests, or plain objects for the scares registry)
  so they still run under `node --test` without a real browser or Pyodide.
  Properties 1, 4, 5, 6, 10, 11 operate on fully pure functions
  (`answerChecker.js`, `progress.js` helpers, the hint state reducer) with
  no fakes needed.

**Unit/example tests** (`tests/*.test.js`, plain `node:assert` + `node --test`):

- Answer_Checker: the fixed accepted programs' outputs
  (`print("open")`, `print('open')`, `print("op" + "en")`, variable +
  print, triple-quoted), the fixed rejected outputs (`"Open"`, `"OPEN"`,
  `" open"`, `"open "`, `"opened"`, `""`, `"open\nopen"`), and the
  source-text-independence check (Requirements 6.4-6.6, 14.2-14.5).
- Boot_Screen: Escape/Enter skip behavior (Requirement 1.5).
- Sticky_Note: exact message text and line breaks, button presence, focus
  moves to the button on open, dismiss transitions to Tutorial_Problem
  (Requirements 3.2-3.5).
- Tutorial_Problem: Code_Box pre-filled value, focus on display, Ctrl+Enter
  equivalence to Run_Button (Requirements 4.2, 4.6, 5.2).
- Pyodide ready/loading UI states and init-error retry path (Requirements
  5.4-5.6, 5.13).
- Success path: chime call, exact success Feedback_Message, blocked-audio
  fallback, `tutorialComplete` save trigger (Requirements 9.1, 9.2, 9.5,
  9.6).
- Progress-driven routing on load: `bootSeen`, `stickyDismissed`,
  `tutorialComplete` each independently steering the initial screen
  (Requirements 11.1-11.5).
- Reset flow: confirmation prompt gating the actual clear (Requirement
  11.7).
- Edited-Code_Box keeps prior Feedback_Message visible until next run
  (Requirement 7.4).
- Incorrect-answer path: exact "Wrong password. The laptop stays locked."
  message and locked state (Requirement 7.1).
- Scare gate boundary examples with a fake clock: keystroke at t=0, scare at
  2999 ms suppressed, at 3000 ms allowed (Requirement 10.8).
- Overflow message text: "The laptop is overwhelmed. Try again." shown, then
  "Loading Python..." with Run Code disabled (Requirements 5.12, 5.17).
- Integration test (real Pyodide in a browser, run manually or in a browser
  test harness, not under `node --test`): run `x = 5`, then run `print(x)`
  and expect a `NameError`, and run `import math` then `print(math)` in a
  second run and expect a `NameError` (Requirement 5.19). Also a manual check
  that a second page load restarts Pyodide from the browser cache
  (Requirement 5.18).
- Worker-side cap: with a fake `setStdout` sink, writing exactly 10,000
  characters succeeds, and 10,001 triggers `output-overflow` (Requirement
  5.16).
- Calm Mode persistence trigger and load-time application ordering
  (Requirements 10.4, 10.5).

**Out of scope for both PBT and unit tests** (left to manual/visual QA per
the project's static-site nature): exact animation timings and durations
(1s/3s/2s), asset content and branding review, color contrast and
responsive layout at specific viewport sizes, and screen-reader manual
verification beyond the live-region content checks above.
