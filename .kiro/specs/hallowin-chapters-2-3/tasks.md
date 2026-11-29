# Implementation Plan: HalloWin Chapters 2 and 3

## Overview

JavaScript (ES modules), same stack as Phases 1 to 3. Work starts with the pure, Node-testable modules in dependency order: the chapter data files, the File_Catalog chain, the Quest_Catalog and Quest_Engine, and the Progress_Store version 4 bump. After that come the DOM modules: the Contacts_App and the Notes option, the Corvin_Message_Toast in the Atmosphere, the Desktop puzzle and reward tables, the `main.js` wiring, the CSS, and the docs.

Rules for every task:

- Changes are additive. Make only the changes listed in design.md "Changes to existing modules". Existing exports keep their names, signatures, and behavior. The only deliberate behavior changes are the `messages-db` text, the `messages-db` relevance (`chapter1Complete` becomes `chapter2Pending`), and `PROGRESS_VERSION` 3 to 4.
- Do not change `questNotifier.js`, `puzzleDialog.js`, `unlockDialog.js`, `puzzle.js`, `scares.js`, `explorer.js`, `startMenu.js`, `windowManager.js`, `teamRestore.js`, `chapter1.js`, or `tutorial.js`.
- `src/chapters/chapter2.js`, `src/chapters/chapter3.js`, `src/game/files.js`, and `src/game/quests.js` import nothing. `src/game/progress.js` imports only `./quests.js`.
- The Corvin_Message_Toast shows only through `fireScare`, so the Scare_Gate (Calm_Mode and the Typing_Window) decides. It never dims the wallpaper.
- Existing test files change only in tasks 2.2, 4.3, 4.4, 5.2, 5.3, and 5.4, and only in the edit kinds of Requirement 12.2. Every other existing test file, including `tests/questSim.js`, stays unchanged and must pass. `tests/fakeDom.js` may only gain new helpers; existing helpers keep their behavior.
- Every test task is required. No task is optional.
- Each property test goes in its own file under `tests/` with `numRuns >= 100` (200 to 300 for timeline properties), tagged `// Feature: hallowin-chapters-2-3, Property N: <text>` and `// **Validates: Requirements X.Y**`.
- Run the suite with `npm test` (`node --test`, single run, no watch mode).
- New user-facing text has no Microsoft product names, no violence, no gore, and no explicit threats. No new image, sound, or font file is added.

## Tasks

- [x] 1. Chapter 2 and Chapter 3 data (pure)
  - [x] 1.1 Create `src/chapters/chapter2.js`
    - No imports. Export `CHAPTER2_SIGNATURE = 'nivroc_n'`, `CHAPTER2_PUZZLE`, and the frozen `MESSAGE_LINES`.
    - `CHAPTER2_PUZZLE` fields exactly as in design.md "chapters/chapter2.js" and the "Puzzle_Definitions" table: `id`, `fileId`, `lesson`, `prompt`, `starterCode`, `expectedOutput` (`'n_corvin'`, written as a literal), `hints`, `successText`, `wrongText`, `hintKey: 'chapter2HintLevel'`.
    - `MESSAGE_LINES`: the six lines of R4.7 in order.
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 4.4, 4.5, 4.6, 4.7, 13.1, 13.6_

  - [x] 1.2 Create `src/chapters/chapter3.js`
    - No imports. Export the frozen `CHAPTER3_CONTACT_NAMES`, `CHAPTER3_PUZZLE`, and the deep-frozen `CONTACT_CARDS`.
    - `CHAPTER3_PUZZLE` fields exactly as in design.md "chapters/chapter3.js": three-line starter code joined by `\n`, `expectedOutput: 'Daniel Corvin'`, `hintKey: 'chapter3HintLevel'`.
    - `CONTACT_CARDS` in the order Iris Navarro / QA Lead, Tomas Reyes / Sound Designer, Daniel Corvin / never replied, and the Blank_Contact_Card `{ name: '', detail: 'Developer' }`.
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8, 7.5, 7.6, 13.1, 13.6_

  - [x] 1.3 Write unit tests in `tests/chapter2.test.js`
    - `validatePuzzleDefinition(CHAPTER2_PUZZLE)` returns `[]`.
    - Exact lesson lines and their one-space join, exact starter code string, hints in order, prompt, success text, wrong text, `id`, `fileId`, and `hintKey`.
    - `expectedOutput === [...CHAPTER2_SIGNATURE].reverse().join("")`, and `checkOutput` accepts it with and without one trailing `"\n"`.
    - `MESSAGE_LINES`: length 6 (inside 5 to 7), exact text, each line matches `/^\[0[0-4]:[0-5]\d\] .+ - nivroc_n$/`, no gore or threat words from the `tests/quests.test.js` word list, and the array is frozen.
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 4.4, 4.5, 4.6, 4.7, 13.2_

  - [x] 1.4 Write unit tests in `tests/chapter3.test.js`
    - Same puzzle checks for `CHAPTER3_PUZZLE`.
    - `expectedOutput === CHAPTER3_CONTACT_NAMES[2]`, accepted by `checkOutput` with and without one trailing newline.
    - The list literal in the starter code equals the names wrapped in double quotes and joined with `", "`.
    - `CONTACT_CARDS` order and texts, the blank card is `{ name: "", detail: "Developer" }`, and the cards are frozen.
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8, 7.5, 7.6, 13.2_

  - [x] 1.5 Write property test in `tests/puzzle.chapters.property.test.js`
    - **Property 3: The new puzzles accept the right output from any program and reject every near miss**
    - For each puzzle, generate a template from the design list (Chapter 2: `signature[::-1]`, `"".join(reversed(signature))`, a generated variable name, the literal, `end="\n"`; Chapter 3: `contacts[2]`, `contacts[-2]`, `contacts[1 + 1]`, a generated variable name, the literal). Compute the known stdout in JavaScript from `CHAPTER2_SIGNATURE` or `CHAPTER3_CONTACT_NAMES` and check it is accepted with and without one trailing newline.
    - Every single-character insertion, deletion, or replacement of the printed text is rejected, with and without a trailing newline.
    - **Validates: Requirements 3.9, 3.10, 6.9, 6.10**

- [x] 2. File_Catalog chapter chain (pure)
  - [x] 2.1 Update `src/game/files.js`
    - Add `chapter` and `opens` fields to each `FILES` entry, set `puzzleId: 'chapter2'` on `messages.db` and `puzzleId: 'chapter3'` on `contacts.zip`. Keep ids, names, and kinds.
    - Export `chapterLevel(progress)` exactly as in the design: count `chapter1Complete`, `chapter2Complete`, `chapter3Complete` in order, stop at the first flag that is not `true`, and stop at the last good level when a read throws.
    - Replace the hard-coded `getFileStatus` with the chain rule (`chapter === null` is `unlocked`; `level >= chapter` is `unlocked`; `level === chapter - 1` is `locked`; otherwise `unavailable`).
    - `routeOpen` returns `{ kind: file.opens, fileId }` for unlocked files; puzzle and unavailable Routes keep their shape. `findFile` keeps its string check and loop, so prototype names stay unavailable.
    - Export `prerequisiteLine(fileId)` with the own-property lookup from the design. `listFiles` is unchanged.
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 2.1, 13.1_

  - [x] 2.2 Update `tests/files.test.js` and `tests/files.route.property.test.js` (Requirement 12 edits only)
    - `tests/files.test.js`: in the "later-phase files are unavailable" test, with only Chapter_1_Complete, expect `messages.db` `locked` with Route `{ kind: "puzzle", puzzleId: "chapter2", fileId: "messages.db" }` and `contacts.zip` `unavailable`. The `listFiles` check expects `messages.db` `locked`. No other change.
    - `tests/files.route.property.test.js`: `KINDS` gains `"contacts"`. No other change.
    - _Requirements: 12.2, 12.3, 12.4_

  - [x] 2.3 Write unit tests in `tests/files.chapters.test.js`
    - All eight combinations of the three chapter flags give the R1.3 status for every file and the exact Route for every file.
    - The new `puzzleId`, `chapter`, and `opens` fields, with unchanged ids, names, and kinds.
    - `prerequisiteLine` for `messages.db`, `contacts.zip`, `mira_diary.txt`, `note.txt`, `"__proto__"`, `""`, `42`, `null`, `undefined`, and `{}`.
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 2.1, 13.2_

  - [x] 2.4 Write property test in `tests/files.chapterOrder.property.test.js`
    - **Property 1: A later chapter file is never opened or offered before the earlier chapter**
    - Generator: `fc.anything()`, records of arbitrary values for the three flags (`requiredKeys: []`), objects with throwing getters on any flag, and a throw-all Proxy.
    - Model chain written from the requirement (`c1`, `c2 = c1 && ...`, `c3 = c2 && ...`, a throwing read counts as `false` for that flag and later ones). `getFileStatus` and `listFiles` never throw, and every status equals the R1.3 table at the model level. `note.txt` is always `unlocked`.
    - **Validates: Requirements 1.3, 1.8, 1.9**

  - [x] 2.5 Write property test in `tests/files.routeStatus.property.test.js`
    - **Property 2: Routing is total and matches the file status**
    - Ids: arbitrary strings, catalog ids, `"__proto__"`, `"constructor"`, `"toString"`, and non-string values. Progress from the Property 1 generator.
    - `routeOpen` never throws, its kind is one of `notes`, `puzzle`, `contacts`, `unavailable`, ids outside the catalog give `{ kind: "unavailable", fileId: id }`, and catalog ids follow the kind rules of Property 2.
    - **Validates: Requirements 1.4, 1.5, 1.6, 1.7, 1.9**

- [x] 3. Checkpoint - Ensure all tests pass
  - Run `npm test` once (no watch mode). The full suite must be green, including every existing test file.
  - Ensure all tests pass, ask the user if questions arise.

- [x] 4. Quest_Catalog and Quest_Engine for Chapters 2 and 3 (pure)
  - [x] 4.1 Update `src/game/quests.js`
    - Keep it import-free. Keep `chapter1Done`, `chapter1Incomplete`, and `chapter1Complete` exactly as they are.
    - Add the private `chapterLevel` chain reader from the design and the Relevance_Conditions `chapter2Pending` (`=== 1`), `chapter3Pending` (`=== 2`), and `chapter4Pending` (`>= 3`).
    - Add `'fileOpenedAfterSolve'` to `QUEST_TRIGGERS` and check its `fileId` with `checkTargetString` in `checkTrigger`.
    - Change `messages-db`: text "Read the signature backwards.", relevance `chapter2Pending`; keep every other field.
    - Append `messages-unlocked`, `contacts-zip`, `contacts-unlocked`, and `private-folder` with the exact fields of design.md "Quest_Definitions", in catalog order. The catalog stays deep-frozen.
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.12, 9.13, 9.14, 9.15, 9.16, 9.17, 9.18, 9.19, 13.1_

  - [x] 4.2 Update `src/game/questEngine.js`
    - Add the `fileOpenedAfterSolve` case to `applyEvent` and the `onFileOpenedAfterSolve` helper: a non-string `fileId` matches nothing; otherwise `offerAll` with defs whose trigger type is `fileOpenedAfterSolve` and whose `fileId` is equal.
    - No other engine change; followers, relevance drops, holds, `shownIds`, and the `desktopShown` catch-up apply as in Phase 3.
    - _Requirements: 9.8, 9.9, 9.10, 9.11, 9.12_

  - [x] 4.3 Update `tests/quests.test.js` (Requirement 12.2f only)
    - In the expected `messages-db` entry, the text becomes "Read the signature backwards." and the relevance becomes `"chapter2Pending"`.
    - Append the four new entries to `EXPECTED` with the exact fields from the design. Every other expected field stays as it is.
    - _Requirements: 12.2, 12.3, 12.4_

  - [x] 4.4 Update `tests/questEngine.relevance.property.test.js` and `tests/questEngine.idle.property.test.js` (Requirement 12.2i only)
    - Relevance test: the `droppedComplete` counter compares `getQuest(d.id).relevance === "chapter2Pending"`. Comments that name the `messages-db` relevance may name `chapter2Pending`.
    - Idle test: in `relevantModel`, the `messages-db` branch becomes `if (def.relevance === "chapter2Pending") return done;`.
    - Assertions, thresholds (`droppedComplete >= 3`), generators, `numRuns`, examples, the `chapter1Incomplete` branch, and the `chapter1Complete` progress fields stay unchanged.
    - _Requirements: 12.2, 12.3, 12.4_

  - [x] 4.5 Write unit tests in `tests/quests.chapters.test.js`
    - Exact kind, title, text, trigger, action, and relevance of `messages-db`, `messages-unlocked`, `contacts-zip`, `contacts-unlocked`, and `private-folder`, and the full catalog order.
    - Relevance_Conditions for all eight flag combinations: the `chapterNPending` rules follow the Glossary, `chapter1Complete` is `true` for every combination with `chapter1Complete: true` (including all three true), `chapter1Incomplete` is its negation, and `{ false, true, true }` makes every new condition `false`.
    - `validateQuestDefinition` accepts `chapter2Pending`, `chapter3Pending`, `chapter4Pending`, and `chapter1Complete`, and reports a problem for a `fileOpenedAfterSolve` trigger with a missing, numeric, or `null` `fileId`, and none for a string.
    - Engine: `fileOpenedAfterSolve("messages.db")` at level 2 queues `["messages-unlocked", "contacts-zip"]`; `fileOpenedAfterSolve("contacts.zip")` at level 3 queues `["contacts-unlocked", "private-folder"]`; a non-matching or non-string `fileId` queues nothing; `desktopShown` at level 2 queues only `contacts-zip` and at level 3 only `private-folder`; with those ids in `shownIds`, nothing is queued.
    - No `reminder` entry has a `questId` among the new ids. `normalizeShownIds` keeps the four new ids. Visible strings have no HTML, links, brand words, gore, or threat words.
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.8, 9.10, 9.11, 9.12, 9.13, 9.14, 9.15, 9.16, 9.17, 13.2_

  - [x] 4.6 Write property test in `tests/quests.relevanceChain.property.test.js`
    - **Property 6: Relevance_Conditions never throw and keep their meanings over the chapter chain**
    - Progress from the Property 1 generator. Every `RELEVANCE` function returns a boolean without throwing, and `RELEVANCE` has exactly the five keys.
    - Against the model chain: `chapter1Incomplete === !c1`, `chapter1Complete === c1`, `chapter2Pending === (c1 && !c2)`, `chapter3Pending === (c2 && !c3)`, `chapter4Pending === c3`, and `chapterLevel` from `src/game/files.js` equals `c1 + c2 + c3`.
    - **Validates: Requirements 1.8, 9.2, 9.5, 9.7, 9.16, 9.17, 9.18, 9.19**

  - [x] 4.7 Write property test in `tests/chapters.quests.property.test.js`
    - **Property 7: Chapter quests show once, in order, and only when relevant**
    - Use `runTimeline` from `tests/questSim.js` unchanged. Entries: `desktopShown`, `diaryOpenedAfterSolve`, `fileOpenedAfterSolve` with each catalog id, unknown ids, and non-string ids; dialog and Atmosphere toast holds (`dialogOpened`/`dialogClosed`, `wallpaperShown`/`wallpaperClosed`); keystrokes; reloads; forward progress changes through the three flags with a few low-weight backward flips; toast closes; time advances.
    - Check: no id is shown twice; `messages-db` shows only while `chapter2Pending` holds, `contacts-zip` only while `chapter3Pending` holds, `private-folder` only while `chapter4Pending` holds (read from the trace progress at the show step); `messages-unlocked` and `contacts-unlocked` show only after a `fileOpenedAfterSolve` event with their own `fileId`.
    - **Validates: Requirements 9.2, 9.5, 9.7, 9.8, 9.9**

- [x] 5. Progress version 4 (pure)
  - [x] 5.1 Bump `src/game/progress.js` to version 4
    - `PROGRESS_VERSION = 4`. Add `chapter2Complete`, `chapter2HintLevel`, `chapter3Complete`, `chapter3HintLevel` to `defaultProgress` and to `PROGRESS_KEYS` in the R10.2 order.
    - Add `hasValidV3Fields` and `hasValidV4Fields`, add `buildV4`, and extend `tryMigrate` to the table in design.md "Progress version 4" (v1, v2, v3 migrate with new defaults; v4 loads with `normalizeShownIds`; anything else, including version 5 or higher, is `null`).
    - Rename `validV3OrDefault` to `validV4OrDefault` (accept only valid v4). Add the new flags to `FLAG_KEYS` and the new levels to `LEVEL_KEYS`; keep every merge rule.
    - Change the version bump, fields, merge keys, and migration together in this task, so a Desktop save never resets stored progress. Keep `serializeProgress`, `deserializeProgress`, `resetProgressObject`, `updateProgress`, `resetProgress`, and `loadProgress` code unchanged.
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 10.8, 10.9, 10.10, 10.11, 10.12, 10.13, 10.14, 13.1_

  - [x] 5.2 Update `tests/progress.migrate.test.js`, `tests/progress.v1.property.test.js`, and `tests/progress.migrate.property.test.js` (Requirement 12.2 a to e only)
    - Version 3 becomes 4 in expected values, version checks, and valid current-version fixtures and generators.
    - Add the four fields with defaults in expected migrated and default objects and current-version fixtures, as `fc.boolean()` and `fc.integer({ min: 0, max: 3 })` in valid current-version generators, and in their key-order positions.
    - The "unknown or newer version" example 4 becomes 5. Test names and comments may say "v4". Each test still checks the same behavior.
    - _Requirements: 12.2, 12.3, 12.4_

  - [x] 5.3 Update `tests/progress.v2tov3.property.test.js`, `tests/progress.v3.test.js`, and `tests/progress.roundtrip.property.test.js` (Requirement 12.2 a to e only)
    - Same edit kinds as task 5.2: current version 4, the four new fields with defaults, generators, and key-order positions, the newer-version example 5, and "v4" in names and comments where they mean the current version.
    - _Requirements: 12.2, 12.3, 12.4_

  - [x] 5.4 Update `tests/progress.merge.property.test.js`, `tests/progress.reset.property.test.js`, and `tests/progress.shownIds.property.test.js` (Requirement 12.2 a to e only)
    - Same edit kinds as task 5.2. In the merge test, the Desktop writer row lists the four new fields, and the flag and level key lists gain them (R12.2d).
    - `tests/progress.corrupt.property.test.js` and `tests/progress.reset.v2.property.test.js` stay unchanged and must pass.
    - _Requirements: 12.2, 12.3, 12.4, 12.5_

  - [x] 5.5 Write unit tests in `tests/progress.v4.test.js`
    - `PROGRESS_VERSION === 4`, the exact default object, and the exact `PROGRESS_KEYS` order.
    - One valid v1, v2, and v3 save each migrate to an exact v4 object. `{ "version": 5 }` gives defaults.
    - `resetProgressObject` of a full v4 object keeps only `calmMode`.
    - `shouldRestoreMira` is `true` for a serialized v4 save with `chapter1Complete: true` and `false` without it.
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.7, 10.13, 10.14, 13.2_

  - [x] 5.6 Write property test in `tests/progress.v4.migrate.property.test.js`
    - **Property 8: Migration is total and returns valid version 4 progress**
    - Inputs: `fc.anything()`, arbitrary JSON strings, valid v1 to v4 objects, valid v4 objects with one field removed, retyped, or out of range, version 5 or higher, and objects with throwing getters.
    - `migrateProgress` (and `deserializeProgress` for strings) never throws and returns valid v4 with keys exactly `PROGRESS_KEYS` in order. Inputs that are not valid v1 to v4 saves give `defaultProgress()`.
    - **Validates: Requirements 10.7, 10.8**

  - [x] 5.7 Write property test in `tests/progress.v4.legacy.property.test.js`
    - **Property 9: Older saves migrate to version 4 without losing a field**
    - Valid v3: every field kept, `shownQuestIds` equals `normalizeShownIds` of the input, new fields default. Valid v2: every field kept, `shownQuestIds: []`, new defaults. Valid v1: every field kept, Chapter 1 defaults, `shownQuestIds: []`, new defaults.
    - **Validates: Requirements 10.3, 10.4, 10.5**

  - [x] 5.8 Write property test in `tests/progress.v4.roundtrip.property.test.js`
    - **Property 10: Version 4 progress round-trips**
    - Valid v4 with `shownQuestIds` a shuffled subarray of `QUEST_IDS`: deserialize after serialize deep-equals the input, and serializing again gives the same string.
    - **Validates: Requirements 10.2, 10.6, 10.9**

  - [x] 5.9 Write property test in `tests/progress.v4.merge.property.test.js`
    - **Property 11: Saves never revert the new chapter fields**
    - Fake store and `updateProgress`. Writers: the Desktop writer sending `pick(sessionCopy, desktopFields)` from possibly stale snapshots (the six Desktop fields listed locally in the test), the other Phase 3 writers, patches with `"true"`, `1`, `4`, `-1`, `1.5`, and `null` for the new fields, throwing saves, and `resetProgress` calls.
    - After every step the stored progress equals the reference model: OR of valid writes for the new flags, max of valid writes for the new levels, Phase 3 rules for every other field, cleared by Reset.
    - **Validates: Requirements 8.8, 10.10, 10.11, 10.12**

  - [x] 5.10 Write property test in `tests/progress.v4.reset.property.test.js`
    - **Property 12: Reset keeps only Calm_Mode**
    - For any valid v4 Progress, `resetProgressObject(p)` deep-equals `defaultProgress(p.calmMode)`.
    - **Validates: Requirements 10.13**

- [x] 6. Checkpoint - Ensure all tests pass
  - Run `npm test` once (no watch mode). The full suite must be green, including the edited progress, quest, and file tests and every unchanged existing test.
  - Ensure all tests pass, ask the user if questions arise.

- [x] 7. Contacts_App and Notes option (DOM)
  - [x] 7.1 Create `src/apps/contacts.js`
    - Export the pure `contactCardLabel(card)` (visible strings joined with `", "`, empty ones skipped) and `renderContacts(contentEl, { cards = [], doc = globalThis.document } = {})`.
    - DOM as in design.md "apps/contacts.js": `section.contacts[tabindex=0][aria-label="contacts.zip"]`, `ul.contacts__list[role=list][aria-label="Contacts"]`, one `li.contact-card` per card with `aria-label = contactCardLabel(card)`, name and detail `p` elements, and `contact-card--blank` on the blank card.
    - Text through `textContent` only. No images, links, icons, or storage access.
    - _Requirements: 7.4, 7.5, 7.6, 7.7, 7.8, 11.3, 13.6_

  - [x] 7.2 Add the `focusable` and `label` options to `renderNotes` in `src/apps/notes.js`
    - Both default off. When `focusable` is true the article gets `tabindex="0"`, and `aria-label` gets `label` when given. Existing calls render exactly as before.
    - _Requirements: 11.2, 11.3_

  - [x] 7.3 Add the styles
    - Create `styles/contacts.css` with the `.contacts__list`, `.contact-card`, `.contact-card__name` (`1.125rem`, weight 700, `min-height: 1.4em`), `.contact-card__detail` (`1rem`), and `.contacts:focus-visible` rules from design.md "Styles".
    - Import it from `styles/main.css` after `explorer.css`. Add `.notes-article:focus-visible` to `styles/notes.css`.
    - _Requirements: 11.1, 11.3, 11.7_

  - [x] 7.4 Write unit tests in `tests/contacts.test.js`
    - On the fake DOM, `renderContacts` with `CONTACT_CARDS` builds a `ul[role=list]` with four `li` in order, each `aria-label` equals `contactCardLabel(card)`, and the visible texts match.
    - The blank card has an empty name line and the label "Developer".
    - No `img`, `a`, or `svg` elements. The section has `tabindex="0"`.
    - A card name such as `"<b>x</b>"` renders as text.
    - _Requirements: 7.5, 7.6, 7.7, 7.8, 11.3, 13.2_

- [x] 8. Corvin_Message_Toast in the Atmosphere (DOM)
  - [x] 8.1 Update `src/os/atmosphere.js`
    - Export `CORVIN_SCARE_NAME`, `CORVIN_SENDER`, `CORVIN_MESSAGE`, and `CORVIN_ANNOUNCEMENT` with the exact texts of R5.3.
    - Keep one toast slot and add `toastKind`. Generalize `show(kind)`: `clearEffect()` first, then build the toast, `onToastChange(true)`, append, announce once, `playNotifySound`, and the `TOAST_TIMEOUT_MS` hide timer. `show('wallpaper')` keeps its DOM, text, dimming, and timing; `show('corvin')` builds only the `.toast.toast--message` DOM from the design, with no `role="status"` and no dimming.
    - Register `corvinMessage` with `registerScare`, so it runs only through `fireScare`. Generalize the request into `requestScare(name)` with per-name retry timers (`RETRY_DELAY_MS`, one retry, then drop). `requestWallpaperScare` and the new `requestCorvinMessage` call it.
    - `cancel()` clears every retry timer and the current effect; Calm_Mode on calls it. `destroy()` cancels, unsubscribes, and registers both names as no-ops. Add `visibleToastKind()`; `isToastVisible()` covers both toasts.
    - _Requirements: 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 5.9, 5.10, 5.11, 5.12, 5.13, 5.14, 5.15_

  - [x] 8.2 Add the Corvin_Message_Toast styles to `styles/desktop.css`
    - `.toast--message` stacks the sender above the text with `max-width: min(26rem, calc(100vw - 24px))`. `.toast__sender` is `1rem` weight 700, `.toast--message .toast__text` is `1rem` weight 400, both on the existing `.toast` colors. No dimming rule.
    - _Requirements: 5.9, 11.1_

  - [x] 8.3 Write unit tests in `tests/corvin.test.js`
    - Fake DOM, real `createScareGate` and `setScareGate`, injected timers.
    - Exact sender and message texts in order; one announcement equal to `CORVIN_ANNOUNCEMENT`; no `role="status"`; the close button removes the toast; closes at 8000 ms and not at 7999 ms; the sound plays once per appearance.
    - Calm_Mode at request time drops the request after its retry; typing gives one retry that shows the toast; typing again before the retry drops it, with no timers left; Calm_Mode on removes a visible toast and cancels a pending retry.
    - A Corvin request while the Wallpaper_Scare_Toast is up leaves exactly one toast, with `onToastChange` reporting `[true, false, true]`.
    - No wallpaper dim class or element while the Corvin toast is visible, both on its own and right after it replaces a Wallpaper_Scare_Toast.
    - `visibleToastKind()` follows each toast; `destroy()` removes the toast and blocks later requests; the Wallpaper_Scare DOM (first `span` text, dimming) is unchanged.
    - _Requirements: 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 5.9, 5.10, 5.11, 5.13, 5.14, 5.15, 13.2_

  - [x] 8.4 Write property test in `tests/corvin.gate.property.test.js`
    - **Property 4: The Corvin_Message_Toast obeys the Scare_Gate and retries at most once**
    - Timelines of keystrokes (bursts weighted to land inside the Typing_Window), Calm_Mode changes, `requestCorvinMessage` and `requestWallpaperScare` calls, close clicks, and time advances (0 to 12000 ms), on a fake clock with the real gate and `installAtmosphere` on a fake DOM.
    - Every Corvin appearance is at a time with Calm_Mode off and `t - lastKeystroke >= TYPING_WINDOW_MS`; no Corvin toast is in the host while Calm_Mode is on; every appearance time equals some request time `r` or `r + RETRY_DELAY_MS`; appearances never exceed requests; the host never holds more than one Atmosphere toast.
    - **Validates: Requirements 5.4, 5.5, 5.6, 5.7, 5.11**

- [x] 9. Desktop puzzles, rewards, and Prerequisite_Line (DOM)
  - [x] 9.1 Add the Prerequisite_Line to the Not_Available_Dialog in `src/os/desktop.js`
    - Import `prerequisiteLine` from `files.js`. In `openUnavailableDialog`, keep the title, the `p.unlock-dialog__message` line, and the Close button; when `prerequisiteLine(route.fileId)` is a string, add `p.unlock-dialog__prerequisite` between the message and the button. Files without a line keep the Phase 2 DOM. No runner call and no window.
    - Add `.unlock-dialog__prerequisite` (same size and color as the message, small top margin) to `styles/unlockDialog.css`.
    - _Requirements: 2.2, 2.3, 2.4, 2.5, 2.6_

  - [x] 9.2 Add the puzzle and Success_Flow tables to `src/os/desktop.js`
    - Import `CHAPTER2_PUZZLE`, `MESSAGE_LINES`, `CHAPTER3_PUZZLE`, `CONTACT_CARDS`, and `renderContacts`. Add the frozen `PUZZLES`, `SOLVE_FLOWS`, and `NOTES_CONTENT` tables and extend `DESKTOP_FIELDS` with the four new fields, all with own-property lookups.
    - Export `puzzleFor(puzzleId)`. `openPuzzle` uses it and opens the Not_Available_Dialog when it returns `null`; the Puzzle_Dialog call, `load`, `save`, Cancel, inert, and dialog callbacks are unchanged.
    - Replace the Chapter 1 solve handler with the shared `handleSolved` from the design: early return after `destroy()`, one `persist` of the flow's `completeKey`, lock break, chime, refresh, then after the delay close the dialog, `openRewardWindow`, `onDiaryOpenedAfterSolve` for Chapter 1 or `onFileOpenedAfterSolve(fileId)` otherwise, refresh, and the flow's scare request (none for Chapter 3). Chapter 1 keeps its exact steps and order.
    - Add `openRewardWindow` (dispatch on `opens`), extend `openNotesWindow` to read `NOTES_CONTENT` (`focusable` and `label` only for `messages.db`), and add `openContactsWindow` (`file:contacts.zip`, title `contacts.zip`). `openFile` routes `notes` and `contacts` Routes through the same dispatch.
    - New optional `mountDesktop` options with no-op defaults: `onFileOpenedAfterSolve` (through `fireHook`), `requestCorvinMessage` (inside `try`), and `renderers.contacts`.
    - _Requirements: 1.10, 3.11, 3.12, 4.1, 4.2, 4.3, 4.8, 4.9, 5.1, 5.13, 6.11, 6.12, 7.1, 7.2, 7.3, 7.9, 7.10, 7.11, 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 8.8, 8.9, 8.10, 11.2, 11.4_

  - [x] 9.3 Write unit tests in `tests/desktop.chapters.test.js`
    - Fake DOM and mocked timers. Extend `tests/fakeDom.js` only with new helpers if needed.
    - Not_Available_Dialog: `messages.db` at level 0 shows "Not available yet", the message line, then `.unlock-dialog__prerequisite` "Solve mira_diary.txt first.", then Close; `contacts.zip` at levels 0 and 1 shows "Solve messages.db first."; an unknown id has no prerequisite element; the runner is never called and no window opens.
    - Chapter 2 at level 1: the lesson shows before the prompt and the Code_Box; a wrong run shows `wrongText`; Hint saves `chapter2HintLevel: 1` and a reopened dialog shows it; a correct run makes one save with `chapter2Complete: true`; the padlock is `is-breaking`, or `is-unlocked` under Calm_Mode; after 1200 ms the dialog is closed and `file:messages.db` is open with `MESSAGE_LINES`, no handwriting, and an article with `tabindex="0"` and `aria-label="messages.db"`; `onFileOpenedAfterSolve("messages.db")` and `requestCorvinMessage` are each called once after the window opened; `requestWallpaperScare` is not called; `onDialogOpen` and `onDialogClose` are called once each; File Explorer and the Start_Menu show `messages.db` unlocked and `contacts.zip` locked; a second `openFile("messages.db")` opens or focuses the window and reports nothing.
    - Chapter 3 at level 2: the same checks with `chapter3HintLevel`, `file:contacts.zip` rendering the Contact_Cards, `onFileOpenedAfterSolve("contacts.zip")`, and no scare request.
    - A correct run resolved after `destroy()` saves nothing and calls no hook. `puzzleFor` returns `null` for `"chapter4"`, `"constructor"`, and `undefined`.
    - Both reward windows lie inside the area above the Taskbar at 1280x720 and 1920x1080.
    - _Requirements: 1.10, 2.2, 2.3, 2.4, 2.5, 2.6, 3.10, 3.11, 3.12, 4.1, 4.2, 4.3, 4.8, 4.9, 5.1, 6.10, 6.11, 6.12, 7.1, 7.2, 7.3, 7.9, 7.10, 7.11, 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 8.8, 8.9, 11.3, 11.4, 11.8, 13.2_

- [x] 10. Wiring and cross-module tests
  - [x] 10.1 Wire the new callbacks in `src/main.js`
    - Pass `requestCorvinMessage: () => atmosphere && atmosphere.requestCorvinMessage()` and `onFileOpenedAfterSolve: (fileId) => notify({ type: 'fileOpenedAfterSolve', fileId })` to `mountRealDesktop`, next to `requestWallpaperScare` and `onDiaryOpenedAfterSolve`. Leave the `installAtmosphere` and `installQuestNotifier` calls as they are.
    - _Requirements: 5.1, 5.12, 8.5, 8.11, 9.8_

  - [x] 10.2 Write property test in `tests/corvin.quests.property.test.js`
    - **Property 5: A Quest_Toast and the Corvin_Message_Toast are never visible together**
    - Real `installAtmosphere` and `installQuestNotifier` sharing one fake-DOM toast host, a fake clock, and a real Scare_Gate, wired as in `main.js` (`onToastChange` to `wallpaperShown`/`wallpaperClosed`, `isWallpaperToastVisible` to `isToastVisible`).
    - Timelines of `desktopShown`, `fileOpenedAfterSolve` with each file id, `dialogOpened`/`dialogClosed`, Corvin requests, keystrokes, toast closes, Calm_Mode changes, and time advances.
    - After every entry and inside every `toastHost.append`, the host never has both a `.quest-toast` and a `.toast--message`, and no Quest_Toast is appended while `atmosphere.isToastVisible()` is true.
    - **Validates: Requirements 5.12**

  - [x] 10.3 Write static checks in `tests/chapters.static.test.js`
    - `src/chapters/chapter2.js`, `src/chapters/chapter3.js`, and `src/game/files.js` contain no `import` or `export ... from` statements.
    - `src/apps/contacts.js` exists and does not reference `localStorage`.
    - `src/main.js` passes `requestCorvinMessage` and `onFileOpenedAfterSolve` to `mountRealDesktop`.
    - The test stores a constant labeled "known before Chapters 2-3" listing every file under `assets/` at the start of this spec (recursive, including dotfiles): `assets/fonts/.gitkeep`, `assets/images/.gitkeep`, `assets/images/hallowin-logo.svg`, `assets/images/mira-avatar.svg`, `assets/images/team-blank.svg`, `assets/images/team-daniel.svg`, `assets/images/team-iris.svg`, `assets/images/team-tomas.svg`, `assets/images/wallpaper.svg`, `assets/sounds/.gitkeep`.
    - This feature adds no new files under `assets/`: every `assets/...` path referenced by `src/chapters/chapter2.js`, `src/chapters/chapter3.js`, `src/apps/contacts.js`, `styles/contacts.css`, and the Chapter 2/3 and Corvin additions in `src/game/files.js`, `src/os/atmosphere.js`, `src/os/desktop.js`, `src/apps/notes.js`, and `src/game/quests.js` is in the "known before Chapters 2-3" list. The check must not assert that the `assets/` directories hold exactly this list, so later features can add files under `assets/` without failing it.
    - `styles/contacts.css` declares a card text `font-size` of at least `1rem`, and `styles/main.css` imports it.
    - The new user-facing strings (puzzles, Message_Lines, Contact_Cards, Corvin texts, Prerequisite_Lines, new quest texts) contain no Microsoft product names.
    - _Requirements: 8.11, 11.1, 11.5, 11.6, 11.7, 13.1, 13.6_

- [x] 11. Checkpoint - Ensure all tests pass
  - Run `npm test` once (no watch mode). Every new and existing test must be green, and only the existing test files listed in Requirement 12.4 may differ from before this feature.
  - Ensure all tests pass, ask the user if questions arise.

- [x] 12. Documentation
  - [x] 12.1 Update `README.md`
    - Add a "Chapters 2 and 3" section: string slicing and list indexing, the unlock order, the Messages_Window and Contacts_Window rewards, and the Corvin_Message_Toast with its Calm_Mode and typing rules.
    - Replace the Phase 2 line saying `messages.db` and `contacts.zip` show "Not available yet" because they belong to a later phase with the new unlock order.
    - Add `chapter2.js`, `chapter3.js`, `contacts.js`, and `contacts.css` to the file map and the new test files to the test list. Note that progress moved to version 4 with automatic migration of version 1, 2, and 3 saves, and update the `progress.js` line.
    - Keep the credits accurate and state that Chapters 2 and 3 add no sound or image files.
    - _Requirements: 14.1, 14.2, 14.3_

  - [x] 12.2 Update `docs/manual-qa.md`
    - Add a "Chapters 2 and 3" section with every R14.4 check: Prerequisite_Line for both files; Chapter 2 lesson, hints, wrong answer, solve, and Messages_Window lines; Corvin_Message_Toast in normal mode, Calm_Mode (never shows), and while typing (waits, then shows once or is dropped); Chapter 3 lesson, hints, wrong answer, solve, and Contacts_Window cards; each new Quest_Toast and its action; the `contacts-zip` and `private-folder` catch-up after reload with paste-in v4 saves; reopening unlocked files; v3 save migration; Reset clearing the new fields; keyboard-only and screen reader use; viewports 1280x720 and 1920x1080.
    - Update existing checks: `"version":3` becomes `"version":4` with the new key order; the newer-version example `{"version":4}` becomes `{"version":5}`; the `messages-db` checks expect "Read the signature backwards."; the `messages.db` "Not available yet" checks expect the Prerequisite_Line before Chapter 1 and the Chapter_2_Puzzle after Chapter 1.
    - _Requirements: 14.4, 14.5_

- [x] 13. Final checkpoint - Ensure all tests pass
  - Run `npm test` once (no watch mode) and confirm the full suite is green.
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- No task is optional. Every unit test and property test task is required (R13.5).
- Each task references specific requirements for traceability. Property numbers match design.md "Correctness Properties"; the R13.3 items a to l map to Properties 1, 2, 3, 8, 9, 10, 11, 12, 7, 4, 5, and 6.
- Existing test edits are limited to tasks 2.2, 4.3, 4.4, 5.2, 5.3, and 5.4 and to the edit kinds of Requirement 12.2.
- Out of scope: Chapters 4 to 6, the `Private/` folder content, the ending, the countdown, new sound or image files, Idle_Reminders for Chapters 2 and 3, Wallpaper_Scare and Scare_Gate rule changes, team page changes, and saving open windows.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "2.1"] },
    { "id": 1, "tasks": ["1.3", "1.4", "1.5", "2.2", "2.3", "2.4", "2.5"] },
    { "id": 2, "tasks": ["3"] },
    { "id": 3, "tasks": ["4.1"] },
    { "id": 4, "tasks": ["4.2", "4.3", "4.4", "4.6"] },
    { "id": 5, "tasks": ["4.5", "4.7"] },
    { "id": 6, "tasks": ["5.1"] },
    { "id": 7, "tasks": ["5.2", "5.3", "5.4", "5.5", "5.6", "5.7", "5.8", "5.9", "5.10"] },
    { "id": 8, "tasks": ["6"] },
    { "id": 9, "tasks": ["7.1", "7.2", "7.3", "8.1", "8.2", "9.1"] },
    { "id": 10, "tasks": ["7.4", "8.3", "8.4", "9.2"] },
    { "id": 11, "tasks": ["9.3", "10.1", "10.2"] },
    { "id": 12, "tasks": ["10.3"] },
    { "id": 13, "tasks": ["11"] },
    { "id": 14, "tasks": ["12.1", "12.2"] },
    { "id": 15, "tasks": ["13"] }
  ]
}
```
