# Implementation Plan: HalloWin Phase 3 Quest Notifications

## Overview

JavaScript (ES modules), same stack as Phase 1 and Phase 2. Work starts with the pure, Node-testable modules in dependency order: the quest catalog leaf `src/game/quests.js`, then the Progress_Store v3 bump with `mergeProgress` and `updateProgress`, then the quest engine. After that come the additive Desktop and atmosphere hooks (including the Desktop save fix through `mergeProgress`), the Quest_Notifier DOM component in `src/os/`, the `main.js` wiring, the CSS, and the docs.

Rules for every task:

- Do not rewrite Phase 1 or Phase 2 modules. Make only the changes listed in design.md "Changes to existing modules". Existing exports keep their names, signatures and behavior.
- `src/game/quests.js` imports nothing. `src/game/progress.js` and `src/game/questEngine.js` import only `./quests.js`. Only `main.js` imports `src/os/questNotifier.js`.
- The Quest_Notifier reads `gate.isTyping()` only. It never calls `canFire()` or `fireScare`, and no scare changes.
- Run `npm test` at the end of each top-level task. The full Phase 1 and Phase 2 suite must stay green, apart from the five progress test files that task 3 updates.
- Existing test files change only in task 3. Every other existing test file, including `tests/fakeDom.js`, stays unchanged unless a task below says otherwise.
- Each property test goes in its own file under `tests/` with `numRuns >= 100`, tagged `// Feature: hallowin-phase3-quest-notifications, Property N: <text>` and `// **Validates: Requirements X.Y**`.
- UI text uses "notification" or "quest", never a Microsoft product name.

## Tasks

- [x] 1. Quest catalog (pure leaf)
  - [x] 1.1 Create `src/game/quests.js`
    - No imports. Export `QUEST_KINDS`, `QUEST_TRIGGERS`, `RELEVANCE` (`chapter1Incomplete`, `chapter1Complete`), `QUEST_CATALOG` (deep-frozen, catalog order from design.md "Data Models"), `QUEST_IDS`, `getQuest(id)` (returns `null` for unknown ids) and `validateQuestDefinition(value)`.
    - Catalog entries `find-diary`, `learn-print`, `diary-unlocked`, `messages-db`, `find-diary-reminder` with the exact kind, title, text, trigger, action, relevance and `questId` from the design table.
    - `validateQuestDefinition` returns one message per problem, `[]` when valid, and never throws. It wraps each field read in `try` and checks plain object, non-empty strings, no `<`, `>`, `http://`, `https://` or `www.` in `title` and `text`, valid kind, trigger shape, action shape, relevance key, and `questId` only on reminders.
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 2.1, 2.2, 2.3, 2.4, 2.5, 2.7, 8.10, 12.1, 12.5_

  - [ ]* 1.2 Write unit tests in `tests/quests.test.js`
    - Exact title, text, kind, trigger, action and relevance of each catalog entry.
    - Unique ids, every entry passes `validateQuestDefinition`, catalog and entries are deep-frozen (assignment has no effect).
    - No `<`, `>` or links in titles and texts. No Microsoft product names in visible strings. No gore or threat words from a small deny list.
    - `getQuest('nope')` returns `null`.
    - _Requirements: 1.4, 1.5, 1.6, 2.1, 2.2, 2.3, 2.4, 2.5, 2.7, 8.10, 12.3_

  - [ ]* 1.3 Write property test in `tests/quests.validate.property.test.js`
    - **Property 10: validateQuestDefinition is total**
    - Generators: `fc.anything()`, valid definitions, and valid definitions with one field removed, retyped, or given HTML or a link. Include an object with a throwing getter.
    - **Validates: Requirements 1.2, 1.3, 1.6, 12.2**

- [x] 2. Progress v3, migration and merged saves
  - [x] 2.1 Bump `src/game/progress.js` to version 3
    - `PROGRESS_VERSION = 3`. Import `QUEST_IDS` from `./quests.js` (the only new import).
    - Add `shownQuestIds` (default `[]`) to `defaultProgress` and `resetProgressObject` (Reset still keeps only `calmMode`).
    - Export `PROGRESS_KEYS` in the fixed order `version`, `bootSeen`, `stickyDismissed`, `hintLevel`, `tutorialComplete`, `chapter1Complete`, `chapter1HintLevel`, `shownQuestIds`, `calmMode`. `serializeProgress` writes keys in that order and writes `normalizeShownIds(progress.shownQuestIds)`.
    - Export `normalizeShownIds(list)`: non-array gives `[]`; keeps only catalog ids, first occurrence, original order. Never throws.
    - `tryMigrate`: valid v1 gives v3 with the Phase 2 defaults and `shownQuestIds: []`; valid v2 gives v3 with every value and `shownQuestIds: []`; v3 with valid Phase 2 fields and an array of strings gives v3 with normalized ids; anything else (missing or non-array `shownQuestIds`, non-strings, unknown or newer version) is invalid. Invalid input still gives `defaultProgress()`, and `loadProgress` keeps the reduced-motion Calm default.
    - Never save queue, timer or visible toast state.
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.8, 9.11, 12.1_

  - [x] 2.2 Add `mergeProgress` and `updateProgress` to `src/game/progress.js`
    - `mergeProgress(stored, patch)`: pure, never throws. Invalid `stored` counts as `defaultProgress()`. Applies only known, correctly typed patch fields with the ownership rules from design.md "How saves merge": OR for the monotonic flags, `max` for `hintLevel` and `chapter1HintLevel`, ordered union for `shownQuestIds` (stored order first, catalog ids only, no duplicates), replace for `calmMode`, `version` always `PROGRESS_VERSION`. Ignores unknown keys and wrongly typed values. A field missing from `patch` keeps its stored value.
    - `updateProgress(patch, { load = loadProgress, save = saveProgress } = {})`: reads the latest stored progress, merges, saves, returns the merged object. Save errors are caught.
    - Do not change the existing call sites in `lockscreen.js`, `notes.js`, `successTransition.js`, `controls.js` or `tutorial.js`.
    - _Requirements: 9.8, 9.9, 9.10, 12.1_

  - [ ]* 2.3 Write unit tests in `tests/progress.v3.test.js`
    - `PROGRESS_VERSION === 3` and `defaultProgress().shownQuestIds` is `[]`.
    - A v3 save with `shownQuestIds` that is not an array, or contains non-strings, gives defaults. `{ version: 4 }` gives defaults.
    - `mergeProgress` examples: a stale `tutorialComplete: false` or old `calmMode` in a Desktop-owned patch does not revert the stored value; a patch with unknown keys or wrong types changes nothing; `updateProgress` with a throwing `save` returns the merged object and does not throw.
    - _Requirements: 9.1, 9.5, 9.6, 9.9, 9.10_

  - [ ]* 2.4 Write property test in `tests/progress.v2tov3.property.test.js`
    - **Property 12: v2 to v3 migration keeps every field**
    - **Validates: Requirements 9.2, 12.2**

  - [ ]* 2.5 Write property test in `tests/progress.shownIds.property.test.js`
    - **Property 16: Loaded shownQuestIds are normalized**
    - Generator mixes `QUEST_IDS` entries, unknown strings and duplicates.
    - **Validates: Requirements 9.4**

  - [ ]* 2.6 Write property test in `tests/progress.merge.property.test.js`
    - **Property 17: Merged saves never revert another module's fields**
    - Fake store, writers from `fc.constantFrom` over the owner table rows, stale snapshots, failing saves, and `resetProgress`-style resets mixed in. Compare the stored progress after every step with the reference model (OR, max, ordered union, last write; cleared by Reset).
    - **Validates: Requirements 9.8, 9.9, 9.10**

- [x] 3. Update the five existing progress test files (Requirement 11)
  - Only these five files change, and only in the ways R11.2 allows: version 2 becomes 3 in expected values and generators; `shownQuestIds` is added (`[]` in expected migrated, reset and default objects, or `fc.shuffledSubarray(QUEST_IDS)` in valid v3 generators) with its key-order position; the "unknown or newer version" example 3 becomes 4; test names and comments may say "v3" instead of "v2". Each test still checks the same behavior. Existing `Feature:` tags stay.
  - `progress.corrupt.property.test.js`, `progress.reset.v2.property.test.js` and `progress.calmDefault.property.test.js` stay unchanged and must pass.
  - [x] 3.1 Update `tests/progress.migrate.test.js`
    - Expected v1 migration result has `version: 3` and `shownQuestIds: []`. The "valid v2 keeps only known fields" test expects v3 output with `shownQuestIds: []`. The unknown-version example `{ ...v1Save, version: 3 }` uses version 4.
    - _Requirements: 11.2, 11.3, 11.4_

  - [x] 3.2 Update `tests/progress.v1.property.test.js`
    - **Property 13: v1 to v3 migration keeps every field**
    - Expected version 3 and `shownQuestIds: []` in the expected object.
    - **Validates: Requirements 9.3, 11.5, 12.2**

  - [x] 3.3 Update `tests/progress.migrate.property.test.js`
    - **Property 11: Migration is total and always yields valid v3**
    - `PROGRESS_VERSION === 2` becomes `PROGRESS_VERSION === 3`. The expected key-order string has `shownQuestIds` directly before `calmMode`.
    - **Validates: Requirements 9.5, 9.6, 9.7, 11.6, 12.2**

  - [x] 3.4 Update `tests/progress.reset.property.test.js`
    - **Property 14: Reset keeps only Calm_Mode**
    - The expected reset literal gets `shownQuestIds: []`.
    - **Validates: Requirements 9.8, 11.7, 12.2**

  - [x] 3.5 Update `tests/progress.roundtrip.property.test.js`
    - **Property 15: Progress round trip is stable**
    - Import `QUEST_IDS` from `../src/game/quests.js`. The valid progress generator gets `shownQuestIds: fc.shuffledSubarray(QUEST_IDS)` and version 3.
    - **Validates: Requirements 9.7, 9.11, 11.8, 12.2**

- [x] 4. Checkpoint: pure catalog and progress
  - Run `npm test`. All Phase 1 and Phase 2 tests and the new catalog and progress tests must pass. Ensure all tests pass, ask the user if questions arise.

- [x] 5. Quest engine (pure)
  - [x] 5.1 Create `src/game/questEngine.js` with state, events and enqueue rules
    - Imports only `./quests.js`. Export the constants `IDLE_PERIOD_MS`, `TOAST_VISIBLE_MS`, `NEXT_TOAST_GAP_MS`, `WALLPAPER_GAP_MS`, `WALLPAPER_GAP_MIN_MS`, `WALLPAPER_GAP_MAX_MS`, `TYPING_RECHECK_MS` with the values from design.md.
    - `createQuestState({ shownIds, now })`, `isRelevant(def, progress)`, `activeQuestId(state, progress)` (last shown `quest` id, only if still relevant).
    - `reduce(state, event, ctx)` for every event in the design table: `desktopShown` (with the `messages-db` catch-up), `appOpened` (matching `appId` only), `diaryOpenedAfterSolve`, `dialogOpened`/`dialogClosed`, `wallpaperShown`/`wallpaperClosed`, `visibility`, `activity`, `toastClosed`, `tick`. Opening a dialog or showing the Wallpaper_Scare_Toast closes a visible toast and keeps its id in `shownIds`.
    - Enqueue rule: in catalog, not shown, not queued, not visible, relevant; after appending X, offer every `afterNotification` def with `afterId: X` right away.
    - Total and immutable: never throws, never mutates input, unknown events and ids return the state unchanged.
    - _Requirements: 2.6, 3.1, 3.2, 3.3, 3.4, 3.5, 3.7, 3.8, 5.8, 5.9, 12.1_

  - [x] 5.2 Add holds, show decisions, idle and `step` to `src/game/questEngine.js`
    - `holdReason(state, ctx)` in the design order: `visible`, `dialog`, `wallpaper`, `hidden`, `typing`, `wallpaperGap`, `toastGap`.
    - `takeNext(state, ctx)`: no show while held; drops unknown or irrelevant heads without adding them to `shownIds`; the first relevant head becomes `visibleId` and is appended to `shownIds`.
    - `nextWakeAt(state, ctx)`: typing recheck, gap end, `now` when showable, idle deadline; `null` when only event-driven holds apply.
    - Idle: `syncIdle` at the end of every `reduce` pauses (`idleSince = null`) while a dialog is open, a toast is visible, the queue is non-empty, or the page is hidden, and restarts a full period when no pause remains. `activity` restarts the count. `tick` enqueues the Active_Quest's unshown, unqueued reminder after `IDLE_PERIOD_MS`.
    - `step(state, event, ctx)` runs `reduce(event)`, `reduce(tick)`, `takeNext` and returns `{ state, showId, closedId }`.
    - _Requirements: 3.6, 4.1, 4.2, 4.3, 4.4, 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8, 12.1_

  - [x]* 5.3 Create the test harness `tests/questSim.js`
    - Not a test file. Drives `step` and `nextWakeAt` on a fake clock exactly as the notifier loop does, takes a timeline of `{ dt, event }` (plus reloads and progress changes), and returns the show and close log with times. Accepts an optional real `createScareGate` for typing state. Properties 1 to 9 use it.
    - _Requirements: 6.8, 12.1_

  - [x]* 5.4 Write unit tests in `tests/questEngine.test.js`
    - `messages-db` catch-up on `desktopShown` with `chapter1Complete: true`; `diary-unlocked` followed directly by `messages-db`; `appOpened` with `notes` or `recycle` enqueues nothing; a second `diaryOpenedAfterSolve` after the first is shown enqueues nothing; 300 ms gap after a close; wallpaper gap of 1000 ms; unknown event and unknown id leave the state unchanged; no reminder without an Active_Quest.
    - _Requirements: 2.6, 3.2, 3.3, 3.4, 3.7, 4.3, 5.6, 6.7, 12.3_

  - [x]* 5.5 Write property test in `tests/questEngine.once.property.test.js`
    - **Property 1: Each notification shows at most once, across reloads**
    - Reloads serialize then deserialize progress through `progress.js` and start a fresh engine state.
    - **Validates: Requirements 3.5, 4.4, 9.4, 12.2**

  - [x]* 5.6 Write property test in `tests/questEngine.order.property.test.js`
    - **Property 2: Shown order equals queue order minus drops**
    - **Validates: Requirements 3.1, 3.2, 4.2, 12.2**

  - [x]* 5.7 Write property test in `tests/questEngine.typing.property.test.js`
    - **Property 3: No toast starts inside the Typing_Window**
    - Keystrokes go to a real `createScareGate` on the fake clock; compare against `TYPING_WINDOW_MS` from `src/game/scares.js`.
    - **Validates: Requirements 5.1, 12.2**

  - [x]* 5.8 Write property test in `tests/questEngine.holds.property.test.js`
    - **Property 4: Dialog, Wallpaper_Scare and hidden-page holds**
    - Check (a) no start while a dialog is open, the Wallpaper_Scare_Toast is visible, or the page is hidden; (b) no overlap with the Wallpaper_Scare_Toast; (c) shows after a close at `c` start at or after `c + 900`; (d) with no other hold, the next show starts no later than `c + 1500`.
    - **Validates: Requirements 4.8, 5.2, 5.3, 5.4, 5.6, 5.7, 5.9, 12.2**

  - [x]* 5.9 Write property test in `tests/questEngine.single.property.test.js`
    - **Property 5: At most one Quest_Toast is visible**
    - **Validates: Requirements 4.1, 12.2**

  - [x]* 5.10 Write property test in `tests/questEngine.relevance.property.test.js`
    - **Property 6: Irrelevant queued notifications are never shown**
    - `chapter1Complete` may flip between enqueue and show.
    - **Validates: Requirements 3.6, 12.2**

  - [x]* 5.11 Write property test in `tests/questEngine.idle.property.test.js`
    - **Property 7: Idle reminder timing and uniqueness**
    - **Validates: Requirements 6.1, 6.2, 6.3, 6.6, 6.7, 12.2**

  - [x]* 5.12 Write property test in `tests/questEngine.hidden.property.test.js`
    - **Property 8: Hidden time never counts toward the Idle_Period**
    - **Validates: Requirements 6.4, 6.5, 12.2**

  - [x]* 5.13 Write property test in `tests/questEngine.calm.property.test.js`
    - **Property 9: Calm_Mode does not change quest behavior, and the engine is deterministic**
    - Same timeline with a gate whose `isCalmMode()` is `true` and `false` gives identical logs; the same timeline run twice gives identical logs.
    - **Validates: Requirements 3.8, 5.10, 12.2**

- [x] 6. Checkpoint: pure core
  - Run `npm test`. All Phase 1, Phase 2 and new pure tests must pass. Ensure all tests pass, ask the user if questions arise.

- [x] 7. Additive Desktop and atmosphere hooks
  - [x] 7.1 Route Desktop saves through `mergeProgress` in `src/os/desktop.js`
    - Add `DESKTOP_FIELDS = ['chapter1Complete', 'chapter1HintLevel']` and one internal `persist(patch)`: return when destroyed; update the session copy with `mergeProgress(progress, patch)` first; then `saveProgressFn(mergeProgress(loadProgressFn(), pick(progress, DESKTOP_FIELDS)))` inside `try`.
    - `handleSolved` returns early when destroyed and calls `persist({ chapter1Complete: true })` (still exactly one `saveProgress` call per solve). The puzzle `save: (next) => persist(pick(next, DESKTOP_FIELDS))`. The puzzle `load: () => progress` stays.
    - This fixes the stale `tutorialComplete` and `calmMode` overwrite and the save after Reset. The `saveProgress` option keeps its `(progressObject) => void` signature, and a throwing `saveProgress` still unlocks for the session.
    - _Requirements: 9.9, 9.10, 10.2, 10.5, 11.11_

  - [x] 7.2 Add quest callbacks and members to `src/os/desktop.js`
    - Optional `onDesktopShown`, `onAppOpened(appId)`, `onDiaryOpenedAfterSolve`, `onDialogOpen`, `onDialogClose`, all defaulting to no-ops and each call wrapped in `try`.
    - `markShown()` calls `onDesktopShown` once per Desktop and does nothing after destroy. `getProgress()` returns the session copy.
    - `onAppOpened` fires in `openApp` only when the window was not already open. `onDiaryOpenedAfterSolve` fires in the delayed success callback right after `openNotesWindow({ fileId: 'mira_diary.txt' })` and before `requestWallpaperScare()`. `onDialogOpen` fires after `activeDialog` is set in `openPuzzle` and `openUnavailableDialog`; `onDialogClose` fires in `closeActiveDialog` after `current.close()`.
    - Without these options the Desktop behaves as in Phase 2.
    - _Requirements: 3.3, 3.4, 10.1, 10.2, 10.5_

  - [x] 7.3 Add `onToastChange` and `isToastVisible` to `src/os/atmosphere.js`
    - `installAtmosphere({ ..., onToastChange = () => {} })` calls `onToastChange(true)` right before `toastHost.append(toastEl)` and `onToastChange(false)` in `clearEffect()` after a Toast is removed (timeout, close button, Calm_Mode cancel, destroy). Calls are wrapped in `try`.
    - Return `isToastVisible()`. `registerScare`, `fireScare`, the retry, text, sound and dimming stay unchanged.
    - _Requirements: 4.8, 5.9, 5.11, 10.5_

  - [x]* 7.4 Write tests in `tests/desktop.quests.test.js`
    - `onAppOpened('explorer')` fires only for a new window; `onDialogOpen` and `onDialogClose` fire for the Puzzle_Dialog and "Not available yet"; `onDiaryOpenedAfterSolve` fires once after the solve and not on later `openFile('mira_diary.txt')`; `markShown` calls `onDesktopShown` once and not after destroy.
    - With no callbacks, one `saveProgress` call per solve. `persist` merges onto stored progress so a stored `tutorialComplete: true` and a changed `calmMode` survive a Chapter 1 save. No save after `destroy()`, including a solve that resolves late.
    - _Requirements: 3.3, 3.4, 9.9, 10.1, 10.2, 11.11_

  - [x]* 7.5 Write tests in `tests/atmosphere.quests.test.js`
    - `onToastChange(true)` happens before the Toast is attached; `onToastChange(false)` on timeout, close, Calm_Mode cancel and destroy; `isToastVisible()` follows the Toast; behavior is unchanged without the option.
    - _Requirements: 4.8, 5.9, 5.11_

- [x] 8. Checkpoint: Phase 1 and Phase 2 stay green
  - Run `npm test` (`node --test`). Every Phase 1 and Phase 2 test must pass unchanged, including the single `saveProgress` call assertion in `tests/chapter1.flow.test.js`, the "failing saveProgress still unlocks" test, `tests/desktop*.test.js`, `tests/atmosphere*.test.js`, `tests/scares.*.property.test.js` and `tests/screens.test.js`. Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 11.1, 11.9, 11.10, 11.11, 11.13_

- [x] 9. Quest_Notifier DOM component
  - [x] 9.1 Create `src/os/questNotifier.js` with the loop, rendering and lifecycle
    - `installQuestNotifier(options)` with the injectable options from design.md (`toastHost`, `announce`, `isTyping`, `loadProgress`, `saveProgress`, `getProgress`, `openApp`, `openFile`, `focusFallback`, `isWallpaperToastVisible`, `now`, `setTimer`, `clearTimer`, `doc`). Returns `{ notify, destroy, getState }`.
    - Reads `shownQuestIds` once at install; reads `isWallpaperToastVisible()` at install. `notify(event)` runs `step`, removes the element on `closedId`, renders a new `showId`, announces `"<title>. <text>"` once through `announce` (inside `try`), saves through `updateProgress({ shownQuestIds }, { load, save })`, and reschedules one wake timer at `nextWakeAt`. `isTyping` throwing counts as typing.
    - DOM: `div.toast.quest-toast[role=group][aria-label="Quest notification"]` with `data-quest-id` and `data-kind`, a `button.quest-toast__body` (title and text spans) and a `button.toast__close[aria-label="Close quest notification"]`. No `role="status"` or `aria-live`. Text only through `textContent`. Showing does not move focus.
    - Document listeners: `keydown`, `pointerdown`, `wheel` (capture) send `activity`; `visibilitychange` sends `visibility`; `focusin` records the last focused element outside the toast.
    - `destroy()` removes the toast, clears all timers and listeners, drops the state, and makes later `notify` calls and saves no-ops. Calm_Mode changes are not observed, so a visible toast stays.
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.7, 4.9, 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 5.9, 5.10, 5.11, 6.2, 6.4, 6.5, 7.6, 7.9, 8.1, 8.2, 8.3, 8.5, 8.8, 8.10, 9.10, 10.4, 11.12, 12.5_

  - [x] 9.2 Add interaction, focus return and auto-dismiss to `src/os/questNotifier.js`
    - Body click and Enter on the body (with `preventDefault`) run the action, then close; no action means close only. The close button and Escape inside the toast close without the action. Each close sends `toastClosed`.
    - Actions call `openApp(action.appId)` or `openFile(action.fileId)` inside `try`. Unknown types or targets close without throwing. The close after an action is idempotent (an `openFile` that opens the Puzzle_Dialog already closed the toast through `dialogOpened`).
    - Focus return on close when focus was inside the toast and the action did not move it: the recorded element if still connected, otherwise `focusFallback()`.
    - Auto-dismiss after `TOAST_VISIBLE_MS`. `focusin` or `pointerenter` pauses it; when both focus and pointer have left, a full 8 s timer restarts.
    - _Requirements: 4.5, 4.6, 7.1, 7.2, 7.3, 7.4, 7.5, 7.7, 7.8, 7.10_

  - [x]* 9.3 Write tests in `tests/questNotifier.test.js`
    - Fake DOM and fake timers (injected `now`, `setTimer`, `clearTimer`). Define any missing fake-DOM helpers (for example `isConnected`) inside this file so `tests/fakeDom.js` stays unchanged.
    - Rendering in the Toast_Host with `toast quest-toast`, no `role="status"` or `aria-live`; body click with and without action; close button and Escape without action; Enter on the body; unknown action closes without throwing; auto-dismiss at 8 s, pause on `focusin` and `pointerenter`, full restart; focus left in place on show; focus return to the previous element or `focusFallback`; exactly one announcement per show and none for dropped ids; `dialogOpened` and `wallpaperShown` close a visible toast and keep its id; Calm_Mode on keeps a visible toast; `destroy` removes the toast and blocks later saves; a throwing `saveProgress` still shows each id once; accessible names contain "quest" or "notification"; the notifier never calls the Desktop `saveProgress`.
    - _Requirements: 4.5, 4.6, 4.7, 4.9, 5.8, 5.9, 7.1, 7.2, 7.3, 7.5, 7.6, 7.7, 7.8, 7.9, 7.10, 8.1, 8.2, 8.3, 8.8, 8.10, 9.10, 11.12, 12.3_

- [ ] 10. Wire up `src/main.js`
  - [ ] 10.1 Install the Quest_Notifier next to `installAtmosphere`
    - In the `mountDesktop` wrapper, pass `onDesktopShown`, `onAppOpened`, `onDiaryOpenedAfterSolve`, `onDialogOpen`, `onDialogClose` to the real Desktop, forwarding each to `quests.notify(...)`. Pass `onToastChange` to `installAtmosphere`, mapped to `wallpaperShown` and `wallpaperClosed`.
    - Call `installQuestNotifier` with `desktop.toastHost`, `announce`, `isTyping: () => gate.isTyping()`, `getProgress: () => desktop.getProgress()`, `desktop.openApp`, `desktop.openFile`, `desktop.focusIconGrid`, `isWallpaperToastVisible: () => atmosphere.isToastVisible()`, and `document`.
    - `desktop.destroy` destroys the notifier, then the atmosphere, then the Desktop. `showDesktop` calls `desktop.markShown()` after mounting; the tutorial success path calls it in `done.then(() => { lock.destroy(); desktop.markShown(); })`.
    - _Requirements: 2.6, 4.9, 9.8, 10.1, 10.3, 10.4_

  - [ ]* 10.2 Write the import graph test in `tests/imports.test.js`
    - Read the source files' `import` lines. Check `src/game/quests.js` has no imports, `src/game/questEngine.js` and `src/game/progress.js` import only `./quests.js`, `src/os/questNotifier.js` imports only the modules listed in design.md, and only `src/main.js` imports `questNotifier.js`. This rules out a `progress.js` and `quests.js` cycle.
    - _Requirements: 12.1, 12.5_

- [ ] 11. Quest_Toast styles in `styles/desktop.css`
  - Add `.quest-toast`, `.quest-toast__body`, `.quest-toast__title`, `.quest-toast__text` rules next to the existing `.toast` rules (additive). Text at least 16px with at least 4.5:1 contrast on the Toast background; the body button looks like text, not a link.
  - Visible focus indicator with `var(--focus)` on the body and the close button.
  - `.calm-mode .quest-toast { animation: none; transition: none; }`. The existing `prefers-reduced-motion` rule covers Reduced_Motion.
  - The toast fits above the Taskbar at 1280x720 to 1920x1080 (max width and wrapping).
  - _Requirements: 4.7, 7.11, 8.4, 8.5, 8.6, 8.7, 8.9_

- [ ] 12. Checkpoint: full suite
  - Run `npm test` (`node --test`). Every Phase 1, Phase 2 and Phase 3 test must pass, including `tests/chapter1.flow.test.js`'s single-save assertion. Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 11.1, 11.9, 11.10, 11.11, 11.13_

- [ ] 13. Documentation
  - [ ] 13.1 Update `README.md`
    - Add a "Quest Notifications" section, the new files in the file map (`src/game/quests.js`, `src/game/questEngine.js`, `src/os/questNotifier.js`, new tests and `tests/questSim.js`), and a note that progress moved to version 3 with automatic migration of v1 and v2 saves. In credits, state that Quest Notifications add no sound or image files; keep the other credits accurate.
    - _Requirements: 13.1, 13.2_

  - [ ] 13.2 Update `docs/manual-qa.md`
    - Add a "Quest Notifications" section with every check from R13.3: each toast at its trigger, queue order, 8 s auto-dismiss and its pause on focus or hover, click and Enter actions, close button and Escape, holding while typing and while an Access Denied dialog is open, a queued toast that waits for the Wallpaper_Scare_Toast and shows about 1 s after it closes, a visible toast closing when the Wallpaper_Scare_Toast appears, the 60 s Idle_Reminder and its full restart after a hidden tab becomes visible, show-once across reload, v2 save migration, Reset clearing Shown_Ids, Calm_Mode and Reduced_Motion with no motion, screen reader announcements, keyboard-only use, 1280x720 and 1920x1080.
    - In the existing "Saved progress" section, `"version":2` becomes `"version":3`, the key list gets `shownQuestIds` before `calmMode`, and the "newer version" example `{"version":3}` becomes `{"version":4}`.
    - _Requirements: 13.3, 13.4_

- [ ] 14. Final checkpoint
  - Run `npm test`. All tests must pass. Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP. Sub-tasks 5.5 to 5.13 need the harness from 5.3.
- Task 3 is not optional. After the version bump in 2.1 the five existing progress test files fail until they are updated, and they carry Properties 11, 13, 14 and 15.
- Task 7.1 is the accepted Desktop save fix from design.md "How saves merge": both Desktop save sites go through `persist`, which fixes the stale `tutorialComplete` and `calmMode` overwrite and blocks saves after Reset.
- The notification bell and quest history list are out of scope and have no tasks.
- Each task references requirement clauses for traceability. Property sub-tasks reference the design property number.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "1.3", "2.1"] },
    { "id": 2, "tasks": ["2.2", "2.3", "2.4", "2.5", "3.1", "3.2", "3.3", "3.4", "3.5"] },
    { "id": 3, "tasks": ["2.6"] },
    { "id": 4, "tasks": ["4"] },
    { "id": 5, "tasks": ["5.1"] },
    { "id": 6, "tasks": ["5.2"] },
    { "id": 7, "tasks": ["5.3", "5.4"] },
    { "id": 8, "tasks": ["5.5", "5.6", "5.7", "5.8", "5.9", "5.10", "5.11", "5.12", "5.13"] },
    { "id": 9, "tasks": ["6"] },
    { "id": 10, "tasks": ["7.1", "7.3"] },
    { "id": 11, "tasks": ["7.2", "7.5"] },
    { "id": 12, "tasks": ["7.4"] },
    { "id": 13, "tasks": ["8"] },
    { "id": 14, "tasks": ["9.1"] },
    { "id": 15, "tasks": ["9.2"] },
    { "id": 16, "tasks": ["9.3", "10.1"] },
    { "id": 17, "tasks": ["10.2", "11"] },
    { "id": 18, "tasks": ["12"] },
    { "id": 19, "tasks": ["13.1", "13.2"] },
    { "id": 20, "tasks": ["14"] }
  ]
}
```
