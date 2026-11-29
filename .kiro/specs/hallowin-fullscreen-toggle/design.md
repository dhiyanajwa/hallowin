# Design Document

## Overview

This feature adds a Full Screen button that uses the browser Fullscreen API on the document element, so the whole page (boot screen, lock screen, Desktop) goes full screen while the screens change. All the logic lives in one new module, `src/os/fullscreen.js`, that creates a single `Fullscreen_Toggle` and any number of `Fullscreen_Button`s. The existing `src/os/controls.js` (Shared_Controls) and `src/os/taskbar.js` (System_Tray) mount a button each, so the button is reachable on every screen.

The design follows the two rules the codebase already uses for Phase 2 and Phase 3:

1. **Pure-ish core, thin DOM shell, document injected.** `fullscreen.js` has no top-level browser references and takes the document as an option (default `globalThis.document`), exactly like `taskbar.js`, `startMenu.js` and `questNotifier.js`. `node --test` imports it and drives it with `tests/fakeDom.js` (R8.1, R8.2). The only other module it imports is `../game/liveRegion.js` for the one error announcement.
2. **Additive changes only.** `controls.js`, `taskbar.js`, `startMenu.js`, `styles/controls.css` and `styles/taskbar.css` keep their current exports and behavior. The button is inserted in a fixed place, and every existing test keeps passing without edits (R8.3, R8.4).

Full screen is a display setting only. The toggle never touches scares, Calm_Mode, quests, progress or `localStorage`, and it adds no `keydown` listener, so the existing Escape handling is unchanged (R6, R7). Full screen is not persisted: a `requestFullscreen()` call needs transient user activation, so the game cannot restore full screen on load and never requests it without a button press (R2.4, R7.4). [MDN: the request requires transient user activation](https://developer.mozilla.org/en-US/docs/Web/API/Fullscreen_API/Guide). Content was rephrased for compliance with licensing restrictions.

### Findings from reading the code

These shaped the design:

- `mountControls(container, { onReset })` in `controls.js` builds `<div class="shared-controls">` and appends `createCalmToggle()` then `createResetControl()`. `unmountControls(bar)` finds `.calm-toggle`, removes it from the module's `toggleButtons` set, and calls `bar.remove()`. To place the button "after the Calm Mode toggle and before Reset" (R1.1), `mountControls` must append calm, then the Fullscreen_Button, then reset. `unmountControls` must also release the Fullscreen_Button.
- The three screens all reach the Shared_Controls through `mountControls`: `main.js` `mountScreenControls` mounts them on the Boot_Screen (`boot.controlsHost`) and on the Lock_Screen (`lock.element`), and `startMenu.js` mounts them in its footer. So one change to `mountControls` satisfies R1.2.
- `createTaskbar` builds the System_Tray as `tray.append(calmEl, clockEl)`. To put the button "before the Calm_Indicator" (R1.3), the tray must become `tray.append(fullscreenBtn, calmEl, clockEl)`. `taskbar.destroy()` already clears listeners and removes `el`; it must also release the Fullscreen_Button (R1.5).
- `controls.js` builds its buttons with the global `document` (`createCalmToggle` calls `document.createElement`). `taskbar.js` and `startMenu.js` thread a `doc` option through. The Fullscreen_Toggle must accept a `doc` so taskbar/start-menu tests that pass a fake `doc` work, and must also work from `controls.js` where only the global document is available. In tests, `controls.js`-based fixtures set `globalThis.document = doc` first (see `startMenu.test.js`, `taskbar.test.js`), so a single shared toggle keyed on the document is safe.
- `tests/fakeDom.js` `makeDoc()` has `documentElement`, `addEventListener`/`removeEventListener`/`listenerCount`, and elements have `hidden`, `setAttribute`/`getAttribute`, `dispatch`, `focus` and `listeners`. It has **no** fullscreen members (`fullscreenEnabled`, `requestFullscreen`, `fullscreenElement`, `exitFullscreen`) and no `defaultView`. Tests must add these to the fake document themselves; the toggle must treat a document without them as unsupported and must never throw on a missing member (R4.6).
- `FakeElement.focus()` sets `ownerDocument.activeElement`. Buttons created by `controls.js` get `ownerDocument` from the global `document` (the fake doc in tests). Buttons created with an injected `doc` get that doc. Focus checks in tests therefore read `doc.activeElement`.
- The `--focus` color (`#ffd24a`) and the `button:focus-visible` ring come from `a11y.css`; `.control-button` and `.taskbar__btn` already style their buttons and focus rings. The Fullscreen_Button reuses these classes, so R5.4 and R5.5 need no new CSS, only a small additive rule to keep the button text-only and animation-free.
- iPhone browsers do not support element full screen: `document.fullscreenEnabled` is `false` there. [caniuse / reports that iOS Safari only allows full screen for video, so `fullscreenEnabled` is false for other elements](https://caniuse.com/mdn-api_document_fullscreenenabled). This is why R4.1 hides the button when support is false. Content was rephrased for compliance with licensing restrictions.
- A blocked Permissions-Policy or a slow path that loses the activation window makes `requestFullscreen()` reject (with a `TypeError` for the policy case), and the browser may instead or also fire `fullscreenerror`. [MDN: a blocking policy makes the call reject with a TypeError](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Permissions-Policy/fullscreen). The toggle must treat a promise rejection and a `fullscreenerror` event as the same single failure for one request (R4.3). Content was rephrased for compliance with licensing restrictions.

## Architecture

```mermaid
flowchart TB
    subgraph New[New module]
        FS[os/fullscreen.js<br/>createFullscreenToggle, getSharedFullscreenToggle,<br/>hasFullscreenSupport]
    end
    subgraph Changed[Changed - additive]
        CTRL[os/controls.js<br/>mountControls / unmountControls]
        TB[os/taskbar.js<br/>createTaskbar / destroy]
    end
    subgraph Reused[Reused unchanged]
        LR[game/liveRegion.js]
        SM[os/startMenu.js]
        BOOT[os/boot.js]
        LOCK[os/lockscreen.js]
        MAIN[main.js]
    end
    CTRL -- createButton / releaseButton --> FS
    TB -- createButton / releaseButton --> FS
    FS -- announce once on reject --> LR
    SM --> CTRL
    BOOT --> CTRL
    LOCK --> CTRL
    MAIN --> BOOT & LOCK & TB
```

The Fullscreen_Toggle owns one state machine per document. Each mount point (Shared_Controls, System_Tray) asks the shared toggle for a button and later releases it. The toggle listens to the document's `fullscreenchange`/`fullscreenerror` (and the `webkit`-prefixed names) only while at least one button is mounted, and renders every mounted button whenever the state changes.

### New file (project-rules.md folder structure)

```
src/os/fullscreen.js   createFullscreenToggle, getSharedFullscreenToggle, hasFullscreenSupport,
                       FULLSCREEN_LABEL, FULLSCREEN_UNAVAILABLE_TEXT
```

### Changes to existing modules

| Module | Change | Kind |
|---|---|---|
| `os/controls.js` | `mountControls` creates a Fullscreen_Button from the shared toggle and appends it between the Calm toggle and the Reset control. `unmountControls` releases that button. New internal import of `./fullscreen.js`. | Additive (R8.3) |
| `os/taskbar.js` | The System_Tray appends a Fullscreen_Button (from the shared toggle, built with the taskbar's `doc`) before the Calm_Indicator. `destroy()` releases it. | Additive (R8.3) |
| `styles/controls.css` | `.fullscreen-toggle` reuses `.control-button`; one rule `.fullscreen-toggle[hidden]{display:none}` and no transition. | Additive |
| `styles/taskbar.css` | `.taskbar__fullscreen[hidden]{display:none}`; the button reuses `.taskbar__btn`. | Additive |
| `startMenu.js`, `boot.js`, `lockscreen.js`, `main.js` | No change; they get the button through `mountControls`. | None |

## Components and Interfaces

### os/fullscreen.js

```js
export const FULLSCREEN_LABEL = 'Full screen';                       // constant accessible name (R3.5)
export const FULLSCREEN_UNAVAILABLE_TEXT = 'Full screen is not available here.'; // R4.3

// Pure predicate. Any document-like value -> boolean. Never throws (R4.6).
export function hasFullscreenSupport(doc) // true iff enabled flag is true AND the target has a request fn

// Creates a toggle bound to one document. Returns the controller below.
export function createFullscreenToggle({
  doc = globalThis.document,
  target = doc && doc.documentElement,   // Fullscreen_Target
  announce,                              // (text) => void; default: shared live region on doc
} = {}) // -> FullscreenToggle

// One toggle per document, cached in a WeakMap. controls.js and taskbar.js use this
// so every Fullscreen_Button on the same document shares one state machine and one
// set of document listeners.
export function getSharedFullscreenToggle(doc = globalThis.document) // -> FullscreenToggle
```

`FullscreenToggle`:

```js
{
  createButton({ className, doc }): HTMLButtonElement, // a new mounted Fullscreen_Button
  releaseButton(button): void,     // stop updating it and drop its listeners (R1.5)
  isSupported(): boolean,          // hasFullscreenSupport(doc)
  isFullscreen(): boolean,         // current Fullscreen_State
  getButtons(): HTMLButtonElement[], // mounted buttons (for tests)
  destroy(): void,                 // release all buttons and all document listeners
}
```

**createButton** builds a native button and registers it:

- `button.type = 'button'`; `className` defaults to `'fullscreen-toggle'` (callers pass `'control-button fullscreen-toggle'` or `'taskbar__btn taskbar__fullscreen'`). No `tabindex` is set, so it stays in document Tab order (R5.1).
- `aria-label = FULLSCREEN_LABEL`, set once and never changed (R3.5).
- One `click` listener that calls the toggle's `activate()`. No `keydown` listener, so native Enter/Space activation is the only key path (R5.2, R6.1).
- If `isSupported()` is false, `button.hidden = true` at creation (R4.1); otherwise the toggle renders the current state onto it (R1.4, R7.4).
- The button is added to the toggle's live set. When the set becomes non-empty, the toggle attaches its document listeners; `createButton` returns the element for the caller to append.

**releaseButton** removes the button from the live set and removes its `click` listener. When the set becomes empty, the toggle detaches its document listeners (ref-counted), so a released button never changes again and leaves no listeners behind (R1.5). It does not remove the element from the DOM; the caller (`unmountControls`, `taskbar.destroy`) owns removal.

**activate()** (runs synchronously inside the click handler, R2.4):

- If a `Pending_Request` is in progress, return at once (R2.3).
- If `isFullscreen()` is false, call `requestFullscreen` on the target; else call `exitFullscreen` on the document (R2.1, R2.2).
- Wrap the call in `try`. Mark `pending = true` before the call. If the call returns a thenable, attach `.then`/`.catch`; a rejection of an **enter** request announces `FULLSCREEN_UNAVAILABLE_TEXT` once and clears pending; a rejection of an **exit** request just clears pending and re-renders (R4.3, R4.4). If the call throws or returns no thenable, clear pending immediately and continue (R4.5). The authoritative state always comes from the `fullscreenchange` handler, not from the promise resolving.
- Each outstanding request carries a token. `fullscreenchange`, `fullscreenerror`, or the settled promise clears pending only for the current token, so a late settle from a superseded request cannot clear a newer pending (R3.6).

**render()** writes to every mounted button, from the single source of truth `isFullscreen()`:

- `aria-pressed = String(state)` (R3.3).
- `textContent = state ? 'Full screen: On' : 'Full screen: Off'` (R3.4).
- `aria-label` stays `FULLSCREEN_LABEL` (R3.5). `hidden` stays as set by support (R4.1).
- `render()` never calls `focus()`, so focus stays where it was (R5.3, R7.9-style).

**Document listeners** (attached only while buttons are mounted, removed on empty or `destroy`):

| Event (standard / webkit) | Handler |
|---|---|
| `fullscreenchange` / `webkitfullscreenchange` | clear pending for the current token, `render()` every button (R3.1, R3.2) |
| `fullscreenerror` / `webkitfullscreenerror` | if the pending request was an enter, announce once; clear pending; `render()` (R4.3) |

The toggle reads state through a small adapter that prefers standard members and falls back to `webkit`-prefixed ones:

```js
const fullscreenElement = () => doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
const requestOn = (el) => el.requestFullscreen ?? el.webkitRequestFullscreen;
const exitOn = () => doc.exitFullscreen ?? doc.webkitExitFullscreen;
const enabled = () => doc.fullscreenEnabled === true || doc.webkitFullscreenEnabled === true;
// Fullscreen_State:
const isFullscreen = () => fullscreenElement() != null;
// Fullscreen_Support:
hasFullscreenSupport(doc) = !!doc && enabled() && typeof requestOn(target) === 'function';
```

Every property read is guarded so a `null` doc, a missing member, or a member of the wrong type yields `false` rather than throwing (R4.6).

### controls.js change (additive)

```js
import { getSharedFullscreenToggle } from './fullscreen.js';

export function mountControls(container, { onReset } = {}) {
  const bar = document.createElement('div');
  bar.className = 'shared-controls';
  const fsToggle = getSharedFullscreenToggle(document);
  const fsButton = fsToggle.createButton({ className: 'control-button fullscreen-toggle' });
  bar.append(createCalmToggle(), fsButton, createResetControl({ onReset })); // order: R1.1
  container.append(bar);
  return bar;
}

export function unmountControls(bar) {
  const toggle = bar.querySelector('.calm-toggle');
  if (toggle) toggleButtons.delete(toggle);
  const fsButton = bar.querySelector('.fullscreen-toggle');
  if (fsButton) getSharedFullscreenToggle(document).releaseButton(fsButton); // R1.5
  bar.remove();
}
```

This keeps the `.shared-controls` wrapper, the `.calm-toggle` and the `.reset-control`, so existing selectors and tests still match; it only inserts one element in the middle.

### taskbar.js change (additive)

```js
import { getSharedFullscreenToggle } from './fullscreen.js';
// ...
const fsToggle = getSharedFullscreenToggle(d);
const fsButton = fsToggle.createButton({ className: 'taskbar__btn taskbar__fullscreen', doc: d });
tray.append(fsButton, calmEl, clockEl); // before the Calm_Indicator: R1.3
// ...
function destroy() {
  if (destroyed) return;
  destroyed = true;
  clearInterval(timer);
  unsubscribe();
  fsToggle.releaseButton(fsButton); // R1.5
  buttons.clear();
  if (el.parentNode) el.parentNode.removeChild(el);
}
```

The existing tray assertions check `calmEl` and `clockEl`, not sibling index, so prepending the button does not break `taskbar.test.js`.

## Data Models

### Toggle state (in memory only, never persisted)

```js
{
  buttons: Set<HTMLButtonElement>, // mounted Fullscreen_Buttons on this document
  pending: boolean,                // a Pending_Request is in flight
  pendingKind: 'enter' | 'exit' | null,
  requestToken: number,            // identifies the current request; late settles compare against it
  listenersAttached: boolean,      // document listeners present (true iff buttons.size > 0)
}
```

Nothing here is saved. There is no progress field, no `localStorage` key, and the save format stays version 3 (R7.3). Full screen is read live from the document, so on load the buttons show the browser's current state and no request is made (R7.4).

### Fullscreen_Button element

```html
<!-- in the Shared_Controls -->
<button type="button" class="control-button fullscreen-toggle"
        aria-label="Full screen" aria-pressed="false">Full screen: Off</button>

<!-- in the System_Tray -->
<button type="button" class="taskbar__btn taskbar__fullscreen"
        aria-label="Full screen" aria-pressed="false">Full screen: Off</button>
```

Text only, no child elements, no image and no product names (R5.7). When support is false the element also carries the `hidden` attribute (R4.1).

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

The sync and request properties run on a fake document that a generated timeline drives. The fake document can accept a request (fire `fullscreenchange` with a non-null element), reject it (reject the returned promise, fire `fullscreenerror`, or both, in either order), exit by browser action (set the element to null and fire `fullscreenchange`), throw from the API call, return no promise, or never settle. Mount and release of buttons are mixed into the timeline so buttons enter and leave at random points (R1.4, R1.5).

### Property 1: Every mounted button mirrors the Fullscreen_State after each event

*For all* sequences of button mounts and releases, activations, accepted requests, rejected requests (by promise, event, or both), API throws, promise-less returns, and browser-initiated exits, after each event: every currently mounted Fullscreen_Button has `aria-pressed` equal to `String(isFullscreen())`, `textContent` equal to `"Full screen: On"` when the state is true and `"Full screen: Off"` when false, and `aria-label` equal to `"Full screen"`; every released button keeps the attributes it had when released; and the document's fullscreen listener count is greater than zero exactly when at least one button is mounted. No step throws.

**Validates: Requirements 1.4, 1.5, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 4.4**

### Property 2: Activation maps to exactly one correct, gesture-scoped API call

*For all* sequences of activations across any number of mounted buttons interleaved with state changes, each activation that happens while no Pending_Request is in flight issues exactly one API call, a `requestFullscreen` on the Fullscreen_Target when the state is false and an `exitFullscreen` on the document when the state is true; each activation that happens while a Pending_Request is in flight issues no API call; and at most one request is outstanding at any time.

**Validates: Requirements 2.1, 2.2, 2.3, 2.4**

### Property 3: A failed, throwing, or promise-less request ends the Pending_Request and announces correctly

*For all* sequences in which requests may reject, throw, or return no promise, after each such outcome the toggle is no longer pending, so the next activation issues a fresh API call; no step throws; and the number of Live_Region announcements of `"Full screen is not available here."` equals the number of rejected or errored enter requests, with no announcement for a rejected exit request.

**Validates: Requirements 4.3, 4.5**

### Property 4: Fullscreen_Support detection is total

*For all* document-like inputs, including `null`, `undefined`, `fc.anything()`, and objects whose `fullscreenEnabled`, `requestFullscreen`, `exitFullscreen` or `documentElement` members are missing, wrongly typed, or throwing getters, `hasFullscreenSupport` returns a boolean without throwing, and that boolean is true exactly when a fullscreen-enabled flag is true and the target exposes a request function; a button created on such a document is `hidden` exactly when `hasFullscreenSupport` is false.

**Validates: Requirements 4.1, 4.6**

## Error Handling

| Situation | Behavior |
|---|---|
| `doc` or a fullscreen member is `null`, missing, or wrongly typed | `hasFullscreenSupport` returns `false`; the button is created `hidden`; no listeners are attached if no support (R4.1, R4.6). |
| `requestFullscreen`/`exitFullscreen` throws | Caught; `pending` is cleared; the toggle continues; state stays as the last `fullscreenchange` reported (R4.5). |
| The call returns no promise (older webkit) | `pending` is cleared right away; the `fullscreenchange` event remains the source of truth (R4.5). |
| An **enter** request rejects or fires `fullscreenerror` | Announce `"Full screen is not available here."` once for that request through the shared Live_Region; clear `pending`; buttons stay off (R4.3). |
| An **exit** request rejects | Clear `pending`; re-render to the current state; no announcement (R4.4). |
| A superseded request settles late (double `fullscreenchange`, or a promise that resolves after a newer request) | Ignored via the request token; only the current request can clear `pending` (R3.6). |
| `announce` throws or the Live_Region element is missing | Caught; the state update still happens. |
| Activation while a Pending_Request is in flight | Ignored (R2.3). |
| `releaseButton` on an unknown or already-released button | No-op; never throws. Document listeners detach only when the live set is empty (R1.5). |
| Buttons mounted on different documents (unlikely in app, possible in tests) | `getSharedFullscreenToggle` keys the toggle by document via a `WeakMap`, so each document has its own state and listeners. |

## Testing Strategy

All tests run with `npm test` (`node --test`) and use the existing `fast-check` dev dependency; no new dependencies are added. DOM tests use `tests/fakeDom.js`. Because the fake document has no fullscreen members, each test builds a small fake-fullscreen helper on top of `makeDoc()` that adds `fullscreenEnabled`, `fullscreenElement`, `requestFullscreen`, `exitFullscreen` (and, in some cases, the `webkit` variants) and lets the test accept, reject, error, or exit a request. This helper lives in a non-test file, `tests/fakeFullscreen.js`, so `node --test` does not run it.

### Property-based tests (fast-check, `{ numRuns: 100 }` or more)

Each property is one test in its own file (R8.5, R8.6, R8.8), tagged with a comment:
`// Feature: hallowin-fullscreen-toggle, Property N: <property text>` and `// **Validates: Requirements X.Y**`.

| File | Property | Validates |
|---|---|---|
| `tests/fullscreen.sync.property.test.js` | 1 | R1.4, R1.5, R3.1-R3.6, R4.4 |
| `tests/fullscreen.request.property.test.js` | 2 | R2.1-R2.4 |
| `tests/fullscreen.reject.property.test.js` | 3 | R4.3, R4.5 |
| `tests/fullscreen.support.property.test.js` | 4 | R4.1, R4.6 |

Generators: a timeline is an array of steps drawn from `fc.constantFrom`/`fc.oneof`: `mountControlsButton`, `mountTrayButton`, `releaseRandomButton`, `activateRandomButton`, `acceptPending`, `rejectPendingPromise`, `errorPending`, `rejectPendingBoth`, `browserExit`, `throwOnNextCall`, `noPromiseOnNextCall`, and `advance`. Property 4 generates documents with `fc.record` of mixed-type members plus `fc.anything()` and a reference predicate.

### Example-based unit tests

- **`tests/fullscreen.test.js`** (fake doc with fullscreen support):
  - mount shows the current state: a doc already in full screen renders `"Full screen: On"` and `aria-pressed="true"` with zero API calls (R1.4, R7.4);
  - the two label/`aria-pressed` strings in both states (R3.3, R3.4);
  - a browser-initiated exit (`fullscreenchange` to null) flips every mounted button to off (R3.2);
  - an activation while pending makes no second API call (R2.3);
  - the request count increases synchronously inside the `click` dispatch (R2.4);
  - a single rejected enter request announces the exact text once and leaves buttons off (R4.3);
  - unsupported doc (no `fullscreenEnabled`, iPhone-like): the button is `hidden`, and `webkit`-only support is detected (R4.1);
  - the button is a native `button` with `type="button"`, no `tabindex`, and only a `click` listener, no `keydown` (R5.1, R5.2, R6.1);
  - the button has no child elements and the labels contain no banned product names (R5.7);
  - changing state does not move focus: focus a button, dispatch `fullscreenchange`, `doc.activeElement` is unchanged (R5.3);
  - mounting buttons adds no `keydown` listener to the document, and the document fullscreen listener count returns to zero after all buttons are released (R1.5, R6.1);
  - screen change keeps state: with state on, release the controls button and create a new one; no `exitFullscreen` call and the new button shows On (R2.5).
- **`tests/controls.fullscreen.test.js`:**
  - `mountControls` order is calm toggle, then `.fullscreen-toggle`, then `.reset-control`, with exactly one Fullscreen_Button (R1.1);
  - `unmountControls` releases the button (document listener count drops, the button no longer updates on a later `fullscreenchange`) (R1.5);
  - with an unsupported doc the Calm toggle still flips Calm Mode and Reset still shows its confirmation, in the same order (R4.2);
  - Reset confirmation path makes no `exitFullscreen` call while full screen is on (R2.6).
- **`tests/taskbar.fullscreen.test.js`:**
  - the System_Tray order is `.taskbar__fullscreen`, then `.taskbar__calm`, then `.taskbar__clock` (R1.3);
  - `taskbar.destroy()` releases the Fullscreen_Button and leaves no document fullscreen listeners when it was the last mount (R1.5);
  - an open Start_Menu stays open when `fullscreenchange` flips the state to off (R6.2, R7.2).
- **`tests/startMenu.fullscreen.test.js`:** the Start_Menu footer contains one `.fullscreen-toggle` through `mountControls` (R1.2).
- **`tests/fullscreen.static.test.js`** (reads `src/os/fullscreen.js` as text, like `imports.test.js`): the module imports only `../game/liveRegion.js`; it contains no `keydown`, no `fireScare`, no `scares`, no `progress`, and no `localStorage` (R6.1, R7.1, R7.3).

Manual-only checks (no node test): Enter/Space activation (R5.2), the visible focus ring (R5.5), contrast ≥ 4.5:1 in both states (R5.6, using the known `#fff`-on-`#1b1b1f` and taskbar `#f2f5fa`-on-`#1c2440` colors), viewport fit 1280×720 to 1920×1080 (R5.8), no animation (R5.9), full screen persisting across real screen changes and Reset in a browser (R2.5, R2.6), and the browser delivering Escape to page handlers while in full screen (R6.3). These are listed in `docs/manual-qa.md` (R9.4).

### Existing tests

`taskbar.test.js` and `startMenu.test.js` set `globalThis.document` to a fake doc that has no fullscreen members, so `getSharedFullscreenToggle(document)` builds a toggle that reports no support and creates a `hidden` button with no document listeners. The tray and footer assertions check `calmEl`, `clockEl` and `.calm-toggle`/`.reset-control`, which are unchanged, so these files pass without edits (R8.4). All other existing tests do not touch the controls or taskbar and are unaffected.

## Documentation (R9)

- `README.md`: a short "Full screen" note (where the button appears, that full screen is not saved across loads, and that it is hidden where the browser does not support it), `src/os/fullscreen.js` and the new test files added to the file map, and a credits line that the Full Screen button adds no sound or image files.
- `docs/manual-qa.md`: a new section with the checks listed in R9.4 (entering/leaving from each screen and the tray, Esc and browser controls updating the button, state surviving screen changes and Reset, the button hidden without support or permission, the rejected-request announcement, keyboard-only Tab/Enter/Space, screen-reader name and pressed state, Esc in the Start_Menu / an Access Denied dialog / a Quest_Toast while full screen, and the two viewport sizes).

## Out of Scope

Saving or auto-restoring full screen across page loads, a keyboard shortcut, detecting the browser's own F11 full screen, orientation lock, per-window or Python-editor full screen, and any change to scares, Calm_Mode, quests, or the save format.
