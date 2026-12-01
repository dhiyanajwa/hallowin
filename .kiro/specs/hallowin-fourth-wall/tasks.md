# Implementation Plan: HalloWin Fourth Wall

## Overview

JavaScript (ES modules), the same stack as the earlier phases. The plan starts with the pure changes: Progress version 8 in `src/game/progress.js` and the two new Thoughts in `src/game/thoughts.js`, together with the allowed edits to existing tests and one full run of the suite to confirm the edit list. It then adds the pure `src/game/fourthWallRules.js`, the `src/os/fourthWall.js` shell, the Atmosphere, Desktop, and `src/main.js` wiring, the new CSS partial, and finally the README and the manual QA checklist.

Rules for every task:

- Changes are additive except the three changes listed in requirements.md "These existing behaviors change on purpose" (version 7 to 8, the two new Thoughts, `catchUpHolds` returning `false` for them). Every existing export keeps its name and signature.
- `src/main.js` gains no import statement and keeps every binding. It only passes new options and forwards the new hooks to `think(...)`.
- The feature is opt-in: `mountDesktop` installs a Fourth_Wall only with `fourthWall: true`. Without it the Desktop adds no listener, timer, element, title change, save, hook call, or request.
- `src/game/progress.js` keeps importing only `./quests.js` and `./thoughts.js`. `src/game/fourthWallRules.js` imports only `./progress.js`. `src/os/fourthWall.js` is imported only by `src/os/desktop.js` and imports neither `src/os/thoughtBubble.js` nor `src/os/questNotifier.js`.
- `canFire()` and the rest of `src/game/scares.js` stay unchanged. The Fourth_Wall_Block check lives in the Fourth_Wall and the Atmosphere `lateNight` effect.
- `lateNight` is recorded only by `fourthWall.recordLateNightShown()`, reached from the Atmosphere `onLateNightShown` callback through `desktop.recordLateNightShown()`.
- Existing test files change only in tasks 1.2 and 1.4, and only with the edits listed in Requirement 13.3 to 13.5. If any other existing test fails, stop and report it to the user instead of editing it. `tests/fakeDom.js` may only gain new helpers.
- Every test task is required. No task is optional.
- Each property test goes in its own file under `tests/` with `numRuns >= 100`, tagged `// Feature: hallowin-fourth-wall, Property N: <title>` and `// **Validates: Requirements X.Y**`.
- Run the suite with `npm test` (`node --test`, single run, never watch mode).
- No new sound, image, or font file. No code or CSS changed by this feature references a path under `assets/` other than the ten Known_Assets.
- No spec under `.kiro/specs/` is edited during implementation.

## Tasks

- [ ] 1. Progress version 8, the two new Thoughts, and the allowed existing-test edits
  - [ ] 1.1 Implement Progress version 8 in `src/game/progress.js`
    - Set `PROGRESS_VERSION = 8`; insert `shownScareIds` and `lastSeenAt` into `PROGRESS_KEYS` directly after `shownThoughtIds`, in that order.
    - Export the frozen `SCARE_IDS = ['fileGlitch', 'lateNight', 'ghostCursor']` and `normalizeShownScareIds(list)` built on the shared `normalizeIds` helper (Scare_Ids only, first occurrence, order kept, `[]` for a non-array, never throws).
    - `defaultProgress` returns `shownScareIds: []` and `lastSeenAt: null`; `resetProgressObject` keeps only Calm_Mode.
    - A v8 save is valid only when every v7 field is valid, `shownScareIds` is an array of strings, and `lastSeenAt` is `null` or a finite number.
    - Migration: v8 to a cleaned copy (`shownQuestIds`, `shownThoughtIds`, `shownScareIds` cleaned, no catch-up); v7 to v8 with `shownScareIds: []` and `lastSeenAt: null`; v1 to v6 to the previous result plus the two fields; anything else, including v9+, to default Progress without throwing.
    - `mergeProgress`: `shownScareIds` by ordered union over `SCARE_IDS`, ignoring a patch value that is not an array of strings; `lastSeenAt` by maximum for a finite patch value, stored value kept otherwise, stored `null` lower than any finite number. Keep every existing merge rule.
    - `serializeProgress` writes keys in `PROGRESS_KEYS` order with `shownScareIds` cleaned.
    - Add no import.
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 8.8, 8.9, 8.10, 8.11, 8.12, 8.13, 8.15, 8.16_

  - [ ] 1.2 Apply the version 8 edits to the existing progress and Python Notes tests
    - Apply edit kinds a to g of Requirement 13.3 only to the progress test files listed in Requirement 13.5, and only where a check would otherwise fail.
    - Apply edit kinds a, b, and g only to `tests/pythonNotes.markTutorialComplete.property.test.js` (its valid current-version generator and comments).
    - Apply edit kinds a and g only to `tests/pythonNotes.quests.test.js` (the two `version` checks of 7 and the comments naming version 7).
    - Generators of valid v8 Progress use `fc.shuffledSubarray(SCARE_IDS)` and `fc.oneof(fc.constant(null), <finite number>)`; keep the same or larger `numRuns` and the same kinds of checks.
    - _Requirements: 13.3, 13.5, 13.6_

  - [ ] 1.3 Add the two Trigger_Thoughts to `src/game/thoughts.js`
    - Append `t-cameback` (`{ type: 'cameBack' }`, level 0, "You came back. I knew you would.") and `t-ghostcursor` (`{ type: 'ghostCursorOpened' }`, level 4, "I didn't click that.") after `t-choice`, deeply frozen like the others.
    - Append `cameBack` and `ghostCursorOpened` to `THOUGHT_TRIGGERS`.
    - Make `catchUpHolds(id, progress)` return `false` for both new ids before the level check, without throwing, so `catchUpIds` and the engine catch-up walk never offer them.
    - Keep the twelve existing Thoughts and the zero-import rule; make no change to `src/game/thoughtEngine.js` or `src/os/thoughtBubble.js`.
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.7, 7.8, 7.9, 7.10, 7.12_

  - [ ] 1.4 Apply the Thought_Catalog edits to the existing thought tests
    - `tests/thoughts.catalog.test.js`: in "THOUGHT_CATALOG equals the R1.1 table in order" only, append the two entries of Requirement 7.1 to `EXPECTED` and change the length check 12 to 14.
    - `tests/thoughts.content.test.js`: in `isSafeTrigger` only, also accept `cameBack` and `ghostCursorOpened`.
    - `tests/thoughts.catchUp.test.js`: in "a migrated version 5 save at level 6 shows no bubble on load and the Thoughts_Window lists twelve lines" only, expect the texts of the twelve Thoughts in `ALL_IDS` (length check 12 stays), and change the `p.version` check from 7 to 8.
    - Make no other edit.
    - _Requirements: 13.4, 13.5, 13.6_

  - [ ] 1.5 Run the full suite once to confirm the edit list
    - Run `npm test` (`node --test`, single run).
    - If an existing test outside the files edited in 1.2 and 1.4 fails, stop and report the failing test file and assertion to the user. Do not edit it.
    - _Requirements: 13.1, 13.2, 13.7, 12.6_

- [ ] 2. New tests for Progress version 8 and the new Thoughts
  - [ ] 2.1 Write unit tests in `tests/progress.v8.test.js`
    - `PROGRESS_VERSION === 8`; exact `PROGRESS_KEYS` order; defaults; `SCARE_IDS` value and freezing; `normalizeShownScareIds` on unknown ids, duplicates, non-arrays.
    - Invalid `shownScareIds` (non-array, non-string slot) and invalid `lastSeenAt` (string, `NaN`, `Infinity`) give default Progress.
    - Migration of one valid v1, v5, v6, and v7 save each, with literal expected results; a v9 save gives default Progress.
    - `lastSeenAt` merge by maximum (stale lower patch ignored, `null` patch ignored, stored `null` replaced); `shownScareIds` merge by ordered union; Reset keeps only Calm_Mode.
    - Import graph of `progress.js` stays `./quests.js` and `./thoughts.js`.
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.7, 8.8, 8.9, 8.10, 8.11, 8.15, 8.16, 12.2i_

  - [ ] 2.2 Write property test in `tests/progress.v8.migrate.property.test.js`
    - **Property 5: Migration never throws and keeps every field**
    - **Validates: Requirements 8.5, 8.6, 8.7, 8.8, 8.9**

  - [ ] 2.3 Write property test in `tests/progress.v8.merge.property.test.js`
    - **Property 6: Merge never lowers lastSeenAt and never drops a Scare_Id**
    - Interleave Fourth_Wall saves with the existing writers through `updateProgress` on a fake store, with stale snapshots, invalid values, and failed saves.
    - **Validates: Requirements 5.1, 5.2, 8.10, 8.11**

  - [ ] 2.4 Write property test in `tests/progress.v8.roundtrip.property.test.js`
    - **Property 7: Version 8 Progress round-trips**
    - **Validates: Requirements 8.14**

  - [ ] 2.5 Write property test in `tests/progress.v8.scareIds.property.test.js`
    - **Property 8: Scare_Id cleaning keeps only known ids, in first-seen order**
    - **Validates: Requirements 8.4**

  - [ ] 2.6 Write unit tests in `tests/fourthWall.thoughts.test.js`
    - Exact catalog entries 13 and 14, `THOUGHT_TRIGGERS` order, deep freezing, `validateThought` returns `[]` for both.
    - `reduceThought` with `{ type: 'cameBack' }` and `{ type: 'ghostCursorOpened' }` offers the matching id with Due_Time `now + THOUGHT_DELAY_MS`; an unknown type is still ignored.
    - `catchUpHolds` is `false` for both ids for any Progress, and `catchUpIds` of a migrated save of every version 1 to 7 includes neither; migration adds neither to `shownThoughtIds`.
    - _Requirements: 7.1, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 7.9, 7.10, 12.2h_

- [ ] 3. Checkpoint - Ensure all tests pass
  - Run `npm test` (`node --test`) once in single-run mode and confirm every test passes, including all existing tests. Ensure all tests pass, ask the user if questions arise.

- [ ] 4. Pure Fourth_Wall_Rules
  - [ ] 4.1 Create `src/game/fourthWallRules.js`
    - Re-export `SCARE_IDS` from `./progress.js`; import nothing else.
    - Export the constants of the design: `GLITCH_IDLE_MS` 3000, `GLITCH_DURATION_MS` 400, `GHOST_IDLE_MS` 20000, `DRIFT_TIME_MS` 2000, `GHOST_PAUSE_MS` 500, `REDUCED_WAIT_MS` 1000, `ABSENCE_THRESHOLD_MS` 43200000, `COME_BACK_TITLE`, `GLITCH_NAME`, `LATE_NIGHT_MESSAGE`, `TAB_TITLE_MIN_LEVEL` 2, `FILE_GLITCH_MIN_LEVEL` 2, `GHOST_MIN_LEVEL` 4, `GHOST_MAX_CANCELLED` 2.
    - Implement `isLateNightHour`, `isLongAbsence`, `readPreviousSeenAt`, `pickGlitchIndex`, `ghostStartPoint`, and `mayStartOnceOnly`. Validate inputs and return `false`, `-1`, or `null` instead of throwing. No DOM, storage, or timers.
    - _Requirements: 3.2, 4.11, 5.3, 5.4, 5.9, 6.3, 9.12, 12.1_

  - [ ] 4.2 Write unit tests in `tests/fourthWallRules.test.js`
    - Exact constant values; `isLateNightHour` true for 0 to 3 and false for 23, 4, `NaN`, non-numbers.
    - `isLongAbsence` edges 43,199,999 ms (false) and 43,200,000 ms (true), `null` and non-finite inputs false.
    - `readPreviousSeenAt` for missing, invalid, and finite values; `pickGlitchIndex` for 0 rows (`-1`), random 0 and values near 1 (clamped); `ghostStartPoint` stays on the Work_Area edge; `mayStartOnceOnly` with and without the id.
    - Importable under Node with no DOM; imports only `./progress.js`.
    - _Requirements: 4.11, 5.3, 5.4, 12.1_

- [ ] 5. Fourth_Wall shell in `src/os/fourthWall.js`
  - [ ] 5.1 Create the `installFourthWall` core
    - Accept the injectable options of the design (`doc`, `root`, `getExplorer`, `openFile`, `getProgress`, `clock`, `isHidden`, `onVisibilityChange`, `isCalmMode`, `onCalmModeChange`, `isTyping`, `isBlocked`, `prefersReducedMotion`, `random`, `setTimer`, `clearTimer`, `updateProgress`, `onCameBack`, `onGhostCursorOpened`) with browser defaults.
    - Read Session_Scare_Ids from stored progress through `normalizeShownScareIds`; read Previous_Seen_At once, then save `{ lastSeenAt: clock() }`; save `lastSeenAt` again on every hidden transition. Keep running when a save throws.
    - Add passive Player_Input listeners (`keydown`, `pointerdown`, `pointermove`, `mousedown`, `mousemove`, `wheel`, `touchstart`) that never call `preventDefault` or stop propagation; each one, and becoming visible, performs an Idle_Reset that re-arms the glitch and ghost idle timers.
    - Return `{ destroy, hasShown, recordLateNightShown, notifyBlockChange, previousSeenAt }` (the last as a read-only accessor so the Desktop can decide `onCameBack`). `recordLateNightShown()` adds `lateNight` once and saves `{ shownScareIds: ['lateNight'] }`; `hasShown` returns `true` after destroy.
    - `notifyBlockChange()` ends any running effect on false to true and performs an Idle_Reset on true to false. `destroy()` clears timers and listeners, saves nothing, fires no hook, and makes every later call a no-op.
    - Wrap every injected dependency call so a throwing dependency skips the effect.
    - _Requirements: 1.7, 1.8, 1.9, 1.10, 1.11, 1.12, 5.1, 5.2, 5.8, 5.9, 9.6, 9.8, 9.10, 9.12_

  - [ ] 5.2 Add the Tab_Title_Scare
    - Register `tabTitle` with `registerScare`; on a hidden transition at Chapter_Level 2 or more, call `fireScare('tabTitle')`. The effect re-checks the Fourth_Wall_Block, stores the Original_Title (kept if already set), and sets "come back...".
    - Restore the Original_Title in the same visibility handler when visible, at once when Calm_Mode turns on, and on destroy. Record nothing, save nothing, announce nothing; may repeat.
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 2.9, 2.10, 2.11_

  - [ ] 5.3 Add the File_Name_Glitch
    - At Glitch_Idle_Time, with Explorer_Visible, Chapter_Level 2 or more, and `fileGlitch` not in the Session_Scare_Ids, call `fireScare('fileGlitch')`.
    - The effect re-checks the block, picks an `explorer__item--unlocked` row with `pickGlitchIndex(count, random())`, swaps only the Row_Name text to "n_corvin", adds `explorer__name--glitch` outside Reduced_Motion, records `fileGlitch` before returning, and restores after 400 ms. With no unlocked row it shows and records nothing.
    - Keep the row's `aria-label`, attributes, handlers, focus, and selection untouched; announce nothing.
    - End early with the real name on Explorer close or re-render (row detached), Calm_Mode on, block true, or destroy.
    - _Requirements: 1.1, 1.6, 1.10, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 3.10, 3.11_

  - [ ] 5.4 Add the Ghost_Cursor
    - At Ghost_Idle_Time, with Chapter_Level 4 or more, `ghostCursor` not in the Session_Scare_Ids, and fewer than two cancelled attempts, call `fireScare('ghostCursor')`.
    - Resolve the Ghost_Target (note.txt Explorer_Row while Explorer_Visible, else `[data-app-id="explorer"]`); with neither, start nothing and count nothing.
    - Append an original inline SVG with class `fourth-wall__ghost`, `aria-hidden="true"`, no tab stop, to `root`. Outside Reduced_Motion start at `ghostStartPoint(random(), area)` and move to the target center over 2000 ms, then wait 500 ms; under Reduced_Motion appear at the target center and wait 1000 ms. Then remove the element, call `openFile('note.txt')`, record `ghostCursor`, and fire `onGhostCursorOpened` once.
    - Any Player_Input, Calm_Mode on, page hidden, `notifyBlockChange()` seeing the block turn true, or destroy removes the element and clears every attempt timer in the same call, opens nothing, records nothing, and counts one cancelled attempt. Each drift and pause timer also re-checks `isBlocked()` first.
    - Request no pointer lock or capture, set no `cursor` value, dispatch no synthetic event, move no focus.
    - _Requirements: 1.1, 1.6, 1.10, 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.8, 6.9, 6.10, 6.11, 6.12, 6.13, 6.14, 6.15, 6.16, 10.5, 10.7_

  - [ ] 5.5 Create the shared test harness `tests/fourthWallHarness.js`
    - Build a Fourth_Wall on `tests/fakeDom.js` with fake timers, a fake store, a controllable clock, visibility, Calm_Mode, typing, and block sources, a fake Explorer with rows, an Explorer icon, and a real Scare_Gate installed with `setScareGate`.
    - Record every effect start (`tabTitle`, `fileGlitch`, `ghostCursor`), every `openFile` call, every save patch, and every hook call. Support `reload` (new Fourth_Wall from the saved Progress) and failing saves.
    - _Requirements: 12.1_

  - [ ] 5.6 Write unit tests in `tests/fourthWall.tabTitle.test.js`
    - "come back..." while hidden at Chapter_Level 2; no change at Chapter_Level 1; restore in the visibility handler; restore on destroy and when Calm_Mode turns on while hidden; a second hide keeps the stored Original_Title and repeats; no save and no announcement; blocked under Calm_Mode, typing (2999 ms blocks, 3000 ms allows), and the Fourth_Wall_Block.
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 2.9, 2.10, 12.2c_

  - [ ] 5.7 Write unit tests in `tests/fourthWall.fileGlitch.test.js`
    - No glitch at 2999 ms idle, glitch at 3000 ms; none with the Explorer closed or minimized or the page hidden; "n_corvin" for 400 ms then the real name; `aria-label` and other attributes unchanged; flicker class outside Reduced_Motion, instant swap without the class under it; early restore on re-render, close, Calm_Mode, block true, and destroy; no glitch with no unlocked row; `fileGlitch` saved once; no announcement.
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 3.10, 3.11, 12.2d_

  - [ ] 5.8 Write unit tests in `tests/fourthWall.ghost.test.js`
    - No attempt below Chapter_Level 4 or before 20,000 ms idle; element attributes (`aria-hidden`, no tab stop, class `fourth-wall__ghost`, no `cursor` style).
    - Drift to the note.txt row center while Explorer_Visible and to the Explorer_Icon otherwise; `openFile('note.txt')` exactly at 2000 + 500 ms; `onGhostCursorOpened` once; `ghostCursor` saved once.
    - Reduced_Motion path: element at the target center with no movement, `openFile` at 1000 ms.
    - Cancel on each Player_Input kind during the drift and during the pause: element removed and timers cleared in the same handler, no `openFile`, no save, no hook.
    - Retry once after a new full 20,000 ms idle; no third attempt after two cancels; no attempt and no count with neither target present.
    - Removal when the Fourth_Wall_Block becomes true: `notifyBlockChange()` removes the element and its timers in the same call, opens nothing, and counts one cancelled attempt; a drift timer that finds `isBlocked()` true ends the attempt the same way.
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.8, 6.9, 6.10, 6.11, 6.12, 6.13, 6.15, 12.2g_

  - [ ] 5.9 Write unit tests in `tests/fourthWall.lastSeen.test.js`
    - Previous_Seen_At read before the install-time save; `{ lastSeenAt }` saved at install and on every hidden transition regardless of Calm_Mode, level, typing, or block; a throwing save keeps the Fourth_Wall running with the same Previous_Seen_At; after destroy nothing is saved.
    - _Requirements: 5.1, 5.2, 5.8, 5.9, 9.8, 9.10, 12.2f_

  - [ ] 5.10 Write property test in `tests/fourthWall.sharedRules.property.test.js`
    - **Property 1: No scare starts under any blocking condition**
    - Generate event timelines (input, keystroke, calm, dialogOpen, dialogClose, endingStart, endingEnd, visibility, levelChange, advance) and replay them on the harness against a model of the blocking state.
    - **Validates: Requirements 1.2, 1.3, 1.4, 1.5, 1.6**

  - [ ] 5.11 Write property test in `tests/fourthWall.tabTitle.property.test.js`
    - **Property 3: The tab title equals the Original_Title while visible**
    - **Validates: Requirements 2.3, 2.6, 2.7, 2.11**

  - [ ] 5.12 Write property test in `tests/fourthWall.ghost.property.test.js`
    - **Property 4: The Ghost_Cursor never opens a window after player input in its attempt**
    - **Validates: Requirements 6.8, 6.9, 6.10, 6.11, 6.12**

- [ ] 6. Checkpoint - Ensure all tests pass
  - Run `npm test` (`node --test`) once in single-run mode and confirm every test passes, including all existing tests. Ensure all tests pass, ask the user if questions arise.

- [ ] 7. Atmosphere, Desktop, and `src/main.js` wiring
  - [ ] 7.1 Add the Late_Night_Message to `src/os/atmosphere.js`
    - Export `LATE_NIGHT_SCARE_NAME = 'lateNight'` and register it inside `installAtmosphere`. The effect drops (no toast, announcement, sound, or callback) when `isLateNightBlocked()` is true or a toast is visible; otherwise it calls `mountToast(buildMessageToast(CORVIN_SENDER, LATE_NIGHT_MESSAGE), 'lateNight', 'n_corvin: Up late again? So was she.', true)` and then calls `onLateNightShown()` once inside `try/catch`.
    - Add `requestLateNightMessage()` that reuses `requestScare` (one retry after `RETRY_DELAY_MS`). Add the optional `onLateNightShown` and `isLateNightBlocked` options with no-op defaults. `destroy` re-registers `lateNight` as a no-op; `cancel()` clears a pending retry.
    - Keep every existing toast, scare, export, and string unchanged; new strings contain neither "F12" nor "console".
    - _Requirements: 1.13, 1.15, 4.3, 4.4, 4.5, 4.6, 4.7, 4.9, 4.10, 10.6_

  - [ ] 7.2 Install the Fourth_Wall from `src/os/desktop.js`
    - Import `installFourthWall` from `./fourthWall.js`. With `opts.fourthWall === true` only, install one Fourth_Wall after the DOM and hooks exist, passing the clock, visibility sources, Calm_Mode sources, `isTyping`, `isBlocked: () => desktopDialogOpen() || endingActive()`, the Explorer rows getter, `root`, `openFile`, `getProgress`, `prefersReducedMotion`, and the two hooks through `fireHook`.
    - At the Desktop_Shown_Event, after `onDesktopShown`: fire `onCameBack` once when `isLongAbsence(previousSeenAt, clock())` holds; call `opts.requestLateNightMessage()` when `hasShown('lateNight')` is false and `isLateNightHour(clock().getHours())` holds.
    - Add `recordLateNightShown()` and `isLateNightBlocked()` (`isHidden() || desktopDialogOpen() || endingActive()`) to the returned object; both are safe with no Fourth_Wall.
    - Call `fourthWall.notifyBlockChange()` wherever `onDialogOpen` or `onDialogClose` fires and after every Ending_Reducer dispatch.
    - Destroy the Fourth_Wall in `destroy()` before `wm.destroy()` and in the Start_Menu `onReset` handler where the Countdown stops. Keep `DESKTOP_FIELDS` unchanged.
    - _Requirements: 4.1, 4.2, 5.3, 5.4, 6.6, 6.9, 8.17, 9.1, 9.2, 9.5, 9.7, 9.9, 10.5_

  - [ ] 7.3 Pass the new options in `src/main.js`
    - In the `mountRealDesktop` options add `fourthWall: true`, `requestLateNightMessage: () => atmosphere && atmosphere.requestLateNightMessage()`, `onCameBack: () => think({ type: 'cameBack' })`, and `onGhostCursorOpened: () => think({ type: 'ghostCursorOpened' })`.
    - In the `installAtmosphere` options add `onLateNightShown: () => desktop.recordLateNightShown()` and `isLateNightBlocked: () => desktop.isLateNightBlocked()`.
    - Add no import, no `notify(...)` for the new hooks, and keep the `desktop.destroy` wrapper order.
    - _Requirements: 4.1, 4.10, 5.5, 6.7, 9.3, 9.4, 9.11_

  - [ ] 7.4 Write unit tests in `tests/fourthWall.lateNight.test.js`
    - Desktop with `fourthWall: true` and an injected Clock: 23:59 no request, 00:00 request, 03:59 request, 04:00 no request.
    - Atmosphere: exact Message_Toast DOM from `buildMessageToast` (role `group`, name "Message from n_corvin", no `role="status"`), one sound, one announcement "n_corvin: Up late again? So was she.", close at 8000 ms, `visibleToastKind() === 'lateNight'`, wallpaper dimming unchanged, closes by Close, `cancel()`, Calm_Mode, and `destroy()`.
    - Retry after a typing block; the R4.7 drop when hidden, blocked, or another toast is visible; `cancel()` after an ending choice clears a pending retry.
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.9, 4.10, 10.6, 12.2e_

  - [ ] 7.5 Write unit tests in `tests/fourthWall.lateNightRecord.test.js`
    - Desktop with `fourthWall: true`, Clock at 01:00, fake store, and a real Atmosphere wired as in `src/main.js`.
    - Shown: the toast mounts, `onLateNightShown` is called once, `hasShown('lateNight')` is true, and the store received `{ shownScareIds: ['lateNight'] }` exactly once.
    - Dropped: with another toast visible, with a Desktop_Dialog open, and with a typing block whose retry is also blocked, no toast mounts, `onLateNightShown` is not called, `hasShown('lateNight')` is false, and no `shownScareIds` patch is saved.
    - Reload after shown: a new Desktop from the saved Progress at the same hour makes no `requestLateNightMessage` call.
    - _Requirements: 1.10, 1.11, 4.7, 4.8, 12.2e_

  - [ ] 7.6 Write unit tests in `tests/fourthWall.sharedRules.test.js`
    - For each Fourth_Wall_Scare on a real Desktop: no start under Calm_Mode; a keystroke 2999 ms earlier blocks and 3000 ms earlier allows; no start while each Desktop_Dialog kind is open (Puzzle_Dialog, Not_Available_Dialog, Ending_Choice_Dialog, Ending_B_Screen, Title_Card); no start in each Ending_Sequence phase (`aTyping` to `aContinue`, `bSignIn`, `bScreen`).
    - Player_Input listeners are passive and the events reach the Game unchanged.
    - _Requirements: 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 12.2a_

  - [ ] 7.7 Write unit tests in `tests/fourthWall.oncePerSave.test.js`
    - Each Once_Only_Scare starts once, saves its Scare_Id once, and does not start after a reload with the saved Progress; a failing save still keeps it from repeating in the same Desktop; after "Reset game" it may start again.
    - _Requirements: 1.10, 1.11, 1.12, 3.10, 4.8, 6.6, 8.15, 12.2b_

  - [ ] 7.8 Write unit tests in `tests/fourthWall.cameBack.test.js`
    - Absence edges 43,199,999 ms (no hook) and 43,200,000 ms (hook); no hook for `null` Previous_Seen_At; the hook fires after `onDesktopShown` and once per Desktop.
    - With a Thought_Bubble installed as in `src/main.js`: `t-cameback` shows under Calm_Mode, is listed in the Thoughts_Window, and shows at most once per save; `t-ghostcursor` is offered after a completed Ghost_Attempt.
    - _Requirements: 5.3, 5.4, 5.5, 5.6, 5.7, 6.7, 7.11, 12.2f, 12.2g_

  - [ ] 7.9 Write unit tests in `tests/fourthWall.ghostDesktop.test.js`
    - On a real Desktop with the Ghost_Cursor_Element on screen: opening each Desktop_Dialog kind and starting each Ending_Sequence removes the element and its timers in the same call, opens no window, and counts one cancelled attempt.
    - A completed attempt opens `note.txt` through the Desktop's `openFile` with its existing window and focus rules.
    - _Requirements: 6.9, 6.10, 6.16, 10.5, 12.2g_

  - [ ] 7.10 Write wiring tests in `tests/fourthWall.wiring.test.js`
    - `mountDesktop` without `fourthWall: true` adds no listener, timer, element, title change, save, hook call, or request.
    - `src/main.js` passes `fourthWall: true`, `requestLateNightMessage`, `onLateNightShown`, and `isLateNightBlocked`; the two new hooks forward only to `think(`; its import statements are unchanged.
    - `src/os/fourthWall.js` is imported only by `src/os/desktop.js` and imports neither `thoughtBubble.js` nor `questNotifier.js`; `fourthWallRules.js` imports only `./progress.js`; `src/game/scares.js` exports are unchanged.
    - No new app, Desktop icon, Taskbar pin, Start_Menu entry, Story_File, quest, or Note.
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.11, 11.8, 12.2j_

  - [ ] 7.11 Write property test in `tests/fourthWall.oncePerSave.property.test.js`
    - **Property 2: Each once-only scare starts at most once per save**
    - Timelines include reloads, failed saves, Desktop_Shown_Events at late-night hours, and Reset; `lateNight` is recorded exactly when `onLateNightShown` reaches `recordLateNightShown()`.
    - **Validates: Requirements 1.10, 1.11, 1.12, 3.10, 4.8, 6.6**

- [ ] 8. Checkpoint - Ensure all tests pass
  - Run `npm test` (`node --test`) once in single-run mode and confirm every test passes, including all existing tests. Ensure all tests pass, ask the user if questions arise.

- [ ] 9. Styles and static checks
  - [ ] 9.1 Create `styles/fourthWall.css` and import it
    - `.fourth-wall__ghost`: `position: fixed; z-index: 9500; pointer-events: none;`, opacity between 0.3 and 0.6, `transform` transition of 2000 ms.
    - `.explorer__name--glitch`: flicker animation of at most 400 ms and at most three flashes per second.
    - `.calm-mode` and `@media (prefers-reduced-motion: reduce)` set `animation: none; transition: none;` for both classes. No `cursor` property. No `assets/` reference.
    - Import it once in `styles/main.css` after `pythonNotes.css` and before the first style rule.
    - _Requirements: 3.6, 6.14, 10.1, 10.2, 10.3, 10.4_

  - [ ] 9.2 Write static tests in `tests/fourthWall.static.test.js`
    - Assets: every `assets/` path referenced by the files added or changed by this feature (`src/game/fourthWallRules.js`, `src/os/fourthWall.js`, `src/os/desktop.js`, `src/os/atmosphere.js`, `src/main.js`, `src/game/progress.js`, `src/game/thoughts.js`, `styles/fourthWall.css`, `styles/main.css`) is one of the ten Known_Assets. It does not check the contents of `assets/`, because later features may add assets.
    - Banned names of Requirement 11.7 absent from the new files; no `cursor` property in `styles/fourthWall.css`; `main.css` imports the partial once after `pythonNotes.css`.
    - Z-index: `.fourth-wall__ghost` declares `z-index: 9500`, greater than the `.taskbar` value read from `styles/taskbar.css` and less than the `.title-card` and `.ending-b` values read from `styles/endings.css`.
    - Motion guards under `.calm-mode` and `@media (prefers-reduced-motion: reduce)`.
    - Content: the new texts are exactly those of Requirement 11.1, contain no Brand_Words, Dark_Words, or Threat_Words as whole words, no "F12" or "console", no Answer_Code and no later Answer_Text, and are printable ASCII.
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 11.7, 12.2k_

- [ ] 10. Documentation
  - [ ] 10.1 Update `README.md`
    - Add a "Fourth wall" section under "Features" describing each Fourth_Wall_Scare and the Came_Back_Thought: trigger, once-per-save or repeat rule, the Ghost_Cursor retry rule, Calm_Mode and Reduced_Motion behavior, and that only the local time and page visibility are read.
    - Note Progress version 8 with `shownScareIds` and `lastSeenAt`, automatic migration of versions 1 to 7, and no bubble for `t-cameback` or `t-ghostcursor` on migrated saves.
    - List the new files in "File map", the new tests in "Tests", and each edited existing test file with the reason. In "Credits", state that no sound, image, or font file was added and that the Ghost_Cursor_Element is drawn in code.
    - _Requirements: 14.1, 14.2, 14.3, 14.4_

  - [ ] 10.2 Update `docs/manual-qa.md`
    - Add a "Fourth wall" section with every item of Requirement 14.5, and change the saved progress items to name version 8.
    - _Requirements: 14.5, 14.6_

- [ ] 11. Final checkpoint - Ensure all tests pass
  - Run `npm test` (`node --test`) once in single-run mode and confirm every test passes, including all existing tests. Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 12.6, 13.1_

## Notes

- No task is optional; every unit, property, static, and wiring test task is required (Requirement 12.5).
- Each task references specific requirement clauses for traceability.
- Property tests 1 to 8 match the design's Correctness Properties, one file and one task each.
- Task 1.5 confirms the existing-test edit list from Requirement 13.5. Any other failing existing test is reported to the user, not edited.
- `src/os/fourthWall.js` is built across tasks 5.1 to 5.4 and is only reachable from the game after task 7.2 installs it, so it is never orphaned.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.3"] },
    { "id": 1, "tasks": ["1.2", "1.4"] },
    { "id": 2, "tasks": ["1.5"] },
    { "id": 3, "tasks": ["2.1", "2.2", "2.3", "2.4", "2.5", "2.6"] },
    { "id": 4, "tasks": ["3"] },
    { "id": 5, "tasks": ["4.1"] },
    { "id": 6, "tasks": ["4.2", "5.1"] },
    { "id": 7, "tasks": ["5.2"] },
    { "id": 8, "tasks": ["5.3"] },
    { "id": 9, "tasks": ["5.4"] },
    { "id": 10, "tasks": ["5.5"] },
    { "id": 11, "tasks": ["5.6", "5.7", "5.8", "5.9", "5.10", "5.11", "5.12"] },
    { "id": 12, "tasks": ["6"] },
    { "id": 13, "tasks": ["7.1", "7.2"] },
    { "id": 14, "tasks": ["7.3"] },
    { "id": 15, "tasks": ["7.4", "7.5", "7.6", "7.7", "7.8", "7.9", "7.10", "7.11"] },
    { "id": 16, "tasks": ["8"] },
    { "id": 17, "tasks": ["9.1"] },
    { "id": 18, "tasks": ["9.2"] },
    { "id": 19, "tasks": ["10.1", "10.2"] },
    { "id": 20, "tasks": ["11"] }
  ]
}
```
