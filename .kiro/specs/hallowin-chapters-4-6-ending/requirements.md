# Requirements Document

## Introduction

This feature adds Chapters 4, 5, and 6 and the two endings of "Searching for the Developer That Doesn't Exist" to HalloWin.

- Chapter 4 unlocks `Private/` and teaches `for` loops. The reward is a text-only window with the details of Mira's design file.
- Chapter 5 unlocks `door_log.csv` and teaches `if`/`else`. The reward is the Halloween night door log. A second message toast from `n_corvin` follows, then a cosmetic Countdown appears in the Taskbar tray.
- Chapter 6 unlocks `trace.exe` and teaches functions and `return`. The reward is the remote login history. Solving Chapter 6 stops the Countdown.
- `send_evidence.exe` unlocks after Chapter 6 without a puzzle and opens the Ending_Choice_Dialog with Ending A ("Send the evidence") and Ending B ("Close the laptop").
- The Vellum Labs team page restores Mira's card only after Ending A.

Phases 1 to 3, the ARG layer, the full screen toggle, and Chapters 2 and 3 are done. This feature reuses the patterns of the `hallowin-chapters-2-3` spec and changes existing modules only by adding to them:

- the `PUZZLES`, `SOLVE_FLOWS`, and `NOTES_CONTENT` tables, `puzzleFor`, `DESKTOP_FIELDS`, `handleSolved`, `openRewardWindow`, and `openUnavailableDialog` in `src/os/desktop.js`;
- the chapter chain (`chapterLevel`), `getFileStatus`, `routeOpen`, and `prerequisiteLine` in `src/game/files.js`;
- the Quest_Catalog, `RELEVANCE`, and `QUEST_TRIGGERS` in `src/game/quests.js`, and `applyEvent` in `src/game/questEngine.js`;
- the single Atmosphere toast slot and `requestScare` in `src/os/atmosphere.js`, gated by the Scare_Gate in `src/game/scares.js`;
- the System_Tray in `src/os/taskbar.js`;
- the Notes renderer `renderNotes` in `src/apps/notes.js`;
- the Progress_Store in `src/game/progress.js` (`PROGRESS_VERSION`, migration, `mergeProgress`, `resetProgressObject`);
- the Restore_Decision in `src/game/teamRestore.js` and the Restore_Effect in `vellum-labs/team.js`.

These existing behaviors change on purpose:

- The `private-folder` quest text changes from "Coming soon..." to a real hint.
- `puzzleFor` in `src/os/desktop.js` returns a Puzzle_Definition for `chapter1` to `chapter6`, so `puzzleFor("chapter4")` no longer returns `null`.
- `PROGRESS_VERSION` goes from 4 to 5.
- The Restore_Decision changes from "Chapter 1 is complete" to "the saved `endingChosen` is `A`". The restored team page also changes Daniel Corvin's role text.
- The implementation of the `chapter4Pending` Relevance_Condition now also reads `chapter4Complete`. Its meaning stays the one in the `hallowin-chapters-2-3` Glossary: Chapter 3 is complete and Chapter 4 is not.

Requirement 19 lists every existing test file that may change and the only kinds of edit allowed. The `hallowin-chapters-2-3` spec and every other spec stay unchanged; where an earlier spec says the team page restores Mira after Chapter 1, this spec replaces that rule.

The project rules in `.kiro/steering/project-rules.md` apply:

- No Microsoft logos, names, or branding. Original assets only. The user's request says "Notepad"; this spec uses the game's own Notes window instead, because "Notepad" is a Microsoft product name.
- Puzzles are checked by program OUTPUT, never by exact code.
- No scares while the player is typing. Calm_Mode disables every scare.
- Every locked item opens through the shared "Access Denied" dialog.
- Progress is saved in localStorage, with "Reset game".
- Murder is only implied through files and messages. Nothing is graphic.
- No new sound, image, or font files.

Strings shown in double quotes in this document are exact, user-facing text, unless an acceptance criterion marks them as proposed wording. Proposed wording may be changed during review without changing the rest of the criterion.

## Glossary

- **Game**: The whole HalloWin browser application.
- **Desktop**: The desktop screen created by `mountDesktop` in `src/os/desktop.js`.
- **Desktop_Shown_Event**: The existing moment the Desktop becomes visible, reported through `markShown()`.
- **Taskbar**: The existing bar along the bottom of the Desktop (`src/os/taskbar.js`).
- **System_Tray**: The existing `.taskbar__tray` element. It holds the Fullscreen_Button (`.taskbar__fullscreen`), the Calm_Indicator (`.taskbar__calm`), and the clock (`.taskbar__clock`), in that order.
- **Code_Box**: The existing code text area in the Puzzle_Dialog.
- **Python_Runner**: The existing main-thread owner of the Python worker (`src/game/pythonRunner.js`).
- **Live_Region**: The existing shared `#live-region` element wrapped by `getSharedLiveRegion`.
- **File_Explorer**: The existing app in `src/apps/explorer.js`, which lists Mira's folder with a status per file.
- **Start_Menu**: The existing Start menu (`src/os/startMenu.js`). Its Recommended section lists exactly `note.txt`, `mira_diary.txt`, `messages.db`, and `contacts.zip`.
- **Window_Manager**: The existing module `src/os/windowManager.js`.
- **File_Catalog**: The module `src/game/files.js`: the frozen `FILES` list, the pure functions `chapterLevel`, `getFileStatus`, `routeOpen`, `listFiles`, and `prerequisiteLine`, and the additions of this feature.
- **Early_Files**: The four files in the existing `FILES` list: `mira_diary.txt`, `messages.db`, `contacts.zip`, and `note.txt`.
- **Late_Files**: The four new files: `Private/`, `door_log.csv`, `trace.exe`, and `send_evidence.exe`.
- **Story_Files**: The Early_Files in `FILES` order followed by the Late_Files in the order `Private/`, `door_log.csv`, `trace.exe`, `send_evidence.exe`.
- **File_Status**: One of `unlocked`, `locked`, or `unavailable`. `locked` means a puzzle can open the file now. `unavailable` means the file cannot be opened yet.
- **Route**: The object `routeOpen` returns. Its `kind` is `notes`, `puzzle`, `contacts`, `unavailable`, or the new `ending`.
- **Progress**: A progress object as loaded by the Progress_Store, or any other value passed in its place.
- **Chapter_1_Complete**: True when Progress is an object whose `chapter1Complete` is exactly `true`.
- **Chapter_N_Complete**: For N from 2 to 6, true when Chapter_(N-1)_Complete holds and the Progress field `chapterNComplete` is exactly `true`. A field that cannot be read counts as not `true`.
- **Chapter_Level**: The largest N from 0 to 6 such that Chapter_N_Complete holds, with Chapter_0_Complete always true.
- **Prerequisite_File**: The file the player must solve first: `contacts.zip` for `Private/`, `Private/` for `door_log.csv`, `door_log.csv` for `trace.exe`, and `trace.exe` for `send_evidence.exe`. The Early_Files keep their existing Prerequisite_Files.
- **Unlock_Dialog**: The existing shared "Access Denied" dialog shell in `src/game/unlockDialog.js`.
- **Not_Available_Dialog**: The existing "Not available yet" dialog that the Desktop opens through the Unlock_Dialog for a Route of kind `unavailable`.
- **Prerequisite_Line**: The extra line in the Not_Available_Dialog that names the Prerequisite_File, in the form "Solve <file> first.".
- **Puzzle_Definition**: A plain object accepted by `validatePuzzleDefinition`: `id`, `fileId`, `lesson`, `prompt`, `starterCode`, `expectedOutput`, `hints`, `successText`, `wrongText`, and `hintKey`, as in `CHAPTER2_PUZZLE`.
- **Puzzle_Dialog**: The existing reusable puzzle component that `openPuzzleDialog` opens inside the Unlock_Dialog.
- **Output_Checker**: The existing `checkOutput` function. It removes exactly one trailing newline and then requires exact equality.
- **Chapter_4_Puzzle**: The new Puzzle_Definition for `Private/`, in `src/chapters/chapter4.js`.
- **Chapter_5_Puzzle**: The new Puzzle_Definition for `door_log.csv`, in `src/chapters/chapter5.js`.
- **Chapter_6_Puzzle**: The new Puzzle_Definition for `trace.exe`, in `src/chapters/chapter6.js`.
- **Success_Flow**: The Desktop steps after a correct run: save, Lock_Break_Animation, Success_Chime, dialog close, reward window, quest callback, and the optional scare or Countdown request. Chapters 1 to 3 have one today.
- **Lock_Break_Animation**: The existing padlock animation in the Puzzle_Dialog. It is static under Calm_Mode or Reduced_Motion.
- **Success_Chime**: The existing synthesized chime (`src/game/chime.js`).
- **Design_File_Window**: The Notes window with the title "Private/" and the window id `file:Private/`, rendered by `renderNotes` without the handwriting font.
- **Door_Log_Window**: The Notes window with the title "door_log.csv" and the window id `file:door_log.csv`, rendered by `renderNotes` without the handwriting font.
- **Trace_Window**: The Notes window with the title "trace.exe" and the window id `file:trace.exe`, rendered by `renderNotes` without the handwriting font.
- **Reward_Lines**: The ordered text lines a Design_File_Window, Door_Log_Window, or Trace_Window shows.
- **Today**: The in-game date October 31 of the local calendar year of the Game's injected clock when the Trace_Window opens. Today matches the date October 31 that the game shows, whatever the real calendar date is.
- **Atmosphere**: The existing module `src/os/atmosphere.js` (`installAtmosphere`). It owns one toast slot, so at most one Atmosphere Toast is visible.
- **Toast**: The existing text notification element with the class `toast`, inside the Desktop toast host.
- **Wallpaper_Scare_Toast**: The existing Atmosphere Toast "1 new message from n_corvin".
- **Corvin_Message_Toast**: The existing Atmosphere Toast from `n_corvin` shown after the Chapter 2 reward.
- **Corvin_Second_Toast**: The new Atmosphere scare Toast from `n_corvin` shown after the Chapter 5 reward.
- **Sign_In_Toast**: The new Atmosphere Toast "New sign-in from an unknown device" that is part of Ending B.
- **Scare_Gate**: The existing gate from `createScareGate`. `fireScare` runs a registered scare only when `canFire()` is true.
- **Typing_Window**: The existing 3 second window after a keystroke (`TYPING_WINDOW_MS`) during which `isTyping()` is true.
- **Calm_Mode**: The existing player setting that disables every scare.
- **Reduced_Motion**: The browser state where `prefers-reduced-motion: reduce` matches.
- **Desktop_Dialog**: Any dialog the Desktop reports through its `onDialogOpen` and `onDialogClose` callbacks: the Puzzle_Dialog, the Not_Available_Dialog, the Ending_Choice_Dialog, and the Ending_B_Screen.
- **Page_Hidden**: The state where `document.visibilityState` is `hidden`.
- **Countdown**: The new cosmetic timer that starts at 10:00 and counts down to 00:00.
- **Countdown_Model**: The new pure module `src/game/countdown.js` that computes the Countdown's remaining time from elapsed running time.
- **Countdown_Display**: The new System_Tray element that shows the Countdown's remaining time as `MM:SS`.
- **Countdown_Running**: The state where the Countdown_Display is shown, the remaining time is above zero, no Desktop_Dialog is open, Page_Hidden is false, and Calm_Mode is off. Reduced_Motion has no effect on Countdown_Running.
- **Ending_Choice_Dialog**: The new dialog that `send_evidence.exe` opens through the Unlock_Dialog, with the buttons "Send the evidence" and "Close the laptop".
- **Ending_A**: The ending that follows "Send the evidence".
- **Ending_B**: The ending that follows "Close the laptop".
- **Mira_Message_Window**: The Notes window that Ending_A opens, which types Mira's message by itself.
- **Credits_Window**: The Notes window that Ending_A opens after the Mira_Message_Window finishes typing.
- **Ending_B_Screen**: The full-screen black overlay that Ending_B shows, with a clock and a "Try again" button.
- **Ending_Choice**: The saved Progress field `endingChosen`: `"A"`, `"B"`, or `null`.
- **Ending_Rank**: The order `null` < `"B"` < `"A"` used to merge Ending_Choice values.
- **Quest_Catalog**: The frozen `QUEST_CATALOG` in `src/game/quests.js`.
- **Quest_Definition**: One entry of the Quest_Catalog, checked by `validateQuestDefinition`.
- **Notification_Id**: The unique string `id` of a Quest_Definition.
- **Quest_Kind**: The `kind` of a Quest_Definition: `quest`, `learn`, `complete`, or `reminder`.
- **Idle_Reminder**: A Quest_Definition of Quest_Kind `reminder` that the Quest_Engine queues after 60 seconds without player activity.
- **Quest_Trigger**: The `trigger` of a Quest_Definition. Existing types: `desktopShown`, `appOpened`, `diaryOpenedAfterSolve`, `afterNotification`, `idle`, and `fileOpenedAfterSolve`.
- **Relevance_Condition**: A named rule in `RELEVANCE` that says, from Progress, whether a Quest_Definition still applies.
- **chapter4Pending**: The existing Relevance_Condition that holds exactly when Chapter_Level is 3.
- **chapter5Pending**: The new Relevance_Condition that holds exactly when Chapter_Level is 4.
- **chapter6Pending**: The new Relevance_Condition that holds exactly when Chapter_Level is 5.
- **evidencePending**: The new Relevance_Condition that holds exactly when Chapter_Level is 6 and the Progress field `endingChosen` is not exactly `"A"`.
- **Quest_Engine**: The existing pure reducer in `src/game/questEngine.js`.
- **Quest_Notifier**: The existing DOM component in `src/os/questNotifier.js` that shows one Quest_Toast at a time.
- **Quest_Toast**: One notification shown by the Quest_Notifier.
- **Hold_Condition**: A state in which the Quest_Notifier starts showing no Quest_Toast, as defined in the Phase 3 spec.
- **Shown_Ids**: The saved progress field `shownQuestIds`.
- **Progress_Store**: The existing module `src/game/progress.js`.
- **Desktop_Fields**: The progress fields that the Desktop owns and saves (`DESKTOP_FIELDS` in `src/os/desktop.js`).
- **Restore_Decision**: The team page function `shouldRestoreMira` in `src/game/teamRestore.js`.
- **Restore_Effect**: The team page function `restoreTeamPage` in `vellum-labs/team.js`.
- **Test_Suite**: All tests under `tests/`, run with `npm test` (`node --test`).

## Requirements

### Requirement 1: Chapter chain and file statuses for the Late_Files

**User Story:** As a player, I want the new files to open in story order, so that each chapter builds on the one before.

#### Acceptance Criteria

1. THE File_Catalog SHALL keep the existing `FILES` list and `listFiles` returning exactly the four Early_Files, with their existing ids, names, kinds, puzzle ids, chapters, and `opens` values, in their existing order.
2. THE File_Catalog SHALL add the Late_Files in a separate frozen list with these fields: `Private/` with kind `folder`, puzzle id `chapter4`, and chapter 4; `door_log.csv` with kind `csv`, puzzle id `chapter5`, and chapter 5; `trace.exe` with kind `exe`, puzzle id `chapter6`, and chapter 6; `send_evidence.exe` with kind `exe`, no puzzle id, and chapter 6. Each Late_File SHALL have an id equal to its name.
3. THE File_Catalog SHALL provide a pure function that returns the Story_Files, each with its File_Status for a given Progress.
4. THE File_Catalog SHALL compute Chapter_Level through the Chapter_1_Complete to Chapter_6_Complete chain, so a Progress with a later chapter flag set and an earlier one unset never unlocks or offers the later file.
5. THE File_Catalog SHALL return these File_Status values from `getFileStatus`, by Chapter_Level:

   | File | 0 | 1 | 2 | 3 | 4 | 5 | 6 |
   |---|---|---|---|---|---|---|---|
   | `note.txt` | `unlocked` | `unlocked` | `unlocked` | `unlocked` | `unlocked` | `unlocked` | `unlocked` |
   | `mira_diary.txt` | `locked` | `unlocked` | `unlocked` | `unlocked` | `unlocked` | `unlocked` | `unlocked` |
   | `messages.db` | `unavailable` | `locked` | `unlocked` | `unlocked` | `unlocked` | `unlocked` | `unlocked` |
   | `contacts.zip` | `unavailable` | `unavailable` | `locked` | `unlocked` | `unlocked` | `unlocked` | `unlocked` |
   | `Private/` | `unavailable` | `unavailable` | `unavailable` | `locked` | `unlocked` | `unlocked` | `unlocked` |
   | `door_log.csv` | `unavailable` | `unavailable` | `unavailable` | `unavailable` | `locked` | `unlocked` | `unlocked` |
   | `trace.exe` | `unavailable` | `unavailable` | `unavailable` | `unavailable` | `unavailable` | `locked` | `unlocked` |
   | `send_evidence.exe` | `unavailable` | `unavailable` | `unavailable` | `unavailable` | `unavailable` | `unavailable` | `unlocked` |

6. THE File_Catalog SHALL give `send_evidence.exe` no `locked` File_Status, because the file has no puzzle.
7. WHEN `routeOpen` receives a Late_File whose File_Status is `locked`, THE File_Catalog SHALL return the Route `{ kind: "puzzle", puzzleId, fileId }` with that file's puzzle id.
8. WHEN `routeOpen` receives `Private/`, `door_log.csv`, or `trace.exe` while its File_Status is `unlocked`, THE File_Catalog SHALL return the Route `{ kind: "notes", fileId }`.
9. WHEN `routeOpen` receives `send_evidence.exe` while its File_Status is `unlocked`, THE File_Catalog SHALL return the Route `{ kind: "ending", fileId: "send_evidence.exe" }`.
10. WHEN `routeOpen` receives a Late_File whose File_Status is `unavailable`, THE File_Catalog SHALL return the Route `{ kind: "unavailable", fileId }` with the existing shape.
11. THE File_Catalog SHALL keep every Route and File_Status of the Early_Files unchanged for Chapter_Level 0 to 3, and SHALL keep each Early_File `unlocked` at Chapter_Level 4 to 6.
12. IF `getFileStatus`, `routeOpen`, `listFiles`, or the Story_Files function receives a non-object Progress, a Progress with wrongly typed fields, or a Progress with throwing getters, THEN THE File_Catalog SHALL count a chapter as complete only when its flag and every earlier flag read as exactly `true`, and SHALL return a result without throwing.
13. THE Desktop SHALL pass the Story_Files to the File_Explorer, so that the File_Explorer lists all eight files with their File_Status.
14. THE Start_Menu SHALL keep its Recommended section unchanged, with exactly the four Early_Files.
15. WHEN the Desktop refreshes file states after a chapter is solved, THE File_Explorer SHALL show the File_Status values of Requirement 1.5 for the new Progress.

### Requirement 2: Prerequisite lines for the Late_Files

**User Story:** As a player who opens a later file too early, I want to be told which file to solve first, so that I know the next step.

#### Acceptance Criteria

1. THE File_Catalog `prerequisiteLine` function SHALL return "Solve contacts.zip first." for `Private/`, "Solve Private/ first." for `door_log.csv`, "Solve door_log.csv first." for `trace.exe`, and "Solve trace.exe first." for `send_evidence.exe`.
2. THE File_Catalog `prerequisiteLine` function SHALL keep its existing results for `messages.db` and `contacts.zip`, and SHALL return `null` for every other value, including `mira_diary.txt`, `note.txt`, `"__proto__"`, `""`, and non-string values, without throwing.
3. WHEN the player opens a Late_File whose File_Status is `unavailable`, THE Desktop SHALL open the Not_Available_Dialog through the shared Unlock_Dialog with the existing title "Not available yet", the existing message line "<fileId> is not available yet.", the Prerequisite_Line of that file as a separate line after the message line, and the existing "Close" button.
4. WHILE the Not_Available_Dialog is open, THE Desktop SHALL keep the Python_Runner untouched and SHALL open no window.

### Requirement 3: Chapter 4 puzzle (for loops)

**User Story:** As a beginner, I want a small loop problem with a lesson first, so that I learn how a `for` loop repeats code for each item.

#### Acceptance Criteria

1. THE Chapter_4_Puzzle SHALL have the `id` `chapter4`, the `fileId` `Private/`, and the `hintKey` `chapter4HintLevel`.
2. THE Chapter_4_Puzzle SHALL have exactly one lesson line, "A for loop repeats code for each item in a list.".
3. THE Chapter_4_Puzzle SHALL have exactly this five-line starter code, joined by `\n`, with no other characters, where the fourth line starts with exactly four spaces: `fragments = ["designs/", "hallowin", "_draft", ".png"]`, `path = ""`, `for part in fragments:`, `    path = ___`, `print(path)`.
4. THE Chapter_4_Puzzle SHALL have the expected output "designs/hallowin_draft.png".
5. THE Chapter_4_Puzzle SHALL have the hints "Each loop adds one fragment to path.", "Join path and part with +.", and "path = path + part", in that order.
6. THE Chapter_4_Puzzle SHALL have the proposed prompt "Mira split a file path into pieces. Fill in the blank so the loop joins the pieces and prints the path.".
7. THE Chapter_4_Puzzle SHALL have the proposed success text "Access granted. Private/ is open." and the proposed wrong text "That is not the right path. Private/ stays locked.".
8. THE Chapter_4_Puzzle SHALL pass `validatePuzzleDefinition` with no problems.
9. WHEN a program prints "designs/hallowin_draft.png" with at most one trailing newline, THE Output_Checker SHALL accept the run, whatever code produced the output.
10. WHEN a program prints any other text, THE Output_Checker SHALL reject the run and THE Puzzle_Dialog SHALL show the Chapter_4_Puzzle wrong text.
11. WHEN the player opens `Private/` while its File_Status is `locked`, THE Desktop SHALL open the Puzzle_Dialog with the Chapter_4_Puzzle, showing the lesson before the prompt and the Code_Box.
12. WHEN the player reveals a hint in the Chapter_4_Puzzle, THE Desktop SHALL save the hint level in `chapter4HintLevel`, and a reopened Chapter_4_Puzzle SHALL show the hints already revealed.

### Requirement 4: Chapter 4 reward (Private/)

**User Story:** As a player who solved Chapter 4, I want to see the details of Mira's design file, so that I learn who really made HalloWin.

#### Acceptance Criteria

1. WHEN the Lock_Break_Animation of the Chapter 4 Success_Flow ends, within 1.2 seconds of the correct run, THE Desktop SHALL close the Puzzle_Dialog and open the Design_File_Window.
2. THE Design_File_Window SHALL show text only, with no image of the design.
3. THE Design_File_Window SHALL show these proposed Reward_Lines, in order: "File: hallowin_draft.png", "Path: Private/designs/hallowin_draft.png", "Author: Mira Hale", "Created: June 14, 2025", "Note: On September 30, 2025, the Vellum Labs investor pitch credited this design to Daniel Corvin.".
4. THE Design_File_Window Reward_Lines SHALL contain the file name "hallowin_draft.png", the author "Mira Hale", the creation date "June 14, 2025", and a line that names the Vellum Labs investor pitch, "Daniel Corvin", and "September 30, 2025", whatever proposed wording is chosen.
5. WHEN the player opens `Private/` while its File_Status is `unlocked`, THE Desktop SHALL open the Design_File_Window without a puzzle, or focus the Design_File_Window if it is already open.
6. THE Chapter 4 Success_Flow SHALL request no scare.

### Requirement 5: Chapter 5 puzzle (if/else)

**User Story:** As a beginner, I want a small `if`/`else` problem with a lesson first, so that I learn how `==` compares two values.

#### Acceptance Criteria

1. THE Chapter_5_Puzzle SHALL have the `id` `chapter5`, the `fileId` `door_log.csv`, and the `hintKey` `chapter5HintLevel`.
2. THE Chapter_5_Puzzle SHALL have the lesson lines "if runs code only when something is true." and "== checks if two things are equal.", in that order. Joined with one space, the two lines SHALL equal "if runs code only when something is true. == checks if two things are equal.".
3. THE Chapter_5_Puzzle SHALL have exactly this five-line starter code, joined by `\n`, with no other characters, where the third and fifth lines start with exactly four spaces: `entry = "unknown"`, `if entry == ___:`, `    print("ALERT")`, `else:`, `    print("ok")`.
4. THE Chapter_5_Puzzle SHALL have the expected output "ALERT".
5. THE Chapter_5_Puzzle SHALL have the hints "Compare entry with the word in the log.", "Text needs quotes.", and `if entry == "unknown":`, in that order.
6. THE Chapter_5_Puzzle SHALL have the proposed prompt "The door log marks one entry as unknown. Fill in the blank so the script prints ALERT.".
7. THE Chapter_5_Puzzle SHALL have the proposed success text "Access granted. door_log.csv is open." and the proposed wrong text "No alert. door_log.csv stays locked.".
8. THE Chapter_5_Puzzle SHALL pass `validatePuzzleDefinition` with no problems.
9. WHEN a program prints "ALERT" with at most one trailing newline, THE Output_Checker SHALL accept the run, whatever code produced the output.
10. WHEN a program prints any other text, including "ok", THE Output_Checker SHALL reject the run and THE Puzzle_Dialog SHALL show the Chapter_5_Puzzle wrong text.
11. WHEN the player opens `door_log.csv` while its File_Status is `locked`, THE Desktop SHALL open the Puzzle_Dialog with the Chapter_5_Puzzle, showing the lesson before the prompt and the Code_Box.
12. WHEN the player reveals a hint in the Chapter_5_Puzzle, THE Desktop SHALL save the hint level in `chapter5HintLevel`, and a reopened Chapter_5_Puzzle SHALL show the hints already revealed.

### Requirement 6: Chapter 5 reward (door_log.csv)

**User Story:** As a player who solved Chapter 5, I want to read the Halloween night door log, so that I understand what happened to Mira without seeing anything graphic.

#### Acceptance Criteria

1. WHEN the Lock_Break_Animation of the Chapter 5 Success_Flow ends, within 1.2 seconds of the correct run, THE Desktop SHALL close the Puzzle_Dialog and open the Door_Log_Window.
2. THE Door_Log_Window SHALL show these proposed Reward_Lines, in order: "October 31, 2025", "10:02 PM  front door locked", "10:40 PM  living room motion", "11:15 PM  living room lights off", "11:47 PM  front door unknown entry", "11:48 PM  hallway motion", "11:49 PM  bedroom window sensor opened", "11:50 PM  no more events".
3. THE Door_Log_Window SHALL contain the exact lines "11:47 PM  front door unknown entry" and "11:49 PM  bedroom window sensor opened", with two spaces between the time and the event, with the front door line before the bedroom window line.
4. THE Door_Log_Window SHALL imply Mira's escape only through sensor events, with no violence, injury, or gore words.
5. WHEN the player opens `door_log.csv` while its File_Status is `unlocked`, THE Desktop SHALL open the Door_Log_Window without a puzzle, or focus the Door_Log_Window if it is already open.

### Requirement 7: Second n_corvin message after Chapter 5

**User Story:** As a player, I want a short message from n_corvin after I read the door log, so that the story feels alive, unless I chose Calm_Mode.

#### Acceptance Criteria

1. WHEN the Door_Log_Window opens through the Chapter 5 Success_Flow, THE Desktop SHALL request the Corvin_Second_Toast once.
2. THE Atmosphere SHALL register the Corvin_Second_Toast as a scare under its own name and SHALL show the Corvin_Second_Toast only through `fireScare`, so that the Scare_Gate decides whether the Corvin_Second_Toast may show.
3. THE Corvin_Second_Toast SHALL show the sender line "n_corvin" and the message "You're looking for someone who doesn't exist. Turn it off.".
4. WHILE Calm_Mode is on, THE Atmosphere SHALL show no Corvin_Second_Toast.
5. WHILE the Scare_Gate `isTyping()` returns `true`, THE Atmosphere SHALL show no Corvin_Second_Toast.
6. IF the Scare_Gate blocks the Corvin_Second_Toast request, THEN THE Atmosphere SHALL retry exactly once after the Typing_Window, in the same way as the Corvin_Message_Toast, and SHALL drop the request if the Scare_Gate still blocks it.
7. WHEN Calm_Mode is turned on while the Corvin_Second_Toast is visible, THE Atmosphere SHALL remove the Corvin_Second_Toast at once and cancel its pending retry.
8. WHEN the Corvin_Second_Toast appears, THE Atmosphere SHALL announce "n_corvin: You're looking for someone who doesn't exist. Turn it off." once through the shared Live_Region.
9. THE Corvin_Second_Toast SHALL use the Corvin_Message_Toast styling and close button, SHALL leave the wallpaper at its normal brightness, and SHALL close after 8 seconds or when the player activates the close button.
10. THE Corvin_Second_Toast SHALL reuse the existing notification sound and SHALL add no new sound file.
11. THE Atmosphere SHALL show at most one Atmosphere Toast at a time, so that the Wallpaper_Scare_Toast, the Corvin_Message_Toast, the Corvin_Second_Toast, and the Sign_In_Toast are never visible together.
12. THE Quest_Notifier SHALL apply to the Corvin_Second_Toast the same Hold_Condition rules it applies to the Corvin_Message_Toast.
13. THE Atmosphere SHALL keep the Wallpaper_Scare_Toast and the Corvin_Message_Toast texts, timing, dimming, and retry behavior unchanged.
14. WHEN the Desktop is destroyed, THE Atmosphere SHALL remove the Corvin_Second_Toast and cancel its timers.

### Requirement 8: Countdown in the Taskbar tray

**User Story:** As a player, I want a countdown to raise the tension after Chapter 5, without it ever making me lose or rushing me while I read or think.

#### Acceptance Criteria

1. WHEN the Door_Log_Window opens through the Chapter 5 Success_Flow, THE Desktop SHALL start the Countdown at 10:00, right after the Corvin_Second_Toast request.
2. WHEN the Desktop_Shown_Event occurs while Chapter_Level is 5, THE Game SHALL show the Countdown_Display at 10:00.
3. WHILE Chapter_Level is not 5, THE Game SHALL show no Countdown_Display.
4. THE Countdown_Display SHALL show the remaining time as `MM:SS`, from "10:00" to "00:00", rounded up to the next whole second.
5. WHILE Countdown_Running holds, THE Countdown_Display SHALL decrease by the elapsed running time and SHALL update at least once per second.
6. WHILE a Desktop_Dialog is open, THE Countdown SHALL keep its remaining time unchanged.
7. WHILE Page_Hidden is true, THE Countdown SHALL keep its remaining time unchanged, and time spent hidden SHALL not count when the page becomes visible again.
8. WHILE Calm_Mode is on, THE Countdown_Display SHALL show its current remaining time without counting down.
9. WHILE Reduced_Motion is active, THE Countdown SHALL keep counting down under criteria 5 to 8, and THE Countdown_Display SHALL change its text with no transition or animation.
10. WHEN the remaining time reaches zero, THE Countdown SHALL stop at "00:00", SHALL stay visible, and SHALL report a `countdownEnded` event to the Quest_Engine once per Desktop.
11. THE Countdown SHALL be cosmetic: reaching zero SHALL change no Progress field, lock no file, and close no window.
12. WHEN the Chapter_6_Puzzle is solved, THE Game SHALL stop the Countdown and remove the Countdown_Display from the System_Tray.
13. WHEN the Desktop is destroyed or the player confirms "Reset game", THE Game SHALL remove the Countdown_Display and cancel every Countdown timer.
14. WHILE the Countdown_Display is shown, THE Taskbar SHALL place the Countdown_Display in the System_Tray directly before the clock.
15. WHILE the Countdown_Display is not shown, THE Taskbar SHALL keep exactly the existing System_Tray children: the Fullscreen_Button, the Calm_Indicator, and the clock, in that order.
16. THE Countdown_Display SHALL have the role `timer` and an accessible name that contains the remaining time, and SHALL announce through the shared Live_Region only when the Countdown starts and when it reaches zero, with the proposed texts "A countdown started: 10:00." and "The countdown stopped at 00:00.".
17. THE Countdown_Model SHALL be a pure module with no DOM, storage, or real timer access, and SHALL return the remaining time for any sequence of elapsed-time and pause inputs without throwing.

### Requirement 9: Chapter 6 puzzle (functions and return)

**User Story:** As a beginner, I want a small function problem with a lesson first, so that I learn how a function returns a result.

#### Acceptance Criteria

1. THE Chapter_6_Puzzle SHALL have the `id` `chapter6`, the `fileId` `trace.exe`, and the `hintKey` `chapter6HintLevel`.
2. THE Chapter_6_Puzzle SHALL have the lesson lines "A function is a named block of code." and "return sends a result back.", in that order. Joined with one space, the two lines SHALL equal "A function is a named block of code. return sends a result back.".
3. THE Chapter_6_Puzzle SHALL have exactly this three-line starter code, joined by `\n`, with no other characters, where the second line starts with exactly four spaces: `def find_source(ip):`, `    return "login from " + ___`, `print(find_source("mira-laptop"))`.
4. THE Chapter_6_Puzzle SHALL have the expected output "login from mira-laptop".
5. THE Chapter_6_Puzzle SHALL have the hints "The function gets the source as ip.", "Use the parameter name.", and `return "login from " + ip`, in that order.
6. THE Chapter_6_Puzzle SHALL have the proposed prompt "trace.exe needs a function that names the login source. Fill in the blank so the script prints where the login came from.".
7. THE Chapter_6_Puzzle SHALL have the proposed success text "Access granted. trace.exe is open." and the proposed wrong text "That is not the login source. trace.exe stays locked.".
8. THE Chapter_6_Puzzle SHALL pass `validatePuzzleDefinition` with no problems.
9. WHEN a program prints "login from mira-laptop" with at most one trailing newline, THE Output_Checker SHALL accept the run, whatever code produced the output.
10. WHEN a program prints any other text, THE Output_Checker SHALL reject the run and THE Puzzle_Dialog SHALL show the Chapter_6_Puzzle wrong text.
11. WHEN the player opens `trace.exe` while its File_Status is `locked`, THE Desktop SHALL open the Puzzle_Dialog with the Chapter_6_Puzzle, showing the lesson before the prompt and the Code_Box.
12. WHEN the player reveals a hint in the Chapter_6_Puzzle, THE Desktop SHALL save the hint level in `chapter6HintLevel`, and a reopened Chapter_6_Puzzle SHALL show the hints already revealed.

### Requirement 10: Chapter 6 reward (trace.exe)

**User Story:** As a player who solved Chapter 6, I want to see the remote login history, so that I realize Mira is still out there.

#### Acceptance Criteria

1. WHEN the Lock_Break_Animation of the Chapter 6 Success_Flow ends, within 1.2 seconds of the correct run, THE Desktop SHALL close the Puzzle_Dialog and open the Trace_Window.
2. THE Trace_Window SHALL show the proposed heading line "Remote login history", then the fixed proposed login lines "2025-11-01 02:14  login from mira-laptop", "2025-11-04 03:02  login from mira-laptop", and "2025-11-12 01:37  login from mira-laptop", then one login line for Today, then the final line "She is still logging in.".
3. THE Trace_Window SHALL format the Today login line as `YYYY-MM-DD HH:MM  login from mira-laptop`, with the date of Today (October 31 of the injected clock's local year, as `YYYY-10-31`) and the local 24-hour time of the injected clock when the Trace_Window opens.
4. IF a fixed login line has a date on or after Today (October 31 of the injected clock's local year), THEN THE Trace_Window SHALL leave that fixed line out, so that the Today login line is the last login line.
5. THE Trace_Window SHALL show "mira-laptop" as the source of every login line.
6. WHEN the player opens `trace.exe` while its File_Status is `unlocked`, THE Desktop SHALL open the Trace_Window without a puzzle, or focus the Trace_Window if it is already open.
7. THE Chapter 6 Success_Flow SHALL request no scare.

### Requirement 11: Shared Success_Flow rules for Chapters 4 to 6

**User Story:** As a developer, I want Chapters 4 to 6 to use the same puzzle and unlock path as Chapters 1 to 3, so that the chapters stay data-driven.

#### Acceptance Criteria

1. THE Desktop SHALL select the Puzzle_Definition for a puzzle Route by its `puzzleId` through the single existing exported function `puzzleFor`, which SHALL return the Puzzle_Definition for each id from `chapter1` to `chapter6` with an own-property lookup.
2. IF a puzzle Route has a `puzzleId` with no Puzzle_Definition, THEN THE Desktop SHALL open the Not_Available_Dialog.
3. THE Desktop SHALL open the Chapter_4_Puzzle, the Chapter_5_Puzzle, and the Chapter_6_Puzzle through the existing Puzzle_Dialog, inside the shared Unlock_Dialog, with the same Cancel, Escape, focus, and inert behavior as the Chapter_2_Puzzle.
4. WHEN a Chapter 4, 5, or 6 puzzle is solved, THE Desktop SHALL set the chapter's `chapterNComplete` field to `true` in the session Progress first, then save exactly once through the Desktop `saveProgress` callback.
5. WHEN a Chapter 4, 5, or 6 puzzle is solved, THE Desktop SHALL play the Lock_Break_Animation and the Success_Chime in the same way as the Chapter 2 Success_Flow, with the static Lock_Break_Animation state while Calm_Mode or Reduced_Motion is active.
6. WHEN the Design_File_Window, the Door_Log_Window, or the Trace_Window opens through its Success_Flow, THE Desktop SHALL call the existing optional `onFileOpenedAfterSolve` callback with the file id (`Private/`, `door_log.csv`, or `trace.exe`) exactly once.
7. THE Desktop SHALL call `onFileOpenedAfterSolve` only from a Success_Flow, and SHALL leave later openings of the same file unreported.
8. WHEN a Puzzle_Dialog for a Chapter 4, 5, or 6 puzzle opens or closes, THE Desktop SHALL call the existing `onDialogOpen` and `onDialogClose` callbacks exactly once each.
9. THE Desktop SHALL add `chapter4Complete`, `chapter4HintLevel`, `chapter5Complete`, `chapter5HintLevel`, `chapter6Complete`, `chapter6HintLevel`, and `endingChosen` to the Desktop_Fields, and every Desktop save SHALL carry only Desktop_Fields merged onto the latest stored Progress.
10. IF a correct run arrives after the Desktop was destroyed or after "Reset game", THEN THE Desktop SHALL ignore the run and save nothing.
11. WHERE the new optional callbacks of this feature are not passed to `mountDesktop`, THE Desktop SHALL behave exactly as before for every Chapter 1, 2, and 3 flow.
12. THE Chapter 1, 2, and 3 Success_Flows SHALL keep their existing steps, order, callbacks, and scare requests, and SHALL request no Corvin_Second_Toast and no Countdown.
13. THE Game SHALL wire the new callbacks in `src/main.js` next to the existing Atmosphere and Quest_Notifier callbacks.
14. WHEN a Chapter 4, 5, or 6 puzzle is solved, THE File_Explorer SHALL show the solved file as `unlocked` and the next Late_File as `locked`, or `send_evidence.exe` as `unlocked` after Chapter 6.
15. IF `puzzleFor` receives any value other than the ids `chapter1` to `chapter6`, including `"chapter7"`, `"constructor"`, and `undefined`, THEN THE Desktop `puzzleFor` function SHALL return `null` without throwing.

### Requirement 12: Ending choice (send_evidence.exe)

**User Story:** As a player who finished Chapter 6, I want to choose what to do with the evidence, so that the story ends by my decision.

#### Acceptance Criteria

1. WHEN the player opens `send_evidence.exe` while its File_Status is `unlocked`, THE Desktop SHALL open the Ending_Choice_Dialog through the shared Unlock_Dialog, with no puzzle.
2. THE Ending_Choice_Dialog SHALL show the proposed title "send_evidence.exe", the proposed message "Mira's evidence is ready. What do you do?", and the two buttons "Send the evidence" and "Close the laptop", in that order.
3. WHEN the Ending_Choice_Dialog opens, THE Desktop SHALL move focus to the "Send the evidence" button, keep focus inside the dialog, and make the rest of the Desktop inert.
4. WHEN the player presses Escape in the Ending_Choice_Dialog, THE Desktop SHALL close the Ending_Choice_Dialog with no ending, no save, and focus returned to the opener.
5. WHEN the player activates "Send the evidence", THE Desktop SHALL save `endingChosen: "A"` through one Desktop save, close the Ending_Choice_Dialog, and start Ending_A.
6. WHEN the player activates "Close the laptop", THE Desktop SHALL save `endingChosen: "B"` through one Desktop save, close the Ending_Choice_Dialog, and start Ending_B.
7. WHEN the Ending_Choice_Dialog opens or closes, THE Desktop SHALL call the existing `onDialogOpen` and `onDialogClose` callbacks exactly once each.
8. WHEN an ending is chosen, THE Desktop SHALL call a new optional callback with `"A"` or `"B"` exactly once.
9. THE Desktop SHALL let the player open `send_evidence.exe` again after either ending, and SHALL open the Ending_Choice_Dialog each time.
10. IF a choice arrives after the Desktop was destroyed or after "Reset game", THEN THE Desktop SHALL ignore the choice and save nothing.

### Requirement 13: Ending A (send the evidence)

**User Story:** As a player who sends the evidence, I want Mira to answer me, so that the story ends with her proving she exists.

#### Acceptance Criteria

1. WHEN Ending_A starts, THE Desktop SHALL open the Mira_Message_Window through the Window_Manager, with the proposed title "mira.txt", rendered by the existing Notes renderer without the handwriting font.
2. THE Mira_Message_Window SHALL type the message "You found me. Now they can't say I don't exist." by itself, one character at a time, with one character every 40 milliseconds (proposed rate), and SHALL show the full message when typing ends.
3. WHILE Calm_Mode is on or Reduced_Motion is active, THE Mira_Message_Window SHALL show the full message at once.
4. THE Mira_Message_Window SHALL announce the full message once through the shared Live_Region, and SHALL announce no single typed character.
5. THE Mira_Message_Window typing SHALL count as no player keystroke for the Scare_Gate and the Quest_Engine.
6. WHEN the Mira_Message_Window shows the full message, THE Desktop SHALL open the Credits_Window between 1 and 3 seconds later.
7. THE Credits_Window SHALL have the proposed title "Credits" and SHALL show the lines "Searching for the Developer That Doesn't Exist" and "All characters are fictional.", in that order, with the game title taken from the existing `GAME_TITLE`.
8. WHEN the player closes the Mira_Message_Window before typing ends, THE Desktop SHALL stop the typing, and SHALL still open the Credits_Window.
9. WHEN the Desktop is destroyed during Ending_A, THE Desktop SHALL cancel the typing and Credits_Window timers.

### Requirement 14: Ending B (close the laptop)

**User Story:** As a player who closes the laptop, I want an eerie ending and a way to try again, so that I can still choose the other ending.

#### Acceptance Criteria

1. WHEN Ending_B starts, THE Atmosphere SHALL show the Sign_In_Toast with the text "New sign-in from an unknown device" through its single toast slot, replacing any visible Atmosphere Toast.
2. THE Atmosphere SHALL show the Sign_In_Toast as part of the ending the player chose, without the Scare_Gate, and SHALL announce "New sign-in from an unknown device" once through the shared Live_Region.
3. WHEN 2 seconds have passed after the Sign_In_Toast appears, THE Desktop SHALL fade the screen to black over 1.5 seconds and show the Ending_B_Screen.
4. WHILE Calm_Mode is on or Reduced_Motion is active, THE Desktop SHALL show the Ending_B_Screen without the fade animation and without the notification sound.
5. THE Ending_B_Screen SHALL cover the whole viewport in black and show a clock with the proposed time "11:52 PM" and the date "October 31", and a "Try again" button.
6. WHEN the Ending_B_Screen appears, THE Desktop SHALL move focus to the "Try again" button, keep focus inside the Ending_B_Screen, make the rest of the Desktop inert, and call `onDialogOpen` once.
7. WHEN the player activates "Try again" or presses Escape on the Ending_B_Screen, THE Desktop SHALL remove the Ending_B_Screen, call `onDialogClose` once, and return focus to the Desktop icon grid.
8. WHEN the player returns from the Ending_B_Screen, THE Desktop SHALL keep `send_evidence.exe` `unlocked`, so that the Ending_Choice_Dialog can be opened again.
9. WHEN the Desktop is destroyed during Ending_B, THE Desktop SHALL remove the Sign_In_Toast and the Ending_B_Screen and cancel their timers.
10. WHILE Calm_Mode is on, THE Atmosphere SHALL still show the Sign_In_Toast when Ending_B starts, with no notification sound.

### Requirement 15: Quests for Chapters 4 to 6 and the ending

**User Story:** As a beginner, I want a quest message for each new step, so that I always know what to do next.

#### Acceptance Criteria

1. THE Quest_Catalog SHALL change the `private-folder` text from "Coming soon..." to the proposed hint "Join the path pieces with a for loop.", and SHALL keep its id, Quest_Kind `quest`, title "New Quest: Private/", trigger `afterNotification` `contacts-unlocked`, missing action, and the Relevance_Condition `chapter4Pending`.
2. THE Quest_Catalog SHALL keep the meaning of `chapter4Pending` as "Chapter_Level is 3", now that a `chapter4Complete` field exists.
3. THE Quest_Catalog SHALL add a new Quest_Trigger type `countdownEnded` with no target field.
4. THE Quest_Catalog SHALL append these Quest_Definitions after the existing entries, in this order, with proposed texts:
   a. `private-unlocked`: Quest_Kind `complete`, title "Quest complete: Private/", text "Look at the design file's details.", trigger `fileOpenedAfterSolve` `Private/`, action `openFile` `Private/`, no Relevance_Condition;
   b. `door-log`: Quest_Kind `quest`, title "New Quest: door_log.csv", text "Find the entry that needs an alert.", trigger `afterNotification` `private-unlocked`, action `openFile` `door_log.csv`, Relevance_Condition `chapter5Pending`;
   c. `door-log-unlocked`: Quest_Kind `complete`, title "Quest complete: door_log.csv", text "Read what happened on Halloween night.", trigger `fileOpenedAfterSolve` `door_log.csv`, action `openFile` `door_log.csv`, no Relevance_Condition;
   d. `trace-exe`: Quest_Kind `quest`, title "New Quest: trace.exe", text "Write a function that returns the login source.", trigger `afterNotification` `door-log-unlocked`, action `openFile` `trace.exe`, Relevance_Condition `chapter6Pending`;
   e. `countdown-ended`: Quest_Kind `quest`, title "Hint: trace.exe", text "The timer stopped. Open trace.exe to see who keeps logging in.", trigger `countdownEnded`, action `openFile` `trace.exe`, Relevance_Condition `chapter6Pending`;
   f. `trace-unlocked`: Quest_Kind `complete`, title "Quest complete: trace.exe", text "See where every login came from.", trigger `fileOpenedAfterSolve` `trace.exe`, action `openFile` `trace.exe`, no Relevance_Condition;
   g. `send-evidence`: Quest_Kind `quest`, title "New Quest: Send the evidence", text "Open send_evidence.exe and choose what to do.", trigger `afterNotification` `trace-unlocked`, action `openFile` `send_evidence.exe`, Relevance_Condition `evidencePending`.
5. THE Quest_Catalog SHALL add the Relevance_Conditions `chapter5Pending`, `chapter6Pending`, and `evidencePending` to `RELEVANCE`, each with the meaning given in the Glossary, and `validateQuestDefinition` SHALL accept the three names.
6. THE Quest_Catalog SHALL keep the existing Relevance_Conditions `chapter1Incomplete`, `chapter1Complete`, `chapter2Pending`, and `chapter3Pending` with their current names and meanings.
7. IF a Relevance_Condition receives a non-object Progress, a Progress with wrongly typed fields, or a Progress with throwing getters, THEN THE Quest_Catalog SHALL count a chapter as complete only when its flag and every earlier flag read as exactly `true`, SHALL treat an unreadable `endingChosen` as not `"A"`, and SHALL return a boolean without throwing.
8. WHEN the Countdown reports `countdownEnded`, THE Quest_Engine SHALL treat the event as matching only the `countdownEnded` triggers.
9. WHEN `onFileOpenedAfterSolve` reports `Private/`, `door_log.csv`, or `trace.exe`, THE Quest_Engine SHALL treat the event as matching only the `fileOpenedAfterSolve` triggers with the same `fileId`.
10. THE Quest_Engine SHALL apply the existing rules to the new Quest_Definitions without change: show once per save, first-in first-out order, `afterNotification` followers queued directly after their leader, drop on failed relevance, Hold_Conditions, and the `desktopShown` catch-up for `afterNotification` entries.
11. WHEN the Desktop_Shown_Event occurs, THE Quest_Engine SHALL queue at most the one `afterNotification` chapter quest whose Relevance_Condition holds and whose id is not in the Shown_Ids: `door-log` at Chapter_Level 4, `trace-exe` at Chapter_Level 5, and `send-evidence` at Chapter_Level 6 while `endingChosen` is not `"A"`.
12. THE new Quest_Definitions SHALL have no Idle_Reminder.
13. THE Quest_Catalog SHALL stay deep-frozen, with unique ids, and every entry SHALL pass `validateQuestDefinition`.
14. THE titles and texts of every new or changed Quest_Definition SHALL be plain text with no HTML, links, Microsoft product names, violence, gore, or threats, and SHALL contain none of the brand, gore, and threat words listed in `tests/quests.test.js` and `tests/quests.chapters.test.js`.
15. THE `normalizeShownIds` function SHALL keep the new Quest_Definition ids, because it reads the ids from the Quest_Catalog.

### Requirement 16: Saved progress version 5

**User Story:** As a player, I want my Chapter 4 to 6 progress and my ending saved, without losing an earlier save.

#### Acceptance Criteria

1. THE Progress_Store SHALL increase `PROGRESS_VERSION` from 4 to 5 and SHALL add the fields `chapter4Complete` (default `false`), `chapter4HintLevel` (default `0`), `chapter5Complete` (default `false`), `chapter5HintLevel` (default `0`), `chapter6Complete` (default `false`), `chapter6HintLevel` (default `0`), and `endingChosen` (default `null`).
2. THE serialized Progress SHALL contain only known fields in this fixed key order: `version`, `bootSeen`, `stickyDismissed`, `hintLevel`, `tutorialComplete`, `chapter1Complete`, `chapter1HintLevel`, `chapter2Complete`, `chapter2HintLevel`, `chapter3Complete`, `chapter3HintLevel`, `chapter4Complete`, `chapter4HintLevel`, `chapter5Complete`, `chapter5HintLevel`, `chapter6Complete`, `chapter6HintLevel`, `endingChosen`, `shownQuestIds`, `calmMode`.
3. WHEN a saved version 4 object is valid, THE Progress_Store SHALL migrate the object to version 5, keep every existing field value (with `shownQuestIds` cleaned as in Phase 3), and set the seven new fields to their defaults.
4. WHEN a saved version 1, 2, or 3 object is valid, THE Progress_Store SHALL migrate the object to version 5 with the existing migration rules for that version and set the seven new fields to their defaults.
5. WHEN a saved version 5 object has valid version 4 fields, boolean `chapter4Complete`, `chapter5Complete`, and `chapter6Complete`, integer `chapter4HintLevel`, `chapter5HintLevel`, and `chapter6HintLevel` from 0 to 3, and an `endingChosen` of `"A"`, `"B"`, or `null`, THE Progress_Store SHALL load the object with `shownQuestIds` cleaned as in Phase 3.
6. IF the saved data is not a valid version 1, 2, 3, 4, or 5 save, including invalid JSON, `null`, wrong types, missing fields, an `endingChosen` outside `"A"`, `"B"`, and `null`, unknown versions, and versions newer than 5, THEN THE Progress_Store SHALL return default Progress, and `loadProgress` SHALL apply the Phase 1 reduced-motion Calm_Mode default.
7. THE migration function SHALL be pure and SHALL return valid version 5 Progress for any input without throwing.
8. FOR ALL valid version 5 Progress, deserialize then serialize SHALL produce the same string as serialize alone (round trip).
9. THE `mergeProgress` function SHALL merge `chapter4Complete`, `chapter5Complete`, and `chapter6Complete` with logical OR, `chapter4HintLevel`, `chapter5HintLevel`, and `chapter6HintLevel` with the maximum, and `endingChosen` with the higher Ending_Rank, and SHALL ignore wrongly typed values, hint levels outside the integers 0 to 3, and `endingChosen` values outside `"A"`, `"B"`, and `null`.
10. THE `mergeProgress` function SHALL keep its existing rules for every version 4 field: OR for flags, maximum for hint levels, ordered union for `shownQuestIds`, and replace for `calmMode`.
11. WHEN any module saves Progress, THE saved object SHALL keep every chapter flag, hint level, Ending_Choice, and Shown_Ids entry already stored, so that a save from one module does not revert another module's newer values.
12. WHEN the player confirms "Reset game", THE Progress_Store SHALL reset every field to its default, including the seven new fields and `shownQuestIds`, and SHALL keep only `calmMode`.
13. THE Progress_Store SHALL save no Countdown remaining time, no typing state, and no open ending screen.

### Requirement 17: Team page restore after Ending A

**User Story:** As a player who sent the evidence, I want the Vellum Labs team page to give Mira her name back, so that the ARG ends with the truth.

#### Acceptance Criteria

1. THE Restore_Decision SHALL return `true` exactly when the raw save is a string whose deserialized Progress has `endingChosen === "A"`, and SHALL return `false` for every other input without throwing.
2. THE Restore_Decision SHALL return `false` for every valid version 1, 2, 3, or 4 save, because those saves have no Ending_Choice.
3. THE Restore_Decision SHALL return `false` for a valid version 5 save with `endingChosen` `"B"` or `null`, whatever the chapter flags say.
4. WHEN the Restore_Decision returns `true`, THE Restore_Effect SHALL fill the blank "Developer" card with `MIRA_CARD` exactly as today: the avatar `../assets/images/mira-avatar.svg`, the alt text "Mira Hale", the visible name "Mira Hale", the role "Lead Developer, creator of HalloWin", and the class `team-card--restored`.
5. WHEN the Restore_Decision returns `true`, THE Restore_Effect SHALL change the role text of the card `[data-card="daniel"]` from "Senior Developer, creator of HalloWin" to "Senior Developer".
6. IF the Daniel card or its role element is missing, THEN THE Restore_Effect SHALL still restore Mira's card and return `true`.
7. WHEN the Restore_Decision returns `false`, THE Restore_Effect SHALL leave the blank card and Daniel's role text unchanged.
8. THE Restore_Effect SHALL keep reading the save only through `src/game/teamRestore.js`, SHALL never write to storage, and SHALL never throw.
9. THE team page HTML (`vellum-labs/team.html`) SHALL stay unchanged, including Daniel's static role text and the two removal comments.

### Requirement 18: Readability, accessibility, and content

**User Story:** As a player using a keyboard, a screen reader, Calm_Mode, or Reduced_Motion, I want the new windows, dialogs, and screens to work the same way as the existing ones.

#### Acceptance Criteria

1. THE Design_File_Window, the Door_Log_Window, the Trace_Window, the Mira_Message_Window, the Credits_Window, the Ending_Choice_Dialog, the Ending_B_Screen, the Countdown_Display, the Corvin_Second_Toast, and the Sign_In_Toast SHALL show text at 16px or larger, with a contrast ratio of at least 4.5:1 against their backgrounds.
2. THE Design_File_Window, the Door_Log_Window, the Trace_Window, the Mira_Message_Window, and the Credits_Window SHALL open, focus, move, resize, minimize, and close through the existing Window_Manager, with the same keyboard support as the existing `messages.db` Notes window of Chapter 2.
3. WHEN the content of a new window is longer than the window, THE window SHALL scroll with the mouse and with the keyboard.
4. THE new windows SHALL fit inside the screen area above the Taskbar at viewport sizes from 1280x720 to 1920x1080.
5. THE new user-facing text SHALL contain no Microsoft product names, logos, or branding, including the words in the brand word list of `tests/quests.test.js` and the word "Notepad".
6. THE new user-facing text SHALL imply what happened to Mira only through files and messages, with no violence, gore, or explicit threats.
7. THE feature SHALL add no new sound, image, or font files, and SHALL add no new app to the Desktop icons, the Taskbar pinned apps, or the Start_Menu.
8. THE new chapter data SHALL live in `src/chapters/chapter4.js`, `src/chapters/chapter5.js`, and `src/chapters/chapter6.js`, and these three files SHALL import nothing.

### Requirement 19: Existing tests stay green

**User Story:** As a maintainer, I want every earlier test to keep passing, with only the edits that the requested changes make necessary.

#### Acceptance Criteria

1. THE Test_Suite SHALL pass every existing test after this feature is added.
2. THE Test_Suite SHALL limit edits to existing test files to the files listed in Requirement 19.3, and to these kinds of edit:
   a. the current version 4 becomes 5 in expected values, version checks, and valid current-version fixtures and generators;
   b. the seven new fields are added: with default values in expected migrated, reset, and default objects and in current-version fixtures; as `fc.boolean()`, `fc.integer({ min: 0, max: 3 })`, and `fc.constantFrom("A", "B", null)` arbitraries in valid current-version generators; and in their positions in expected key-order lists;
   c. the "unknown or newer version" example 5 becomes 6, and generated invalid version ranges that start at 5 start at 6;
   d. the merge reference tables (writer ownership, flag keys, level keys) list the new fields under the Desktop writer, and the reference model merges `endingChosen` by Ending_Rank;
   e. independent per-version validity oracles gain a version 5 entry with the seven new fields;
   f. test names and comments that say "v4" or "version 4" for the current version may say "v5" or "version 5";
   g. in `tests/quests.test.js` and `tests/quests.chapters.test.js`, the expected `private-folder` text becomes the new hint, and the expected catalog lists and catalog order get the seven new Quest_Definitions appended;
   h. in `tests/quests.relevanceChain.property.test.js`, the `RELEVANCE_KEYS` list gains `chapter5Pending`, `chapter6Pending`, and `evidencePending`, and the test name may state the new count; assertions, generators, `numRuns`, and coverage checks stay unchanged;
   i. in the team page and Restore_Decision tests, and in the single `tests/progress.v4.test.js` test named in Requirement 19.3, fixtures and expectations that tie the restore to `chapter1Complete` tie it to `endingChosen === "A"` in a valid version 5 save; valid version 1 to 4 saves expect no restore; valid-save generators become valid version 5 saves with `endingChosen` from `fc.constantFrom("A", "B", null)`; restored-page expectations may also check Daniel's role text when the fake page has a Daniel card; and test names and comments may name Ending_A in place of Chapter 1;
   j. in `tests/desktop.chapters.test.js`, the assertion `assert.equal(puzzleFor("chapter4"), null)` becomes `assert.equal(puzzleFor("chapter7"), null)`, and nothing else in that file changes.
3. THE edits of Requirement 19.2 SHALL apply only to these files:
   - version bump (edit kinds a to f): `tests/progress.migrate.test.js`, `tests/progress.v1.property.test.js`, `tests/progress.migrate.property.test.js`, `tests/progress.v2tov3.property.test.js`, `tests/progress.v3.test.js`, `tests/progress.roundtrip.property.test.js`, `tests/progress.merge.property.test.js`, `tests/progress.reset.property.test.js`, `tests/progress.shownIds.property.test.js`, `tests/progress.v4.legacy.property.test.js`, `tests/progress.v4.migrate.property.test.js`, `tests/progress.v4.merge.property.test.js`, `tests/progress.v4.reset.property.test.js`, and `tests/progress.v4.roundtrip.property.test.js`;
   - quest text change and new quests (edit kinds g and h): `tests/quests.test.js`, `tests/quests.chapters.test.js`, and `tests/quests.relevanceChain.property.test.js`;
   - team page rule (edit kind i): `tests/teamRestore.test.js`, `tests/teamRestore.match.property.test.js`, `tests/teamRestore.legacy.property.test.js`, `tests/teamRestore.broken.property.test.js`, `tests/teamPage.test.js`, and `tests/teamPage.restore.property.test.js`;
   - version bump and one team page rule test (edit kinds a to f for the whole file, and edit kind i only in the test "shouldRestoreMira follows chapter1Complete for serialized v4 saves"): `tests/progress.v4.test.js`. In that one test, `shouldRestoreMira` SHALL be expected to return `true` exactly for a valid version 5 save with `endingChosen` `"A"`, and `false` for valid version 5 saves with `endingChosen` `"B"` and `null`; the test name may change under edit kinds f and i;
   - `puzzleFor` scope (edit kind j only): `tests/desktop.chapters.test.js`.
4. WHEN an existing test is edited under Requirement 19.2, THE edited test SHALL still check the same kinds of behavior as before: the team page tests SHALL still check the exact restore match, legacy saves, broken fields, the restored and blank DOM, no storage writes, and no throws, and the edited `tests/progress.v4.test.js` restore test SHALL still check both a restoring and a non-restoring serialized save.
5. THE Test_Suite SHALL keep every other existing test file unchanged, including `tests/files.test.js`, `tests/files.chapters.test.js`, `tests/files.chapterOrder.property.test.js`, `tests/files.route.property.test.js`, `tests/files.routeStatus.property.test.js`, `tests/explorer.test.js`, `tests/startMenu.test.js`, `tests/taskbar.test.js`, `tests/taskbar.fullscreen.test.js`, every `tests/desktop*` file except `tests/desktop.chapters.test.js`, `tests/chapter1.flow.test.js`, `tests/chapter2.test.js`, `tests/chapter3.test.js`, `tests/chapters.quests.property.test.js`, `tests/chapters.static.test.js`, every `tests/corvin*`, `tests/atmosphere*`, and `tests/scares*` file, every `tests/questEngine.*` file, `tests/questNotifier.test.js`, `tests/quests.validate.property.test.js`, `tests/progress.corrupt.property.test.js`, `tests/progress.reset.v2.property.test.js`, `tests/progress.calmDefault.property.test.js`, `tests/teamRestore.total.property.test.js`, `tests/teamRestore.read.property.test.js`, `tests/teamPage.static.test.js`, `tests/questSim.js`, and `tests/fakeDom.js` (which may only gain new helpers).

### Requirement 20: New automated tests

**User Story:** As a developer, I want the new chapters and endings tested without a browser, so that regressions are caught fast.

#### Acceptance Criteria

1. THE Chapter_4_Puzzle, the Chapter_5_Puzzle, the Chapter_6_Puzzle, the Reward_Lines data, the File_Catalog, the Countdown_Model, the Quest_Catalog, the Quest_Engine, the Restore_Decision, and the Progress_Store migration and merge SHALL be pure modules with no DOM, Pyodide, storage, or real timer access, importable by `node --test`.
2. THE Test_Suite SHALL include example-based unit tests for:
   a. each new Puzzle_Definition: valid under `validatePuzzleDefinition`, exact lesson lines, exact starter code, exact hints in order, prompt, success text, wrong text, `id`, `fileId`, and `hintKey`;
   b. each new Puzzle_Definition's expected output: equal to the known stdout of the correct program computed in JavaScript from the starter data (the joined fragments, the `"ALERT"` branch for `"unknown"`, and `"login from "` plus the argument), and accepted by the Output_Checker with and without one trailing newline;
   c. the reward data: the Design_File_Window lines, the Door_Log_Window lines (exact required lines, order, two-space format, no gore or threat words), and the Trace_Window lines for fixed injected clocks: the Today line dated October 31 of the clock's year with the clock's local 24-hour time, for clock dates both before and after October 31; a clock year in which every fixed login line is kept; and a clock year in which fixed login lines dated on or after Today are left out, with the Today line last;
   d. the unlock order: the File_Status table of Requirement 1.5 for every Chapter_Level and every Story_File, the Route of every Late_File at every level, `send_evidence.exe` never `locked`, and `prerequisiteLine` for every Late_File and the existing values;
   e. the Not_Available_Dialog with each Late_File Prerequisite_Line, on a fake DOM;
   f. the Chapter 4, 5, and 6 Success_Flows on a fake DOM: one save, the reward window, `onFileOpenedAfterSolve` once, the Corvin_Second_Toast request and Countdown start after Chapter 5 only, the Countdown stop after Chapter 6, and the file state refresh;
   g. the Corvin_Second_Toast: exact texts, one announcement, close button, 8 second close, no wallpaper dimming, Calm_Mode block, typing block with one retry, removal when Calm_Mode turns on, and no overlap with the other Atmosphere Toasts;
   h. the Countdown pause rules: the start at 10:00, the `MM:SS` format, counting while running, no change while a Desktop_Dialog is open, while Page_Hidden is true, and while Calm_Mode is on, counting down at the normal rate with no transition or animation while Reduced_Motion is active, the stop at "00:00" with one `countdownEnded` report, the removal after Chapter 6, and the System_Tray order with and without the Countdown_Display;
   i. the ending flows on a fake DOM: the Ending_Choice_Dialog buttons, focus, and Escape; Ending_A with one save of `"A"`, the typed message with mocked timers, the instant message under Calm_Mode and Reduced_Motion, one announcement, and the Credits_Window; Ending_B with one save of `"B"`, the Sign_In_Toast, the Ending_B_Screen clock and "Try again" button, the static screen under Calm_Mode and Reduced_Motion, and the return to the Desktop with `send_evidence.exe` openable again;
   j. each new and changed Quest_Definition (exact kind, title, text, trigger, action, and Relevance_Condition), the full catalog order, the Relevance_Conditions at every Chapter_Level with each `endingChosen` value, the `fileOpenedAfterSolve` and `countdownEnded` matching, and the `desktopShown` catch-up of Requirement 15.11;
   k. version 5 Progress: `PROGRESS_VERSION`, defaults, key order, migration of one valid version 1, 2, 3, and 4 example, a newer version 6, an invalid `endingChosen`, and Reset;
   l. the team page rule: the Restore_Decision for `endingChosen` `"A"`, `"B"`, and `null`, for legacy saves, and the Restore_Effect changing Mira's card and Daniel's role text, including a page without a Daniel card.
3. THE Test_Suite SHALL include fast-check property tests for:
   a. chapter order is never skipped: for any Progress value (including `fc.anything()`, records of arbitrary values for the six chapter flags, objects with throwing getters, and a throw-all Proxy), every Story_File status equals the Requirement 1.5 table at the model Chapter_Level, a Late_File is never `locked` or `unlocked` before the earlier chapter is complete, and nothing throws;
   b. migration never throws: for any input, the migration and deserialization return valid version 5 Progress with keys exactly in the Requirement 16.2 order, and inputs that are not valid version 1 to 5 saves give default Progress;
   c. `endingChosen` never downgrades: for any interleaving of module saves through `updateProgress`, including stale snapshots, invalid values, failed saves, and Resets, the stored `endingChosen` never moves to a lower Ending_Rank except through Reset, and the new chapter flags and hint levels never revert except through Reset;
   d. the Countdown never runs while paused: for any timeline of elapsed time, Desktop_Dialog opens and closes, Page_Hidden changes, Calm_Mode changes, and Reduced_Motion changes, the remaining time never decreases while a Desktop_Dialog is open, Page_Hidden is true, or Calm_Mode is on; decreases during Countdown_Running by exactly the running time, whatever the Reduced_Motion state; never goes below zero; and reports `countdownEnded` at most once;
   e. the Corvin_Second_Toast obeys the Scare_Gate: for any timeline of keystrokes, Calm_Mode changes, Corvin_Second_Toast requests, other Atmosphere requests, close clicks, and time advances, the Corvin_Second_Toast never appears while Calm_Mode is on or within the Typing_Window, each appearance time equals a request time or that time plus the retry delay, and the toast host never holds more than one Atmosphere Toast;
   f. the new puzzles accept the right output from any program and reject every single-character change of the printed text, with and without one trailing newline;
   g. valid version 1 to 4 saves migrate to version 5 keeping every field, with the seven new fields at their defaults;
   h. deserialize then serialize is stable for any valid version 5 Progress;
   i. `resetProgressObject` keeps only `calmMode` for any valid version 5 Progress;
   j. for any timeline of quest events, Progress changes through the six chapters and the ending, and toast closes, no Notification_Id is shown twice, and `door-log`, `trace-exe`, `countdown-ended`, and `send-evidence` show only while their Relevance_Condition holds;
   k. for any raw save, the Restore_Decision returns `true` exactly when the deserialized `endingChosen` is `"A"`, and never throws.
4. THE Test_Suite SHALL put each property test in its own file under `tests/`, with `numRuns` of at least 100, tagged with the feature name `hallowin-chapters-4-6-ending`, the property number, and the requirements it validates.
5. THE Test_Suite SHALL treat every test in this Requirement as required; none SHALL be marked optional.
6. THE Test_Suite SHALL run with `npm test` (`node --test`) as a single run, with no watch mode.

### Requirement 21: Documentation

**User Story:** As a maintainer or judge, I want the docs to match the game.

#### Acceptance Criteria

1. THE README SHALL describe Chapters 4 to 6 (concepts, unlock order, and rewards), the Corvin_Second_Toast with its Calm_Mode and typing rules, the Countdown with its pause rules and its cosmetic nature, and both endings.
2. THE README SHALL state that the team page restores Mira's card only after Ending_A and that Daniel's role then reads "Senior Developer", replacing the statement that the card is restored after Chapter 1.
3. THE README SHALL list the new files in the file map and the new tests in the test list, and SHALL note that progress moved to version 5 with automatic migration of version 1 to 4 saves.
4. THE README credits section SHALL stay accurate and SHALL state that Chapters 4 to 6 and the endings add no sound, image, or font files.
5. THE `docs/manual-qa.md` file SHALL add manual checks for: the Prerequisite_Line for each Late_File; the lesson, hints, wrong answer, and solve of each new chapter; each reward window; the Corvin_Second_Toast in normal mode, in Calm_Mode (it never shows), and while typing (it waits, then shows once or is dropped); the Countdown start, pause while a dialog is open, pause while the tab is hidden, static display in Calm_Mode, counting down with no animation under Reduced_Motion, stop at "00:00" with the `countdown-ended` quest, and removal after Chapter 6; both endings in normal mode, in Calm_Mode, and with Reduced_Motion; "Try again"; the team page after Ending_A, after Ending_B, and after Reset; each new Quest_Toast and its action; the catch-up after reload with paste-in version 5 saves; migration of a version 4 save; Reset clearing the new fields; keyboard-only and screen reader use; and viewport sizes 1280x720 and 1920x1080.
6. THE `docs/manual-qa.md` file SHALL update the existing checks that state `"version":4` to state `"version":5` with the new key order, change the newer-version example `{"version":5}` to `{"version":6}`, update the `private-folder` check that expects "Coming soon..." to expect the new hint, and update the team page checks that expect a restore after Chapter 1 to expect a restore after Ending_A only.
7. THE README SHALL state that, after Ending_A, choosing "Close the laptop" plays Ending_B while the evidence stays sent: the saved Ending_Choice stays `"A"` under the Ending_Rank merge, so the team page stays restored.

## Out of Scope

The Python Notes folder, fourth-wall scares (fake cursor, glitch), new apps, new sound, image, or font files, changes to the Start_Menu Recommended list, saving the Countdown's remaining time or open windows, Idle_Reminders for Chapters 4 to 6, changes to the Wallpaper_Scare, the Corvin_Message_Toast, or the Scare_Gate rules, and changes to `vellum-labs/team.html`.
