# Requirements Document

## Introduction

HalloWin Phase 3 adds Quest Notifications: small notification toasts in the bottom right corner of the Desktop that tell the player their current quest, so a beginner always knows what to do next. Quests are plain data. A pure Quest_Engine decides which notification is due from the saved progress and from game events, and a thin DOM component (the Quest_Notifier) shows one Quest_Toast at a time.

Phase 1 (boot, lock screen, tutorial, Calm Mode, saved progress, scare gate) and Phase 2 (Desktop, Taskbar, Start_Menu, Window_Manager, File_Explorer, Chapter 1, Wallpaper_Scare) are done, and their tests must stay green. Phase 3 reuses the existing modules and does not rewrite them: the Toast host and Toast styling from `src/os/atmosphere.js` and `src/os/desktop.js`, the shared Live_Region (`src/game/liveRegion.js`), the Progress_Store (`src/game/progress.js`), the Typing_Window of the Scare_Gate (`src/game/scares.js`), the Unlock_Dialog (`src/game/unlockDialog.js`), the Desktop (`src/os/desktop.js`), the Window_Manager (`src/os/windowManager.js`), and the Taskbar (`src/os/taskbar.js`). Changes to existing modules are additive, except for the Progress_Store version bump in Requirement 9.

Quest_Toasts are help, not scares. They do not go through `fireScare`, Calm_Mode does not hide them, and no existing scare changes.

The project rules in `.kiro/steering/project-rules.md` apply: original assets only, no Microsoft logos, names, or branding (UI text says "notification", never a trademarked product name), no scares while typing, Calm_Mode disables every scare, every locked item opens through the shared "Access Denied" dialog, progress is saved in localStorage with "Reset game", and murder is only implied.

## Glossary

- **Game**: The whole HalloWin browser application.
- **Desktop**: The Phase 2 desktop screen created by `mountDesktop` in `src/os/desktop.js`.
- **Desktop_Shown_Event**: The moment the Desktop becomes visible: after the Phase 1 lock screen fade completes, or on page load when `tutorialComplete` is `true`.
- **Toast_Host**: The existing `desktop__toasts` element that `mountDesktop` returns as `toastHost`, placed at the bottom right above the System_Tray.
- **Toast**: The existing text notification element built by `src/os/atmosphere.js` (class `toast`).
- **Wallpaper_Scare**: The existing Phase 2 scare in `src/os/atmosphere.js` that dims the Wallpaper and shows the Toast "1 new message from n_corvin".
- **Wallpaper_Scare_Toast**: The Toast shown by the Wallpaper_Scare.
- **Quest_Definition**: A plain, frozen data object that describes one notification (see Requirement 1).
- **Notification_Id**: The unique string `id` of a Quest_Definition.
- **Quest_Catalog**: The ordered list of all Quest_Definitions in Phase 3 (see Requirement 2).
- **Quest_Kind**: One of `quest` (a new goal), `learn` (a tip), `complete` (a finished goal), or `reminder` (an Idle_Reminder).
- **Quest_Trigger**: The game event that makes a Quest_Definition due. One of `desktopShown`, `appOpened`, `diaryOpenedAfterSolve`, `afterNotification`, or `idle`.
- **Quest_Action**: The optional action of a Quest_Definition. One of `openApp` (with an app id, for example `explorer`) or `openFile` (with a file id, for example `mira_diary.txt`).
- **Relevance_Condition**: The rule, computed from progress, that says whether a Quest_Definition still makes sense (for example "Chapter 1 is not complete").
- **Quest_Engine**: The pure module (no DOM, no storage, no timers) that turns progress and game events into a queue of due notifications, decides when the next one may show, and makes Idle_Reminder decisions.
- **Quest_Queue**: The first-in, first-out list of Notification_Ids that are due but not yet shown.
- **Quest_Notifier**: The DOM component that renders Quest_Toasts in the Toast_Host, runs their actions, and reports events to the Quest_Engine.
- **Quest_Toast**: One visible notification rendered by the Quest_Notifier, with a title line, a text line, and a close button.
- **Active_Quest**: The most recently shown Quest_Definition of Quest_Kind `quest` whose Relevance_Condition still holds.
- **Idle_Reminder**: A Quest_Definition of Quest_Kind `reminder` that belongs to one Active_Quest and is due after the Idle_Period.
- **Idle_Period**: 60 seconds with no Player_Activity.
- **Player_Activity**: A `keydown`, `pointerdown`, or `wheel` event anywhere in the Game.
- **Typing_Window**: The existing 3 second window after a keystroke (`TYPING_WINDOW_MS` in `src/game/scares.js`) during which the Scare_Gate's `isTyping()` returns `true`.
- **Hold_Condition**: Any state in which the Quest_Notifier must not start showing a Quest_Toast (see Requirement 5).
- **Unlock_Dialog**: The existing shared "Access Denied" dialog shell. In this document it includes the Puzzle_Dialog and the "Not available yet" dialog, which both open through it.
- **Live_Region**: The existing shared `#live-region` element wrapped by `getSharedLiveRegion`.
- **Progress_Store**: The existing module `src/game/progress.js` that saves and loads progress in localStorage.
- **Shown_Ids**: The new progress field `shownQuestIds`: the Notification_Ids already shown, in the order they were shown.
- **Calm_Mode**: The existing player setting that disables every scare and scary effect.
- **Reduced_Motion**: The browser state where `prefers-reduced-motion: reduce` matches.
- **Scare_Gate**: The existing gate created by `createScareGate` in `src/game/scares.js`.
- **Window_Manager**: The existing module `src/os/windowManager.js`.
- **File_Explorer**: The existing app in `src/apps/explorer.js`, opened by the Desktop as the window `app:explorer`.
- **Diary_Window**: The Notes window titled "mira_diary.txt" that the Chapter 1 success flow opens.
- **System_Tray**: The right end of the Taskbar with the Clock and the Calm_Indicator (`src/os/taskbar.js`).
- **Test_Suite**: All tests under `tests/`, run with `npm test` (`node --test`).

## Requirements

### Requirement 1: Quest definitions as data

**User Story:** As a developer, I want quests described as plain data, so that later chapters add quests without changing the notifier.

#### Acceptance Criteria

1. THE Quest_Engine SHALL read every notification from Quest_Definitions with the fields `id` (string), `kind` (Quest_Kind), `title` (string), `text` (string), and `trigger` (Quest_Trigger), and the optional fields `action` (Quest_Action), `relevance` (Relevance_Condition name), and `questId` (the Notification_Id an Idle_Reminder belongs to).
2. THE Game SHALL provide a pure `validateQuestDefinition` function that returns a list of problems for any input, and an empty list for a valid Quest_Definition.
3. IF `validateQuestDefinition` receives a value that is not an object, or an object with missing or wrongly typed fields, THEN `validateQuestDefinition` SHALL return at least one problem without throwing.
4. THE Quest_Catalog SHALL contain unique Notification_Ids, and every Quest_Definition in the Quest_Catalog SHALL pass `validateQuestDefinition`.
5. THE Quest_Catalog SHALL be frozen so that runtime code cannot change a Quest_Definition.
6. THE `title` and `text` of every Quest_Definition SHALL be plain text with no HTML, links, or images.

### Requirement 2: Phase 3 quest catalog

**User Story:** As a beginner, I want clear quest messages at the right moments, so that I always know what to do next.

#### Acceptance Criteria

1. THE Quest_Catalog SHALL contain the Quest_Definition `find-diary` with Quest_Kind `quest`, title "New Quest: Find Mira's diary", text "Open File Explorer and solve the Python problem.", trigger `desktopShown`, action `openApp` `explorer`, and the relevance "Chapter 1 is not complete".
2. THE Quest_Catalog SHALL contain the Quest_Definition `learn-print` with Quest_Kind `learn`, title "Learn: print() shows text", text "Fill in the blank to unlock the file.", trigger `appOpened` `explorer`, action `openFile` `mira_diary.txt`, and the relevance "Chapter 1 is not complete".
3. THE Quest_Catalog SHALL contain the Quest_Definition `diary-unlocked` with Quest_Kind `complete`, title "Quest complete: Mira's diary unlocked", text "Read what Mira wrote.", trigger `diaryOpenedAfterSolve`, and action `openFile` `mira_diary.txt`.
4. THE Quest_Catalog SHALL contain the Quest_Definition `messages-db` with Quest_Kind `quest`, title "New Quest: messages.db", text "Coming soon...", trigger `afterNotification` `diary-unlocked`, no action, and the relevance "Chapter 1 is complete".
5. THE Quest_Catalog SHALL contain the Idle_Reminder `find-diary-reminder` with Quest_Kind `reminder`, `questId` `find-diary`, title "Still looking for Mira's diary?", text "Open File Explorer, then open mira_diary.txt.", trigger `idle`, action `openApp` `explorer`, and the relevance "Chapter 1 is not complete".
6. WHEN the Desktop_Shown_Event occurs while `chapter1Complete` is `true` and `messages-db` is not in the Shown_Ids, THE Quest_Engine SHALL add `messages-db` to the Quest_Queue, so that a player who finished Chapter 1 before Phase 3 still sees the current quest.
7. THE text of every Quest_Definition SHALL describe the next step without violence, gore, or explicit threats.

### Requirement 3: Deciding which quest is due

**User Story:** As a player, I want each quest message once, at the moment it applies, so that the hints feel timely and not repetitive.

#### Acceptance Criteria

1. WHEN a game event matches the Quest_Trigger of a Quest_Definition whose Notification_Id is not in the Shown_Ids, is not in the Quest_Queue, and whose Relevance_Condition holds, THE Quest_Engine SHALL append that Notification_Id to the end of the Quest_Queue.
2. WHEN `diary-unlocked` is appended to the Quest_Queue, THE Quest_Engine SHALL append `messages-db` directly after `diary-unlocked`, subject to Requirement 3.1.
3. THE Quest_Engine SHALL treat the `appOpened` `explorer` event as matching only when the File_Explorer window is opened, and SHALL ignore the Notes and Recycle Bin windows.
4. THE Quest_Engine SHALL treat `diaryOpenedAfterSolve` as matching only when the Chapter 1 success flow opens the Diary_Window, and SHALL ignore later openings of `mira_diary.txt`.
5. THE Quest_Engine SHALL show each Notification_Id at most once across the whole save, including across page reloads.
6. WHEN the Quest_Notifier is about to show the first Notification_Id of the Quest_Queue and the Relevance_Condition of that Quest_Definition no longer holds, THE Quest_Engine SHALL remove that Notification_Id from the Quest_Queue without showing it and without adding it to the Shown_Ids.
7. IF a game event has an unknown type, or a Notification_Id is not in the Quest_Catalog, THEN THE Quest_Engine SHALL ignore it without throwing.
8. THE Quest_Engine SHALL be deterministic: the same Quest_Catalog, progress, and sequence of events SHALL produce the same Quest_Queue.

### Requirement 4: Queue and visibility

**User Story:** As a player, I want one message at a time, in order, so that I am not flooded.

#### Acceptance Criteria

1. THE Quest_Notifier SHALL show at most one Quest_Toast at a time.
2. THE Quest_Notifier SHALL show queued Quest_Toasts in the order of the Quest_Queue.
3. WHEN a Quest_Toast closes and the Quest_Queue is not empty and no Hold_Condition is active, THE Quest_Notifier SHALL show the next Quest_Toast within 500 milliseconds.
4. WHEN a Quest_Toast becomes visible, THE Quest_Engine SHALL add its Notification_Id to the end of the Shown_Ids and THE Game SHALL save the Shown_Ids through the Progress_Store.
5. WHEN a Quest_Toast has been visible for 8 seconds, THE Quest_Notifier SHALL close the Quest_Toast.
6. WHILE a Quest_Toast has keyboard focus or the pointer is over the Quest_Toast, THE Quest_Notifier SHALL pause the 8 second auto-dismiss timer, and SHALL restart a full 8 second timer when focus and the pointer have both left the Quest_Toast.
7. THE Quest_Notifier SHALL render Quest_Toasts inside the existing Toast_Host, using the existing Toast styling from Phase 2.
8. THE Quest_Notifier SHALL never show a Quest_Toast while the Wallpaper_Scare_Toast is visible, so that the two never overlap or stack.
9. WHEN the Desktop is destroyed (Reset game, or the screen changes), THE Quest_Notifier SHALL remove the visible Quest_Toast, clear the Quest_Queue, and cancel every Quest_Notifier timer.

### Requirement 5: Holding quests while typing or in a dialog

**User Story:** As a player, I want quest messages to wait while I type or solve a puzzle, so that they never interrupt me.

#### Acceptance Criteria

1. WHILE the Scare_Gate `isTyping()` returns `true` (within the Typing_Window after the last keystroke anywhere in the Game), THE Quest_Notifier SHALL hold the Quest_Queue and SHALL start showing no Quest_Toast.
2. WHILE an Unlock_Dialog is open, THE Quest_Notifier SHALL hold the Quest_Queue and SHALL start showing no Quest_Toast.
3. WHILE the Wallpaper_Scare_Toast is visible, THE Quest_Notifier SHALL hold the Quest_Queue and SHALL start showing no Quest_Toast.
4. WHILE the page is hidden (the document `visibilityState` is `hidden`), THE Quest_Notifier SHALL hold the Quest_Queue and SHALL start showing no Quest_Toast.
5. WHEN a Hold_Condition other than the Wallpaper_Scare_Toast ends, no other Hold_Condition is active, and the Quest_Queue is not empty, THE Quest_Notifier SHALL show the next Quest_Toast within 500 milliseconds.
6. WHEN the Wallpaper_Scare_Toast closes, no other Hold_Condition is active, and the Quest_Queue is not empty, THE Quest_Notifier SHALL show the next Quest_Toast between 900 and 1500 milliseconds after the Wallpaper_Scare_Toast closes.
7. THE Quest_Notifier SHALL start showing a Quest_Toast no earlier than 900 milliseconds after the Wallpaper_Scare_Toast closes, including when another Hold_Condition ends during those 900 milliseconds.
8. WHEN an Unlock_Dialog opens while a Quest_Toast is visible, THE Quest_Notifier SHALL close that Quest_Toast and SHALL keep its Notification_Id in the Shown_Ids.
9. WHEN the Wallpaper_Scare_Toast appears while a Quest_Toast is visible, THE Quest_Notifier SHALL close that Quest_Toast at once and SHALL keep its Notification_Id in the Shown_Ids, so that the Quest_Toast and the Wallpaper_Scare_Toast are never visible together and the Wallpaper_Scare stays unchanged.
10. THE Quest_Notifier SHALL read the typing state through the Scare_Gate `isTyping()` and SHALL use neither `canFire()` nor `fireScare`, so that Calm_Mode does not hold Quest_Toasts.
11. THE Quest_Notifier SHALL leave the Scare_Gate, the scare registry, and the Wallpaper_Scare behavior unchanged.

### Requirement 6: Idle reminder

**User Story:** As a stuck beginner, I want one gentle reminder if I do nothing for a while, so that I can get moving again.

#### Acceptance Criteria

1. WHEN the Idle_Period passes while an Active_Quest exists, the Active_Quest has an Idle_Reminder, and that Idle_Reminder is not in the Shown_Ids, THE Quest_Engine SHALL append the Idle_Reminder to the Quest_Queue.
2. WHEN Player_Activity occurs, THE Quest_Engine SHALL restart the Idle_Period from that moment.
3. WHILE an Unlock_Dialog is open, a Quest_Toast is visible, the Quest_Queue is not empty, or the page is hidden, THE Quest_Engine SHALL pause the Idle_Period count, and SHALL restart a full Idle_Period when none of these states remain.
4. WHILE the page is hidden (the document `visibilityState` is `hidden`), THE Quest_Engine SHALL pause the Idle_Period count, so that time spent hidden never counts toward the Idle_Period.
5. WHEN the page becomes visible again, THE Quest_Engine SHALL restart a full 60 second Idle_Period from that moment.
6. THE Quest_Engine SHALL show each Idle_Reminder at most once per Active_Quest across the whole save.
7. WHILE no Active_Quest exists, or the Active_Quest has no Idle_Reminder, THE Quest_Engine SHALL add no Idle_Reminder to the Quest_Queue.
8. THE Quest_Engine SHALL decide idle timing from injected time values, so that tests use a fake clock and no real timers.

### Requirement 7: Toast actions and keyboard use

**User Story:** As a player using a mouse or only a keyboard, I want to act on a quest message or dismiss the message, so that the hint takes me straight to the next step.

#### Acceptance Criteria

1. WHEN the player clicks the body of a Quest_Toast that has a Quest_Action, THE Quest_Notifier SHALL run the Quest_Action and then close the Quest_Toast.
2. WHEN the player clicks the body of a Quest_Toast that has no Quest_Action, THE Quest_Notifier SHALL close the Quest_Toast.
3. WHEN the player activates the close button of a Quest_Toast, THE Quest_Notifier SHALL close the Quest_Toast without running the Quest_Action.
4. THE Quest_Notifier SHALL run the `openApp` Quest_Action through the existing Desktop `openApp`, and the `openFile` Quest_Action through the existing Desktop `openFile`, so that locked files still open through the shared "Access Denied" dialog and an already open window is focused instead of duplicated.
5. IF a Quest_Action has an unknown type or an unknown target, THEN THE Quest_Notifier SHALL close the Quest_Toast without throwing.
6. THE Quest_Toast body and the close button SHALL each be reachable with the Tab key and SHALL each have an accessible name; the body's accessible name SHALL contain the title and the text.
7. WHILE the Quest_Toast body has focus, WHEN the player presses Enter, THE Quest_Notifier SHALL behave as in Requirement 7.1 and 7.2.
8. WHILE focus is inside a Quest_Toast, WHEN the player presses Escape, THE Quest_Notifier SHALL close the Quest_Toast without running the Quest_Action.
9. WHEN a Quest_Toast appears, THE Quest_Notifier SHALL leave keyboard focus where it was.
10. WHEN a Quest_Toast closes while focus is inside the Quest_Toast and no Quest_Action moved focus, THE Quest_Notifier SHALL move focus to the element that had focus before the Quest_Toast was focused, or to the Desktop_Icon grid when that element no longer exists.
11. THE Quest_Toast SHALL show a visible focus indicator using the existing `--focus` color.

### Requirement 8: Announcements, readability, and motion

**User Story:** As a player with a screen reader, reduced motion, or Calm_Mode, I want quest messages that I can hear and read comfortably.

#### Acceptance Criteria

1. WHEN a Quest_Toast becomes visible, THE Quest_Notifier SHALL announce the Quest_Definition title and text through the shared Live_Region exactly once.
2. THE Quest_Toast element SHALL not be a live region itself, so that screen readers do not announce the Quest_Toast twice.
3. WHILE a Quest_Toast is held or dropped, THE Quest_Notifier SHALL make no announcement for that Quest_Toast.
4. THE Quest_Toast text SHALL be at least 16px and SHALL have a contrast ratio of at least 4.5:1 against the Quest_Toast background.
5. THE Quest_Toast SHALL contain text only: no images, icons with meaning, or links.
6. WHILE Calm_Mode is on, THE Quest_Notifier SHALL show Quest_Toasts with instant appearance and removal and no motion.
7. WHILE Reduced_Motion is active, THE Quest_Notifier SHALL show Quest_Toasts with instant appearance and removal and no motion.
8. WHEN Calm_Mode is turned on while a Quest_Toast is visible, THE Quest_Notifier SHALL keep the Quest_Toast visible.
9. THE Quest_Toast SHALL fit inside the viewport above the Taskbar at viewport sizes from 1280x720 to 1920x1080.
10. THE Quest_Toast and the Toast_Host SHALL use the words "notification" or "quest" in visible text and accessible names, and SHALL contain no Microsoft product names, logos, or branding.

### Requirement 9: Saved progress version 3

**User Story:** As a player, I want quests I already saw to stay seen after a refresh, without losing my earlier save.

#### Acceptance Criteria

1. THE Progress_Store SHALL increase `PROGRESS_VERSION` from 2 to 3 and add the field `shownQuestIds`, an array of Notification_Ids with the default `[]`.
2. WHEN a saved version 2 object is valid, THE Progress_Store SHALL migrate the object to version 3, keep every existing field value, and set `shownQuestIds` to `[]`.
3. WHEN a saved version 1 object is valid, THE Progress_Store SHALL migrate the object to version 3, keep every existing field value, apply the Phase 2 defaults for `chapter1Complete` and `chapter1HintLevel`, and set `shownQuestIds` to `[]`.
4. WHEN a saved version 3 object has valid Phase 2 fields and a `shownQuestIds` array of strings, THE Progress_Store SHALL load the object, keep only Notification_Ids that exist in the Quest_Catalog, remove duplicates, and keep the first-shown order.
5. THE migration function SHALL be pure and SHALL return valid version 3 progress without throwing for any input, including invalid JSON, `null`, wrong types, missing fields, a non-array `shownQuestIds`, unknown versions, and versions newer than 3.
6. IF the saved data is not a valid version 1, 2, or 3 save, THEN THE Progress_Store SHALL return default progress with the Phase 1 reduced-motion Calm_Mode default.
7. THE serialized progress SHALL contain only known fields in the fixed key order `version`, `bootSeen`, `stickyDismissed`, `hintLevel`, `tutorialComplete`, `chapter1Complete`, `chapter1HintLevel`, `shownQuestIds`, `calmMode`, and a deserialize then serialize round trip SHALL produce the same string.
8. WHEN the player confirms "Reset game", THE Progress_Store SHALL clear every field including `shownQuestIds`, and SHALL keep only `calmMode`.
9. WHEN any module saves progress, THE saved object SHALL keep every Shown_Ids entry and every `chapter1Complete` and hint value already recorded in the current session, so that a save from one module does not overwrite another module's newer values.
10. IF saving fails (storage blocked or full), THEN THE Quest_Engine SHALL keep the Shown_Ids in memory, so that each Notification_Id still shows at most once for the rest of the session.
11. THE Progress_Store SHALL save no Quest_Queue contents, timers, or visible Quest_Toast state.

### Requirement 10: Wiring into the existing Desktop

**User Story:** As a developer, I want the quest system attached through small additive hooks, so that Phase 2 code keeps working unchanged.

#### Acceptance Criteria

1. THE Desktop SHALL report the Desktop_Shown_Event, the opening of the File_Explorer window, the opening of the Diary_Window by the Chapter 1 success flow, and the opening and closing of every Unlock_Dialog to the Quest_Notifier through optional callbacks.
2. WHERE no Quest_Notifier callbacks are passed to `mountDesktop`, THE Desktop SHALL behave exactly as in Phase 2.
3. THE Game SHALL install the Quest_Notifier from `src/main.js` next to the existing `installAtmosphere` call, and SHALL destroy the Quest_Notifier when the Desktop is destroyed.
4. THE Quest_Notifier SHALL take the Toast_Host, the announce function, the typing state, the progress load and save functions, the clock, and the timer functions as injectable options, so that tests run with a fake DOM and a fake clock.
5. THE Game SHALL keep every change to `src/os/atmosphere.js`, `src/os/desktop.js`, `src/os/taskbar.js`, `src/os/windowManager.js`, `src/game/scares.js`, `src/game/liveRegion.js`, and `src/game/unlockDialog.js` additive, and SHALL keep the existing exports and their behavior.

### Requirement 11: Phase 1 and Phase 2 stay green

**User Story:** As a maintainer, I want every earlier feature and test to keep working, so that Phase 3 adds help without breaking the game.

#### Acceptance Criteria

1. THE Test_Suite SHALL pass every existing Phase 1 and Phase 2 test after Phase 3 is added.
2. THE Test_Suite SHALL limit Phase 3 changes to existing test files to the five Progress_Store test files named in Requirement 11.4 to 11.8, and to only these kinds of change: (a) the version number 2 becomes 3 in expected values and generators; (b) the field `shownQuestIds` is added, as `[]` in expected migrated, reset, and default objects, or as an arbitrary of valid Notification_Id arrays in valid version 3 generators, together with its position in the expected key order; (c) the "unknown or newer version" example value 3 becomes 4; (d) test names and comments that say "v2" may say "v3".
3. WHEN an existing test is updated under Requirement 11.2, THE updated test SHALL still check the same behavior as before the update.
4. THE Test_Suite SHALL update `tests/progress.migrate.test.js` so that the expected version 1 migration result has version 3 and `shownQuestIds` `[]`, the "valid v2 keeps only known fields" test expects version 3 output with `shownQuestIds` `[]`, and the unknown-version example `{ ...v1Save, version: 3 }` uses version 4.
5. THE Test_Suite SHALL update `tests/progress.v1.property.test.js` so that the expected version is 3 and the expected object has `shownQuestIds` `[]`.
6. THE Test_Suite SHALL update `tests/progress.migrate.property.test.js` so that the check `PROGRESS_VERSION === 2` becomes `PROGRESS_VERSION === 3` and the expected key-order string has `shownQuestIds` directly before `calmMode`.
7. THE Test_Suite SHALL update `tests/progress.reset.property.test.js` so that the expected reset literal has `shownQuestIds: []`.
8. THE Test_Suite SHALL update `tests/progress.roundtrip.property.test.js` so that the valid progress generator has a `shownQuestIds` arbitrary of valid Notification_Id arrays, without which the round trip cannot pass.
9. THE Test_Suite SHALL keep every other existing test file unchanged, including `tests/progress.corrupt.property.test.js` and `tests/progress.reset.v2.property.test.js` (they still pass because version 2 objects with missing fields stay invalid, and reset is compared to `defaultProgress()`), and the desktop, explorer, chapter1, puzzleDialog, screens, scare, and atmosphere tests.
10. THE existing Scare_Gate property tests and Wallpaper_Scare tests SHALL pass without changes.
11. WHERE no Quest_Notifier is attached, THE Desktop SHALL make no `saveProgress` callback calls beyond the Phase 2 calls, so that `tests/chapter1.flow.test.js` still sees exactly one call to the Desktop `saveProgress` callback after solving.
12. WHERE a Quest_Notifier is attached, THE Quest_Notifier SHALL save the Shown_Ids through its own injected progress save function, so that quest saves add no calls to the `saveProgress` callback passed to `mountDesktop`.
13. THE Phase 1 boot, lock screen, sticky note, tutorial, Calm_Mode, saved progress, and Reset behavior, and the Phase 2 Desktop, Taskbar, Start_Menu, Window_Manager, File_Explorer, Chapter 1, and Wallpaper_Scare behavior SHALL keep working as described in the Phase 1 and Phase 2 specs.

### Requirement 12: Pure logic and automated tests

**User Story:** As a developer, I want the quest rules tested without a browser, so that regressions are caught fast.

#### Acceptance Criteria

1. THE Quest_Catalog, `validateQuestDefinition`, the Quest_Engine (due quests, Relevance_Conditions, queue ordering, Hold_Condition decisions, and Idle_Reminder decisions), and the Progress_Store migration SHALL be pure modules with no DOM, Pyodide, storage, or real timer access, importable by `node --test`.
2. THE Test_Suite SHALL include fast-check property tests for:
   a. for any sequence of game events, page reloads (serialize then deserialize progress), and toast closes, no Notification_Id is shown more than once;
   b. for any sequence of enqueues and drops, the shown order equals the Quest_Queue insertion order with the dropped entries removed;
   c. for any timeline of keystrokes and show attempts, no Quest_Toast starts showing within the Typing_Window after a keystroke;
   d. for any timeline, no Quest_Toast starts showing while an Unlock_Dialog is open, and a queued Quest_Toast waits for the Wallpaper_Scare_Toast to close, then shows about 1 second later (between 900 and 1500 milliseconds after the close), never overlapping the Wallpaper_Scare_Toast;
   e. at most one Quest_Toast is visible at any time;
   f. a queued Notification_Id whose Relevance_Condition no longer holds is never shown;
   g. for any activity timeline, an Idle_Reminder is never queued before a full Idle_Period without Player_Activity, and is queued at most once per Active_Quest;
   h. the same event timeline produces the same shown sequence with Calm_Mode on and with Calm_Mode off;
   i. the migration never throws for any input and always returns valid version 3 progress;
   j. migrating a valid version 2 object keeps every field and sets `shownQuestIds` to `[]`, and migrating a valid version 1 object keeps every field;
   k. `resetProgressObject` keeps only `calmMode` and returns empty `shownQuestIds`;
   l. deserialize then serialize is stable for any valid version 3 progress;
   m. `validateQuestDefinition` never throws for any input;
   n. for any timeline with page hidden and visible changes, an Idle_Reminder is never queued until a full Idle_Period has passed since the later of the last time the page became visible and the last Player_Activity.
3. THE Test_Suite SHALL include example-based unit tests for each Quest_Definition in the Quest_Catalog (exact title, text, trigger, and action), the `messages-db` catch-up rule of Requirement 2.6, the Quest_Notifier with a fake DOM (click, close button, Enter, Escape, auto-dismiss, focus return, single announcement), and unknown actions.
4. EACH property test SHALL be in its own file under `tests/`, with `numRuns` of at least 100.
5. THE project SHALL place the new files under the folder structure of `.kiro/steering/project-rules.md`, with pure quest logic under `src/game/` and the toast DOM component under `src/os/`.

### Requirement 13: Documentation

**User Story:** As a maintainer or judge, I want the docs to match the game.

#### Acceptance Criteria

1. THE README SHALL describe the Phase 3 Quest Notifications feature, list the new files in the file map, and note that progress moved to version 3 with automatic migration of version 1 and version 2 saves.
2. THE README credits section SHALL stay accurate, and SHALL state that Quest Notifications add no sound or image files.
3. THE `docs/manual-qa.md` file SHALL add manual checks for: each Quest_Toast at its trigger, queue order, the 8 second auto-dismiss and its pause on focus or hover, click and Enter actions, the close button and Escape, holding while typing, holding while an Access Denied dialog is open, a queued Quest_Toast that waits for the Wallpaper_Scare_Toast to close, then shows about 1 second later, never overlapping, a visible Quest_Toast that closes when the Wallpaper_Scare_Toast appears, the Idle_Reminder after 60 seconds, the Idle_Period restarting a full 60 seconds after a hidden tab becomes visible again (time spent hidden does not count), show-once across reload, migration of a version 2 save, Reset clearing Shown_Ids, Calm_Mode and Reduced_Motion with no motion, screen reader announcements, keyboard-only use, and viewport sizes 1280x720 and 1920x1080.
4. THE `docs/manual-qa.md` file SHALL update the existing saved progress checks that state `"version":2` so that they state `"version":3`, and SHALL change the existing "newer version" example `{"version":3}` to `{"version":4}`.

## Out of Scope

Chapters 2 to 6, new apps (Mail, Browser, Task Manager), sound files, any change to existing scares or to the Scare_Gate rules, a working `messages.db` puzzle, a notification bell or quest history list, and saving open windows.
