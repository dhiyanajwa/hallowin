# Design Document: hallowin-ending-polish

## Overview

This feature replaces the short texts and short sequences of both endings with longer, staged ones. It keeps the existing architecture: a pure reducer decides every step, and the Desktop turns each returned effect into one small DOM action.

- **Ending_A** ("Send the evidence"): `mira.txt` types the nine-paragraph letter. 2000 ms after the letter ends (or its window closes), the Atmosphere shows a message toast from `mira_hale`. 3000 ms later a black Title_Card shows the game title. 1500 ms later "She does." and a focused "Continue" button appear, and the Credits_Window (seven new lines) opens behind the card. "Continue" removes the card and focuses the credits.
- **Ending_B** ("Close the laptop"): the Sign_In_Toast stays as it is. 2000 ms after the choice an `unknown.txt` Notes window opens by itself and types three lines. The existing Ending_B_Screen appears at 8280 ms after the choice, now with the line "The laptop is off. The logins aren't." under the date.
- **Typing_Shortcut** (both endings): while a Typing_Window types, a click on its article or Enter with the article focused shows the full text at once. The Desktop adds one `click` and one `keydown` listener to the typed article when typing starts and removes them when typing ends. Both call the existing `finishTyping()`. For the letter this reports `typingDone` through the same one-time path as the last typed character. For `unknown.txt` it sends no reducer event, so the Ending_B_Screen keeps its time. There is no visible control.

The work touches these files, all additively except for the text and sequence changes that requirements.md lists:

| File | Change |
|---|---|
| `src/game/ending.js` | New texts and constants, `typedLines`, three new phases, new transitions. Still pure, no imports. |
| `src/os/desktop.js` | One shared typing helper with the Typing_Shortcut listeners, the Unknown_Window, the Title_Card, the Ending_B_Note, the `showMiraToast` option, and the new effects in `runEndingEffect`. |
| `src/os/atmosphere.js` | `showMiraToast({ silent })`, a shared message-toast builder, new text exports. |
| `src/main.js` | Passes `showMiraToast` to `mountRealDesktop`. |
| `styles/endings.css` | Title_Card, Continue_Button, Ending_B_Note, blank-line paragraphs, Mira_Toast width, fade guards. |
| `tests/endings.test.js` | Exactly the edits a to j of Requirement 14.2. |
| `tests/endingPolish.*.test.js`, `tests/endingPolish.fixture.js` | New tests (Requirements 15 and 16) and one shared fixture module. |
| `README.md`, `docs/manual-qa.md` | Updated descriptions and manual checks (Requirement 17). |

This feature adds no file under `assets/` and references only existing asset files. No Progress field, key, or version changes. `src/apps/notes.js` and `src/os/windowManager.js` are reused without edits.

### Findings from the code that shape the design

These come from reading the current sources and tests, not from outside research. No external library or API is new, so no web research was needed.

1. **The reducer already guards replays.** `send_evidence.exe` sends `open`, and `open` is accepted only in `idle`. Keeping the three new Ending_A phases out of `idle` until Continue gives Requirement 5.4 for free.
2. **`wm.open` with an existing id only focuses the window.** A replay must close the earlier window first. `openMiraMessage` already does this for `mira.txt`, with a `messageToken` so the old window's cleanup reports nothing. The design uses the same pattern for the Credits_Window and the Unknown_Window.
3. **`wm.open` always moves focus into the new window and announces "<title> opened".** The Credits_Window opens behind the Title_Card, and the Unknown_Window may open while a Puzzle_Dialog is open. The design opens both windows first and then puts focus where it belongs.
4. **The Notes_Renderer renders one `p.notes-article__line` per line and empty lines as empty paragraphs.** `MIRA_MESSAGE.split("\n")` gives nine text lines with eight `""` lines between them, so the Shown_Text rule of Requirement 1.2 holds with no renderer change. An empty `<p>` collapses to its 0.6em bottom margin, so a CSS rule gives each blank paragraph one line of height (Requirement 1.9).
5. **Re-rendering the article on every character would drop focus.** `renderNotes` replaces the content element's children. If the player had focused the article to scroll it, a re-render would lose that focus. The typing helper therefore updates the existing paragraphs in place and appends a new paragraph when a line break is typed.
6. **Node's mocked `tick(ms)` does not run timers that are scheduled by timers during the same tick** (see the `advance` helper comment in `tests/endings.test.js`). The `unknown` and `screen` timers are both scheduled at choice time, so the unchanged tests that call one `tick(SIGN_IN_HOLD_MS)` still see the Unknown_Window open and the Ending_B_Screen appear. Every self-scheduled chain (typing, `credits` → `titleCard` → `titleLine`) is driven by `advance` in the edited and new tests.
7. **`fireHook` already wraps optional callbacks in `try` and skips them after destroy.** `showMiraToast` goes through `fireHook`, which gives Requirements 2.14 and 11.3.
8. **The existing reducer property test (`tests/ending.reducer.property.test.js`) must stay green unchanged.** It counts `openCredits` effects for each accepted Ending_A, and its scheduler fires `schedule` jobs in random order. With the new chain `credits` → `titleCard` → `titleLine` → `openCredits`, every accepted Ending_A still reaches `openCredits` through timer jobs alone. That test never sends `continue`, so the run stays in `aContinue` afterwards, which breaks none of its assertions.
9. **The Typing_Shortcut needs no reducer change.** The shortcut on the letter reports the same `typingDone` event as the last typed character, which the reducer already accepts in `aTyping` (Requirement 1.11). The shortcut on `unknown.txt` sends nothing, and `bSignIn` already has the `screen` timer pending (Requirement 6.12).
10. **The article is already focusable, and the existing listeners stay unaffected.** `renderNotes` with `focusable: true` sets `tabindex="0"` and the `aria-label`, so Enter can target the article with no extra attribute. The Window_Manager raises and focuses a window on `pointerdown`, not `click`, and `src/main.js` counts keystrokes with one `document` `keydown` listener. A shortcut listener that never calls `stopPropagation` therefore changes neither (Assumption 12, Requirement 1.15).
11. **The fake DOM bubbles only through `parentNode`.** `FakeElement.dispatch` in `tests/fakeDom.js` walks the `parentNode` chain and never reaches the `doc` object. Tests that check "still reaches a document-level listener" put the stand-in listener on the topmost ancestor of the article and also check that `stopPropagation` was not called. `tests/fakeDom.js` stays unchanged.

### Key decisions

| Decision | Chosen | Alternatives | Why |
|---|---|---|---|
| Where the new steps live | New phases and timers in the reducer | Desktop-side `setTimeout` chain | Keeps every step testable without the DOM, and keeps `cancelAll` the only cancel path (Requirement 9). |
| One timer for the Ending_B_Screen | `SIGN_IN_HOLD_MS` = 8280 from the choice | Schedule the screen after typing ends | The screen time does not depend on early closes or Calm_Mode, and `tests/pythonNotes.dialogGuard.test.js` keeps its single `tick(SIGN_IN_HOLD_MS)`. |
| Typing render | Update paragraphs in place from `typedLines` | Re-render through `renderNotes` per character | Keeps focus and scroll position in the article. Requirement 8.3 allows both. |
| Escape before Continue | Desktop always sends `continue`, reducer ignores it in `aTitle` | Desktop checks a flag | One source of truth. The ignore is covered by `tests/endingPolish.reducer.test.js`. |
| `bSignIn` + `timer unknown` | Returns the same state object with one effect | New phase `bUnknown` | The phase does not change (Requirement 9.5), and the screen timer is already pending. |
| Blank-line height | `.notes-article--typed .notes-article__line:empty::before { content: "\200B"; }` | `min-height: 1lh`, or a renderer change | Works in every current browser, keeps `textContent` at `""`, and touches no other Notes window. |
| Mira_Toast DOM | Shared `buildMessageToast(sender, message)`; `buildCorvinToast` delegates to it | Copy the Corvin builder | No duplicated DOM code, and the Corvin DOM stays byte-for-byte the same. |
| Typing_Shortcut | One `click` and one `keydown` (Enter) listener on the typed article, added by `startTyping`, removed by the job's `detach`; both call the existing `finishTyping()` | A visible skip button; a document-level key listener; a new reducer event | Matches the user's instruction and Requirement 1.16 (no visible control). Listeners live only as long as the typing job, so a shortcut after typing does nothing (Requirements 1.13, 6.13). No new reducer event is needed (finding 9). |
| Reporting the end of the letter | The typing job carries `onDone`, called once by `completeJob` from either the last tick or `finishTyping` | A separate `ending('typingDone')` call in the shortcut handler | One code path for both ends, guarded by `job.done`, so `typingDone` is reported at most once (Requirement 1.12). For `unknown.txt`, `onDone` is a no-op, so `showEndingB`'s `finishTyping()` sends no event. |

## Architecture

### Module view

```mermaid
flowchart LR
  subgraph Pure
    E["src/game/ending.js<br/>reduceEnding, typedLines,<br/>texts and timings"]
  end
  subgraph Desktop["src/os/desktop.js"]
    EV["ending(type, payload)"]
    RUN["runEndingEffect(effect)"]
    TY["typing helper<br/>startTyping / stopTyping / finishTyping<br/>completeJob (onDone once)"]
    SC["Typing_Shortcut listeners<br/>click + keydown Enter<br/>on the typed article"]
    TC["Title_Card<br/>showTitleCard / showTitleLine / removeTitleCard"]
    EB["Ending_B_Screen<br/>showEndingB (+ note)"]
    T["endingTimers (Set)"]
  end
  WM["src/os/windowManager.js"]
  NR["src/apps/notes.js renderNotes"]
  AT["src/os/atmosphere.js<br/>showSignIn, showMiraToast"]
  LR["Live_Region (announce)"]
  MAIN["src/main.js"]

  EV -->|"state, event"| E
  E -->|"{ state, effects }"| RUN
  RUN --> TY
  RUN --> TC
  RUN --> EB
  RUN -->|"schedule"| T
  T -->|"ending('timer', { name })"| EV
  TY --> T
  TY --> NR
  TY -->|"attach / detach"| SC
  SC -->|"finishTyping()"| TY
  PL["Player"] -->|"click / Enter on the article"| SC
  TY -->|"onDone: ending('typingDone') for mira.txt only"| EV
  RUN --> WM
  RUN -->|"opts.showMiraToast / showSignInToast"| MAIN
  MAIN --> AT
  RUN --> LR
  AT --> LR
```

The Desktop is the only module with side effects. `ending.js` stays import-free, so `tests/late.static.test.js` and the new static test keep passing.

### Ending_A timeline (not a Reduced_Ending)

```mermaid
sequenceDiagram
  participant P as Player
  participant D as Desktop
  participant R as reduceEnding
  participant A as Atmosphere
  P->>D: "Send the evidence"
  D->>R: choose A (reduced false)
  R-->>D: save, closeChoice, reportChoice, openMessage(instant false)
  D->>D: open mira.txt, announce letter once, type 1 char / 40 ms, attach shortcut listeners
  opt Typing_Shortcut while typing
    P->>D: click on the article, or Enter with the article focused
    D->>D: finishTyping: full letter, clear typing timer, detach listeners
  end
  D->>R: typingDone once (last char or shortcut), or messageClosed
  R-->>D: stopTyping, schedule credits 2000
  D->>R: timer credits
  R-->>D: showMiraToast(silent), schedule titleCard 3000
  D->>A: showMiraToast({ silent: silent || isCalm() })
  D->>R: timer titleCard
  R-->>D: showTitleCard(fade true), schedule titleLine 1500
  D->>D: card in Desktop_Root, focus card, inert, onDialogOpen, announce title
  D->>R: timer titleLine
  R-->>D: openCredits, showTitleLine
  D->>D: open Credits behind card, add "She does." + Continue, announce, focus Continue
  P->>D: Continue (click, Enter, Space, or Escape)
  D->>R: continue
  R-->>D: removeTitleCard
  D->>D: remove card, end inert, onDialogClose, focus Credits_Window
```

For a Reduced_Ending, `openMessage` is instant and the reducer schedules `credits` at choice time, as today. Everything after that is the same except `fade: false`.

### Ending_B timeline

| Time after the choice | What happens | Source |
|---|---|---|
| 0 ms | save, close dialog, report, Sign_In_Toast (silent for a Reduced_Ending), schedule `unknown` and `screen` | `choose` B |
| 2000 ms (`UNKNOWN_DELAY_MS`) | Unknown_Window opens, announces the full note, types (or shows it at once for a Reduced_Ending) | `timer unknown` |
| 2000 + 82 × 40 = 5280 ms | Typing ends (no reducer event) | typing helper |
| any time while typing | Typing_Shortcut: the full note shows at once, the typing timer and listeners go away, no reducer event, the `screen` timer stays | shortcut listeners → `finishTyping()` |
| 8280 ms (`SIGN_IN_HOLD_MS`) | Typing is finished at once if still running; Ending_B_Screen with the Ending_B_Note | `timer screen` |

### Ending_Reducer state machine

```mermaid
stateDiagram-v2
  [*] --> idle
  idle --> choice: open
  choice --> idle: cancel
  choice --> aTyping: choose A (not reduced)
  choice --> aWaitCredits: choose A (reduced)
  choice --> bSignIn: choose B
  aTyping --> aWaitCredits: typingDone / messageClosed
  aWaitCredits --> aToast: timer credits
  aToast --> aTitle: timer titleCard
  aTitle --> aContinue: timer titleLine
  aContinue --> idle: continue
  bSignIn --> bSignIn: timer unknown
  bSignIn --> bScreen: timer screen
  bScreen --> idle: tryAgain
  idle --> destroyed: destroy
  choice --> destroyed: destroy
  aTyping --> destroyed: destroy
  aWaitCredits --> destroyed: destroy
  aToast --> destroyed: destroy
  aTitle --> destroyed: destroy
  aContinue --> destroyed: destroy
  bSignIn --> destroyed: destroy
  bScreen --> destroyed: destroy
```

## Components and Interfaces

### 1. `src/game/ending.js` (pure)

New and changed exports. Every existing export keeps its name.

```js
// Mira's letter: nine paragraphs, one blank line between two (R1.2).
export const MIRA_LETTER_LINES = Object.freeze([ /* the nine Glossary lines */ ]);
export const MIRA_MESSAGE = MIRA_LETTER_LINES.join("\n\n");   // changed text

export const TITLE_SECOND_LINE = "She does.";
export const CONTINUE_LABEL = "Continue";

export const CREDITS_LINES = Object.freeze([ /* the seven Glossary lines */ ]);

export const UNKNOWN_TITLE = "unknown.txt";
export const UNKNOWN_LINES = Object.freeze([
  "Good choice.",
  "Some things are better left closed.",
  "She was never really here anyway.",
]);
export const UNKNOWN_TEXT = UNKNOWN_LINES.join("\n");            // 82 characters

export const ENDING_B_NOTE = "The laptop is off. The logins aren't.";

// Timings (R9.2)
export const TYPE_INTERVAL_MS = 40;                               // unchanged
export const CREDITS_DELAY_MS = 2000;   // unchanged value: letter end -> Mira_Toast
export const TITLE_CARD_DELAY_MS = 3000; // Mira_Toast -> Title_Card
export const TITLE_LINE_DELAY_MS = 1500; // Title_Card -> "She does."
export const ENDING_A_CREDITS_MS =
  CREDITS_DELAY_MS + TITLE_CARD_DELAY_MS + TITLE_LINE_DELAY_MS;  // 6500
export const UNKNOWN_DELAY_MS = 2000;   // choice -> Unknown_Window
export const UNKNOWN_HOLD_MS = 3000;    // typing end -> Ending_B_Screen
export const SIGN_IN_HOLD_MS =
  UNKNOWN_DELAY_MS + UNKNOWN_TEXT.length * TYPE_INTERVAL_MS + UNKNOWN_HOLD_MS; // 8280
export const FADE_MS = 1500;                                      // unchanged

// The lines typed so far: typedPrefix(text, count).split("\n"), or [""] (R8.3, R8.4).
export function typedLines(text, count) { ... }

// The seven Credits_Lines as a new array; any argument is ignored (R4.2).
export function creditsLines() { return [...CREDITS_LINES]; }
```

Notes on the texts:

- Every apostrophe in the source is the straight `'` (U+0027). The signature line starts with `"\u2014 "` and the Credits line 2 uses `" \u00B7 "` between topics. Writing these two code points as escapes in the source makes the static text test easy to read and avoids editor substitutions.
- The internal `CREDITS_FICTION_LINE` constant can stay; `"All characters are fictional."` is now Credits line 6.
- `MIRA_TITLE`, `CREDITS_TITLE`, `ENDING_B_TIME`, `ENDING_B_DATE`, `CHOICE_*`, `ENDING_CHOICES`, `typedPrefix`, `createEndingState`, and `reduceEnding` keep their names and signatures.

`typedLines` contract:

```js
export function typedLines(text, count) {
  if (typeof text !== "string") return [""];
  if (typeof count !== "number" || !Number.isFinite(count)) return [""];
  return typedPrefix(text, count).split("\n");
}
```

`typedPrefix` is unchanged. It treats `Infinity` as "everything", while `typedLines` returns `[""]` for `±Infinity` because Requirement 8.4 asks for that. Property 2 therefore quantifies over finite counts and `NaN` (where both functions give empty text), and an example test covers `±Infinity` and non-number counts.

Reducer changes:

- `PHASES` gains `"aToast"`, `"aTitle"`, and `"aContinue"`.
- `choose` for B adds `{ type: "schedule", name: "unknown", ms: UNKNOWN_DELAY_MS }` between `showSignIn` and the `screen` schedule. The `screen` schedule now uses the new `SIGN_IN_HOLD_MS` (8280).
- `step` gets one small branch per new row of the Requirement 9.5 table:

| Phase | Event | Next | Effects |
|---|---|---|---|
| `aWaitCredits` | `timer` `credits` | `aToast` | `{ type: "showMiraToast", silent: reduced }`, `{ type: "schedule", name: "titleCard", ms: TITLE_CARD_DELAY_MS }` |
| `aToast` | `timer` `titleCard` | `aTitle` | `{ type: "showTitleCard", fade: !reduced }`, `{ type: "schedule", name: "titleLine", ms: TITLE_LINE_DELAY_MS }` |
| `aTitle` | `timer` `titleLine` | `aContinue` | `{ type: "openCredits" }`, `{ type: "showTitleLine" }` |
| `aContinue` | `continue` | `idle` | `{ type: "removeTitleCard" }` |
| `bSignIn` | `timer` `unknown` | `bSignIn` (same state object) | `{ type: "openUnknown", instant: reduced }` |

- `destroy` is already accepted from every phase except `destroyed`, so the three new phases need no extra code.
- `reduceEnding` keeps its outer `try`, its `isEndingState` check, and its "null means ignore" rule. Every pair outside the table returns the same state object and `[]`.

To keep functions small, the Ending_A timer steps live in one helper:

```js
// Ending_A after the letter: credits -> toast -> title card -> title line (R9.5).
function stepEndingATimer(state, name) { ... } // returns { state, effects } or null
```

### 2. Desktop ending effects (`src/os/desktop.js`)

New option, documented in the header comment next to `showSignInToast`:

```text
//   showMiraToast({ silent })   shows the Mira_Toast during Ending_A (optional)
```

New imports from `ending.js`: `TITLE_SECOND_LINE`, `CONTINUE_LABEL`, `UNKNOWN_TITLE`, `UNKNOWN_TEXT`, `ENDING_B_NOTE`, `typedLines`. `GAME_TITLE` is already imported from `boot.js`.

`runEndingEffect` gets five new cases. The existing cases keep their order and behavior:

```js
case 'showMiraToast': fireHook('showMiraToast', { silent: effect.silent === true || isCalm() }); break;
case 'showTitleCard': showTitleCard(effect.fade === true); break;
case 'showTitleLine': showTitleLine(); break;
case 'removeTitleCard': removeTitleCard({ report: true }); break;
case 'openUnknown': openUnknownWindow(effect.instant === true); break;
```

#### 2a. Shared typing helper

One typing job at a time (Requirement 8.5). It replaces `typeNext` and the `typingTimer` variable. `stopTyping` keeps its name because the `stopTyping` effect calls it. The Typing_Shortcut is part of the job: its two listeners are added when the job starts and removed when the job ends, so they exist only while text types.

```js
let typing = null; // the one running typing job (see Data Models), or null

// Starts typing `text` into `article`, one character per TYPE_INTERVAL_MS (R8.5).
// Adds the Typing_Shortcut listeners for as long as the job runs (R1.10, R6.11).
function startTyping(article, text, onDone) {
  stopTyping();
  const job = { article, text, count: 0, timer: null, onDone, done: false, detach: () => {} };
  typing = job;
  attachShortcut(job);
  typeLater(job);
}

// Schedules the next character through an Ending_Timer.
function typeLater(job) { job.timer = endingLater(() => typeStep(job), TYPE_INTERVAL_MS); }

// Shows one more character; ends the job after the last one (R1.6, R8.2).
function typeStep(job) {
  if (typing !== job) return;
  job.timer = null;
  job.count += 1;
  showTyped(job.article, job.text, job.count);
  if (job.count < job.text.length) return typeLater(job);
  completeJob(job);
}

// Ends a job that reached its full text: no timer, no listeners, onDone once (R1.12).
function completeJob(job) {
  if (job.done) return;
  job.done = true;
  if (typing === job) typing = null;
  clearJobTimer(job);
  job.detach();
  job.onDone();
}

// Stops the current job without reporting an end: early close, replay, destroy (R1.7, R6.6).
function stopTyping() {
  const job = typing;
  if (!job) return;
  typing = null;
  job.done = true;
  clearJobTimer(job);
  job.detach();
}

// Shows the full text at once and ends the job through completeJob (R1.10, R6.7, R6.11).
// Does nothing when no job runs (R1.13, R6.13). Never announces (R1.14, R6.14).
function finishTyping() {
  const job = typing;
  if (!job) return;
  job.count = job.text.length;
  showTyped(job.article, job.text, job.count);
  completeJob(job);
}

// clearTimeout(job.timer) and endingTimers.delete(job.timer) when a timer is pending.
function clearJobTimer(job) { ... }

// Adds one click and one Enter keydown listener to job.article; sets job.detach (R1.15).
function attachShortcut(job) { ... }

// Sets the article paragraphs to typedLines(text, count) and scrolls to the end (R1.8, R8.3).
function showTyped(article, text, count) { syncLines(article, typedLines(text, count)); scrollToEnd(article); }

// Updates paragraph text in place; appends a p.notes-article__line per new line.
function syncLines(article, lines) { ... }

// article.scrollTop = article.scrollHeight when both exist (fake DOM safe).
function scrollToEnd(article) { ... }
```

`attachShortcut(job)` in detail:

```js
function attachShortcut(job) {
  const article = job.article;
  if (!article || typeof article.addEventListener !== 'function') return; // custom renderer
  // A click on the article or one of its paragraphs; propagation is kept (R1.15).
  const onClick = () => { if (typing === job) finishTyping(); };
  // Enter only, only when the article itself is the target and has focus (R1.17).
  const onKey = (e) => {
    if (!e || e.key !== 'Enter') return;
    if (e.target !== article || doc.activeElement !== article) return;
    if (typing !== job) return;
    e.preventDefault(); // no stopPropagation: main.js and the Window_Manager still see it
    finishTyping();
  };
  article.addEventListener('click', onClick);
  article.addEventListener('keydown', onKey);
  job.detach = () => {
    article.removeEventListener('click', onClick);
    article.removeEventListener('keydown', onKey);
    job.detach = () => {};
  };
}
```

How the shortcut meets the requirements:

- **One end report for the letter.** The Mira job's `onDone` is `() => ending('typingDone')`. Both ends of the letter, the last tick and `finishTyping`, go through `completeJob`, and `job.done` lets `onDone` run only once (Requirements 1.11, 1.12). The reducer then emits `stopTyping`, which finds `typing === null` and does nothing. The `credits` timer starts at the moment of the shortcut, so the later steps keep their normal delays measured from it.
- **No event for `unknown.txt`.** The Unknown job's `onDone` is `() => {}`. A shortcut, the last tick, or `showEndingB`'s `finishTyping()` call therefore send no reducer event, and the `screen` timer that was scheduled at choice time stays pending (Requirements 6.7, 6.12).
- **Early close is not an end.** `stopTyping` marks the job done, clears its timer, and detaches the listeners, but it never calls `onDone`. An early close of the letter reports only `messageClosed`, through the token-guarded cleanup (Requirement 1.7).
- **Nothing after the end.** The listeners are removed as soon as the job ends, by any path. A click or Enter after typing ended, after an earlier shortcut, or after the window closed reaches no shortcut listener, so text, timers, reducer state, and the Live_Region stay unchanged (Requirements 1.13, 6.13). The `typing === job` checks guard the rare case of an event already being dispatched while the job ends.
- **Reduced_Ending.** The instant path never calls `startTyping`, so no job and no listener exist, and the shortcut does nothing (Requirements 1.13, 6.13). For a reduced Ending_A, the reducer already schedules `credits` at choice time (Requirement 9.5, `choose` A reduced), so the Desktop reports no `typingDone` there. That keeps "at most once" true. A `typingDone` in `aWaitCredits` would be ignored by the reducer anyway.
- **Enter without article focus.** The listener sits on the article, so an Enter on the title bar or anywhere else never reaches it. An Enter dispatched on a child paragraph fails the `e.target` check. The typing keeps running and the key behaves as before (Requirement 1.17).
- **Focusability.** The article already has `tabindex="0"` and `aria-label` from `renderNotes` with `focusable: true` (finding 10). The design adds no attribute and moves no focus. A mouse click on the article focuses it the usual browser way. The Window_Manager raise on `pointerdown` is untouched.
- **Player action, not a Scare_Keystroke.** The handlers call `finishTyping()` and, for Enter, `preventDefault()`. They call no `noteKeystroke`, dispatch no event, and never call `stopPropagation`. The existing `document` `keydown` listener in `src/main.js` counts that Enter for the Scare_Gate as it counts every key today (Assumption 12, Requirement 1.15). No new hint text or control appears (Requirement 1.16).
- **Announcements.** `openMiraMessage` and `openUnknownWindow` announce the Final_Text once, right after `wm.open` and before `startTyping`. `finishTyping` and `completeJob` never call `announce`, so the shortcut adds no announcement (Requirements 1.5, 1.14, 6.5, 6.14).

Rules the helper keeps:

- It only sets `textContent` and appends `<p>` elements. It never dispatches events and never calls `noteKeystroke` (Requirement 8.1). The Typing_Shortcut handlers follow the same rule.
- `syncLines` reuses existing paragraphs, so a focused article keeps focus. It removes surplus paragraphs, which never happens during normal typing because the line count only grows.
- `syncLines` and `scrollToEnd` do nothing when the article is not an element (for example a test renderer that returns `undefined`). This matches today's `firstParagraph` guard.
- The first character appears `TYPE_INTERVAL_MS` after the window opens, as today. That keeps the per-character loop of the edited test g exact.

#### 2b. Typed Notes windows

One small helper opens a Notes window whose text may type, so both endings share it:

```js
// Opens a Notes window for `text`: full at once, or empty and typed (R1.1, R6.1).
// Returns the article. `onClose` runs from the window's render cleanup.
function openTypedNotesWindow({ id, title, text, instant, onClose }) { ... }
```

It calls `wm.open` with a `render` that calls `renderNotesFn(contentEl, { lines: typedLines(text, instant ? text.length : 0), handwriting: false, focusable: true, label: title, doc })`, adds the class `notes-article--typed` to the returned article when it has a `classList`, and returns `onClose` as the cleanup.

`openMiraMessage(instant)` (changed):

1. `stopTyping()`; `token = ++messageToken`.
2. Close an earlier `file:mira.txt` and an earlier `ending:credits` with `wm.close`. The old Mira cleanup sees an old token and reports nothing. The Credits cleanup returns nothing (Requirement 5.2).
3. Open the window through `openTypedNotesWindow`. Its `onClose` sends `messageClosed` only when `token === messageToken`, as today (Requirement 1.7).
4. `announce(MIRA_MESSAGE)` once (Requirement 1.5). This happens before typing starts, so no later step, including a Typing_Shortcut, announces again (Requirement 1.14).
5. If not instant, `startTyping(article, MIRA_MESSAGE, () => ending('typingDone'))`. This also adds the Typing_Shortcut listeners. If instant, no job starts, no listener is added, and no `typingDone` is reported, because the reducer already scheduled `credits` at choice time.

`openUnknownWindow(instant)` (new):

1. `token = ++unknownToken`. Close an earlier `file:unknown.txt` (Requirement 6.9).
2. Remember `doc.activeElement` when a Desktop_Dialog is open.
3. Open through `openTypedNotesWindow` with id `file:unknown.txt` and title `UNKNOWN_TITLE`. Its `onClose` calls `stopTyping()` only when `token === unknownToken` and the current job belongs to this article (Requirement 6.6). `stopTyping` also removes the Typing_Shortcut listeners. It sends no reducer event.
4. `announce(UNKNOWN_TEXT)` once (Requirement 6.5), before typing starts, so a Typing_Shortcut adds no announcement (Requirement 6.14).
5. If a Desktop_Dialog was open, put focus back on the remembered element, so a Puzzle_Dialog keeps focus.
6. If not instant, `startTyping(article, UNKNOWN_TEXT, () => {})`. The no-op `onDone` means neither the last tick, a Typing_Shortcut, nor `showEndingB`'s `finishTyping()` sends a reducer event, and the `screen` timer stays pending (Requirement 6.12). If instant, no job and no listener exist.

`openCreditsWindow()` (changed): closes an earlier `ending:credits` if one is still open, then opens it with `lines: creditsLines()`. The Credits_Window is not typed and gets no `notes-article--typed` class.

#### 2c. Title_Card

State: `let titleCard = null; // { el, trap, inner, continueBtn } while the Title_Card is shown`.

`desktopDialogOpen()` becomes `Boolean(activeDialog || endingB || titleCard)` (Requirement 3.11).

DOM:

```html
<div class="title-card title-card--fade" role="dialog" aria-modal="true"
     aria-labelledby="title-card-title" tabindex="-1">
  <div class="title-card__inner">
    <p id="title-card-title" class="title-card__title">Searching for the Developer That Doesn't Exist</p>
    <!-- added by showTitleLine: -->
    <p class="title-card__second">She does.</p>
    <button type="button" class="title-card__continue">Continue</button>
  </div>
</div>
```

`showTitleCard(fade)`:

1. Return if a Title_Card exists.
2. Build the card (class `title-card title-card--fade` when `fade`, else `title-card`) and append it to the Desktop_Root `element`, like the Ending_B_Screen.
3. Add a `keydown` listener: `Escape` sends `ending('continue')`. The reducer ignores it in `aTitle`, so Escape does nothing before Continue exists (Requirement 3.9).
4. `createFocusTrap(el, { doc })`. With no focusable child the trap blocks Tab, so focus stays on the card (Requirement 3.2).
5. `wm.setInert(true)`, focus the card, `announce(GAME_TITLE)`, `fireHook('onDialogOpen')`, `setCountdownDialog(true)`.

`showTitleLine()`:

1. Return if there is no card or the line already exists.
2. Append the second line and the Continue_Button. The button's `click` sends `ending('continue')`. A native `<button>` gives Enter and Space activation (Requirement 12.3).
3. `announce(TITLE_SECOND_LINE)`, then focus the Continue_Button.

The reducer emits `openCredits` before `showTitleLine`, so the Credits_Window has opened, and `wm.open` has moved focus into it, before `showTitleLine` moves focus to Continue (Requirement 3.5). The "Credits opened" announcement comes before "She does.", so "She does." is the last text in the Live_Region.

`removeTitleCard({ report })`:

1. Return if there is no card. Set `titleCard = null`, release the trap, remove the element.
2. `wm.setInert(desktopDialogOpen())`, so an Unlock_Dialog that is still open stays modal.
3. With `report`: `setCountdownDialog(false)`, `fireHook('onDialogClose')`, then move focus. If another Desktop_Dialog is still open, focus its first focusable element (`getFocusable(dialogLayer)[0]`). Otherwise, if `ending:credits` is open, call `wm.focus(CREDITS_WINDOW_ID)`, which focuses the credits article. Otherwise call `focusIconGrid()` (Requirements 3.8 and 3.12).

`cancelEnding()` also calls `removeTitleCard({ report: false })`, so destroy and Reset remove the card with no callbacks (Requirement 11.1).

#### 2d. Ending_B_Screen additions

`showEndingB(fade)` keeps its current code and adds three things:

1. `finishTyping()` first, so a running Unknown_Window shows its full text, no typing timer stays pending, and its Typing_Shortcut listeners are removed (Requirement 6.7). The Unknown job's `onDone` is a no-op, so this call sends no reducer event while the reducer is handling `timer screen`. If the job already ended (typing finished, a shortcut, an early close, or a Reduced_Ending), `finishTyping()` does nothing. The only job that can run in `bSignIn` is the Unknown job, because `open` is accepted only in `idle`, so no letter job can be running here.
2. The Ending_B_Note `<p id="ending-b-note" class="ending-b__note">` with `ENDING_B_NOTE`, appended between the date and "Try again".
3. `aria-describedby="ending-b-note"` on the screen element.

Role, label, classes, focus, trap, inert state, `onDialogOpen`, Escape, and "Try again" do not change (Requirements 7.4 and 7.5).

#### 2e. Cancellation

`cancelEnding()` (run by the `cancelAll` effect from `destroy` or Reset) does:

1. `stopTyping()`, which clears the typing timer and removes the Typing_Shortcut listeners without calling `onDone`, then clear every other timer in `endingTimers`.
2. `messageToken += 1` and `unknownToken += 1`, so window cleanups that run later (for example from `wm.destroy()`) send nothing.
3. `removeTitleCard({ report: false })` and `removeEndingB({ report: false })`.

`destroy()` already runs `ending('destroy')` before `wm.destroy()`, and `onReset` already runs `ending('destroy')` before the reset continues. Neither needs changes. After `destroy`, `ending()` drops every event but `destroy`, `runEndingEffect` drops every effect but `cancelAll`, and `fireHook` does nothing, so no timer, close, or click can change anything (Requirement 11.3). The Typing_Shortcut listeners were removed by step 1, so a click or Enter on a leftover article does nothing either.

### 3. Atmosphere (`src/os/atmosphere.js`)

New exports:

```js
export const MIRA_SENDER = 'mira_hale';
export const MIRA_TOAST_MESSAGE = 'See you on the team page.';
export const MIRA_TOAST_ANNOUNCEMENT = `${MIRA_SENDER}: ${MIRA_TOAST_MESSAGE}`;
```

Builder refactor, with the same DOM for Corvin:

```js
// Message Toast: sender above the message, role="group", named "Message from <sender>".
function buildMessageToast(sender, message) { ... } // body of today's buildCorvinToast
function buildCorvinToast(message = CORVIN_MESSAGE) { return buildMessageToast(CORVIN_SENDER, message); }
```

New method, returned next to `showSignIn`:

```js
// Mira_Toast for Ending_A. Story text: no Scare_Gate, shown in Calm_Mode (R2.3, R2.4).
// The Desktop passes `silent: true` for a Reduced_Ending or when Calm_Mode is on.
function showMiraToast({ silent = false } = {}) {
  if (destroyed || !toastHost) return false;
  clearEffect();
  mountToast(buildMessageToast(MIRA_SENDER, MIRA_TOAST_MESSAGE), 'mira', MIRA_TOAST_ANNOUNCEMENT, !silent);
  return true;
}
```

`mountToast` already gives the single slot, the replacement of a visible toast, one announcement, the optional sound, and the 8000 ms close. The existing `onCalmModeChange((on) => { if (on) cancel(); })` removes the Mira_Toast like every other toast (Requirement 2.10). `destroy()` already clears the slot, and the `destroyed` check makes later calls return `false` (Requirement 2.11). `visibleToastKind()` can now also return `'mira'`. No existing kind, scare name, or export changes.

### 4. Wiring (`src/main.js`)

One new line next to the Sign_In_Toast wiring:

```js
// Ending_A's Mira_Toast: story text, shown even in Calm_Mode, silent there (R2.13).
showMiraToast: (o) => atmosphere && atmosphere.showMiraToast(o),
```

`onEndingChosen` already calls `atmosphere.cancel()` at choice time, before the Mira_Toast is requested 2000 ms or more later, so the two do not conflict.

### 5. Styles (`styles/endings.css`)

All new rules go in this file. Every `font-size` is 1rem or larger. Colors reuse the Ending_B_Screen palette.

| Selector | Rule summary | Contrast |
|---|---|---|
| `.title-card` | `position: fixed; inset: 0; z-index: 10000; display: flex; align-items: center; justify-content: center; background: #000; color: #f2f5fa; text-align: center; font-size: 1rem;` | #f2f5fa on #000 ≈ 18:1 |
| `.title-card:focus` | `outline: none;` (the card itself is a focus target, not a control) | n/a |
| `.title-card__inner` | column flex, `gap: 16px`, `max-width: min(40rem, calc(100vw - 48px))` | n/a |
| `.title-card__title` | `margin: 0; font-size: 2rem; font-weight: 300; line-height: 1.2;` | ≈ 18:1 |
| `.title-card__second` | `margin: 0; font-size: 1.5rem;` | ≈ 18:1 |
| `.title-card__continue` | Same look as `.ending-b__retry`: `font-size: 1rem`, `#f2f5fa` text and 1px border on `#000` | ≈ 18:1 |
| `.title-card__continue:focus-visible` | `outline: 3px solid var(--focus); outline-offset: 2px;` (same ring as Notes and toasts) | visible ring |
| `.ending-b__note` | `margin: 8px 0 0; font-size: 1.125rem; color: #f2f5fa;` | ≈ 18:1 |
| `.notes-article--typed .notes-article__line:empty::before` | `content: "\200B";` gives each blank paragraph one line box | n/a |
| `.toast--message` | Reused as is for the Mira_Toast (≈ 15:1, 1rem) | ≈ 15:1 |
| `.title-card--fade`, `.title-card--fade .title-card__second` | `animation: ending-b-fade 1.5s ease-in both;` (reuses the existing keyframes) | n/a |
| `.calm-mode .title-card--fade`, `.calm-mode .title-card--fade .title-card__second` | `animation: none;` | n/a |
| `@media (prefers-reduced-motion: reduce)` with the same two selectors | `animation: none;` | n/a |

The fade has two guards. The reducer sends `fade: false` for a Reduced_Ending. The CSS guards also stop the fade when Calm_Mode or Reduced_Motion turns on after the choice (Requirement 3.7, assumption 11).

At 1280×720 the title line wraps to at most two lines inside the 40rem column, and the Ending_B_Note fits on one line. Nothing scrolls.

## Data Models

### Ending_Reducer state

```ts
type Phase =
  | "idle" | "choice" | "aTyping" | "aWaitCredits"
  | "aToast" | "aTitle" | "aContinue"          // new
  | "bSignIn" | "bScreen" | "destroyed";
type EndingState = { phase: Phase; choice: "A" | "B" | null; reduced: boolean };
```

`createEndingState()` still returns `{ phase: "idle", choice: null, reduced: false }`.

### Events

```ts
type EndingEvent =
  | { type: "open" } | { type: "cancel" }
  | { type: "choose"; choice: "A" | "B"; reduced: boolean }
  | { type: "typingDone" } | { type: "messageClosed" }
  | { type: "timer"; name: "credits" | "titleCard" | "titleLine" | "unknown" | "screen" }
  | { type: "continue" }                                   // new
  | { type: "tryAgain" } | { type: "destroy" };
```

### Effects

```ts
type EndingEffect =
  | { type: "openChoice" } | { type: "closeChoice" }
  | { type: "save"; choice: "A" | "B" } | { type: "reportChoice"; choice: "A" | "B" }
  | { type: "openMessage"; instant: boolean } | { type: "stopTyping" }
  | { type: "schedule"; name: string; ms: number } | { type: "openCredits" }
  | { type: "showSignIn"; silent: boolean }
  | { type: "showEndingB"; fade: boolean } | { type: "removeEndingB" } | { type: "cancelAll" }
  | { type: "showMiraToast"; silent: boolean }             // new
  | { type: "showTitleCard"; fade: boolean }               // new
  | { type: "showTitleLine" }                              // new
  | { type: "removeTitleCard" }                            // new
  | { type: "openUnknown"; instant: boolean };             // new
```

### Desktop runtime state (never saved)

| Variable | Meaning |
|---|---|
| `endingState` | Current reducer state. |
| `endingTimers: Set` | Every pending Ending_Timer (schedule timers and the typing timer). |
| `typing: TypingJob \| null` | The one running typing job (shape below). |
| `messageToken`, `unknownToken` | Only the newest Mira or Unknown window reacts to its close. |
| `titleCard: { el, trap, inner, continueBtn } \| null` | The shown Title_Card. |
| `endingB: { el, trap } \| null` | The shown Ending_B_Screen (unchanged). |

### Typing job

```ts
type TypingJob = {
  article: Element | undefined; // the typed Notes article (undefined for a custom renderer)
  text: string;                 // the Final_Text: MIRA_MESSAGE or UNKNOWN_TEXT
  count: number;                // characters shown so far, 0..text.length
  timer: TimeoutId | null;      // the pending typing Ending_Timer, also in endingTimers
  onDone: () => void;           // mira.txt: () => ending('typingDone'); unknown.txt: () => {}
  done: boolean;                // true once the job ended by any path; onDone runs at most once
  detach: () => void;           // removes the click and keydown shortcut listeners
};
```

| Path that ends a job | Sets `done` | Clears timer | Detaches listeners | Calls `onDone` |
|---|---|---|---|---|
| Last typed character (`typeStep` → `completeJob`) | yes | yes | yes | yes, once |
| Typing_Shortcut (`finishTyping` → `completeJob`) | yes | yes | yes | yes, once |
| `showEndingB` (`finishTyping` → `completeJob`) | yes | yes | yes | yes (Unknown job: no-op) |
| Early window close, replay, `stopTyping` effect (`stopTyping`) | yes | yes | yes | no |
| `destroy` or Reset (`cancelEnding` → `stopTyping`) | yes | yes | yes | no |

### Window ids and titles

| Window | id | title | Typed |
|---|---|---|---|
| Mira_Message_Window | `file:mira.txt` | `mira.txt` | yes, unless a Reduced_Ending |
| Unknown_Window | `file:unknown.txt` | `unknown.txt` | yes, unless a Reduced_Ending |
| Credits_Window | `ending:credits` | `Credits` | no |

### Shown_Text model

For a Typing_Window with Final_Text `F` after `n` typed characters, the paragraphs are `typedLines(F, n)`. So the Shown_Text (paragraph texts joined by `"\n"`) equals `typedPrefix(F, n)`. For the letter, the nine text lines sit at even indexes 0 to 16 and the eight blank lines at odd indexes, 17 paragraphs in total when complete.

### Persistence

Nothing new is stored. The only save stays the existing `persist({ endingChosen })` from the `save` effect, once per accepted choice. `PROGRESS_VERSION` and the Progress keys do not change. No typing position, card state, or window list reaches localStorage (Requirements 11.4 and 11.5).

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

The prework sorted every acceptance criterion. Most criteria are fixed texts, fixed timings, or DOM attributes, so they become example tests (Requirement 15). Four groups vary with input and gain from random inputs:

- the reducer over any start state and any event sequence (Requirements 5.3, 5.4, 9.6, 9.7, 9.8);
- `typedLines` over any text and count (Requirements 8.3, 8.4);
- the Shown_Text of a Typing_Window over any timeline of time advances, early closes, Calm_Mode changes, and Typing_Shortcut actions (Requirements 1.2, 1.3, 1.7, 1.10, 1.12, 1.13, 1.15, 6.2, 6.4, 6.6, 6.7, 6.11, 6.13, 6.15, 8.1, 8.2);
- destroy or Reset at any point of any ending (Requirements 8.5, 11.1, 11.2, 11.3).

Reflection merged overlapping criteria inside each group. The reducer's "never throws", "nothing after destroy", "save only on a valid choice", and "open only from idle" rules share one generator and one test file (Requirement 16.1), so they form one property. The prefix, monotonic, final-text, no-keystroke, full-after-shortcut, and one-`typingDone` rules for typing are checked at the same samples of the same timelines, so they also form one property. The fixed parts of the Typing_Shortcut (the delays measured from the shortcut, the `screen` time, `defaultPrevented`, propagation, scrolling, and the single announcement) do not vary with input and stay example tests. This gives one property per property test file of Requirement 16.

### Property 1: The Ending_Reducer is total, saves only on a valid choice, and is inert after destroy

*For any* start state (a valid state of each of the ten phases, or a malformed value such as `null`, `{}`, an unknown phase, a non-boolean `reduced`, or a choice outside `"A"`/`"B"`) and *for any* sequence of events (every event type of the Requirement 9.5 table with any `choice`, any `reduced`, and any timer `name`, plus `continue` and malformed events such as `null`, strings, numbers, `{ type: "__proto__" }`, and `fc.anything()`), and with a simulated scheduler that fires `schedule` jobs and `typingDone` jobs in any order:

- `reduceEnding` never throws and always returns an object whose `effects` is an array;
- for a valid start state, every returned state has a phase from the known list;
- an unlisted phase and event pair, a malformed state, or a malformed event returns the same state object and `[]`;
- once a `destroy` has been accepted, every later event returns `[]`;
- a `save` effect appears only for a `choose` with `"A"` or `"B"` in the `choice` phase, exactly once there, followed by exactly one `reportChoice` with the same choice;
- an `openChoice` effect appears only for `open` in the `idle` phase, so no second Ending_Choice_Dialog opens while an ending runs.

**Validates: Requirements 5.3, 5.4, 9.5, 9.6, 9.7, 9.8, 11.4, 13.2, 16.1**

### Property 2: typedLines matches typedPrefix and only reveals prefixes

*For any* string `text` (arbitrary unicode strings, strings with many `"\n"`, and the two fixed texts `MIRA_MESSAGE` and `UNKNOWN_TEXT`) and *for any* count that is a finite number (negative, zero, fractional, within the length, or huge) or `NaN`, and also for every integer count from 0 to the length of `MIRA_MESSAGE` and of `UNKNOWN_TEXT`:

- `typedLines(text, count).join("\n")` equals `typedPrefix(text, count)`;
- that joined text is a prefix of `text`;
- with `full = text.split("\n")` and `lines = typedLines(text, count)`, every `lines[i]` for `i < lines.length - 1` equals `full[i]`, and the last line is a prefix of `full[lines.length - 1]`;
- `typedLines` never throws, and for any non-string `text` it returns `[""]`.

`±Infinity` counts are left to an example test, because `typedLines` returns `[""]` there (Requirement 8.4) while `typedPrefix` treats `Infinity` as the full text.

**Validates: Requirements 8.2, 8.3, 8.4, 16.2**

### Property 3: A Typing_Window only ever shows a growing prefix of its Final_Text, and the Typing_Shortcut completes it once

*For any* ending (`"A"` or `"B"`), any start mode (normal, Calm_Mode, or Reduced_Motion), and *for any* timeline of actions in any order and any number (time advances of 1 to 400 ms, a click on the typed article, an Enter `keydown` on the article with the article focused, an early close of the Mira_Message_Window or the Unknown_Window at a random moment, and Calm_Mode turned on or off at random moments), including shortcut actions after typing has ended, after an earlier shortcut, after the window closed, and in a Reduced_Ending, sampling after every action:

- the Shown_Text of each open Typing_Window is a prefix of its Final_Text (`MIRA_MESSAGE` or `UNKNOWN_TEXT`);
- while the same window stays open, its Shown_Text never gets shorter between samples;
- right after any Typing_Shortcut action used while the window types, its Shown_Text equals the Final_Text, no typing timer is pending, and later time advances add no character;
- if the window was not closed early, its Shown_Text equals the Final_Text once the typing time has passed (the letter length × 40 ms for Ending_A, and by `SIGN_IN_HOLD_MS` at the latest for Ending_B);
- for each Ending_A run, `typingDone` reaches the Ending_Reducer at most once, exactly once when the letter was not a Reduced_Ending and was not closed early, and never when it was closed early;
- for each Ending_B run, no Typing_Shortcut action changes the time of the Ending_B_Screen;
- the `noteKeystroke` option is never called.

**Validates: Requirements 1.2, 1.3, 1.4, 1.7, 1.10, 1.12, 1.13, 1.15, 6.2, 6.3, 6.4, 6.6, 6.7, 6.11, 6.12, 6.13, 6.15, 8.1, 8.2, 16.3**

### Property 4: Destroy or Reset at any point stops every ending step

*For any* timeline of actions (choosing A or B, time advances, closing the Mira_Message_Window, the Unknown_Window, or the Credits_Window, clicking Continue or "Try again", pressing Escape on the Title_Card, and Typing_Shortcut clicks and Enter presses on a typed article) with exactly one `desktop.destroy()` or one confirmed "Reset game" inserted at a random position:

- right after the destroy or Reset, no Ending_Timer is pending (the tracked set of pending timeouts holds nothing beyond the baseline the Desktop had before the first choice);
- no Title_Card and no Ending_B_Screen remain, and `onDialogClose` was not called by the destroy or Reset itself;
- every later action (more time, window closes, button clicks, clicks and Enter on a leftover article) changes no window text, opens no window, calls no option callback (`showMiraToast`, `showSignInToast`, `onDialogOpen`, `onDialogClose`, `onEndingChosen`), and saves nothing.

**Validates: Requirements 8.5, 11.1, 11.2, 11.3, 16.4**

## Error Handling

| Situation | Behavior | Requirement |
|---|---|---|
| Malformed reducer state or event, or an unlisted pair | `reduceEnding` returns the same state object and `[]`; its outer `try` stops any throw. | 9.6 |
| `showMiraToast` option missing or throwing | `fireHook` skips or swallows it; the `titleCard` timer was scheduled by the same reducer step, so the Title_Card still appears. | 2.14 |
| `showSignInToast` missing or throwing | Unchanged `try` in `showSignIn`; the `unknown` and `screen` timers are already scheduled. | 6.10 |
| Custom Notes renderer returns no element | `syncLines`, `scrollToEnd`, and the `notes-article--typed` class do nothing; timers and reducer events still run. | 8.3 |
| Player closes a Typing_Window early | Mira: `messageClosed` through the token-guarded cleanup, then `stopTyping`. Unknown: the cleanup stops the job only if it belongs to that window. | 1.7, 6.6 |
| Ending_B_Screen while the Unknown_Window still types | `finishTyping()` shows the full note, clears the typing timer, and removes the shortcut listeners before the screen is built. The Unknown job's no-op `onDone` sends no reducer event. | 6.7 |
| Typing_Shortcut after typing has ended or after an earlier shortcut | The job ended through `completeJob`, which removed both listeners, so the click or Enter reaches no shortcut handler. Text, timers, reducer state, and the Live_Region stay unchanged; `typingDone` is not reported again. | 1.12, 1.13, 6.13 |
| Typing_Shortcut after the window was closed | `stopTyping` ran from the close (`messageClosed` → `stopTyping` effect for the letter, the token-guarded cleanup for `unknown.txt`) and removed the listeners; the article is also out of the DOM. Nothing happens, and no `typingDone` follows an early close. | 1.7, 1.13, 6.6, 6.13 |
| Typing_Shortcut in a Reduced_Ending | No typing job was started, so no listener exists. Nothing happens. | 1.13, 6.13 |
| Enter while the article does not have focus | The listener is on the article, so an Enter elsewhere (title bar, Icon_Grid, a dialog) never reaches it. An Enter whose target is a child of the article fails the `e.target` and `activeElement` checks. Typing keeps running and the key behaves as before. | 1.17, 6.15 |
| Enter on the focused article during typing | The handler calls `preventDefault()` and `finishTyping()`, and does not call `stopPropagation`. The `document` listener in `src/main.js` still counts the key for the Scare_Gate as today. | 1.15, 6.15 |
| Custom Notes renderer returns no element or no `addEventListener` | `attachShortcut` adds nothing and `detach` stays a no-op; typing still runs on its timer. | 8.3 |
| Credits_Window closed before Continue | `removeTitleCard` focuses the Icon_Grid. | 3.12 |
| An Unlock_Dialog is open when the Title_Card closes | Inert stays on and focus goes to the dialog's first focusable element. | 3.8, 3.11 |
| The Unknown_Window opens while a Desktop_Dialog is open | Focus goes back to the element that had it before `wm.open`. | 6.1 |
| Calm_Mode turns on while the Mira_Toast is visible | The existing Atmosphere subscription removes it. | 2.10 |
| Calm_Mode turns on before the Mira_Toast appears | The toast still shows, silent, because the Desktop passes `silent: effect.silent \|\| isCalm()`. | 2.4, 2.6 |
| Calm_Mode or Reduced_Motion turns on during a fade | CSS guards set `animation: none`. | 3.7 |
| Replay while old ending windows are open | Old windows close first; bumped tokens keep their cleanups silent. | 5.2, 6.9 |
| `destroy()` or "Reset game" during any phase | `cancelAll` clears every timer, bumps both tokens, and removes the Title_Card and the Ending_B_Screen with no callbacks. Afterwards `ending()`, `runEndingEffect`, and `fireHook` do nothing. | 11.1 to 11.3 |
| Audio fails for the Mira_Toast | The existing `playSoundSafely` ignores the failure. | 2.7 |

No error is shown to the player, and no error path saves anything.

## Testing Strategy

### Tools

- Runner: `npm test`, which is `node --test`, as one run with no watch mode (Requirement 16.6).
- Fake DOM: `tests/fakeDom.js` (`makeDoc`), as in `tests/endings.test.js`.
- Timers: `mock.timers.enable({ apis: ["setTimeout"] })` with the pending-timeout tracker and the `advance(ms, step)` helper from `tests/endings.test.js`. Self-scheduling chains (typing, `credits` → `titleCard` → `titleLine`) are always driven by `advance` with a step of 40 ms or less, because one mocked `tick` does not run timers scheduled during that tick.
- Property-based testing: `fast-check` (already in `devDependencies`, `^3.23.2`). Each property test uses `numRuns` of at least 100.
- Shared fixture: `tests/endingPolish.fixture.js` exports the Desktop fixture, the timer wrapper, and the small DOM query helpers. Its name does not match the `node --test` file patterns, so it is not run as a test, like `tests/fakeDom.js`. It adds `showMiraToast` to the logged hooks, and it stubs `localStorage` for the "Reset game" cases the same way `tests/countdownClock.test.js` does. A confirmed Reset is `.reset-button` click, then `.reset-yes` click.

### Edits to existing tests

Only `tests/endings.test.js` changes, with exactly the edits a to j of Requirement 14.2. This design keeps those edits sufficient:

- The new Ending_B choose effects insert only the `unknown` schedule (edit b).
- `aWaitCredits` + `timer credits` produces `showMiraToast` and the `titleCard` schedule (edit c).
- The new `MIRA_MESSAGE` starts with "If you" (edit d), and `creditsLines` returns the seven lines (edits e and g).
- The letter is now 17 paragraphs, so `miraText` joins all line texts (edit f).
- The Credits_Window opens `ENDING_A_CREDITS_MS` (6500 ms) after the letter, the instant letter, or the early close, and nothing else stays pending once it is open. Without a `showMiraToast` option no Atmosphere timer exists in that fixture (edits g, h, i).
- The reopen test clicks `.title-card__continue` before opening the dialog again (edit j).

These unchanged tests stay green by design:

- `tests/ending.reducer.property.test.js`: every accepted Ending_A reaches `openCredits` through timer jobs alone, and new transitions never save.
- `tests/pythonNotes.dialogGuard.test.js`: `unknown` and `screen` are both scheduled at choice time, so one `tick(SIGN_IN_HOLD_MS)` shows the Ending_B_Screen. The Unknown_Window fires no dialog hook, so the hook list stays `onDialogOpen`, `onDialogClose`, `onDialogOpen`.
- The Ending_B tests in `tests/endings.test.js` that use one `tick(SIGN_IN_HOLD_MS - 1)` and `tick(1)`: the screen appears at 8280 ms, `finishTyping` clears the typing timer so `f.pending.size` is 0 after "Try again", and the Unknown_Window adds no hook entries.
- `tests/late.static.test.js` and `tests/thoughts.content.test.js`: `ending.js` has no imports, `main.js` keeps the four callbacks, every new `font-size` is 1rem or more, and the new strings contain no listed brand, gore, threat, "F12", or "console" word.
- `tests/secondToast.test.js`, `tests/atmosphere*`, `tests/corvin*`, `tests/scares*`: the Corvin DOM is the same through `buildMessageToast`, and no existing kind or export changes.

### New example-based tests (Requirement 15)

| File | Covers |
|---|---|
| `tests/endingPolish.texts.test.js` | Exact Mira_Letter_Lines, Credits_Lines, Unknown_Lines, "She does.", "Continue", Ending_B_Note, Mira_Toast sender, message, and announcement; the joins; `UNKNOWN_TEXT.length === 82`; U+0027, U+2014, U+00B7 at their places and no U+2018/U+2019/U+201C/U+201D; every timing constant of Requirement 9.2; `creditsLines()` and `creditsLines(GAME_TITLE)` return equal, distinct arrays; `typedLines` returns `[""]` for `Infinity`, `-Infinity`, `"3"`, `undefined`, and a non-string text; no brand, gore, threat, "F12", or "console" word in any new text. |
| `tests/endingPolish.reducer.test.js` | Every new and changed row of the Requirement 9.5 table for both `reduced` values; `destroy` from `aToast`, `aTitle`, `aContinue`; `bSignIn` + `timer unknown` returns the same state object; the ignored pairs of Requirement 15.2. |
| `tests/endingPolish.endingA.test.js` | Letter typing at 40 ms per character with Shown_Text equal to `typedPrefix(MIRA_MESSAGE, n)` at chosen steps, 17 paragraphs with empty odd ones, scroll to end (stubbed `scrollHeight`), one announcement, no `noteKeystroke`; instant letter under Calm_Mode and Reduced_Motion; `showMiraToast` at +2000 ms with `silent: false`, and `silent: true` under Calm_Mode, Reduced_Motion, and Calm_Mode turned on after the choice; Title_Card at +3000 ms with role, `aria-modal`, name, focus, inert Desktop, one `onDialogOpen`, fade class only outside a Reduced_Ending, one title announcement; at +1500 ms the second line, Continue, focus, announcement; Escape ignored before Continue and acting as Continue after it; Credits_Window behind the card with seven lines; Continue removes the card, one `onDialogClose`, focus in the Credits_Window; Icon_Grid focus when credits were closed; `openApp("pythonNotes")` and `send_evidence.exe` blocked while the card shows; missing and throwing `showMiraToast`; full replay with earlier windows closed first and one save per choice. Typing_Shortcut (Requirements 1.10 to 1.17): a `click` on the article, and in a separate test an Enter `keydown` dispatched on the focused article, at a chosen step during typing each show the full letter at once, leave no pending typing timer (the pending set holds only the `credits` timer), and add no character on later ticks; `scrollTop` equals the stubbed `scrollHeight`; exactly one `showMiraToast` call `CREDITS_DELAY_MS` after the shortcut, the Title_Card `TITLE_CARD_DELAY_MS` later, and the Credits_Window `ENDING_A_CREDITS_MS` after the shortcut, measured with the mocked clock; the returned Enter event has `defaultPrevented === true`, `stopPropagation` was not called, and a stand-in listener on the topmost ancestor of the article received it (finding 11); a click or Enter after typing ended, after an earlier shortcut, and in a Reduced_Ending changes no text, pending timer, reducer-driven effect, or announcement; Enter dispatched on the window title bar with the title bar focused leaves typing running (the next tick adds a character); no `noteKeystroke` call; the full letter announced exactly once; no button or new text inside the window content. |
| `tests/endingPolish.endingB.test.js` | Unknown_Window at 2000 ms with title, no handwriting, label; typing with Shown_Text equal to `typedPrefix(UNKNOWN_TEXT, n)`; instant note under Calm_Mode and Reduced_Motion; one announcement, no `noteKeystroke`; Ending_B_Screen at exactly `SIGN_IN_HOLD_MS`; note between date and "Try again" and `aria-describedby`; full note when the screen appears during typing (single `tick(SIGN_IN_HOLD_MS)`); early close stops typing and the screen still appears on time; "Try again" and Escape unchanged; replay closes the earlier Unknown_Window first. Typing_Shortcut (Requirements 6.11 to 6.15): a `click` on the article, and in a separate test Enter on the focused article, during typing each show the full note at once, leave no pending typing timer (only the `screen` timer stays), and add no character on later ticks; the Ending_B_Screen is absent at `SIGN_IN_HOLD_MS - 1` and present at `SIGN_IN_HOLD_MS` after the choice; the hook log gains no entry from the shortcut; repeated clicks and Enter presses, a shortcut after typing ended, and a shortcut in a Reduced_Ending change nothing; Enter on the title bar leaves typing running; `defaultPrevented` set and propagation kept; no `noteKeystroke` call; the full note announced exactly once. |
| `tests/endingPolish.cancel.test.js` | For each phase `aTyping`, `aWaitCredits`, `aToast`, `aTitle`, `aContinue`, `bSignIn` before and after the Unknown_Window opens, and `bScreen`: `destroy()` and a confirmed "Reset game" leave no pending timer, no Title_Card, no Ending_B_Screen; later ticks, closes, and clicks change no text, open no window, call no option, save nothing. |
| `tests/endingPolish.miraToast.test.js` | Atmosphere on a fake DOM with injected timers and `playSound`: DOM, class `toast toast--message`, `role="group"`, name "Message from mira_hale", sender, message, one announcement, one sound when `silent` is `false`, none when `true`, shown under Calm_Mode and with a blocking Scare_Gate, closes at 8000 ms and by its close button, no dimming, replaces a visible toast, removed when Calm_Mode turns on, `false` after destroy. |
| `tests/endingPolish.static.test.js` | `src/game/ending.js` has no import; `src/main.js` passes `showMiraToast` to `mountRealDesktop`; every `font-size` in `styles/endings.css` is at least 1rem; the `.calm-mode` and `prefers-reduced-motion` guards set `animation: none` for `.title-card--fade`; the blank-line `:empty::before` rule exists; asset references: the test reads only the files this feature changes (`src/game/ending.js`, `src/os/desktop.js`, `src/os/atmosphere.js`, `src/main.js`, `styles/endings.css`) with `readFileSync` from the repository root, as `tests/late.static.test.js` does, extracts every `assets/...` path with one regex that matches the path inside string literals (`'`, `"`, or backtick) and inside CSS `url(...)`, with or without a leading `./` or `../`, and checks that each path names a file on the pre-feature list: `assets/fonts/.gitkeep`, `assets/images/.gitkeep`, `assets/sounds/.gitkeep`, and the seven SVGs `assets/images/hallowin-logo.svg`, `mira-avatar.svg`, `team-blank.svg`, `team-daniel.svg`, `team-iris.svg`, `team-tomas.svg`, `wallpaper.svg`. It does not compare the whole `assets/` file list, so later features can add assets (Requirement 15.7). |

None of these tests is optional (Requirement 15.8).

### Property-based tests (Requirement 16)

Each property has exactly one test, in its own file, with `numRuns` of at least 100, and a tag comment in this form:

```js
// Feature: hallowin-ending-polish, Property 1: The Ending_Reducer is total, saves only on a valid choice, and is inert after destroy
// **Validates: Requirements 5.3, 5.4, 9.5, 9.6, 9.7, 9.8, 11.4, 13.2, 16.1**
```

| File | Property | Generator notes |
|---|---|---|
| `tests/endingPolish.reducer.property.test.js` | Property 1 | Start states: each phase reached through the reducer, plus malformed values. Events: weighted `open`, `cancel`, `choose` (any choice and `reduced`), `typingDone`, `messageClosed`, `timer` with names from `credits`, `titleCard`, `titleLine`, `unknown`, `screen` plus random strings, `continue`, `tryAgain`, `destroy`, and malformed values. A simulated scheduler fires pending jobs in random order. Coverage checks assert that some runs reach `aContinue`, some reach `bScreen`, and some send events after `destroy`. `numRuns: 300`. |
| `tests/endingPolish.typedText.property.test.js` | Property 2 | `fc.string`, `fc.fullUnicodeString`, and strings built from line arrays joined by `"\n"`; counts from `fc.integer`, `fc.double({ noDefaultInfinity: true })` with `NaN` allowed, and huge integers. A second loop checks every integer count for the two fixed texts. `numRuns: 200`. |
| `tests/endingPolish.desktopTyping.property.test.js` | Property 3 | Each run mounts a fresh fake-DOM Desktop with mocked timers. Actions, in any order and number: `advance(1..400)` with a step of 10 ms, `clickArticle` (dispatch `click` on the current typed article or one of its paragraphs), `enterArticle` (focus the article, dispatch `keydown` Enter on it), `closeTypingWindow`, and `setCalm(on)`. Shortcut actions are kept in the timeline after typing ends and after the window closes (on the last article seen). `reduceEnding` is not injectable, so "`typingDone` at most once" is checked through its observable result: each Ending_A run makes exactly one `showMiraToast` call, at `CREDITS_DELAY_MS` after the first end of the letter (last character, shortcut, or early close; the choice itself for a Reduced_Ending), with the mocked clock. A second `typingDone` would be dropped by the reducer in `aWaitCredits`, so the `job.done` guard is also covered by the example tests that count pending timers right after a shortcut. After the actions the test drains time to the end of typing and, for Ending_B, to `SIGN_IN_HOLD_MS`. `numRuns: 100`. |
| `tests/endingPolish.destroy.property.test.js` | Property 4 | Each run mounts a fresh Desktop. Actions: choose A or B, `advance(1..2000)`, close a window, click Continue, click "Try again", Escape on the Title_Card, and click or Enter on a typed article. One `destroy` or confirmed Reset is inserted at a random index. After it, more random actions plus a long `advance`. `numRuns: 100`. |

Cost: a full Ending_A run is about 20 seconds of letter plus 6.5 seconds of steps, which is about 2,650 mocked ticks at 10 ms. At 100 runs this stays at a few seconds in total, because every tick is in memory.

### Manual checks

Contrast (Requirement 12.2), "nothing graphic" (Requirement 12.7), and the documentation (Requirement 17) are reviewed by hand. `docs/manual-qa.md` section 23 gets the new texts and timings and the new checks listed in Requirement 17.5, including keyboard-only and screen reader passes and viewports of 1280×720 and 1920×1080.
