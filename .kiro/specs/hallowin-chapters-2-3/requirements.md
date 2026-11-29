# Requirements Document

## Introduction

This feature adds Chapters 2 and 3 of "Searching for the Developer That Doesn't Exist" to HalloWin.

- Chapter 2 unlocks `messages.db` and teaches string slicing. The reward is a Notes window with late-night messages signed `nivroc_n`, followed by a message toast from `n_corvin`.
- Chapter 3 unlocks `contacts.zip` and teaches lists and indexing. The reward is a contacts window with four contact cards.

Phases 1 to 3, the ARG layer, and the full screen toggle are done. This feature reuses their modules and changes them only by adding to them:

- the data-driven Puzzle_Dialog (`src/game/puzzleDialog.js`) and the Puzzle_Definition checks in `src/game/puzzle.js` (`validatePuzzleDefinition`, `checkOutput`);
- the File_Catalog and `routeOpen` in `src/game/files.js`;
- the Desktop `openFile` flow and the Chapter 1 success flow in `src/os/desktop.js`;
- the Notes window renderer `renderNotes` in `src/apps/notes.js`;
- the Quest_Catalog (`src/game/quests.js`), the Quest_Engine (`src/game/questEngine.js`), and the Quest_Notifier (`src/os/questNotifier.js`);
- the Atmosphere toast (`src/os/atmosphere.js`) and the Scare_Gate (`src/game/scares.js`);
- the Progress_Store (`src/game/progress.js`), including `PROGRESS_VERSION`, migration, `mergeProgress`, and `resetProgressObject`.

Three existing behaviors change on purpose:

- The `messages-db` quest text changes from "Coming soon..." to "Read the signature backwards.".
- The `messages-db` Relevance_Condition changes from `chapter1Complete` to the new, accurately named `chapter2Pending`. The existing Relevance_Conditions keep their names and meanings; `chapter1Complete` still means exactly "Chapter 1 is complete".
- `PROGRESS_VERSION` goes from 3 to 4.

Requirement 12 lists the only existing test edits these three changes allow.

The project rules in `.kiro/steering/project-rules.md` apply:

- No Microsoft logos, names, or branding. Original assets only.
- Puzzles are checked by program OUTPUT, never by exact code.
- No scares while the player is typing. Calm_Mode disables every scare.
- Every locked item opens through the shared "Access Denied" dialog.
- Progress is saved in localStorage, with "Reset game".
- Murder is only implied through files and messages. Nothing is graphic.
- No new sound files.

Strings shown in double quotes in this document are exact, user-facing text, unless an acceptance criterion marks them as proposed wording.

## Glossary

- **Game**: The whole HalloWin browser application.
- **Desktop**: The desktop screen created by `mountDesktop` in `src/os/desktop.js`.
- **Desktop_Shown_Event**: The existing moment the Desktop becomes visible, reported through `markShown()`.
- **Taskbar**: The existing bar along the bottom of the Desktop (`src/os/taskbar.js`).
- **Code_Box**: The existing code text area in the Puzzle_Dialog.
- **Python_Runner**: The existing main-thread owner of the Python worker (`src/game/pythonRunner.js`).
- **Live_Region**: The existing shared `#live-region` element wrapped by `getSharedLiveRegion`.
- **File_Explorer**: The existing app in `src/apps/explorer.js`, which lists Mira's folder with a status per file.
- **Start_Menu**: The existing Start menu (`src/os/startMenu.js`), whose Recommended section lists the story files with their status.
- **Window_Manager**: The existing module `src/os/windowManager.js`.
- **File_Catalog**: The frozen `FILES` list and the pure functions `getFileStatus`, `routeOpen`, and `listFiles` in `src/game/files.js`.
- **File_Status**: One of `unlocked`, `locked`, or `unavailable`. `locked` means a puzzle can open the file now. `unavailable` means the file cannot be opened yet.
- **Route**: The object `routeOpen` returns. Its `kind` is `notes`, `puzzle`, `unavailable`, or the new `contacts`.
- **Progress**: A progress object as loaded by the Progress_Store, or any other value passed in its place.
- **Chapter_1_Complete**: True when Progress is an object whose `chapter1Complete` is `true`.
- **Chapter_2_Complete**: True when Chapter_1_Complete holds and `chapter2Complete` is `true`.
- **Chapter_3_Complete**: True when Chapter_2_Complete holds and `chapter3Complete` is `true`.
- **Prerequisite_File**: The file the player must solve first. For `messages.db` it is `mira_diary.txt`. For `contacts.zip` it is `messages.db`.
- **Not_Available_Dialog**: The existing "Not available yet" dialog that the Desktop opens through the shared Unlock_Dialog for a Route of kind `unavailable`.
- **Prerequisite_Line**: The extra line in the Not_Available_Dialog that names the Prerequisite_File.
- **Unlock_Dialog**: The existing shared "Access Denied" dialog shell in `src/game/unlockDialog.js`.
- **Puzzle_Definition**: A plain object accepted by `validatePuzzleDefinition`: `id`, `fileId`, `lesson`, `prompt`, `starterCode`, `expectedOutput`, `hints`, `successText`, `wrongText`, and `hintKey`, as in `CHAPTER1_PUZZLE`.
- **Puzzle_Dialog**: The existing reusable puzzle component that `openPuzzleDialog` opens inside the Unlock_Dialog.
- **Output_Checker**: The existing `checkOutput` function. It removes exactly one trailing newline and then requires exact equality.
- **Chapter_1_Puzzle**: The existing `CHAPTER1_PUZZLE` in `src/chapters/chapter1.js`.
- **Chapter_2_Puzzle**: The new Puzzle_Definition for `messages.db`, in `src/chapters/chapter2.js`.
- **Chapter_3_Puzzle**: The new Puzzle_Definition for `contacts.zip`, in `src/chapters/chapter3.js`.
- **Success_Flow**: The Desktop steps after a correct run: save, Lock_Break_Animation, Success_Chime, dialog close, and reward window. Chapter 1 has one today.
- **Lock_Break_Animation**: The existing padlock animation in the Puzzle_Dialog. It is static under Calm_Mode or Reduced_Motion.
- **Success_Chime**: The existing synthesized chime (`src/game/chime.js`).
- **Messages_Window**: The Notes window with the title "messages.db" and the window id `file:messages.db`, rendered by `renderNotes` without the handwriting font.
- **Message_Lines**: The ordered text lines that the Messages_Window shows.
- **Contacts_App**: The new app file `src/apps/contacts.js` that renders the Contacts_Window content.
- **Contacts_Window**: The window with the title "contacts.zip" and the window id `file:contacts.zip`.
- **Contact_Card**: One text-only entry in the Contacts_Window, with a name line and a detail line.
- **Blank_Contact_Card**: The Contact_Card with an empty name line and the detail "Developer".
- **Atmosphere**: The existing module `src/os/atmosphere.js` (`installAtmosphere`).
- **Wallpaper_Scare**: The existing scare that dims the wallpaper and shows "1 new message from n_corvin".
- **Wallpaper_Scare_Toast**: The Toast shown by the Wallpaper_Scare.
- **Corvin_Message_Toast**: The new scare Toast from `n_corvin`, shown after the Chapter 2 reward.
- **Toast**: The existing text notification element with the class `toast`, inside the Desktop toast host.
- **Scare_Gate**: The existing gate from `createScareGate`. `fireScare` runs a registered scare only when `canFire()` is true.
- **Typing_Window**: The existing 3 second window after a keystroke (`TYPING_WINDOW_MS`) during which `isTyping()` is true.
- **Calm_Mode**: The existing player setting that disables every scare.
- **Reduced_Motion**: The browser state where `prefers-reduced-motion: reduce` matches.
- **Quest_Catalog**: The frozen `QUEST_CATALOG` in `src/game/quests.js`.
- **Quest_Definition**: One entry of the Quest_Catalog, checked by `validateQuestDefinition`.
- **Notification_Id**: The unique string `id` of a Quest_Definition.
- **Idle_Reminder**: A Quest_Definition of Quest_Kind `reminder` that the Quest_Engine queues after 60 seconds without player activity.
- **Quest_Trigger**: The `trigger` of a Quest_Definition. Existing types: `desktopShown`, `appOpened`, `diaryOpenedAfterSolve`, `afterNotification`, and `idle`.
- **Relevance_Condition**: A named rule in `RELEVANCE` that says, from Progress, whether a Quest_Definition still applies. A Quest_Definition with no Relevance_Condition always applies.
- **chapter1Incomplete**: The existing Relevance_Condition that holds exactly when Chapter_1_Complete is false. Its meaning does not change.
- **chapter1Complete**: The existing Relevance_Condition that holds exactly when Chapter_1_Complete holds, whatever the later chapter flags say. Its meaning does not change.
- **chapter2Pending**: The new Relevance_Condition that holds exactly when Chapter_1_Complete holds and Chapter_2_Complete does not hold.
- **chapter3Pending**: The new Relevance_Condition that holds exactly when Chapter_2_Complete holds and Chapter_3_Complete does not hold.
- **chapter4Pending**: The new Relevance_Condition that holds exactly when Chapter_3_Complete holds and Chapter 4 is not complete. This feature has no Chapter 4 and no Chapter 4 progress field, so chapter4Pending holds exactly when Chapter_3_Complete holds.
- **Quest_Engine**: The existing pure reducer in `src/game/questEngine.js`.
- **Quest_Notifier**: The existing DOM component in `src/os/questNotifier.js` that shows one Quest_Toast at a time.
- **Quest_Toast**: One notification shown by the Quest_Notifier.
- **Hold_Condition**: A state in which the Quest_Notifier starts showing no Quest_Toast, as defined in the Phase 3 spec.
- **Shown_Ids**: The saved progress field `shownQuestIds`.
- **Progress_Store**: The existing module `src/game/progress.js`.
- **Desktop_Fields**: The progress fields that the Desktop owns and saves (`DESKTOP_FIELDS` in `src/os/desktop.js`).
- **Restore_Decision**: The existing team page function that returns `true` only when the saved progress says Chapter 1 is complete.
- **Test_Suite**: All tests under `tests/`, run with `npm test` (`node --test`).

## Requirements

### Requirement 1: Chapter order and file statuses

**User Story:** As a player, I want the files to open in story order, so that each chapter builds on the one before.

#### Acceptance Criteria

1. THE File_Catalog SHALL keep the four files `mira_diary.txt`, `messages.db`, `contacts.zip`, and `note.txt`, with their existing ids, names, and kinds.
2. THE File_Catalog SHALL give `messages.db` the puzzle id `chapter2` and `contacts.zip` the puzzle id `chapter3`.
3. THE File_Catalog SHALL return these File_Status values from `getFileStatus`:

   | File | Chapter_1_Complete false | Chapter_1_Complete, not Chapter_2_Complete | Chapter_2_Complete, not Chapter_3_Complete | Chapter_3_Complete |
   |---|---|---|---|---|
   | `note.txt` | `unlocked` | `unlocked` | `unlocked` | `unlocked` |
   | `mira_diary.txt` | `locked` | `unlocked` | `unlocked` | `unlocked` |
   | `messages.db` | `unavailable` | `locked` | `unlocked` | `unlocked` |
   | `contacts.zip` | `unavailable` | `unavailable` | `locked` | `unlocked` |

4. WHEN `routeOpen` receives a file whose File_Status is `locked`, THE File_Catalog SHALL return the Route `{ kind: "puzzle", puzzleId, fileId }` with that file's puzzle id.
5. WHEN `routeOpen` receives `messages.db` while its File_Status is `unlocked`, THE File_Catalog SHALL return the Route `{ kind: "notes", fileId: "messages.db" }`.
6. WHEN `routeOpen` receives `contacts.zip` while its File_Status is `unlocked`, THE File_Catalog SHALL return the Route `{ kind: "contacts", fileId: "contacts.zip" }`.
7. WHEN `routeOpen` receives a file whose File_Status is `unavailable`, or an id outside the File_Catalog, THE File_Catalog SHALL return the Route `{ kind: "unavailable", fileId }` with the existing shape.
8. THE File_Catalog SHALL read `chapter2Complete` and `chapter3Complete` through the Chapter_2_Complete and Chapter_3_Complete chain, so a Progress object with a later chapter flag set and an earlier one unset never unlocks or offers the later file.
9. IF `getFileStatus`, `routeOpen`, or `listFiles` receives a non-object Progress, a Progress with wrongly typed fields, or a Progress with throwing getters, THEN THE File_Catalog SHALL treat each chapter as not complete and SHALL return a result without throwing.
10. WHEN the Desktop refreshes file states after a chapter is solved, THE File_Explorer and the Start_Menu SHALL show the File_Status values of Requirement 1.3 for the new Progress.

### Requirement 2: Prerequisite message for unavailable files

**User Story:** As a player who opens a later file too early, I want to be told which file to solve first, so that I know the next step.

#### Acceptance Criteria

1. THE File_Catalog SHALL provide a pure function that returns the Prerequisite_Line "Solve mira_diary.txt first." for `messages.db`, "Solve messages.db first." for `contacts.zip`, and `null` for every other value, without throwing.
2. WHEN the player opens `messages.db` while Chapter_1_Complete is false, THE Desktop SHALL open the Not_Available_Dialog through the shared Unlock_Dialog and show the Prerequisite_Line "Solve mira_diary.txt first.".
3. WHEN the player opens `contacts.zip` while Chapter_2_Complete is false, THE Desktop SHALL open the Not_Available_Dialog through the shared Unlock_Dialog and show the Prerequisite_Line "Solve messages.db first.".
4. THE Not_Available_Dialog SHALL keep its existing title "Not available yet", its existing message line "<fileId> is not available yet.", and its existing "Close" button, and SHALL show the Prerequisite_Line as a separate line after the message line.
5. WHEN the Not_Available_Dialog opens for a file without a Prerequisite_Line, THE Desktop SHALL show the dialog exactly as in Phase 2.
6. WHILE the Not_Available_Dialog is open, THE Desktop SHALL keep the Python_Runner untouched and SHALL open no window.

### Requirement 3: Chapter 2 puzzle (string slicing)

**User Story:** As a beginner, I want a small slicing problem with a lesson first, so that I learn how `[::-1]` reverses text.

#### Acceptance Criteria

1. THE Chapter_2_Puzzle SHALL have the `id` `chapter2`, the `fileId` `messages.db`, and the `hintKey` `chapter2HintLevel`.
2. THE Chapter_2_Puzzle SHALL have the lesson lines "Text is a sequence of characters." and "text[::-1] reads it backwards.", in that order. Joined with one space, the two lines SHALL equal "Text is a sequence of characters. text[::-1] reads it backwards.".
3. THE Chapter_2_Puzzle SHALL have the starter code `signature = "nivroc_n"` and `print(___)` on two lines joined by one `\n`, with no other characters.
4. THE Chapter_2_Puzzle SHALL have the expected output "n_corvin".
5. THE Chapter_2_Puzzle SHALL have the hints "Try reading the signature backwards.", "Slicing with a step of -1 reverses text.", and "print(signature[::-1])", in that order.
6. THE Chapter_2_Puzzle SHALL have the proposed prompt "The messages are signed with a name written backwards. Fill in the blank so the script prints the real name.".
7. THE Chapter_2_Puzzle SHALL have the proposed success text "Access granted. messages.db is open." and the proposed wrong text "That is not the real name. messages.db stays locked.".
8. THE Chapter_2_Puzzle SHALL pass `validatePuzzleDefinition` with no problems.
9. WHEN a program prints "n_corvin" with at most one trailing newline, THE Output_Checker SHALL accept the run, whatever code produced the output.
10. WHEN a program prints any other text, THE Output_Checker SHALL reject the run and THE Puzzle_Dialog SHALL show the Chapter_2_Puzzle wrong text.
11. WHEN the player opens `messages.db` while the File_Status of `messages.db` is `locked`, THE Desktop SHALL open the Puzzle_Dialog with the Chapter_2_Puzzle, showing the lesson before the prompt and the Code_Box.
12. WHEN the player reveals a hint in the Chapter_2_Puzzle, THE Desktop SHALL save the hint level in `chapter2HintLevel`, and a reopened Chapter_2_Puzzle SHALL show the hints already revealed.

### Requirement 4: Chapter 2 reward (messages.db)

**User Story:** As a player who solved Chapter 2, I want to read the late-night messages, so that the story moves forward.

#### Acceptance Criteria

1. WHEN the Chapter_2_Puzzle is solved, THE Desktop SHALL run a Success_Flow that sets `chapter2Complete` to `true` in the session Progress first, then saves exactly once through the Desktop `saveProgress` callback.
2. WHEN the Chapter_2_Puzzle is solved, THE Desktop SHALL play the Lock_Break_Animation and the Success_Chime in the same way as the Chapter 1 Success_Flow.
3. WHEN the Lock_Break_Animation ends, within 1.2 seconds of the correct run, THE Desktop SHALL close the Puzzle_Dialog and open the Messages_Window.
4. THE Messages_Window SHALL show between 5 and 7 Message_Lines.
5. THE Messages_Window SHALL start every Message_Line with a time between `[00:00]` and `[04:59]` and SHALL end every Message_Line with the signature "- nivroc_n".
6. THE Message_Lines SHALL use a polite, unsettling tone and SHALL contain no threats, no violence, and no gore words.
7. THE Message_Lines SHALL be these proposed lines, in order: "[00:14] Hi Mira. Working late again? So am I. - nivroc_n", "[01:02] I read your commit notes tonight. Very tidy work. - nivroc_n", "[01:47] Your desk lamp is still on. You should get some rest. - nivroc_n", "[02:30] I would love to see what you found. Only if you want to share. - nivroc_n", "[03:05] You moved some files today. I noticed. - nivroc_n", "[03:41] No reply again. That's fine. I'm patient too. - nivroc_n".
8. WHEN the player opens `messages.db` while its File_Status is `unlocked`, THE Desktop SHALL open the Messages_Window without a puzzle, or focus the Messages_Window if it is already open.
9. WHEN the Chapter_2_Puzzle is solved, THE File_Explorer and the Start_Menu SHALL show `messages.db` as `unlocked` and `contacts.zip` as `locked`.

### Requirement 5: n_corvin message toast after Chapter 2

**User Story:** As a player, I want a short, unsettling message from n_corvin after I read the messages, so that the story feels alive, unless I chose Calm_Mode.

#### Acceptance Criteria

1. WHEN the Messages_Window opens through the Chapter 2 Success_Flow, THE Desktop SHALL request the Corvin_Message_Toast once.
2. THE Atmosphere SHALL register the Corvin_Message_Toast as a scare under its own name and SHALL show it only through `fireScare`, so that the Scare_Gate decides whether it may show.
3. THE Corvin_Message_Toast SHALL show the sender line "n_corvin" and the message "Hi! I think you have my colleague's old laptop. It has company data on it. I can collect it, no questions.".
4. WHILE Calm_Mode is on, THE Atmosphere SHALL show no Corvin_Message_Toast.
5. WHILE the Scare_Gate `isTyping()` returns `true`, THE Atmosphere SHALL show no Corvin_Message_Toast.
6. IF the Scare_Gate blocks the request, THEN THE Atmosphere SHALL retry exactly once after the Typing_Window, in the same way as the Wallpaper_Scare, and SHALL drop the request if the Scare_Gate still blocks it.
7. WHEN Calm_Mode is turned on while the Corvin_Message_Toast is visible, THE Atmosphere SHALL remove the Corvin_Message_Toast at once and cancel its pending retry.
8. WHEN the Corvin_Message_Toast appears, THE Atmosphere SHALL announce the sender and the message once through the shared Live_Region.
9. THE Corvin_Message_Toast SHALL use the existing Toast styling and close button, and SHALL close after 8 seconds or when the player activates the close button.
10. THE Corvin_Message_Toast SHALL reuse the existing notification sound and SHALL add no new sound file.
11. THE Atmosphere SHALL show at most one Toast of its own at a time, so that the Wallpaper_Scare_Toast and the Corvin_Message_Toast are never visible together.
12. THE Quest_Notifier SHALL apply to the Corvin_Message_Toast the same Hold_Condition rules it applies to the Wallpaper_Scare_Toast: no Quest_Toast starts while the Corvin_Message_Toast is visible, a visible Quest_Toast closes when the Corvin_Message_Toast appears, and a queued Quest_Toast starts between 900 and 1500 milliseconds after the Corvin_Message_Toast closes.
13. THE Atmosphere SHALL keep the Wallpaper_Scare text, timing, dimming, and retry behavior unchanged, and the Chapter 1 Success_Flow SHALL request no Corvin_Message_Toast.
14. WHEN the Desktop is destroyed, THE Atmosphere SHALL remove the Corvin_Message_Toast and cancel its timers.
15. WHEN the Corvin_Message_Toast appears, THE Atmosphere SHALL leave the wallpaper at its normal brightness. The Corvin_Message_Toast does not dim the wallpaper; the wallpaper dimming stays part of the Wallpaper_Scare only.

### Requirement 6: Chapter 3 puzzle (lists and indexing)

**User Story:** As a beginner, I want a small list problem with a lesson first, so that I learn that list counting starts at 0.

#### Acceptance Criteria

1. THE Chapter_3_Puzzle SHALL have the `id` `chapter3`, the `fileId` `contacts.zip`, and the `hintKey` `chapter3HintLevel`.
2. THE Chapter_3_Puzzle SHALL have the lesson lines "A list holds items in order." and "Counting starts at 0, so the third item is [2].", in that order. Joined with one space, the two lines SHALL equal "A list holds items in order. Counting starts at 0, so the third item is [2].".
3. THE Chapter_3_Puzzle SHALL have exactly this three-line starter code, joined by `\n`, with no other characters: `contacts = ["Iris Navarro", "Tomas Reyes", "Daniel Corvin", "Mira Hale"]`, `# The third contact never replied.`, `print(contacts[___])`.
4. THE Chapter_3_Puzzle SHALL have the expected output "Daniel Corvin".
5. THE Chapter_3_Puzzle SHALL have the hints "Lists start counting at 0.", "The third item has index 2.", and "print(contacts[2])", in that order.
6. THE Chapter_3_Puzzle SHALL have the proposed prompt "One of Mira's contacts never replied. Fill in the blank so the script prints that contact's name.".
7. THE Chapter_3_Puzzle SHALL have the proposed success text "Access granted. contacts.zip is open." and the proposed wrong text "That is not the contact who never replied. contacts.zip stays locked.".
8. THE Chapter_3_Puzzle SHALL pass `validatePuzzleDefinition` with no problems.
9. WHEN a program prints "Daniel Corvin" with at most one trailing newline, THE Output_Checker SHALL accept the run, whatever code produced the output.
10. WHEN a program prints any other text, THE Output_Checker SHALL reject the run and THE Puzzle_Dialog SHALL show the Chapter_3_Puzzle wrong text.
11. WHEN the player opens `contacts.zip` while the File_Status of `contacts.zip` is `locked`, THE Desktop SHALL open the Puzzle_Dialog with the Chapter_3_Puzzle, showing the lesson before the prompt and the Code_Box.
12. WHEN the player reveals a hint in the Chapter_3_Puzzle, THE Desktop SHALL save the hint level in `chapter3HintLevel`, and a reopened Chapter_3_Puzzle SHALL show the hints already revealed.

### Requirement 7: Chapter 3 reward (contacts.zip)

**User Story:** As a player who solved Chapter 3, I want to see Mira's contacts, so that I notice who never replied and whose name is missing.

#### Acceptance Criteria

1. WHEN the Chapter_3_Puzzle is solved, THE Desktop SHALL run a Success_Flow that sets `chapter3Complete` to `true` in the session Progress first, then saves exactly once through the Desktop `saveProgress` callback.
2. WHEN the Chapter_3_Puzzle is solved, THE Desktop SHALL play the Lock_Break_Animation and the Success_Chime in the same way as the Chapter 1 Success_Flow.
3. WHEN the Lock_Break_Animation ends, within 1.2 seconds of the correct run, THE Desktop SHALL close the Puzzle_Dialog and open the Contacts_Window.
4. THE Contacts_App SHALL live in its own file `src/apps/contacts.js` and SHALL render the Contacts_Window content inside a Window_Manager window.
5. THE Contacts_Window SHALL list four Contact_Cards in this order: name "Iris Navarro" with the proposed detail "QA Lead"; name "Tomas Reyes" with the proposed detail "Sound Designer"; name "Daniel Corvin" with the detail "never replied"; and the Blank_Contact_Card.
6. THE Blank_Contact_Card SHALL show no name and only the word "Developer".
7. THE Contact_Cards SHALL be text only, with no images, links, or icons that carry meaning.
8. THE Contacts_Window SHALL expose the Contact_Cards as a list, and each Contact_Card SHALL have an accessible name made of its visible text only.
9. WHEN the player opens `contacts.zip` while its File_Status is `unlocked`, THE Desktop SHALL open the Contacts_Window without a puzzle, or focus the Contacts_Window if it is already open.
10. WHEN the Chapter_3_Puzzle is solved, THE File_Explorer and the Start_Menu SHALL show `contacts.zip` as `unlocked`.
11. THE Chapter 3 Success_Flow SHALL request no scare.

### Requirement 8: Shared Success_Flow rules for Chapters 2 and 3

**User Story:** As a developer, I want Chapters 2 and 3 to use the same puzzle and unlock path as Chapter 1, so that later chapters are added as data.

#### Acceptance Criteria

1. THE Desktop SHALL select the Puzzle_Definition for a puzzle Route by its `puzzleId`, from `chapter1`, `chapter2`, and `chapter3`.
2. IF a puzzle Route has a `puzzleId` with no Puzzle_Definition, THEN THE Desktop SHALL open the Not_Available_Dialog.
3. THE Desktop SHALL open the Chapter_2_Puzzle and the Chapter_3_Puzzle through the existing Puzzle_Dialog, inside the shared Unlock_Dialog, with the same Cancel, Escape, focus, and inert behavior as the Chapter_1_Puzzle.
4. WHEN a Puzzle_Dialog for the Chapter_2_Puzzle or the Chapter_3_Puzzle opens or closes, THE Desktop SHALL call the existing `onDialogOpen` and `onDialogClose` callbacks exactly once each.
5. WHEN the Messages_Window or the Contacts_Window opens through its Success_Flow, THE Desktop SHALL call a new optional callback with the file id (`messages.db` or `contacts.zip`) exactly once.
6. THE Desktop SHALL call the new callback of Requirement 8.5 only from a Success_Flow, and SHALL leave later openings of the same file unreported.
7. THE Desktop SHALL keep calling `onDiaryOpenedAfterSolve` only from the Chapter 1 Success_Flow.
8. THE Desktop SHALL add `chapter2Complete`, `chapter2HintLevel`, `chapter3Complete`, and `chapter3HintLevel` to the Desktop_Fields, and every Desktop save SHALL carry only Desktop_Fields merged onto the latest stored Progress.
9. IF a correct run arrives after the Desktop was destroyed or after "Reset game", THEN THE Desktop SHALL ignore the run and save nothing.
10. WHERE the new optional callbacks are not passed to `mountDesktop`, THE Desktop SHALL behave exactly as before for every Chapter 1 flow, and the Chapter 1 Success_Flow SHALL still make exactly one `saveProgress` call.
11. THE Game SHALL wire the new callbacks in `src/main.js` next to the existing Quest_Notifier and Atmosphere callbacks.

### Requirement 9: Quests for Chapters 2 and 3

**User Story:** As a beginner, I want a quest message for each new step, so that I always know what to do next.

#### Acceptance Criteria

1. THE Quest_Catalog SHALL change the `messages-db` text from "Coming soon..." to "Read the signature backwards.", and SHALL keep its id, Quest_Kind `quest`, title "New Quest: messages.db", trigger `afterNotification` `diary-unlocked`, and missing action.
2. THE Quest_Catalog SHALL change the Relevance_Condition of `messages-db` from `chapter1Complete` to `chapter2Pending`.
3. THE Quest_Catalog SHALL add a new Quest_Trigger type `fileOpenedAfterSolve` with a `fileId` string, and `validateQuestDefinition` SHALL report a problem when a `fileOpenedAfterSolve` trigger has no string `fileId`.
4. THE Quest_Catalog SHALL add, after the existing entries, the Quest_Definition `messages-unlocked` with Quest_Kind `complete`, title "Quest complete: messages.db", proposed text "Read the late-night messages.", trigger `fileOpenedAfterSolve` `messages.db`, action `openFile` `messages.db`, and no Relevance_Condition, like the existing Quest_Kind `complete` entry `diary-unlocked`.
5. THE Quest_Catalog SHALL add the Quest_Definition `contacts-zip` with Quest_Kind `quest`, title "New Quest: contacts.zip", proposed text "Find the contact who never replied.", trigger `afterNotification` `messages-unlocked`, action `openFile` `contacts.zip`, and the Relevance_Condition `chapter3Pending`.
6. THE Quest_Catalog SHALL add the Quest_Definition `contacts-unlocked` with Quest_Kind `complete`, title "Quest complete: contacts.zip", proposed text "See who is on Mira's list.", trigger `fileOpenedAfterSolve` `contacts.zip`, action `openFile` `contacts.zip`, and no Relevance_Condition, like the existing Quest_Kind `complete` entry `diary-unlocked`.
7. THE Quest_Catalog SHALL add the Quest_Definition `private-folder` with Quest_Kind `quest`, title "New Quest: Private/", text "Coming soon...", trigger `afterNotification` `contacts-unlocked`, no action, and the Relevance_Condition `chapter4Pending`.
8. WHEN the new Desktop callback of Requirement 8.5 reports a file id, THE Quest_Engine SHALL treat the event as matching only the `fileOpenedAfterSolve` triggers with the same `fileId`.
9. THE Quest_Engine SHALL apply the existing Phase 3 rules to the new Quest_Definitions without change: show once per save, first-in first-out order, `afterNotification` followers queued directly after their leader, drop on failed relevance, Hold_Conditions, and the `desktopShown` catch-up for `afterNotification` entries.
10. WHEN the Desktop_Shown_Event occurs while Chapter_2_Complete holds, Chapter_3_Complete does not hold, and `contacts-zip` is not in the Shown_Ids, THE Quest_Engine SHALL queue `contacts-zip`.
11. WHEN the Desktop_Shown_Event occurs while Chapter_3_Complete holds and `private-folder` is not in the Shown_Ids, THE Quest_Engine SHALL queue `private-folder`.
12. THE new Quest_Definitions SHALL have no Idle_Reminder.
13. THE Quest_Catalog SHALL stay frozen, with unique ids, and every entry SHALL pass `validateQuestDefinition`.
14. THE titles and texts of every Quest_Definition SHALL be plain text with no HTML, links, Microsoft product names, violence, gore, or threats.
15. THE `normalizeShownIds` function SHALL keep the new Quest_Definition ids, because it reads the ids from the Quest_Catalog.
16. THE Quest_Catalog SHALL add the Relevance_Conditions `chapter2Pending`, `chapter3Pending`, and `chapter4Pending` to `RELEVANCE`, each with the meaning given in the Glossary, and `validateQuestDefinition` SHALL accept the three names.
17. THE Quest_Catalog SHALL keep the existing Relevance_Conditions `chapter1Incomplete` and `chapter1Complete` in `RELEVANCE` with their current names and meanings: `chapter1Incomplete` holds exactly when Chapter_1_Complete is false, and `chapter1Complete` holds exactly when Chapter_1_Complete holds, whatever `chapter2Complete` and `chapter3Complete` say.
18. THE new Relevance_Conditions SHALL read the chapter flags through the Chapter_1_Complete, Chapter_2_Complete, and Chapter_3_Complete chain, so a later chapter flag set without an earlier one never counts.
19. IF a Relevance_Condition receives a non-object Progress, a Progress with wrongly typed fields, or a Progress with throwing getters, THEN THE Quest_Catalog SHALL treat a chapter as not complete when its flag is not exactly `true` or cannot be read, and SHALL return a boolean without throwing.

### Requirement 10: Saved progress version 4

**User Story:** As a player, I want my Chapter 2 and 3 progress saved, without losing an earlier save.

#### Acceptance Criteria

1. THE Progress_Store SHALL increase `PROGRESS_VERSION` from 3 to 4 and SHALL add the fields `chapter2Complete` (default `false`), `chapter2HintLevel` (default `0`), `chapter3Complete` (default `false`), and `chapter3HintLevel` (default `0`).
2. THE serialized Progress SHALL contain only known fields in this fixed key order: `version`, `bootSeen`, `stickyDismissed`, `hintLevel`, `tutorialComplete`, `chapter1Complete`, `chapter1HintLevel`, `chapter2Complete`, `chapter2HintLevel`, `chapter3Complete`, `chapter3HintLevel`, `shownQuestIds`, `calmMode`.
3. WHEN a saved version 3 object is valid, THE Progress_Store SHALL migrate the object to version 4, keep every existing field value (with `shownQuestIds` cleaned as in Phase 3), and set the four new fields to their defaults.
4. WHEN a saved version 2 object is valid, THE Progress_Store SHALL migrate the object to version 4, keep every existing field value, set `shownQuestIds` to `[]`, and set the four new fields to their defaults.
5. WHEN a saved version 1 object is valid, THE Progress_Store SHALL migrate the object to version 4, keep every existing field value, and apply the Phase 2, Phase 3, and new defaults.
6. WHEN a saved version 4 object has valid version 3 fields, boolean `chapter2Complete` and `chapter3Complete`, and integer `chapter2HintLevel` and `chapter3HintLevel` from 0 to 3, THE Progress_Store SHALL load the object with `shownQuestIds` cleaned as in Phase 3.
7. IF the saved data is not a valid version 1, 2, 3, or 4 save, including invalid JSON, `null`, wrong types, missing fields, unknown versions, and versions newer than 4, THEN THE Progress_Store SHALL return default Progress, and `loadProgress` SHALL apply the Phase 1 reduced-motion Calm_Mode default.
8. THE migration function SHALL be pure and SHALL return valid version 4 Progress for any input without throwing.
9. FOR ALL valid version 4 Progress, deserialize then serialize SHALL produce the same string as serialize alone (round trip).
10. THE `mergeProgress` function SHALL merge `chapter2Complete` and `chapter3Complete` with logical OR, and `chapter2HintLevel` and `chapter3HintLevel` with the maximum, and SHALL ignore wrongly typed values and hint levels outside the integers 0 to 3.
11. THE `mergeProgress` function SHALL keep its existing rules for every version 3 field: OR for flags, maximum for hint levels, ordered union for `shownQuestIds`, and replace for `calmMode`.
12. WHEN any module saves Progress, THE saved object SHALL keep every chapter flag, hint level, and Shown_Ids entry already stored, so that a save from one module does not revert another module's newer values.
13. WHEN the player confirms "Reset game", THE Progress_Store SHALL reset every field to its default, including the four new fields and `shownQuestIds`, and SHALL keep only `calmMode`.
14. THE Restore_Decision SHALL keep returning `true` exactly when the deserialized Progress has `chapter1Complete === true`, including for version 4 saves.

### Requirement 11: Readability, accessibility, and content

**User Story:** As a player using a keyboard, a screen reader, Calm_Mode, or Reduced_Motion, I want the new windows and dialogs to work the same way as the existing ones.

#### Acceptance Criteria

1. THE Messages_Window, the Contacts_Window, and the Corvin_Message_Toast SHALL show text at 16px or larger, with a contrast ratio of at least 4.5:1 against their backgrounds.
2. THE Messages_Window and the Contacts_Window SHALL open, focus, move, resize, minimize, and close through the existing Window_Manager, with the same keyboard support as the existing Notes windows.
3. WHEN the Messages_Window or the Contacts_Window content is longer than the window, THE window SHALL scroll with the mouse and with the keyboard.
4. WHILE Calm_Mode or Reduced_Motion is active, THE Chapter 2 and Chapter 3 Success_Flows SHALL show the static Lock_Break_Animation state.
5. THE new user-facing text SHALL contain no Microsoft product names, logos, or branding.
6. THE new user-facing text SHALL imply what happened to Mira only through files and messages, with no violence, gore, or explicit threats.
7. THE feature SHALL add no new sound or image files.
8. THE Messages_Window and the Contacts_Window SHALL fit inside the screen area above the Taskbar at viewport sizes from 1280x720 to 1920x1080.

### Requirement 12: Existing tests stay green

**User Story:** As a maintainer, I want every earlier test to keep passing, with only the edits that the requested changes make necessary.

#### Acceptance Criteria

1. THE Test_Suite SHALL pass every existing Phase 1, Phase 2, Phase 3, ARG layer, and full screen test after this feature is added.
2. THE Test_Suite SHALL limit edits to existing test files to the files listed in Requirement 12.4, and to these kinds of edit:
   a. the current version 3 becomes 4 in expected values, version checks, and valid current-version fixtures and generators;
   b. the four new fields are added: with default values in expected migrated, reset, and default objects and in current-version fixtures; as `fc.boolean()` and `fc.integer({ min: 0, max: 3 })` arbitraries in valid current-version generators; and in their positions in expected key-order lists;
   c. the "unknown or newer version" example 4 becomes 5;
   d. the merge reference tables (writer ownership, flag keys, level keys) list the four new fields under the Desktop writer;
   e. test names and comments that say "v3" or "version 3" for the current version may say "v4" or "version 4";
   f. in `tests/quests.test.js`, the expected `messages-db` entry gets the new text "Read the signature backwards." and the relevance `chapter2Pending` in place of `chapter1Complete`, and the expected list gets the four new Quest_Definitions appended;
   g. in `tests/files.test.js`, the "later-phase files are unavailable" test and the `listFiles` check use the File_Status values of Requirement 1.3 for Progress with only Chapter_1_Complete;
   h. in `tests/files.route.property.test.js`, the list of allowed Route kinds gains `contacts`;
   i. in `tests/questEngine.relevance.property.test.js` and `tests/questEngine.idle.property.test.js`, the relevance name string `"chapter1Complete"` becomes `"chapter2Pending"` only where the test depends on the `messages-db` Relevance_Condition (the `droppedComplete` coverage counter in the relevance test, and the model branch for the `messages-db` relevance in the idle test), and comments that name that relevance may name the new one. Assertions, coverage thresholds, generators, `numRuns`, examples, and the `chapter1Complete` progress field in fixtures and generators stay unchanged.
3. WHEN an existing test is edited under Requirement 12.2, THE edited test SHALL still check the same behavior as before for the current version.
4. THE edits of Requirement 12.2 SHALL apply only to: `tests/progress.migrate.test.js`, `tests/progress.v1.property.test.js`, `tests/progress.migrate.property.test.js`, `tests/progress.v2tov3.property.test.js`, `tests/progress.v3.test.js`, `tests/progress.roundtrip.property.test.js`, `tests/progress.merge.property.test.js`, `tests/progress.reset.property.test.js`, `tests/progress.shownIds.property.test.js`, `tests/quests.test.js`, `tests/files.test.js`, `tests/files.route.property.test.js`, `tests/questEngine.relevance.property.test.js`, and `tests/questEngine.idle.property.test.js`.
5. THE Test_Suite SHALL keep every other existing test file unchanged, including `tests/desktop.openFile.test.js`, `tests/desktop.quests.test.js`, `tests/explorer.test.js`, `tests/chapter1.test.js`, `tests/chapter1.flow.test.js`, `tests/questNotifier.test.js`, every `tests/questEngine.*` file other than the two listed in Requirement 12.4, every `tests/atmosphere*` and `tests/scares*` file, `tests/progress.corrupt.property.test.js`, `tests/progress.reset.v2.property.test.js`, and every `tests/teamRestore*` and `tests/teamPage*` file.

### Requirement 13: New automated tests

**User Story:** As a developer, I want the new chapters tested without a browser, so that regressions are caught fast.

#### Acceptance Criteria

1. THE Chapter_2_Puzzle, the Chapter_3_Puzzle, the Message_Lines, the Contact_Card data, the File_Catalog, the Prerequisite_Line function, the Quest_Catalog, the Quest_Engine, and the Progress_Store migration and merge SHALL be pure modules with no DOM, Pyodide, storage, or real timer access, importable by `node --test`.
2. THE Test_Suite SHALL include example-based unit tests for:
   a. each new Puzzle_Definition: valid under `validatePuzzleDefinition`, exact lesson lines, exact starter code, exact hints in order, exact prompt, success text, and wrong text, and `hintKey`;
   b. each new Puzzle_Definition's expected output: equal to the known stdout of the correct program, computed in JavaScript from the starter data (the signature reversed, and the item at index 2 of the contact list), and accepted by the Output_Checker with and without one trailing newline;
   c. the File_Status table of Requirement 1.3 for all eight combinations of the three chapter flags, and the Route for every file in each combination;
   d. the Prerequisite_Line for `messages.db`, `contacts.zip`, other catalog files, and non-string ids;
   e. the Not_Available_Dialog with a Prerequisite_Line, on a fake DOM;
   f. the Chapter 2 and Chapter 3 Success_Flows on a fake DOM: one save, the reward window, the new callback once, the Corvin_Message_Toast request after Chapter 2 only, and file state refresh;
   g. the Message_Lines (count, time format, signature, no gore or threat words) and the Contacts_Window (order, texts, Blank_Contact_Card, list semantics, accessible names);
   h. the Corvin_Message_Toast: exact texts, one announcement, close button, 8 second close, Calm_Mode block, typing block with one retry, removal when Calm_Mode turns on, no overlap with the Wallpaper_Scare_Toast, and no wallpaper dimming;
   i. each new and changed Quest_Definition (exact kind, title, text, trigger, action, and Relevance_Condition), the `fileOpenedAfterSolve` matching, and the `contacts-zip` and `private-folder` catch-up;
   j. version 4 Progress: defaults, key order, migration of one valid version 1, 2, and 3 example, a newer version 5, and Reset;
   k. the Relevance_Conditions for all eight combinations of the three chapter flags: `chapter2Pending`, `chapter3Pending`, and `chapter4Pending` follow the Glossary, and `chapter1Complete` is `true` whenever Chapter_1_Complete holds, including when Chapter_2_Complete and Chapter_3_Complete hold.
3. THE Test_Suite SHALL include fast-check property tests for:
   a. for any Progress value (including `fc.anything()` and records of arbitrary chapter flags), a later chapter file is never `locked` or `unlocked` before the earlier chapter is complete, and a chapter file is `unlocked` only when its chapter is complete;
   b. `routeOpen` is total: for any id and any Progress, it returns a Route whose kind is `notes`, `puzzle`, `contacts`, or `unavailable`, and ids outside the File_Catalog are `unavailable`;
   c. for the Chapter_2_Puzzle and for the Chapter_3_Puzzle, every template program's known stdout is accepted, and every single-character change of the printed text is rejected;
   d. the migration never throws for any input and always returns valid version 4 Progress;
   e. migrating a valid version 3 object keeps every field and sets the four new fields to their defaults, and migrating valid version 1 and version 2 objects keeps every field;
   f. deserialize then serialize is stable for any valid version 4 Progress;
   g. for any interleaving of module saves through `updateProgress`, including stale snapshots, failed saves, and Resets, the new chapter flags never revert and the new hint levels never decrease, except through Reset;
   h. `resetProgressObject` keeps only `calmMode` for any valid version 4 Progress;
   i. for any timeline of quest events, Progress changes through the three chapters, and toast closes, no Notification_Id is shown twice, `contacts-zip` is never shown while Chapter_2_Complete is false, and `private-folder` is never shown while Chapter_3_Complete is false;
   j. for any timeline of keystrokes, Calm_Mode changes, and Corvin_Message_Toast requests, the Corvin_Message_Toast never appears while Calm_Mode is on or within the Typing_Window, and each request makes at most one retry;
   k. for any timeline, a Quest_Toast and the Corvin_Message_Toast are never visible at the same time;
   l. for any Progress value (including `fc.anything()`, records of arbitrary chapter flags, and objects with throwing getters), no Relevance_Condition throws, `chapter1Incomplete` and `chapter1Complete` keep their current meanings, and `chapter2Pending`, `chapter3Pending`, and `chapter4Pending` match their Glossary definitions over the chapter chain.
4. THE Test_Suite SHALL put each property test in its own file under `tests/`, with `numRuns` of at least 100.
5. THE Test_Suite SHALL treat every test in this Requirement as required; none SHALL be marked optional.
6. THE project SHALL place the new files under the folder structure of `.kiro/steering/project-rules.md`: chapter data in `src/chapters/chapter2.js` and `src/chapters/chapter3.js`, the Contacts_App in `src/apps/contacts.js`, and tests in `tests/`.

### Requirement 14: Documentation

**User Story:** As a maintainer or judge, I want the docs to match the game.

#### Acceptance Criteria

1. THE README SHALL describe Chapters 2 and 3 (concepts, unlock order, rewards, and the Corvin_Message_Toast with its Calm_Mode and typing rules), list the new files in the file map and the new tests in the test list, and note that progress moved to version 4 with automatic migration of version 1, 2, and 3 saves.
2. THE README SHALL replace the statement that `messages.db` and `contacts.zip` show "Not available yet" because they belong to a later phase with the new unlock order.
3. THE README credits section SHALL stay accurate and SHALL state that Chapters 2 and 3 add no sound or image files.
4. THE `docs/manual-qa.md` file SHALL add manual checks for: the Prerequisite_Line for both files; the Chapter 2 lesson, hints, wrong answer, and solve; the Messages_Window lines; the Corvin_Message_Toast in normal mode, in Calm_Mode (it never shows), and while typing (it waits, then shows once or is dropped); the Chapter 3 lesson, hints, wrong answer, and solve; the Contacts_Window cards; each new Quest_Toast and its action; the `contacts-zip` and `private-folder` catch-up after reload; reopening unlocked files; migration of a version 3 save; Reset clearing the new fields; keyboard-only and screen reader use; and viewport sizes 1280x720 and 1920x1080.
5. THE `docs/manual-qa.md` file SHALL update the existing checks that state `"version":3` to state `"version":4` with the new key order, change the "newer version" example `{"version":4}` to `{"version":5}`, update the `messages-db` checks that expect "Coming soon..." to expect "Read the signature backwards.", and update the `messages.db` "Not available yet" checks to match Requirement 2 before Chapter 1 and the Chapter_2_Puzzle after Chapter 1.

## Out of Scope

Chapters 4 to 6, the `Private/` folder content, the ending, the countdown, new sound or image files, Idle_Reminders for Chapters 2 and 3, changes to the Wallpaper_Scare or the Scare_Gate rules, changes to the team page, and saving open windows.
