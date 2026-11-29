# Implementation Plan: HalloWin Chapters 4 to 6 and the Endings

## Overview

JavaScript (ES modules), same stack as the earlier phases. The plan follows the `hallowin-chapters-2-3` task structure. Work starts with the pure, Node-testable modules in dependency order: the chapter data files, the File_Catalog chain, the Quest_Catalog and Quest_Engine, the Progress_Store version 5 bump, and the Restore_Decision. After that come the Countdown_Model and ending reducer, then the DOM modules: the Taskbar and Countdown controller, the Atmosphere toasts, the Desktop tables and ending effects, the `main.js` wiring, the CSS, and the docs.

Rules for every task:

- Changes are additive. Make only the changes listed in design.md "Changes to existing modules". Existing exports keep their names and signatures. The only deliberate behavior changes are: the `private-folder` text, `chapter4Pending` read as `chapterLevel(p) === 3`, `puzzleFor` covering `chapter1` to `chapter6`, `PROGRESS_VERSION` 4 to 5, and the Restore_Decision reading `endingChosen === "A"` (with Daniel's role text on the restored page).
- Do not change `explorer.js`, `startMenu.js`, `unlockDialog.js`, `puzzleDialog.js`, `puzzle.js`, `scares.js`, `questNotifier.js`, `windowManager.js`, `notes.js`, `vellum-labs/team.html`, `chapter1.js`, `chapter2.js`, `chapter3.js`, or `tutorial.js`.
- `src/chapters/chapter4.js`, `chapter5.js`, `chapter6.js`, `src/game/countdown.js`, `src/game/ending.js`, `src/game/files.js`, and `src/game/quests.js` import nothing. `src/game/progress.js` imports only `./quests.js`. `src/game/teamRestore.js` imports only `./progress.js`.
- The Corvin_Second_Toast shows only through `fireScare`, so the Scare_Gate (Calm_Mode and the Typing_Window) decides. The Sign_In_Toast is part of Ending_B and is shown without the Scare_Gate, silent under Calm_Mode or Reduced_Motion.
- Existing test files change only in tasks 4.3, 4.4, 5.2 to 5.6, 6.3, 6.4, and 12.3, and only in the edit kinds of Requirement 19.2 for the files of Requirement 19.3. Every other existing test file, including `tests/questSim.js`, stays unchanged and must pass. `tests/fakeDom.js` may only gain new helpers; existing helpers keep their behavior.
- Every test task is required. No task is optional.
- Each property test goes in its own file under `tests/` with `numRuns >= 100` (200 to 300 for timeline properties 4, 5, 10, and 13), tagged `// Feature: hallowin-chapters-4-6-ending, Property N: <text>` and `// **Validates: Requirements X.Y**`. New test file names avoid the prefixes `desktop*`, `corvin*`, `atmosphere*`, `scares*`, `questEngine.*`, and `teamRestore*`.
- Run the suite with `npm test` (`node --test`, single run, no watch mode).
- New user-facing text has no Microsoft product names (including "Notepad"), no violence, no gore, and no explicit threats. No new image, sound, or font file is added.

## Tasks

- [x] 1. Chapter 4, 5, and 6 data (pure)
  - [x] 1.1 Create `src/chapters/chapter4.js`
    - No imports. Export the frozen `CHAPTER4_FRAGMENTS`, `CHAPTER4_PUZZLE`, and the frozen `DESIGN_FILE_LINES`, exactly as in design.md "chapters/chapter4.js".
    - Five-line starter code joined by `\n`, fourth line indented with exactly four spaces. `expectedOutput: 'designs/hallowin_draft.png'` written as a literal. `hintKey: 'chapter4HintLevel'`.
    - `DESIGN_FILE_LINES`: the five lines of R4.3 in order, text only.
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 4.2, 4.3, 4.4, 18.8_

  - [x] 1.2 Create `src/chapters/chapter5.js`
    - No imports. Export `CHAPTER5_ENTRY = 'unknown'`, `CHAPTER5_PUZZLE`, and the frozen `DOOR_LOG_LINES`, exactly as in design.md "chapters/chapter5.js".
    - Five-line starter code joined by `\n`, third and fifth lines indented with exactly four spaces. `expectedOutput: 'ALERT'`. `hintKey: 'chapter5HintLevel'`.
    - `DOOR_LOG_LINES`: the eight lines of R6.2 in order, with two spaces between time and event.
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 6.2, 6.3, 6.4, 18.8_

  - [x] 1.3 Create `src/chapters/chapter6.js`
    - No imports. Export `CHAPTER6_SOURCE = 'mira-laptop'`, `CHAPTER6_PUZZLE`, `TRACE_HEADING`, `TRACE_FINAL_LINE`, the frozen `TRACE_FIXED_LOGINS`, the frozen `TRACE_FALLBACK`, `traceLoginLine(date, time)`, and `buildTraceLines(clock)`, exactly as in design.md "chapters/chapter6.js".
    - Three-line starter code joined by `\n`, second line indented with exactly four spaces. `expectedOutput: 'login from mira-laptop'`. `hintKey: 'chapter6HintLevel'`.
    - `buildTraceLines` reads local `getFullYear`, `getHours`, `getMinutes` inside a `try`, uses `TRACE_FALLBACK` for an invalid Date or a year outside 1000 to 9999, keeps the fixed logins dated before `${year}-10-31`, and returns heading, kept lines, the Today line, and the final line. It never throws.
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.8, 10.2, 10.3, 10.4, 10.5, 18.8_

  - [x] 1.4 Write unit tests in `tests/chapter4.test.js`
    - `validatePuzzleDefinition(CHAPTER4_PUZZLE)` returns `[]`.
    - Exact lesson line, exact starter code string, hints in order, prompt, success text, wrong text, `id`, `fileId`, and `hintKey`.
    - `expectedOutput === CHAPTER4_FRAGMENTS.join("")`, and the fragment list literal in the starter code matches `CHAPTER4_FRAGMENTS`. `checkOutput` accepts the output with and without one trailing `"\n"`, and rejects other text.
    - `DESIGN_FILE_LINES`: exact lines and order; contains "hallowin_draft.png", "Mira Hale", "June 14, 2025", and one line naming the Vellum Labs investor pitch, "Daniel Corvin", and "September 30, 2025"; no image path; the array is frozen.
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 3.10, 4.2, 4.3, 4.4, 20.2_

  - [x] 1.5 Write unit tests in `tests/chapter5.test.js`
    - Same puzzle checks for `CHAPTER5_PUZZLE`, including the one-space join of the two lesson lines.
    - `expectedOutput === (CHAPTER5_ENTRY === "unknown" ? "ALERT" : "ok")`, accepted by `checkOutput` with and without one trailing newline; `"ok"` is rejected.
    - `DOOR_LOG_LINES`: exact lines and order, "11:47 PM  front door unknown entry" before "11:49 PM  bedroom window sensor opened", every time line matches `/^\d{1,2}:\d{2} PM  \S/`, no word from the gore and threat lists of `tests/quests.test.js`, and the array is frozen.
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 5.9, 5.10, 6.2, 6.3, 6.4, 20.2_

  - [x] 1.6 Write unit tests in `tests/chapter6.test.js`
    - Same puzzle checks for `CHAPTER6_PUZZLE`, including the one-space join of the two lesson lines.
    - `expectedOutput === "login from " + CHAPTER6_SOURCE`, accepted by `checkOutput` with and without one trailing newline.
    - `buildTraceLines` for the four clocks in design.md "Trace_Window lines": 2025-03-02 14:05 and 2025-12-01 09:30 (clock dates before and after October 31; every fixed line left out; Today line last), 2026-01-15 00:07 (every fixed line kept, Today line last), and an invalid Date (`TRACE_FALLBACK`). Every login line names `mira-laptop`.
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.8, 9.9, 9.10, 10.2, 10.3, 10.4, 10.5, 20.2_

  - [x] 1.7 Write property test in `tests/puzzle.late.property.test.js`
    - **Property 6: The new puzzles accept the right output from any program and reject every near miss**
    - For each puzzle, generate a template program that prints the answer (Chapter 4: loop with `+`, `"".join(fragments)`, a generated variable name, the literal; Chapter 5: `==` with the literal, a generated variable name, the literal print; Chapter 6: the parameter, a generated parameter name, the literal). Compute its known stdout in JavaScript from `CHAPTER4_FRAGMENTS`, `CHAPTER5_ENTRY`, or `CHAPTER6_SOURCE` and check acceptance with and without one trailing newline.
    - Every single-character insertion, deletion, or substitution of the expected text is rejected, with and without one trailing newline. `"ok"` is always rejected for Chapter 5.
    - **Validates: Requirements 3.9, 3.10, 5.9, 5.10, 9.9, 9.10**

  - [x] 1.8 Write property test in `tests/trace.lines.property.test.js`
    - **Property 12: Trace lines put Today last and keep only earlier logins**
    - Dates from years 1000 to 9999, any month, day, hour, and minute, plus invalid Dates. `buildTraceLines` never throws.
    - First line `TRACE_HEADING`, last line `TRACE_FINAL_LINE`, second-to-last the Today line from local time (or `TRACE_FALLBACK`), the middle lines exactly the fixed logins dated before `${Y}-10-31` in fixed order, and every login line matches `/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}  login from mira-laptop$/`.
    - **Validates: Requirements 10.2, 10.3, 10.4, 10.5**

- [x] 2. File_Catalog for the Late_Files (pure)
  - [x] 2.1 Update `src/game/files.js`
    - Keep `FILES` and `listFiles` exactly as they are. Add the frozen `LATE_FILES` list from design.md "game/files.js" (ids equal names; `send_evidence.exe` with `puzzleId: null`, chapter 6, `opens: 'ending'`).
    - Extend the chapter flag list to six flags, so `chapterLevel` returns 0 to 6 with the same stop-at-first-non-`true` and stop-on-throw rules.
    - `findFile` searches `FILES`, then `LATE_FILES`. `getFileStatus` returns `locked` only when the level is one below the chapter and `puzzleId` is a string. `routeOpen` code is unchanged, so unlocked Late_Files route to `notes` or `ending`.
    - Export `listStoryFiles(progress)` returning `[...FILES, ...LATE_FILES]` with statuses. Add the four Late_File entries to the Prerequisite_Line table.
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 1.10, 1.11, 1.12, 2.1, 2.2_

  - [x] 2.2 Write unit tests in `tests/files.late.test.js`
    - The R1.5 table for every Chapter_Level 0 to 6 and every Story_File, built from minimal Progress objects; the Route of every Late_File at every level; `send_evidence.exe` never `locked` and routing to `{ kind: "ending", fileId: "send_evidence.exe" }` at level 6.
    - Later flags without earlier ones (for example `chapter5Complete: true` with `chapter4Complete: false`) never unlock or offer the later file.
    - `LATE_FILES` fields and freezing; `listFiles` still returns the four Early_Files; `listStoryFiles` returns the eight Story_Files in order.
    - `prerequisiteLine` for every Late_File, the two existing values, and `mira_diary.txt`, `note.txt`, `"__proto__"`, `""`, `42`, `null`, `undefined`, and `{}`.
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 1.10, 1.11, 2.1, 2.2, 20.2_

  - [x] 2.3 Write property test in `tests/late.chapterOrder.property.test.js`
    - **Property 1: Chapter order is never skipped**
    - Generator: `fc.anything()`, records of arbitrary values for the six chapter flags (`requiredKeys: []`), objects with throwing getters on any flag subset, and a throw-all Proxy built inside the property from a sentinel.
    - Model level written from the Glossary. `getFileStatus`, `routeOpen`, `listFiles`, and `listStoryFiles` never throw; every Story_File status equals the R1.5 table at the model level; Routes follow the status (`puzzle`, `unavailable`, or the catalog `opens`); a Late_File is never `locked` or `unlocked` before the earlier chapter; `send_evidence.exe` is never `locked`.
    - **Validates: Requirements 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 1.10, 1.11, 1.12**

- [x] 3. Checkpoint - Ensure all tests pass
  - Run `npm test` once (no watch mode). The full suite must be green, including every unchanged `tests/files*`, `tests/explorer.test.js`, and `tests/startMenu.test.js` file.
  - Ensure all tests pass, ask the user if questions arise.

- [x] 4. Quest_Catalog and Quest_Engine for Chapters 4 to 6 and the ending (pure)
  - [x] 4.1 Update `src/game/quests.js`
    - Keep it import-free. Keep `chapter1Incomplete`, `chapter1Complete`, `chapter2Pending`, and `chapter3Pending` as they are.
    - Extend the private chapter flag list to six flags. Change `chapter4Pending` to `chapterLevel(p) === 3`. Add a private `endingIsA(p)` (reads inside `try`, `false` on throw or non-object) and the Relevance_Conditions `chapter5Pending` (`=== 4`), `chapter6Pending` (`=== 5`), and `evidencePending` (`=== 6 && !endingIsA(p)`).
    - Add `'countdownEnded'` to `QUEST_TRIGGERS` with no target field in `checkTrigger`.
    - Change the `private-folder` text to "Join the path pieces with a for loop." and keep every other field.
    - Append the seven Quest_Definitions of R15.4 with the exact fields of design.md "Quest_Definitions", in order. No new `reminder`. The catalog stays deep-frozen with unique ids.
    - _Requirements: 15.1, 15.2, 15.3, 15.4, 15.5, 15.6, 15.7, 15.12, 15.13, 15.14, 15.15_

  - [x] 4.2 Update `src/game/questEngine.js`
    - Add `case "countdownEnded": return offerAll(state, triggerIs("countdownEnded"), progress);` to `applyEvent`. No other engine change; `fileOpenedAfterSolve` already matches by `fileId`.
    - _Requirements: 15.8, 15.9, 15.10, 15.11_

  - [x] 4.3 Update `tests/quests.test.js` and `tests/quests.chapters.test.js` (Requirement 19.2g only)
    - The expected `private-folder` text becomes "Join the path pieces with a for loop.".
    - Append the seven new Quest_Definitions to the expected catalog lists and catalog order, with the exact fields from the design. Nothing else changes.
    - _Requirements: 19.2, 19.3, 19.4_

  - [x] 4.4 Update `tests/quests.relevanceChain.property.test.js` (Requirement 19.2h only)
    - `RELEVANCE_KEYS` gains `chapter5Pending`, `chapter6Pending`, and `evidencePending`; the test name may state the new count.
    - Assertions, generators, `numRuns`, and coverage checks stay unchanged.
    - _Requirements: 19.2, 19.3, 19.4_

  - [x] 4.5 Write unit tests in `tests/quests.late.test.js`
    - Each new and changed Quest_Definition deep-equals its expected object and passes `validateQuestDefinition`; the full catalog order; `countdownEnded` is in `QUEST_TRIGGERS`.
    - Every Relevance_Condition at every Chapter_Level 0 to 6 with each `endingChosen` value (`"A"`, `"B"`, `null`, and an invalid value); `chapter4Pending` is `false` at levels 4 to 6; non-object Progress and throwing getters return booleans without throwing.
    - Engine: `fileOpenedAfterSolve` with each of `Private/`, `door_log.csv`, and `trace.exe` offers only its own `complete` quest and its `afterNotification` follower when relevant; `countdownEnded` offers only `countdown-ended`; the `desktopShown` catch-up queues `door-log` at level 4, `trace-exe` at level 5, `send-evidence` at level 6, and nothing at level 6 once `endingChosen` is `"A"`; ids in `shownIds` are not queued.
    - No `reminder` has a `questId` among the new ids. `normalizeShownIds` keeps the new ids. Visible strings have no HTML, links, brand words, "Notepad", gore, or threat words.
    - _Requirements: 15.1, 15.2, 15.3, 15.4, 15.5, 15.6, 15.7, 15.8, 15.9, 15.10, 15.11, 15.12, 15.13, 15.14, 15.15, 20.2_

  - [x] 4.6 Write property test in `tests/late.quests.property.test.js`
    - **Property 10: Late quests show once and only while relevant**
    - Use `runTimeline` from `tests/questSim.js` unchanged, with events passed through `entry.event`. Entries: `desktopShown`, `fileOpenedAfterSolve` with every Story_File id and unknown ids, `countdownEnded`, dialog and Atmosphere toast holds, keystrokes, reloads, forward Progress changes through the six chapter flags and `endingChosen` `"B"` or `"A"` (plus low-weight backward flips), toast closes, and time advances.
    - No Notification_Id is shown twice; `door-log` shows only while `chapter5Pending` holds, `trace-exe` and `countdown-ended` only while `chapter6Pending` holds, `send-evidence` only while `evidencePending` holds (read from the Progress at the show step); `private-unlocked`, `door-log-unlocked`, and `trace-unlocked` show only after a `fileOpenedAfterSolve` with their own `fileId`; `countdown-ended` only after a `countdownEnded` event.
    - **Validates: Requirements 15.2, 15.5, 15.8, 15.9, 15.10**

- [x] 5. Progress version 5 (pure)
  - [x] 5.1 Bump `src/game/progress.js` to version 5
    - `PROGRESS_VERSION = 5`. Add the seven fields to `defaultProgress` and `PROGRESS_KEYS` in the R16.2 order.
    - Add `isEnding`, `hasValidV5Fields`, `LATE_DEFAULTS`, and `buildV5`; extend `tryMigrate` as in design.md "game/progress.js" (v1 to v3 keep their rules plus `LATE_DEFAULTS`; v4 keeps every field plus `LATE_DEFAULTS`; v5 loads with `normalizeShownIds`; anything else, including version 6 or higher, is `null`). Rename `validV4OrDefault` to `validV5OrDefault`.
    - `mergeProgress`: add the three flags to `FLAG_KEYS`, the three levels to `LEVEL_KEYS`, and the Ending_Rank rule for `endingChosen` (invalid values ignored). Keep every version 4 merge rule.
    - Change the version, fields, merge keys, and migration together in this task, so a Desktop save never resets stored progress. Keep `serializeProgress`, `deserializeProgress`, `resetProgressObject`, `updateProgress`, `resetProgress`, and `loadProgress` code unchanged. Save no Countdown, typing, or ending screen state.
    - _Requirements: 16.1, 16.2, 16.3, 16.4, 16.5, 16.6, 16.7, 16.8, 16.9, 16.10, 16.11, 16.12, 16.13_

  - [x] 5.2 Update `tests/progress.migrate.test.js`, `tests/progress.v1.property.test.js`, and `tests/progress.migrate.property.test.js` (Requirement 19.2 a to f only)
    - Version 4 becomes 5 in expected values, version checks, and valid current-version fixtures and generators.
    - Add the seven fields with defaults in expected migrated, reset, and default objects and current-version fixtures; as `fc.boolean()`, `fc.integer({ min: 0, max: 3 })`, and `fc.constantFrom("A", "B", null)` in valid current-version generators; and in their key-order positions.
    - The "unknown or newer version" example 5 becomes 6, and invalid version ranges starting at 5 start at 6. Independent validity oracles gain a version 5 entry. Names and comments may say "v5". Each test still checks the same behavior.
    - _Requirements: 19.2, 19.3, 19.4_

  - [x] 5.3 Update `tests/progress.v2tov3.property.test.js`, `tests/progress.v3.test.js`, and `tests/progress.roundtrip.property.test.js` (Requirement 19.2 a to f only)
    - Same edit kinds as task 5.2.
    - _Requirements: 19.2, 19.3, 19.4_

  - [x] 5.4 Update `tests/progress.merge.property.test.js`, `tests/progress.reset.property.test.js`, and `tests/progress.shownIds.property.test.js` (Requirement 19.2 a to f only)
    - Same edit kinds as task 5.2. In the merge test, the Desktop writer row lists the seven new fields, the flag and level key lists gain the new flags and levels, and the reference model merges `endingChosen` by Ending_Rank (R19.2d).
    - `tests/progress.corrupt.property.test.js`, `tests/progress.reset.v2.property.test.js`, and `tests/progress.calmDefault.property.test.js` stay unchanged and must pass.
    - _Requirements: 19.2, 19.3, 19.4, 19.5_

  - [x] 5.5 Update `tests/progress.v4.test.js`, `tests/progress.v4.legacy.property.test.js`, and `tests/progress.v4.migrate.property.test.js` (Requirement 19.2 a to f only)
    - Same edit kinds as task 5.2. File names stay as they are.
    - In `tests/progress.v4.test.js`, the test "shouldRestoreMira follows chapter1Complete for serialized v4 saves" keeps its assertions in this task; with a version 5 fixture it still passes until task 6.1. Task 6.3 applies its edit kind i change.
    - _Requirements: 19.2, 19.3, 19.4_

  - [x] 5.6 Update `tests/progress.v4.merge.property.test.js`, `tests/progress.v4.reset.property.test.js`, and `tests/progress.v4.roundtrip.property.test.js` (Requirement 19.2 a to f only)
    - Same edit kinds as task 5.2, including the Ending_Rank reference rule and the Desktop writer fields in the merge test.
    - _Requirements: 19.2, 19.3, 19.4_

  - [x] 5.7 Write unit tests in `tests/progress.v5.test.js`
    - `PROGRESS_VERSION === 5`, the exact default object, and the exact `PROGRESS_KEYS` order.
    - One valid version 1, 2, 3, and 4 save each migrate to an exact version 5 object. `{"version":6}` gives defaults. A version 5 save with `endingChosen: "C"` gives defaults.
    - `mergeProgress` examples: `null` + `"B"` gives `"B"`, `"B"` + `"A"` gives `"A"`, `"A"` + `"B"` keeps `"A"`, invalid values are ignored.
    - `resetProgressObject` of a full version 5 object keeps only `calmMode`. A serialized save contains only `PROGRESS_KEYS`.
    - _Requirements: 16.1, 16.2, 16.3, 16.4, 16.5, 16.6, 16.9, 16.12, 16.13, 20.2_

  - [x] 5.8 Write property test in `tests/progress.v5.migrate.property.test.js`
    - **Property 2: Migration never throws and gives valid version 5 Progress**
    - Inputs: `fc.anything()`, arbitrary JSON strings, valid version 1 to 5 objects, valid version 5 objects with one field removed, retyped, or out of range (including `endingChosen` values `"a"`, `"C"`, `""`, `0`, `false`), versions 6 and higher, and objects with throwing getters.
    - `migrateProgress` (and `deserializeProgress` for strings) never throws and returns valid version 5 Progress with keys exactly `PROGRESS_KEYS` in order. Inputs that are not valid version 1 to 5 saves give `defaultProgress()`.
    - **Validates: Requirements 16.2, 16.6, 16.7**

  - [x] 5.9 Write property test in `tests/progress.v5.legacy.property.test.js`
    - **Property 7: Older saves migrate to version 5 without losing a field**
    - Valid version 4: every field kept, `shownQuestIds` equals `normalizeShownIds` of the input, `version: 5`, the seven new fields at defaults. Valid versions 1, 2, and 3: the existing migration result for that version, with `version: 5` and the seven defaults.
    - **Validates: Requirements 16.3, 16.4**

  - [x] 5.10 Write property test in `tests/progress.v5.roundtrip.property.test.js`
    - **Property 8: Version 5 Progress round-trips**
    - Valid version 5 with `shownQuestIds` a shuffled subarray of `QUEST_IDS` and `endingChosen` from `fc.constantFrom("A", "B", null)`: deserialize after serialize deep-equals the input, and serializing again gives the same string.
    - **Validates: Requirements 16.5, 16.8**

  - [x] 5.11 Write property test in `tests/progress.v5.merge.property.test.js`
    - **Property 3: Saves never downgrade `endingChosen` or revert the new chapter fields**
    - Fake store and `updateProgress`. Writers: the Desktop writer sending `pick(sessionCopy, desktopFields)` from possibly stale snapshots (the thirteen Desktop fields listed locally in the test), the other existing writers, patches with invalid values for the seven new fields (`"true"`, `1`, `4`, `-1`, `1.5`, `null` for flags and levels; `"a"`, `"C"`, `0`, `undefined` for `endingChosen`), throwing saves, and `resetProgress` calls.
    - After every step the stored Progress equals the reference model: OR for the new flags, maximum for the new levels, highest Ending_Rank for `endingChosen`, the version 4 rules for every other field, and everything cleared by Reset.
    - **Validates: Requirements 11.9, 16.9, 16.10, 16.11**

  - [x] 5.12 Write property test in `tests/progress.v5.reset.property.test.js`
    - **Property 9: Reset keeps only Calm_Mode**
    - For any valid version 5 Progress, `resetProgressObject(p)` deep-equals `defaultProgress(p.calmMode)`: every chapter flag `false`, every hint level `0`, `endingChosen` `null`, `shownQuestIds` `[]`.
    - **Validates: Requirements 16.12**

- [x] 6. Team page restore after Ending_A
  - [x] 6.1 Update `src/game/teamRestore.js`
    - `shouldRestoreMira(raw)` returns `typeof raw === 'string' && deserializeProgress(raw).endingChosen === 'A'` inside a `try`, `false` on throw. Export `DANIEL_RESTORED_ROLE = 'Senior Developer'`. Keep `MIRA_CARD` and `readSavedProgress` unchanged. Imports stay `./progress.js` only.
    - _Requirements: 17.1, 17.2, 17.3, 17.8_

  - [x] 6.2 Update `vellum-labs/team.js`
    - Keep the Mira steps of `restoreTeamPage`. After adding `team-card--restored`, in a separate `try`, find `[data-card="daniel"]` and then its `.team-card__role` and set its text to `DANIEL_RESTORED_ROLE`. A missing card, missing role, or throw leaves the result `true`. The `false` path touches neither card. No storage writes. `team.html` stays unchanged.
    - _Requirements: 17.4, 17.5, 17.6, 17.7, 17.8, 17.9_

  - [x] 6.3 Update `tests/teamRestore.test.js`, `tests/teamRestore.match.property.test.js`, `tests/teamRestore.legacy.property.test.js`, `tests/teamRestore.broken.property.test.js`, and one test in `tests/progress.v4.test.js` (Requirement 19.2i only)
    - Fixtures and expectations that tie the restore to `chapter1Complete` tie it to `endingChosen === "A"` in a valid version 5 save. Valid version 1 to 4 saves expect no restore. Valid-save generators become valid version 5 saves with `endingChosen` from `fc.constantFrom("A", "B", null)`. Names and comments may name Ending_A in place of Chapter 1.
    - Each test still checks the exact restore match, legacy saves, broken fields, and no throws. `tests/teamRestore.total.property.test.js` and `tests/teamRestore.read.property.test.js` stay unchanged.
    - In `tests/progress.v4.test.js`, change only the test "shouldRestoreMira follows chapter1Complete for serialized v4 saves": expect `shouldRestoreMira` to return `true` exactly for a serialized valid version 5 save with `endingChosen: "A"`, and `false` for serialized valid version 5 saves with `endingChosen: "B"` and `null`, so it still checks both a restoring and a non-restoring save. Its name may name Ending_A and version 5. Change nothing else in that file beyond the version-bump edits of task 5.5.
    - _Requirements: 17.1, 17.2, 17.3, 19.2, 19.3, 19.4_

  - [x] 6.4 Update `tests/teamPage.test.js` and `tests/teamPage.restore.property.test.js` (Requirement 19.2i only)
    - Same edit kind as task 6.3. Restored-page expectations may also check Daniel's role text when the fake page has a Daniel card. The tests still check the restored and blank DOM, no storage writes, and no throws. `tests/teamPage.static.test.js` stays unchanged.
    - _Requirements: 17.4, 17.5, 17.7, 17.8, 19.2, 19.3, 19.4_

  - [x] 6.5 Write unit tests in `tests/restore.ending.test.js`
    - `shouldRestoreMira` for version 5 saves with `"A"`, `"B"`, and `null` (with all chapter flags `true` for `"B"` and `null`), and `false` for valid version 1 to 4 saves.
    - `restoreTeamPage` on a fake page fills Mira's card exactly as `MIRA_CARD` and sets Daniel's role to "Senior Developer"; on a page without a Daniel card or role element it still restores Mira and returns `true`; with no restore both cards stay unchanged; storage is never written.
    - _Requirements: 17.1, 17.2, 17.3, 17.4, 17.5, 17.6, 17.7, 17.8, 20.2_

  - [x] 6.6 Write property test in `tests/restore.ending.property.test.js`
    - **Property 11: The team page restores Mira exactly after Ending_A**
    - Raw saves from arbitrary strings, arbitrary JSON, valid version 1 to 4 saves, valid version 5 saves with `endingChosen` from `fc.constantFrom("A", "B", null)` and arbitrary chapter flags, version 5 saves with an invalid `endingChosen`, and non-string values. `shouldRestoreMira` never throws and returns `true` exactly when the value is a string and `deserializeProgress(raw).endingChosen === "A"`.
    - **Validates: Requirements 17.1, 17.2, 17.3**

- [x] 7. Checkpoint - Ensure all tests pass
  - Run `npm test` once (no watch mode). The full suite must be green, including the edited progress, quest, and team page tests and every unchanged existing test.
  - Ensure all tests pass, ask the user if questions arise.

- [x] 8. Countdown (pure model, Taskbar, controller)
  - [x] 8.1 Create `src/game/countdown.js`
    - No imports. Export `COUNTDOWN_MS`, `COUNTDOWN_TICK_MS`, `createCountdown`, `isCountdownRunning`, `reduceCountdown`, `formatCountdown`, and `countdownLabel` as in design.md "game/countdown.js".
    - `reduceCountdown` settles elapsed time with the old flags first (zero for non-finite or backward `now`), then applies the event; `reducedMotion` only records its flag. `ended` is `true` exactly once. Malformed input returns `{ state, ended: false }`; the function never throws and reads no clock.
    - `formatCountdown` rounds seconds up and clamps to "00:00" to "10:00".
    - _Requirements: 8.4, 8.5, 8.6, 8.7, 8.8, 8.9, 8.10, 8.11, 8.17_

  - [x] 8.2 Write unit tests in `tests/countdown.test.js`
    - `createCountdown` starts at 600000; `formatCountdown` at 600000, 599001, 599000, 1000, 1, 0, and out-of-range values; `countdownLabel` contains the `MM:SS` text.
    - Running decrease by elapsed time; no change while `dialog`, `hidden`, or `calm`; time spent hidden is not counted after the page becomes visible; `reducedMotion` on keeps the normal rate; one `ended` at zero, none after.
    - _Requirements: 8.4, 8.5, 8.6, 8.7, 8.8, 8.9, 8.10, 8.17, 20.2_

  - [x] 8.3 Write property test in `tests/countdown.pause.property.test.js`
    - **Property 4: The Countdown never runs while paused, whatever Reduced_Motion says**
    - Timelines of `tick`, `dialog` open and close, `hidden`, `calm`, and `reducedMotion` events with non-decreasing `now`, plus malformed events and non-finite or backward `now` values, from `createCountdown`.
    - `reduceCountdown` never throws; `remainingMs` does not change across an event when a dialog was open, the page hidden, or Calm_Mode on before it; otherwise it decreases by exactly `min(remainingMs, now - lastAt)` for valid forward times whatever `reducedMotion` is; it stays within 0 to 600000; `ended` is `true` at most once, on the event where `remainingMs` first becomes 0; `formatCountdown` always matches `/^(0\d|10):[0-5]\d$/` and is "00:00" only at 0.
    - **Validates: Requirements 8.4, 8.5, 8.6, 8.7, 8.8, 8.9, 8.10, 8.17**

  - [x] 8.4 Add `showCountdown`, `setCountdown`, and `hideCountdown` to `src/os/taskbar.js`
    - `showCountdown(text, label)` creates `span.taskbar__countdown[role=timer]` once with `aria-label` and rebuilds the tray with `replaceChildren(fsButton, calmEl, countdownEl, clockEl)`. `setCountdown` updates `textContent` and `aria-label`. `hideCountdown` restores `replaceChildren(fsButton, calmEl, clockEl)`. Until `showCountdown` is called the tray is built exactly as today; `destroy()` drops the element.
    - _Requirements: 8.14, 8.15, 8.16_

  - [x] 8.5 Create `styles/endings.css` and import it from `styles/main.css`
    - Rules from design.md "Styles": `.taskbar__countdown` (`1rem`, tabular numbers, `#ff9e8a`, no `transition` and no `animation`), `.unlock-dialog__choice`, `.ending-b` (fixed full viewport, `#000` background, `#f2f5fa` text, above the Taskbar), `.ending-b__time` (`3rem`), `.ending-b__date` and `.ending-b__retry` (`1rem` or larger), `.ending-b--fade` (1.5 s fade-in) with `animation: none` under `.calm-mode` and `prefers-reduced-motion: reduce`, and `.toast--signin` on the `.toast` look.
    - Add `@import "endings.css";` to `styles/main.css`. No new image, sound, or font file.
    - _Requirements: 8.9, 14.3, 14.4, 14.5, 18.1, 18.7_

  - [x] 8.6 Create `src/os/countdownClock.js`
    - Export `createCountdownClock(options)` with the injected options from design.md "os/countdownClock.js". On start: create the model with the current dialog, hidden, and calm flags, `taskbar.showCountdown("10:00", label)`, announce "A countdown started: 10:00." once, subscribe to Calm_Mode and visibility, and start one `COUNTDOWN_TICK_MS` interval.
    - Each tick sends `tick` and calls `setCountdown` only when the text changes. On `ended`: announce "The countdown stopped at 00:00.", call `onEnded()` once, clear the interval, keep "00:00" visible.
    - `setDialogOpen`, the Calm_Mode subscription, and the visibility subscription send their events with `now()`. `stop()` and `destroy()` are idempotent: clear the interval, unsubscribe, and `hideCountdown()`. No access to Progress, files, or windows. `now()` throwing falls back to `Date.now()`.
    - _Requirements: 8.1, 8.5, 8.6, 8.7, 8.8, 8.9, 8.10, 8.11, 8.12, 8.13, 8.16_

  - [x] 8.7 Write unit tests in `tests/countdownClock.test.js`
    - Fake DOM, fake clock, injected timers. The tray order with and without the Countdown_Display (Fullscreen_Button, Calm_Indicator, Countdown_Display, clock; then exactly the three existing children after `hideCountdown`).
    - `role="timer"` and an `aria-label` containing the time; the start announcement once; an update at least once per second; pause on `setDialogOpen(true)`, on the visibility subscription, and on Calm_Mode (display shows the current time without counting); counting at the normal rate under a Reduced_Motion `matchMedia` stub.
    - Stop at "00:00" with one `onEnded` and one end announcement, still visible; `stop()` and `destroy()` remove the element and leave no interval; the `.taskbar__countdown` rule in `styles/endings.css` declares no `transition` or `animation`.
    - _Requirements: 8.4, 8.5, 8.6, 8.7, 8.8, 8.9, 8.10, 8.12, 8.13, 8.14, 8.15, 8.16, 20.2_

- [x] 9. Ending reducer (pure)
  - [x] 9.1 Create `src/game/ending.js`
    - No imports. Export the constants, `typedPrefix`, `creditsLines`, `createEndingState`, and `reduceEnding` from design.md "game/ending.js".
    - `reduceEnding` follows the transition table exactly, returns `{ state, effects }`, ignores `choose` values outside `"A"` and `"B"`, accepts `open` only in `idle`, returns no effects in `destroyed`, and never throws.
    - _Requirements: 12.1, 12.2, 12.4, 12.5, 12.6, 12.8, 12.9, 12.10, 13.2, 13.3, 13.6, 13.7, 13.8, 13.9, 14.3, 14.4, 14.5, 14.7, 14.9_

  - [x] 9.2 Write property test in `tests/ending.reducer.property.test.js`
    - **Property 13: An ending saves once per choice and does nothing after destroy**
    - Sequences of `open`, `cancel`, `choose` with any value and any `reduced` flag, `typingDone`, `messageClosed`, `timer` with any name, `tryAgain`, `destroy`, and malformed events, from `createEndingState()`.
    - The reducer never throws; `save` appears only for `choose("A"|"B")` in phase `choice`, exactly once per such event, followed in the same list by one `reportChoice` with the same value; `cancel` gives no `save`; each accepted `choose("A")` not followed by `destroy` before its credits timer gives exactly one `openCredits`, also when `messageClosed` comes before `typingDone`; after `destroy` every event returns no effects.
    - **Validates: Requirements 12.4, 12.5, 12.6, 12.8, 12.10, 13.8, 13.9, 14.9**

- [x] 10. Corvin_Second_Toast and Sign_In_Toast in the Atmosphere (DOM)
  - [x] 10.1 Update `src/os/atmosphere.js`
    - Export `CORVIN_SECOND_SCARE_NAME`, `CORVIN_SECOND_MESSAGE`, `CORVIN_SECOND_ANNOUNCEMENT`, and `SIGN_IN_TEXT` with the exact texts of R7.3, R7.8, and R14.1.
    - `buildCorvinToast(message = CORVIN_MESSAGE)`: no argument builds today's DOM. `show('corvinSecond')` works like `show('corvin')` with the second message and announcement, no dimming, the 8 second close, and the shared close button and sound.
    - Register `corvinSecond` with `registerScare`; add `requestCorvinSecond = () => requestScare(CORVIN_SECOND_SCARE_NAME)` (single retry after `RETRY_DELAY_MS`, then drop).
    - Add `showSignIn({ silent = false } = {})`: `false` after destroy; otherwise `clearEffect()`, build `div.toast.toast--signin` with `role="group"`, `aria-label="Sign-in notice"`, the text, and the close button, `toastKind = 'signIn'`, `onToastChange(true)`, append, announce once, sound unless `silent`, 8 second hide timer. Never calls `fireScare` and does not read Calm_Mode.
    - `cancel()` and `destroy()` cover both new kinds; `destroy()` registers a no-op for `corvinSecond`. One toast slot serves every kind. Wallpaper and Corvin_Message_Toast behavior stays unchanged.
    - _Requirements: 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 7.9, 7.10, 7.11, 7.12, 7.13, 7.14, 14.1, 14.2, 14.10_

  - [x] 10.2 Write unit tests in `tests/secondToast.test.js`
    - Fake DOM, real `createScareGate` and `setScareGate`, injected timers.
    - Corvin_Second_Toast: exact sender and message; one announcement equal to `CORVIN_SECOND_ANNOUNCEMENT`; close button removes it; closes at 8000 ms and not at 7999 ms; no wallpaper dim class or element; one sound per appearance; blocked under Calm_Mode; blocked while typing, then shown once by the retry, or dropped if still typing, with no timers left; Calm_Mode on removes a visible toast and cancels a pending retry; replacing and being replaced by the Wallpaper_Scare_Toast and the Corvin_Message_Toast keeps one toast; `visibleToastKind()` is `'corvinSecond'`; `destroy()` removes it and blocks later requests; `buildCorvinToast()` with no argument builds the Chapters 2-3 DOM.
    - Sign_In_Toast: exact text; one announcement; sound unless `silent`; shown with a blocking gate and while Calm_Mode is on; silent with `silent: true`; replaces a visible toast; `visibleToastKind()` is `'signIn'`; `destroy()` removes it.
    - _Requirements: 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 7.9, 7.10, 7.11, 7.13, 7.14, 14.1, 14.2, 14.10, 20.2_

  - [x] 10.3 Write property test in `tests/secondToast.gate.property.test.js`
    - **Property 5: The Corvin_Second_Toast obeys the Scare_Gate**
    - Timelines of keystrokes (bursts weighted to land inside the Typing_Window), Calm_Mode changes, `requestCorvinSecond`, `requestWallpaperScare`, and `requestCorvinMessage` calls, close clicks, and time advances (0 to 12000 ms), on a fake clock with the real gate and `installAtmosphere` on a fake DOM.
    - The Corvin_Second_Toast never appears while Calm_Mode is on or `isTyping()` is true; each appearance time equals a `requestCorvinSecond` time `r` or `r + RETRY_DELAY_MS`, with at most one appearance per call; no Corvin_Second_Toast is in the host while Calm_Mode is on; the host never holds more than one Atmosphere Toast.
    - **Validates: Requirements 7.2, 7.4, 7.5, 7.6, 7.7, 7.11**

- [x] 11. Checkpoint - Ensure all tests pass
  - Run `npm test` once (no watch mode). The full suite must be green, including every unchanged `tests/taskbar*`, `tests/corvin*`, `tests/atmosphere*`, and `tests/scares*` file.
  - Ensure all tests pass, ask the user if questions arise.

- [x] 12. Desktop chapters, Countdown owner, and endings (DOM)
  - [x] 12.1 Add the Chapter 4 to 6 tables, file listing, and Countdown owner to `src/os/desktop.js`
    - Import the three chapter modules, `listStoryFiles` and `chapterLevel`, and `createCountdownClock`. Extend `PUZZLES` to `chapter1` to `chapter6` (the exported `puzzleFor` keeps its own-property lookup), add the three `SOLVE_FLOWS` entries (Chapter 5 with `scare: 'requestCorvinSecond'` and `afterReward: 'startCountdown'`, Chapter 6 with `onSolve: 'stopCountdown'`), add the three `NOTES_CONTENT` entries (`trace.exe` with `build: buildTraceLines`), and extend `DESKTOP_FIELDS` with the seven fields.
    - `openNotesWindow` uses `content.build(clock())` when present, with `clock()` reading the new `now` option inside a `try`. `opensFor` searches `FILES` and `LATE_FILES`. The File_Explorer gets `listStoryFiles(progress)` at render and in `refreshFileStates`; the Start_Menu keeps `listFiles(progress)`.
    - `handleSolved` keeps its steps and adds `runFlowStep(flow.onSolve)` after `persist` and `runFlowStep(flow.afterReward)` after the scare request. Chapters 1 to 3 keep their entries, order, callbacks, and scare requests.
    - Countdown owner: `startCountdown()` creates one `createCountdownClock` only at Chapter_Level 5 (once per Desktop), `stopCountdown()` stops and drops it, `markShown` starts it at level 5 after `onDesktopShown`, `reportDialogOpen` and `closeActiveDialog` call `setDialogOpen`, and `destroy` and "Reset game" call `countdown?.destroy()` before `wm.destroy()`.
    - New optional options with no-op defaults: `now`, `requestCorvinSecond` (inside `try`), `onCountdownEnded` (through `fireHook`), `onCalmModeChange`, `isHidden`, and `onVisibilityChange`. Without them the Desktop behaves as before.
    - _Requirements: 1.13, 1.14, 1.15, 2.3, 2.4, 3.11, 3.12, 4.1, 4.5, 4.6, 5.11, 5.12, 6.1, 6.5, 7.1, 8.1, 8.2, 8.3, 8.6, 8.12, 8.13, 9.11, 9.12, 10.1, 10.3, 10.6, 10.7, 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 11.7, 11.8, 11.9, 11.10, 11.11, 11.12, 11.14, 11.15, 18.2_

  - [x] 12.2 Add the Ending_Choice_Dialog, ending effects, and Ending_B_Screen to `src/os/desktop.js`
    - Import `ending.js`, `GAME_TITLE` from `boot.js`, and `createFocusTrap`. `openFile` routes `kind === 'ending'` to `ending('open')`. `ending(type, payload)` runs `reduceEnding` and executes the effects in order as in design.md "Ending effects".
    - Ending_Choice_Dialog through `openUnlockDialog` with the title, message, and the two `button.unlock-dialog__choice` buttons in order, initial focus on "Send the evidence", Escape as `cancel`, inert Desktop, `onDialogOpen` and `onDialogClose` once each. The buttons send `choose` with `reduced: isCalm() || prefersReducedMotion()`.
    - Ending_A: `persist({ endingChosen: 'A' })`, `onEndingChosen('A')`, the `file:mira.txt` window through `wm.open` and `renderNotesFn` (no handwriting), typing by `textContent` every `TYPE_INTERVAL_MS` (instant under Calm_Mode or Reduced_Motion), one Live_Region announcement of the full message, no `noteKeystroke` call, `messageClosed` from the render cleanup, and the `ending:credits` window with `creditsLines(GAME_TITLE)` after `CREDITS_DELAY_MS`.
    - Ending_B: `persist({ endingChosen: 'B' })`, `onEndingChosen('B')`, `showSignInToast({ silent })` inside a `try`, and after `SIGN_IN_HOLD_MS` the `div.ending-b` screen (role `dialog`, `aria-modal`, "11:52 PM", "October 31", "Try again", `ending-b--fade` only when not reduced) with a focus trap, inert Desktop, focus on "Try again", `onDialogOpen` once, and Countdown dialog pause. "Try again" and Escape remove it, call `onDialogClose` once, and focus the icon grid.
    - New optional options `showSignInToast` and `onEndingChosen`. A choice after `destroy()` or Reset does nothing; `destroy` sends `destroy` to the reducer and runs `cancelAll` before `wm.destroy()`.
    - _Requirements: 1.9, 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 12.7, 12.8, 12.9, 12.10, 13.1, 13.2, 13.3, 13.4, 13.5, 13.6, 13.7, 13.8, 13.9, 14.1, 14.3, 14.4, 14.5, 14.6, 14.7, 14.8, 14.9, 14.10, 18.2_

  - [x] 12.3 Update `tests/desktop.chapters.test.js` (Requirement 19.2j only)
    - Change the single assertion `assert.equal(puzzleFor("chapter4"), null)` to `assert.equal(puzzleFor("chapter7"), null)`. Nothing else in the file changes.
    - _Requirements: 11.15, 19.2, 19.3_

  - [x] 12.4 Write unit tests in `tests/lateChapters.flow.test.js`
    - Fake DOM and mocked timers. Extend `tests/fakeDom.js` only with new helpers if needed.
    - Not_Available_Dialog for each Late_File below its level: title "Not available yet", the message line, then its Prerequisite_Line, then Close; no runner call and no window.
    - For each of Chapters 4, 5, and 6 at the right level: lesson before prompt and Code_Box; wrong run shows `wrongText`; Hint saves `chapterNHintLevel` and a reopened dialog shows it; a correct run makes one save with the chapter flag; padlock `is-breaking`, or `is-unlocked` under Calm_Mode; within 1200 ms the dialog is closed and `file:<id>` is open with its Reward_Lines, no handwriting, and `focusable`; `onFileOpenedAfterSolve` once with the file id; `onDialogOpen` and `onDialogClose` once each; File_Explorer statuses after the solve; reopening opens or focuses the window and reports nothing.
    - Chapter 5 calls `requestCorvinSecond` once and then shows the Countdown_Display at "10:00"; Chapters 4 and 6 request no scare; Chapter 6 removes the Countdown_Display. Chapters 1 to 3 request no Corvin_Second_Toast and no Countdown.
    - `puzzleFor` returns the matching definition for `chapter1` to `chapter6` and `null` without throwing for `"chapter7"`, `"__proto__"`, `"constructor"`, `""`, `undefined`, `null`, and `42`. A late correct run after `destroy()` saves nothing. The File_Explorer lists eight rows, the Start_Menu four. The Trace_Window uses the injected `now`. The reward windows fit above the Taskbar at 1280x720 and 1920x1080.
    - _Requirements: 1.13, 1.14, 1.15, 2.3, 2.4, 3.10, 3.11, 3.12, 4.1, 4.5, 4.6, 5.10, 5.11, 5.12, 6.1, 6.5, 7.1, 8.1, 8.12, 9.10, 9.11, 9.12, 10.1, 10.3, 10.6, 10.7, 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 11.7, 11.8, 11.10, 11.12, 11.14, 11.15, 18.2, 18.4, 20.2_

  - [x] 12.5 Write unit tests in `tests/endings.test.js`
    - Pure checks of `reduceEnding` for every row of the design transition table, and `typedPrefix` and `creditsLines`.
    - Fake DOM and mocked timers: `send_evidence.exe` at level 6 opens the Ending_Choice_Dialog with title, message, two buttons in order, focus on "Send the evidence", Desktop inert, `onDialogOpen` once; Escape closes with no save and focus on the opener.
    - Ending_A: one save with `endingChosen: "A"`, `onEndingChosen("A")` once, `file:mira.txt` typing one character per 40 ms, full message at the end, one Live_Region announcement, no `noteKeystroke` call, Credits_Window 2000 ms later with `GAME_TITLE` and "All characters are fictional."; full message at once under Calm_Mode and under Reduced_Motion; closing the message window early still opens the credits.
    - Ending_B: one save with `"B"`, `showSignInToast` with `silent: false` (and `true` under Calm_Mode or Reduced_Motion), the Ending_B_Screen after 2000 ms with "11:52 PM", "October 31", and "Try again", the fade class only in normal mode, focus on "Try again", `onDialogOpen` once; "Try again" and Escape remove it, call `onDialogClose` once, and focus the icon grid.
    - `send_evidence.exe` opens the Ending_Choice_Dialog again after either ending; a choice after `destroy()` saves nothing; `destroy()` during typing or before the screen leaves no timers and no screen.
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 12.7, 12.8, 12.9, 12.10, 13.1, 13.2, 13.3, 13.4, 13.5, 13.6, 13.7, 13.8, 13.9, 14.3, 14.4, 14.5, 14.6, 14.7, 14.8, 14.9, 20.2_

  - [x] 12.6 Add the Desktop-level Countdown checks to `tests/countdownClock.test.js`
    - `markShown` at Chapter_Level 5 shows "10:00"; levels 0 to 4 and 6 show no Countdown_Display; a Desktop_Dialog opened by the Desktop pauses it; running to zero changes no Progress field, locks no file, and closes no window; `onCountdownEnded` is called once; `destroy()` and "Reset game" remove the display and leave no timers.
    - _Requirements: 8.2, 8.3, 8.6, 8.10, 8.11, 8.13, 20.2_

- [x] 13. Wiring and static checks
  - [x] 13.1 Wire the new callbacks in `src/main.js`
    - Pass `requestCorvinSecond`, `showSignInToast`, `onCountdownEnded: () => notify({ type: 'countdownEnded' })`, and `onEndingChosen: () => atmosphere && atmosphere.cancel()` to `mountRealDesktop`, next to the existing Atmosphere and Quest_Notifier callbacks, as in design.md "main.js wiring". Leave the `installAtmosphere` and `installQuestNotifier` calls as they are.
    - _Requirements: 7.1, 8.10, 11.13, 12.8, 14.1, 15.8_

  - [x] 13.2 Write static checks in `tests/late.static.test.js`
    - `src/chapters/chapter4.js`, `chapter5.js`, `chapter6.js`, `src/game/countdown.js`, and `src/game/ending.js` contain no `import` or `export ... from` statements.
    - `src/main.js` passes `requestCorvinSecond`, `showSignInToast`, `onCountdownEnded`, and `onEndingChosen` to `mountRealDesktop`.
    - A constant labeled "known before Chapters 4-6" lists every file under `assets/` at the start of this spec; every `assets/...` path referenced by the new files and the Chapter 4 to 6 additions is in that list. The check must not assert that `assets/` holds exactly this list.
    - Every `font-size` in `styles/endings.css` is at least `1rem`, and `styles/main.css` imports it.
    - The new user-facing strings (puzzles, Reward_Lines, trace lines, toast texts, Prerequisite_Lines, ending texts, Countdown announcements, new quest texts) contain no Microsoft product name and no "Notepad", and no gore or threat word.
    - No new Desktop icon, Taskbar pinned app, or Start_Menu entry. `vellum-labs/team.html` keeps Daniel's static role text and both removal comments.
    - _Requirements: 11.13, 17.9, 18.1, 18.5, 18.6, 18.7, 18.8, 20.1_

- [x] 14. Checkpoint - Ensure all tests pass
  - Run `npm test` once (no watch mode). Every new and existing test must be green, and only the existing test files listed in Requirement 19.3 may differ from before this feature.
  - Ensure all tests pass, ask the user if questions arise.

- [x] 15. Documentation
  - [x] 15.1 Update `README.md`
    - Add a "Chapters 4 to 6 and the endings" section: `for` loops, `if`/`else`, and functions with `return`; the unlock order `Private/`, `door_log.csv`, `trace.exe`, `send_evidence.exe`; the three reward windows; the Corvin_Second_Toast with its Calm_Mode and typing rules; the Countdown with its pause rules and cosmetic nature; Ending_A and Ending_B, including that the Sign_In_Toast shows under Calm_Mode without sound.
    - Replace the statement that the team page restores Mira after Chapter 1: the card is restored only after Ending_A, and Daniel's role then reads "Senior Developer".
    - State that, after Ending_A, choosing "Close the laptop" plays Ending_B while the evidence stays sent: the saved Ending_Choice stays `"A"` under the Ending_Rank merge, so the team page stays restored.
    - Add the new source files, `styles/endings.css`, and the new test files to the file map and test list. Note that progress moved to version 5 with automatic migration of version 1 to 4 saves. Keep the credits accurate and state that Chapters 4 to 6 and the endings add no sound, image, or font files.
    - _Requirements: 21.1, 21.2, 21.3, 21.4, 21.7_

  - [x] 15.2 Update `docs/manual-qa.md`
    - Add a "Chapters 4 to 6 and the endings" section with every R21.5 check: Prerequisite_Line for each Late_File; lesson, hints, wrong answer, and solve of each new chapter; each reward window; the Corvin_Second_Toast in normal mode, Calm_Mode, and while typing; the Countdown start, dialog pause, hidden-tab pause, static Calm_Mode display, counting with no animation under Reduced_Motion, stop at "00:00" with the `countdown-ended` quest, and removal after Chapter 6; both endings in normal mode, Calm_Mode, and Reduced_Motion; "Try again"; the team page after Ending_A, after Ending_B, and after Reset; each new Quest_Toast and its action; the catch-up after reload with paste-in version 5 saves; version 4 save migration; Reset clearing the new fields; keyboard-only and screen reader use; viewports 1280x720 and 1920x1080; contrast and scrolling with mouse and keyboard.
    - Update existing checks: `"version":4` becomes `"version":5` with the new key order; `{"version":5}` becomes `{"version":6}`; the `private-folder` check expects the new hint; the team page checks expect a restore after Ending_A only.
    - _Requirements: 18.3, 21.5, 21.6_

- [x] 16. Final checkpoint - Ensure all tests pass
  - Run `npm test` once (no watch mode) and confirm the full suite is green.
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- No task is optional. Every unit test and property test task is required (R20.5).
- Each task references specific requirements for traceability. Property numbers match design.md "Correctness Properties"; the R20.3 items a to k map to Properties 1 to 11, and Properties 12 and 13 cover the trace line builder and the ending reducer.
- Existing test edits are limited to tasks 4.3, 4.4, 5.2 to 5.6, 6.3, 6.4, and 12.3, and to the edit kinds of Requirement 19.2.
- Out of scope: the Python Notes folder, fourth-wall scares (fake cursor, glitch), new apps, new sound, image, or font files, Start_Menu Recommended changes, saving the Countdown or open windows, Idle_Reminders for Chapters 4 to 6, Wallpaper_Scare, Corvin_Message_Toast, and Scare_Gate rule changes, and `vellum-labs/team.html` changes.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "1.3", "2.1"] },
    { "id": 1, "tasks": ["1.4", "1.5", "1.6", "1.7", "1.8", "2.2", "2.3"] },
    { "id": 2, "tasks": ["3"] },
    { "id": 3, "tasks": ["4.1"] },
    { "id": 4, "tasks": ["4.2", "4.3", "4.4"] },
    { "id": 5, "tasks": ["4.5", "4.6"] },
    { "id": 6, "tasks": ["5.1"] },
    { "id": 7, "tasks": ["5.2", "5.3", "5.4", "5.5", "5.6", "5.7", "5.8", "5.9", "5.10", "5.11", "5.12"] },
    { "id": 8, "tasks": ["6.1"] },
    { "id": 9, "tasks": ["6.2", "6.3", "6.6"] },
    { "id": 10, "tasks": ["6.4", "6.5"] },
    { "id": 11, "tasks": ["7"] },
    { "id": 12, "tasks": ["8.1", "8.4", "8.5", "9.1", "10.1"] },
    { "id": 13, "tasks": ["8.2", "8.3", "8.6", "9.2", "10.2", "10.3"] },
    { "id": 14, "tasks": ["8.7"] },
    { "id": 15, "tasks": ["11"] },
    { "id": 16, "tasks": ["12.1"] },
    { "id": 17, "tasks": ["12.2", "12.3"] },
    { "id": 18, "tasks": ["12.4", "12.5", "12.6", "13.1"] },
    { "id": 19, "tasks": ["13.2"] },
    { "id": 20, "tasks": ["14"] },
    { "id": 21, "tasks": ["15.1", "15.2"] },
    { "id": 22, "tasks": ["16"] }
  ]
}
```
