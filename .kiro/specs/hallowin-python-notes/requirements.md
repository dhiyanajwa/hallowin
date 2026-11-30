# Requirements Document

## Introduction

This feature adds a "Python Notes" app to "Searching for the Developer That Doesn't Exist" (HalloWin). Python Notes is a folder of seven study notes written by Mira, one per Python concept the puzzles teach, plus a practice Scratchpad.

- A note unlocks when the player solves the puzzle that teaches its concept. The unlock state is computed from existing progress (`tutorialComplete` and the Chapter_Level chain rule), so no new saved field is needed for unlocking.
- The Notes_Folder_Window lists all seven notes in order. Locked notes show a padlock and "Solve a puzzle to unlock." and never show their content. Unlocked notes open in a Note_Window.
- Each Note_Window has a "Try it" button that opens the Scratchpad with the note's example code filled in.
- The Scratchpad runs real Python through the existing Python_Runner, with its 5 second execution limit and its 10,000 character output cap. It checks no answers, saves no code, shows no hints, and triggers no scares.
- When a note unlocks, a Quest_Toast "New note: <concept>" appears once per save. Its action opens that note.
- Saved progress moves to version 7. Older saves get the Note_Quest ids of notes they already unlocked recorded as shown, so no toast flood appears after an update.

Phases 1 to 3, the ARG layer, the full screen toggle, Chapters 2 to 6 with the endings, and the inner thoughts are done. This feature reuses their patterns and changes existing modules only by adding to them:

- a frozen, data-driven catalog in a pure leaf module with no imports, like the Quest_Catalog in `src/game/quests.js` and the Thought_Catalog in `src/game/thoughts.js`;
- the Chapter_Level chain rule of `chapterLevel` in `src/game/files.js`;
- the Window_Manager (`src/os/windowManager.js`, `src/os/windowModel.js`), the Desktop icon grid (`src/os/desktop.js`, `src/os/iconGrid.js`), the Taskbar pinned app buttons (`src/os/taskbar.js`), and the Start_Menu Pinned_Apps (`PINNED_APPS` in `src/os/startMenu.js`);
- the Notes_Renderer `renderNotes` in `src/apps/notes.js` and the keyboard model of the File_Explorer in `src/apps/explorer.js`;
- the shared Python_Runner (`PythonRunner` in `src/game/pythonRunner.js`), the Code_Box key handler `handleCodeBoxKeydown`, the status texts `STATUS_TEXT`, the run label `RUN_BUTTON_LABEL`, the retry label `RETRY_BUTTON_LABEL`, and the Friendly_Messages `FEEDBACK` and `buildFeedback` in `src/chapters/tutorial.js`;
- the Quest_Catalog, the Quest_Engine (`src/game/questEngine.js`), and the Quest_Notifier (`src/os/questNotifier.js`), with no change to the engine or the notifier;
- the shared Not_Available_Dialog of the Desktop, built on the shared Unlock_Dialog (`openUnlockDialog` in `src/game/unlockDialog.js`);
- the Progress_Store (`src/game/progress.js`): `PROGRESS_VERSION`, migration, `mergeProgress`, `updateProgress`, and `resetProgressObject`.

These existing behaviors change on purpose. They are the only non-additive changes:

- `PINNED_APPS` gains a fourth entry, Python Notes, after Recycle Bin. The Desktop icons and the Taskbar pinned app buttons follow `PINNED_APPS`, so each gains the same fourth entry. The Start_Menu Recommended list stays at its four files.
- The Quest_Catalog gains seven Note_Quests at its end, and the Relevance_Conditions gain seven Note_Relevance names.
- `PROGRESS_VERSION` goes from 6 to 7. `PROGRESS_KEYS` and every default value stay the same. Version 6 saves become older saves that migrate.
- The Desktop's `openFile` opens the seven Note file names itself, before it calls `routeOpen`, as it already does for `thoughts.txt`.
- `runSuccessTransition` in `src/os/successTransition.js` gains one step: right after it saves `tutorialComplete: true`, it tells the mounted Desktop to set `tutorialComplete: true` in its Session_Progress through a new Desktop method (Requirement 11.11 to Requirement 11.18). Its saved object, its save order, the fade, and its return value stay the same.

Requirement 13 lists every existing test file that must change and the only kinds of edit allowed. Every other spec stays unchanged.

The project rules in `.kiro/steering/project-rules.md` apply:

- No Microsoft logos, names, or branding. Original assets only. The Python_Notes_Icon is drawn in code and is not the logo of the Python language either.
- Puzzles are still checked by program OUTPUT. The Scratchpad checks nothing.
- No scares while the player is typing. Calm_Mode disables every scare. Python Notes triggers no scare. Keystrokes in the Scratchpad Code_Box count as typing for the Scare_Gate.
- Every locked item opens through the one shared "Access Denied" dialog component. A locked Note therefore opens the shared Not_Available_Dialog, which never shows the Note content (Requirement 3.8 and Requirement 3.10).
- Progress is saved in localStorage, with "Reset game".
- Murder is only implied through files and messages. Nothing is graphic.
- No new sound, image, or font files. Credits stay in the README.
- File layout: `src/apps/` holds one file per app, `src/game/` holds pure game logic, `styles/` holds the CSS partials, and `tests/` holds the tests.

Strings shown in double quotes in this document are exact, user-facing text, unless an acceptance criterion marks them as proposed wording. Proposed wording may change during review without changing the rest of the criterion. Python code and output in this document are exact.

### Findings from the codebase that shape these requirements

- **The PROGRESS_VERSION bump is needed.** On every Desktop_Shown_Event the Quest_Engine offers every `afterNotification` Quest_Definition that is relevant, not shown, not queued, and not visible, whether or not its Leader was ever shown (`onDesktopShown` in `src/game/questEngine.js`, checked by "desktopShown at level 2 queues only contacts-zip" in `tests/quests.chapters.test.js`). A version 6 save at Chapter_Level 5 has six unlocked notes and none of the new quest ids, so the catch-up would queue six "New note" toasts at once. A version 7 save that was reloaded while a "New note" toast waited in the queue looks the same to the engine, and in that case the catch-up toast is wanted. Only the migration sees the stored version, so the Progress_Store must record the Note_Quest ids of already unlocked notes when it migrates a version 1 to 6 save (Requirement 10). That is a new catch-up rule, so `PROGRESS_VERSION` goes to 7. No new field is added.
- **The Quest_Engine and Quest_Notifier need no change.** Each Note_Quest uses the existing `afterNotification` trigger, with the Quest_Definition whose success flow unlocks the note as its Leader (Requirement 9.1). The engine offers a Follower right after its Leader is offered, so the toast follows the existing chapter toasts in the same queue. The existing Desktop_Shown_Event catch-up covers reloads. The existing `openFile` action opens the note through the Desktop's `openFile`.
- **Note_Quests use the kind `learn`.** `activeQuestId` in the Quest_Engine considers only the kind `quest`, so a `learn` toast never becomes the Active_Quest and never changes the idle reminder for "New Quest: Find Mira's diary".
- **Every Note_Unlock_Rule requires `tutorialComplete`.** This keeps the notes in order (Requirement 2.4) for odd saves with a chapter flag but no tutorial flag. It also keeps every existing Quest_Engine and Quest_Notifier test green: their progress objects never set `tutorialComplete`, so no Note_Quest becomes relevant in them.
- **`src/game/progress.js` keeps importing only `./quests.js` and `./thoughts.js`.** `tests/imports.test.js` and `tests/thoughts.wiring.test.js` check exactly that set. The Note catch-up therefore reads the Note_Quests and their Note_Relevance from `quests.js`, and `quests.js` keeps importing nothing. The Note_Relevance in `quests.js` and the Note_Unlock_Rule in the Note_Catalog module are two copies of one rule, like the two copies of `chapterLevel` in `files.js` and `quests.js`. A property test checks that the copies agree (Requirement 12.3).
- **Words to avoid.** `tests/quests.test.js` bans the whole word "body", so the Notes say "indented block", never "loop body" or "function body". `tests/thoughts.content.test.js` bans "F12" and "console" in Player_Visible_Text. `tests/story.changes.test.js` bans "debugger", "outerWidth", and "outerHeight" in every file under `src/`, including Python example code inside JavaScript strings. These bans stay as they are.
- **The tutorial answer, not the word "open".** The tutorial Answer_Text is "open". The Notes must not give away the tutorial answer, so no Note_Text may contain a match of the Tutorial_Answer_Code_Pattern, and no example output may be accepted by the Tutorial_Answer_Checker (Requirement 4.12 and Requirement 4.13). The Tutorial_Answer_Checker is `checkAnswer` in `src/game/answerChecker.js`, which calls `checkOutput` in `src/game/puzzle.js`: it strips exactly one trailing newline, then compares with "open" for exact, case-sensitive equality, with no trimming of spaces and no case folding. The word "open" in ordinary sentences (titles, explanation lines, Try_It_Lines, and Closing_Lines) is allowed. No existing test bans the word "open" in text that includes Note_Text or Note_Quest text: `tests/quests.test.js` scans every Quest_Catalog title and text, including the Note_Quests, only for HTML, links, Brand_Words, and Dark_Words; `tests/thoughts.content.test.js` scans Player_Visible_Text, including every Quest_Catalog title and text, only for "F12" and "console", and its Answer_Code and Answer_Text checks scan only Thought texts against `CHAPTER1_PUZZLE` to `CHAPTER6_PUZZLE`, never the tutorial; `tests/story.changes.test.js` bans only "debugger", "outerWidth", and "outerHeight"; and the `newVisibleStrings` checks of `tests/chapters.static.test.js` and `tests/late.static.test.js` scan only the strings of their own features, not the Note_Catalog. No module under `tests/` reads the new Note_Catalog yet. So the narrowed rule needs no edit to an existing test, and Requirement 13 lists none for it.
- **Pinned app checks.** `tests/late.static.test.js`, `tests/thoughts.wiring.test.js`, and `tests/desktop.test.js` pin the three existing pinned apps or the icon count (Requirement 13). `tests/startMenu.test.js` reads `PINNED_APPS.length`, and the Desktop test "a Desktop at Chapter_Level 6 after Ending_A has no new icon, pinned app, or Start_Menu entry" in `tests/late.static.test.js` compares against `PINNED_APPS`, so both pass without an edit.
- **Desktop hook order.** `tests/desktop.quests.test.js`, `tests/desktop.chapters.test.js`, and `tests/lateChapters.flow.test.js` pin the exact list of Desktop hooks fired during a solve. The Success_Flows therefore keep every hook, and Python Notes adds no new Desktop hook to them (Requirement 11.2).
- **Shared runner status.** `connectRunner` in `src/chapters/tutorial.js` wraps `runner.onStatusChange` and restores the previous handler on dispose. The Scratchpad must subscribe in a way that never drops the Puzzle_Dialog's handler, whatever the open and close order (Requirement 6.12).
- **Without a fix, a fresh tutorial finish drops `note-print` for the whole session.** This was checked against the code:
  1. On a fresh save, `showLock` in `src/main.js` runs the tutorial, and its `onSuccess` calls `runSuccessTransition`. `runSuccessTransition` first calls `mountDesktop(root)` (the `src/main.js` wrapper). Only after that does it run `save({ ...load(), tutorialComplete: true })`.
  2. The wrapper calls `mountRealDesktop`, and `mountDesktop` in `src/os/desktop.js` sets its Session_Progress with `let progress = opts.progress || loadProgressFn()`. At that moment the stored `tutorialComplete` is still `false`. The wrapper then installs the Quest_Notifier with `getProgress: () => desktop.getProgress()`, which returns that same Session_Progress.
  3. Nothing in the same session puts the saved `tutorialComplete` into the Session_Progress. `persist` merges only the puzzle patch into the Session_Progress and saves only `DESKTOP_FIELDS`, which do not include `tutorialComplete`. `refreshFileStates()` without an argument keeps the Session_Progress. `setShownThoughtIds` changes only `shownThoughtIds`. No Desktop method reloads the Session_Progress from storage.
  4. After the 2000 ms fade, `done.then` in `src/main.js` calls `desktop.markShown()`. `markShown` fires `onDesktopShown` once per Desktop (`shownReported`). The Quest_Engine's `onDesktopShown` offers `find-diary` (relevance `chapter1Incomplete`, true), and `offer` then offers its `afterNotification` followers at once through `canEnqueue`, which calls `isRelevant` with the Session_Progress. The planned `note1Unlocked` needs Tutorial_Done, so `note-print` is not queued. The catch-up walk in the same handler checks it again with the same Session_Progress and also skips it.
  5. No later event in that session offers `note-print` again. Only `onDesktopShown` walks the `afterNotification` triggers, and it fires once per Desktop. A Follower is offered again only when its Leader is offered again, and `canEnqueue` refuses `find-diary` once it is in Shown_Quest_Ids. `takeNext` checks relevance again at show time, so a queued Note_Quest that is not relevant would be dropped as well. A throwaway Node script outside the repo confirmed that the real `reduce` queues only `find-diary` at that point and nothing more after later `toastClosed`, `activity`, `dialogOpened`, `dialogClosed`, `appOpened`, and `tick` events.
  6. The result is that the toast appears only after a reload, when `showDesktop` mounts a Desktop whose Session_Progress has `tutorialComplete: true`. The same stale Session_Progress would also make every Note show as locked in the Notes_Folder_Window and in `openFile`, and would drop `note-variables` to `note-functions` for the rest of that session, because every Note_Unlock_Rule and Note_Relevance needs Tutorial_Done.

  The Quest_Engine and the Quest_Notifier stay unchanged. The fix is in `runSuccessTransition` and in a new small Desktop method that sets `tutorialComplete: true` in the Session_Progress before `markShown` runs (Requirement 11.11 to Requirement 11.18). With the fix, the order cannot flip so that `note-print` shows before `find-diary`. `note-print` is offered only as a Follower directly after `find-diary` is appended, or by the catch-up walk that runs after the `desktopShown` triggers. The Quest_Notifier shows one Quest_Toast at a time, from the head of the queue. Also, `find-diary` is the first entry of the Quest_Catalog. Raising `tutorialComplete` in the Session_Progress changes no existing behavior. No existing Relevance_Condition, File_Catalog rule, or `listFiles` result reads `tutorialComplete`. The Thought_Engine offers `t-desktop` on the Desktop_Shown_Event whatever `tutorialComplete` is. The Desktop never saves `tutorialComplete`. The paragraph "The Desktop mounts before `tutorialComplete` is saved" in this spec's `design.md` says the Follower does not depend on the Session_Progress. That is not correct: the Follower is offered during the Desktop_Shown_Event against the Session_Progress, so the design must follow Requirement 11.11 to Requirement 11.18.
- **Locked notes and the steering rule.** The request says locked notes "cannot be opened". The steering rule says every locked item opens through the shared "Access Denied" dialog component. Activating a locked Note therefore opens the shared Not_Available_Dialog with "Solve a puzzle to unlock.", and the Note content never shows.

## Glossary

- **Game**: The whole HalloWin browser application.
- **Desktop**: The desktop screen created by `mountDesktop` in `src/os/desktop.js`.
- **Session_Progress**: The Desktop's in-memory progress copy, the `progress` variable of `mountDesktop` in `src/os/desktop.js`. `desktop.getProgress()` returns it. The Quest_Notifier and the Thought_Bubble read it through the `getProgress` that `src/main.js` passes in.
- **Success_Transition**: The existing Phase 1 unlock success sequence `runSuccessTransition` in `src/os/successTransition.js`. `src/main.js` calls it from the tutorial's `onSuccess`. It mounts the Desktop first, then saves `{ ...load(), tutorialComplete: true }`, then fades the lock screen out over `FADE_MS` (2000 ms). After the fade, `src/main.js` calls `desktop.markShown()`.
- **Tutorial_Session_Update**: The new Desktop method (proposed name `markTutorialComplete`) that sets `tutorialComplete: true` in the Session_Progress, as specified in Requirement 11.11.
- **Desktop_Shown_Event**: The existing moment the Desktop becomes visible, reported once per Desktop through `markShown()` and the `onDesktopShown` callback.
- **Success_Flow**: The existing Desktop steps after a correct puzzle run: save, Lock_Break_Animation, Success_Chime, dialog close, reward window, quest callback, and the optional scare or Countdown request.
- **Desktop_Dialog**: Any dialog the Desktop reports through `onDialogOpen` and `onDialogClose`: the Puzzle_Dialog, the Not_Available_Dialog, the Ending_Choice_Dialog, and the Ending_B_Screen. While a Desktop_Dialog is open, the Desktop subtree behind it is inert.
- **Puzzle_Dialog**: The existing shared puzzle dialog (`openPuzzleDialog` in `src/game/puzzleDialog.js`), built on the Unlock_Dialog.
- **Ending_Choice_Dialog**: The existing dialog of `send_evidence.exe` with "Send the evidence" and "Close the laptop".
- **Ending_B_Screen**: The existing full screen clock shown by Ending B.
- **Not_Available_Dialog**: The existing Desktop dialog with the title "Not available yet", built on the shared Unlock_Dialog.
- **Unlock_Dialog**: The existing shared "Access Denied" dialog component, `openUnlockDialog` in `src/game/unlockDialog.js`.
- **Window_Manager**: The existing modules `src/os/windowManager.js` and `src/os/windowModel.js`.
- **Work_Area**: The viewport minus the Taskbar: the full viewport width and the viewport height minus `TASKBAR_HEIGHT` (48) pixels.
- **Taskbar**: The existing bar along the bottom of the Desktop (`src/os/taskbar.js`).
- **Pinned_Apps**: The existing frozen list `PINNED_APPS` in `src/os/startMenu.js`. The Desktop icons (`DESKTOP_ICONS`), the Taskbar pinned app buttons, and the Start_Menu pinned buttons are built from it.
- **Start_Menu**: The existing Start menu (`src/os/startMenu.js`). Its Recommended section lists exactly `note.txt`, `mira_diary.txt`, `messages.db`, and `contacts.zip`.
- **File_Explorer**: The existing app in `src/apps/explorer.js`.
- **Notes_Renderer**: The existing function `renderNotes` in `src/apps/notes.js`.
- **Python_Notes_App**: The new app with the app id `pythonNotes` and the label "Python Notes".
- **Python_Notes_Icon**: The new icon of the Python_Notes_App, an original inline SVG built in code.
- **Notes_Folder_Window**: The window of the Python_Notes_App, with the title "Python Notes" and the window id `app:pythonNotes`, which lists the seven Notes.
- **Note**: One entry of the Note_Catalog.
- **Note_Catalog**: The new frozen list of the seven Notes, in a new pure module with no imports (proposed path `src/game/pythonNotesCatalog.js`).
- **Note_File_Name**: The file name of a Note, for example `01_print.txt`.
- **Note_Window**: The window that shows one unlocked Note, with the Note_File_Name as its title (proposed window id `note:<Note_File_Name>`).
- **Note_Text**: Every string of a Note: title, explanation lines, example code, example output, Try_It_Line, and Closing_Line.
- **Try_It_Line**: The "Try it" suggestion of a Note, one line.
- **Closing_Line**: The last line of a Note, in Mira's voice.
- **Try_It_Button**: The button labeled "Try it" in a Note_Window.
- **Scratchpad**: The new practice window with the title "Scratchpad" (proposed window id `app:scratchpad`), with a Code_Box, a Run_Button, a status line, and an Output_Area (proposed module path `src/apps/pythonEditor.js`, as named in the project rules).
- **Code_Box**: The labeled multi-line text box where the player types Python code.
- **Run_Button**: The button labeled with the existing `RUN_BUTTON_LABEL`, "Run Code".
- **Output_Area**: The Scratchpad region that shows the result of the last run.
- **Run_Result**: One outcome of a Scratchpad run: `stdout` text, or a rejection of type `error`, `timeout`, `output-overflow`, `load-error`, `not-ready`, or `superseded`.
- **Python_Runner**: The existing shared `PythonRunner` in `src/game/pythonRunner.js`: a Web Worker running Pyodide, with the execution limit `EXECUTION_LIMIT_MS` (5000 milliseconds, counted from `execution-start`) and the output cap `OUTPUT_CAP` (10,000 characters). The Desktop gets it from `opts.runner` or creates one.
- **Friendly_Messages**: The existing texts of `FEEDBACK` and the function `buildFeedback` in `src/chapters/tutorial.js` for the outcomes `error`, `timeout`, `output-overflow`, and `load-error`.
- **Code_Box_Keys**: The existing key handler `handleCodeBoxKeydown` in `src/chapters/tutorial.js`: every key calls `noteKeystroke`, Ctrl+Enter runs, and Tab moves focus without inserting a tab.
- **Scare_Gate**: The existing gate from `createScareGate` in `src/game/scares.js`.
- **Live_Region**: The existing shared `#live-region` element wrapped by `getSharedLiveRegion` in `src/game/liveRegion.js`, reached through the Desktop's `announce`.
- **Calm_Mode**: The existing player setting that disables every scare.
- **Reduced_Motion**: The browser state where `prefers-reduced-motion: reduce` matches.
- **Chapter_Level**: The existing `chapterLevel` rule of `src/game/files.js`: the largest N from 0 to 6 such that `chapter1Complete` to `chapterNComplete` all read as exactly `true`. A throwing read stops the count at the last good chapter. A non-object gives 0.
- **Tutorial_Done**: The state in which the `tutorialComplete` field of a Progress reads as exactly `true`. A throwing read, a missing field, any other value, and a non-object Progress count as not Tutorial_Done.
- **Note_Unlock_Rule**: The condition under which a Note is unlocked for a Progress, listed in Requirement 2.1.
- **Note_Status**: `unlocked` or `locked`, the result of the Note_Unlock_Rule for a Note and a Progress.
- **Quest_Catalog**: The existing `QUEST_CATALOG` in `src/game/quests.js`.
- **Quest_Definition**: One entry of the Quest_Catalog.
- **Relevance_Condition**: One named function of `RELEVANCE` in `src/game/quests.js`. A queued Quest_Definition shows only while its Relevance_Condition holds.
- **Active_Quest**: The existing Quest_Engine rule `activeQuestId`: the last shown Quest_Definition of the kind `quest`, while its Relevance_Condition holds. The idle reminder follows the Active_Quest.
- **Wallpaper_Scare_Toast**: The existing toast of the wallpaper scare after Chapter 1.
- **Atmosphere**: The existing scare and toast module `src/os/atmosphere.js`.
- **Thought_Bubble**: The existing inner thought display `src/os/thoughtBubble.js`, with its Thought_Catalog `src/game/thoughts.js` and its Thought_Engine `src/game/thoughtEngine.js`.
- **File_Catalog**: The existing module `src/game/files.js`.
- **Story_Files**: The existing eight files returned by `listStoryFiles` in the File_Catalog.
- **Team_Page**: The existing fictional Vellum Labs page `vellum-labs/team.html`.
- **Quest_Engine**: The existing pure reducer in `src/game/questEngine.js`.
- **Quest_Notifier**: The existing DOM shell in `src/os/questNotifier.js`.
- **Quest_Toast**: One notification shown by the Quest_Notifier.
- **Leader**: The Quest_Definition named by the `afterId` of an `afterNotification` trigger.
- **Note_Quest**: One of the seven new Quest_Definitions listed in Requirement 9.1.
- **Note_Relevance**: One of the seven new Relevance_Condition names `note1Unlocked` to `note7Unlocked` (proposed names) in `RELEVANCE` of `src/game/quests.js`.
- **Shown_Quest_Ids**: The existing saved progress field `shownQuestIds`.
- **Note_Catch_Up_Ids**: For a Progress, the ids of every Note_Quest whose Note is unlocked by the Note_Unlock_Rule, in Quest_Catalog order.
- **Progress**: A progress object as loaded by the Progress_Store, or any other value passed in its place.
- **Progress_Store**: The existing module `src/game/progress.js`.
- **Puzzle_Definition**: The existing tutorial puzzle (`TUTORIAL_INITIAL_CODE`, `HINT_TEXTS`, and the expected output "open") and the existing objects `CHAPTER1_PUZZLE` to `CHAPTER6_PUZZLE`.
- **Starter_Code**: The `starterCode` of a Puzzle_Definition, and `TUTORIAL_INITIAL_CODE` for the tutorial.
- **Answer_Code**: The last hint of a Puzzle_Definition, which is the solved line of code (for example `print(message)`), and `HINT_TEXTS[3]` (`print("open")`) for the tutorial.
- **Answer_Text**: The `expectedOutput` of a Puzzle_Definition, and "open" for the tutorial.
- **Chapter_Puzzles**: The existing objects `CHAPTER1_PUZZLE` to `CHAPTER6_PUZZLE`, without the tutorial.
- **Tutorial_Answer_Checker**: The existing function `checkAnswer` in `src/game/answerChecker.js`. It passes the `stdout` to `checkOutput` in `src/game/puzzle.js`, which strips exactly one trailing newline (`\n`) and then compares the result with "open" for exact, case-sensitive equality, with no trimming of spaces and no case folding.
- **Tutorial_Answer_Code_Pattern**: The case-sensitive pattern `print\s*\(\s*(?:"open"|'open')\s*\)`. It matches `print("open")`, `print('open')`, and the same calls with whitespace (spaces, tabs, or line breaks) before the opening bracket or inside the brackets, for example `print( "open" )`. It does not match the word "open" on its own, `print("OPEN")`, or `print("opened")`.
- **Example_Stdout**: The `stdout` the Python_Runner returns for the example code of a Note: the example output lines, each followed by one newline.
- **Player_Visible_Text**: Every string the Game shows or announces to the player, the console message, and the visible text of the Team_Page. Code comments, identifiers, `README.md`, and `docs/manual-qa.md` are not Player_Visible_Text.
- **Brand_Words**: The Microsoft product name list of `tests/quests.test.js` plus "notepad".
- **Dark_Words**: The gore word list `DARK_WORDS` of `tests/quests.test.js`.
- **Threat_Words**: The `THREAT_WORDS` list of `tests/quests.chapters.test.js`.
- **Viewport_Range**: Every viewport size from 1280x720 to 1920x1080 pixels.
- **Test_Suite**: All tests under `tests/`, run with `npm test` (`node --test`).

## Requirements

### Requirement 1: Note catalog

**User Story:** As a developer, I want the notes as frozen data, so that the texts, order, and unlock rules are easy to read, test, and change.

#### Acceptance Criteria

1. THE Note_Catalog SHALL contain exactly these seven Notes, in this order:

   | # | id | Note_File_Name | Unlocked after | Title |
   |---|---|---|---|---|
   | 1 | `print` | `01_print.txt` | the tutorial | "print() shows text" |
   | 2 | `variables` | `02_variables.txt` | Chapter 1 | "Variables store values" |
   | 3 | `slicing` | `03_slicing.txt` | Chapter 2 | "Strings and slicing" |
   | 4 | `lists` | `04_lists.txt` | Chapter 3 | "Lists and indexing" |
   | 5 | `loops` | `05_loops.txt` | Chapter 4 | "for loops" |
   | 6 | `if-else` | `06_if_else.txt` | Chapter 5 | "if and else" |
   | 7 | `functions` | `07_functions.txt` | Chapter 6 | "Functions and return" |

2. THE Note_Catalog SHALL give every Note these fields: a unique `id`, a unique Note_File_Name, an unlock condition (the tutorial or a chapter number from 1 to 6), a title, a list of explanation lines, the example code, the example output, a Try_It_Line, and a Closing_Line. The field names are proposed during design.
3. THE Note_Catalog SHALL hold this exact example code and example output for each Note (example output lines end with a newline in the Python_Runner `stdout`):

   | Note | Example code | Example output |
   |---|---|---|
   | `01_print.txt` | `print("Hello from the laptop")`<br>`print("Halloween is coming")` | `Hello from the laptop`<br>`Halloween is coming` |
   | `02_variables.txt` | `pumpkin = "orange"`<br>`count = 3`<br>`print(pumpkin)`<br>`print(count)` | `orange`<br>`3` |
   | `03_slicing.txt` | `word = "lantern"`<br>`print(word[0])`<br>`print(word[1:4])`<br>`print(word[::-1])` | `l`<br>`ant`<br>`nretnal` |
   | `04_lists.txt` | `candles = ["red", "white", "black"]`<br>`print(candles[0])`<br>`print(candles[-1])`<br>`print(len(candles))` | `red`<br>`black`<br>`3` |
   | `05_loops.txt` | `total = 0`<br>`for step in [1, 2, 3]:`<br>`    total = total + step`<br>`    print(step)`<br>`print("total:", total)` | `1`<br>`2`<br>`3`<br>`total: 6` |
   | `06_if_else.txt` | `moon = "full"`<br>`if moon == "full":`<br>`    print("Stay inside")`<br>`else:`<br>`    print("Go for a walk")` | `Stay inside` |
   | `07_functions.txt` | `def greet(name):`<br>`    return "Hello, " + name`<br>`print(greet("Iris"))`<br>`print(greet("Tomas"))` | `Hello, Iris`<br>`Hello, Tomas` |

   Indented lines use exactly four spaces. The example code contains no tab character.
4. THE Note_Catalog SHALL hold these explanation lines, Try_It_Lines, and Closing_Lines (proposed wording; any change must keep Requirement 4):

   | Note | Explanation lines | Try_It_Line | Closing_Line |
   |---|---|---|---|
   | `01_print.txt` | "print() shows text on the screen." / "Put the text inside quotation marks, inside the brackets." / "Each print() starts a new line." | "Change the words inside the quotes, then run it." | "Every program I ever wrote started with one print(). - M" |
   | `02_variables.txt` | "A variable is a name that holds a value." / "The = sign stores the value on the right in the name on the left." / "Use the name without quotes to get the value back." | "Store your own word in pumpkin and run it again." | "Names matter. Give your variables good ones. - M" |
   | `03_slicing.txt` | "A string is text: a sequence of characters." / "word[0] is the first character. Counting starts at 0." / "word[1:4] takes the characters from index 1 up to, but not including, 4." / "word[::-1] reads the whole string backwards." | "Put a name of your own in word and read it backwards." | "Some things only make sense when you read them the other way. - M" |
   | `04_lists.txt` | "A list holds items in order, inside square brackets." / "Counting starts at 0, so the first item is [0]." / "[1] is the second item, and [-1] is the last one." / "len() tells you how many items a list has." | "Add a fourth color to the list and print it." | "I keep lists of everything. People, dates, files. - M" |
   | `05_loops.txt` | "A for loop repeats code once for each item in a list." / "The loop variable holds the current item." / "The indented lines under the for line run each time." | "Put more numbers in the list and see the total grow." | "Patience is just a loop that doesn't give up. - M" |
   | `06_if_else.txt` | "if runs its indented block only when the condition is True." / "else runs when the condition is False." / "== checks if two values are equal. One = stores a value." | "Change moon to \"new\" and run it again." | "Every choice I made started with an if. - M" |
   | `07_functions.txt` | "def makes a function: a named block of code you can use again." / "The names in the brackets are parameters. They hold the values you pass in." / "return sends a result back to the code that called the function." | "Call greet() with your own name." | "Write it once, use it forever. That's what I wanted my work to be. - M" |

5. THE Note_Catalog SHALL give every Note between 4 and 8 lines of explanation, Try_It_Line, and Closing_Line together, each line at most 100 characters long, and example code of 1 to 6 lines.
6. THE Note_Catalog SHALL be deeply frozen, so that no assignment changes a Note, a Note field, or the list.
7. THE Note_Catalog module SHALL have no imports, no DOM access, no storage access, and no timer access, and SHALL be importable by `node --test`.
8. THE Note_Catalog module SHALL provide a pure function that returns the Note for a Note_File_Name, and `null` for every other value, using own properties only.

### Requirement 2: Note unlock rule

**User Story:** As a player, I want each note to unlock right when I solve the puzzle that teaches it, so that I can review what I just learned.

#### Acceptance Criteria

1. THE Note_Catalog module SHALL use these Note_Unlock_Rules:

   | Note | Note_Unlock_Rule |
   |---|---|
   | `01_print.txt` | Tutorial_Done |
   | `02_variables.txt` | Tutorial_Done and Chapter_Level is 1 or more |
   | `03_slicing.txt` | Tutorial_Done and Chapter_Level is 2 or more |
   | `04_lists.txt` | Tutorial_Done and Chapter_Level is 3 or more |
   | `05_loops.txt` | Tutorial_Done and Chapter_Level is 4 or more |
   | `06_if_else.txt` | Tutorial_Done and Chapter_Level is 5 or more |
   | `07_functions.txt` | Tutorial_Done and Chapter_Level is 6 |

2. THE Note_Catalog module SHALL provide a pure function that returns the Note_Status of a Note for a Progress, and a pure function that returns all seven Notes in Note_Catalog order, each with its Note_Status.
3. THE Note_Status functions SHALL return a result without throwing for any Progress, including non-objects, wrongly typed fields, objects with throwing getters, and Proxies whose traps throw.
4. FOR ALL Progress values, THE set of unlocked Notes SHALL be a prefix of the Note_Catalog order, so that a Note is never unlocked while an earlier Note is locked.
5. THE Note_Unlock_Rule SHALL read only `tutorialComplete` and the six chapter flags, and SHALL ignore every other field, including `endingChosen`, the hint levels, Shown_Quest_Ids, `shownThoughtIds`, and `calmMode`.
6. THE Progress_Store SHALL keep `PROGRESS_KEYS` unchanged, so that unlocking a Note needs no new saved field.

### Requirement 3: Python Notes app and folder window

**User Story:** As a player, I want a Python Notes app on the desktop, so that I can find Mira's study notes at any time.

#### Acceptance Criteria

1. THE Pinned_Apps SHALL contain four entries in this order: File Explorer, Notes, Recycle Bin, and the Python_Notes_App, with the three existing entries unchanged.
2. THE Desktop SHALL show the Python_Notes_App as the fourth Desktop icon, THE Taskbar SHALL show it as the fourth pinned app button, and THE Start_Menu SHALL show it as the fourth Pinned_Apps button, each with the label or accessible name "Python Notes" and the Python_Notes_Icon.
3. THE Python_Notes_Icon SHALL be an original inline SVG built in code, marked `aria-hidden="true"`, with no image file, no font file, no Microsoft logo, and no copy of the logo of the Python language.
4. THE Start_Menu SHALL keep its Recommended section as exactly `note.txt`, `mira_diary.txt`, `messages.db`, and `contacts.zip`.
5. WHEN the player opens the Python_Notes_App from its Desktop icon, its Taskbar button, or its Start_Menu button, THE Desktop SHALL open the Notes_Folder_Window, or focus the Notes_Folder_Window when it is already open.
6. THE Notes_Folder_Window SHALL list all seven Notes in Note_Catalog order, one row per Note, each row showing the Note_File_Name and its Note_Status.
7. THE Notes_Folder_Window SHALL show each unlocked row with the Note title and the status text "Unlocked" (proposed wording).
8. THE Notes_Folder_Window SHALL show each locked row with a padlock symbol and the text "Solve a puzzle to unlock.", and SHALL show no part of the Note content other than its Note_File_Name.
9. WHEN the player activates an unlocked row by double click or Enter, THE Desktop SHALL open that Note's Note_Window, or focus the Note_Window when it is already open.
10. WHEN the player activates a locked row by double click or Enter, THE Desktop SHALL open the Not_Available_Dialog with the message "<Note_File_Name> is not available yet." and the line "Solve a puzzle to unlock.", SHALL open no Note_Window, and SHALL start no puzzle.
11. WHEN the Not_Available_Dialog of a locked Note closes, THE Desktop SHALL return focus to the row that opened it.
12. WHEN a Success_Flow unlocks a Note while the Notes_Folder_Window is open, THE Notes_Folder_Window SHALL update that row to unlocked without closing the window and without moving focus.
13. THE Notes_Folder_Window SHALL use the File_Explorer keyboard model: one row in the Tab order at a time, ArrowUp, ArrowDown, ArrowLeft, ArrowRight, Home, and End move the selection and focus, a single click selects a row, and Enter or a double click activates it.
14. THE Python_Notes_App SHALL be listed in no File_Explorer list and SHALL leave the nine File_Explorer files unchanged.

### Requirement 4: Note content rules

**User Story:** As a teacher, I want the notes to teach the concepts without giving away the puzzles, so that the puzzles stay a challenge.

#### Acceptance Criteria

1. THE Note_Text of every Note SHALL contain no Starter_Code of any Puzzle_Definition as a substring.
2. THE Note_Text of every Note SHALL contain no Answer_Code of any Chapter_Puzzle, compared without regard to letter case. The tutorial Answer_Code is covered by Requirement 4.12.
3. THE Note_Text of every Note SHALL contain no Answer_Text of any Chapter_Puzzle as a whole word or phrase, compared without regard to letter case. The tutorial Answer_Text is covered by Requirement 4.13.
4. THE example code of every Note SHALL contain no line that equals, after trimming spaces, a line of any Starter_Code, except the line `else:`.
5. THE example code of every Note SHALL contain no `___` placeholder.
6. THE Note_Text of every Note SHALL contain none of the Brand_Words, Dark_Words, or Threat_Words as whole words, compared without regard to letter case.
7. THE Note_Text of every Note SHALL contain neither "F12" nor "console" in any letter case.
8. THE Note_Text of every Note SHALL contain neither "debugger", "outerWidth", nor "outerHeight".
9. THE Note_Text of every Note SHALL contain no HTML markup and no link (`http://`, `https://`, or `www.`).
10. FOR ALL Notes, running the example code as Python SHALL print exactly the example output, as computed for each Note by an independent JavaScript model of the code.
11. THE Note_Text SHALL imply nothing violent and SHALL keep the Game's story implied only through files and messages.
12. THE Note_Text of every Note, including its example code, SHALL contain no match of the Tutorial_Answer_Code_Pattern.
13. THE Tutorial_Answer_Checker SHALL return `{ correct: false }` for the Example_Stdout of every Note and for that Example_Stdout without its last newline, so that no example output equals "open" after the normalization the Tutorial_Answer_Checker applies.
14. THE content rules of Requirement 4 SHALL allow the word "open" in titles, explanation lines, Try_It_Lines, and Closing_Lines, so that a Note_Text fails a content rule because of "open" only when it breaks Requirement 4.12 or Requirement 4.13.

### Requirement 5: Note window

**User Story:** As a player, I want to read a note and try its example right away, so that I learn by doing.

#### Acceptance Criteria

1. THE Note_Window SHALL show, in this order: the Note title, the explanation lines, the label "Example" (proposed), the example code, the label "Output" (proposed), the example output, the Try_It_Line, the Closing_Line, and the Try_It_Button.
2. THE Note_Window SHALL render the title, the explanation lines, the Try_It_Line, and the Closing_Line through the Notes_Renderer.
3. THE Note_Window SHALL show the example code and the example output in a monospace font with every space and line break kept.
4. THE Note_Window SHALL show every Note_Text through `textContent` only, with no HTML parsing and no automatic linking.
5. THE Note_Window SHALL make its content reachable with the Tab key and scrollable with the keyboard, with an accessible name equal to the Note_File_Name.
6. WHEN the player activates the Try_It_Button, THE Desktop SHALL open the Scratchpad with the Code_Box set to exactly the Note's example code, the Output_Area empty, and focus in the Code_Box.
7. WHEN the player activates the Try_It_Button while the Scratchpad is open, THE Desktop SHALL focus the Scratchpad, SHALL replace the Code_Box text with exactly the Note's example code, SHALL clear the Output_Area, and SHALL move focus to the Code_Box.
8. WHEN the Desktop's `openFile` receives a Note_File_Name of an unlocked Note, THE Desktop SHALL open or focus that Note's Note_Window without calling `routeOpen`.
9. WHEN the Desktop's `openFile` receives a Note_File_Name of a locked Note, THE Desktop SHALL open the Not_Available_Dialog of Requirement 3.10.
10. THE Desktop's `openFile` SHALL keep its existing result for every id that is not a Note_File_Name, including `thoughts.txt`, the Story_Files, and unknown ids.

### Requirement 6: Scratchpad

**User Story:** As a beginner, I want a safe place to run small Python programs, so that I can experiment without any pressure.

#### Acceptance Criteria

1. THE Scratchpad SHALL contain a Code_Box with the accessible name "Python code", a Run_Button, a status line, and an Output_Area with the accessible name "Output" (proposed).
2. THE Desktop SHALL keep at most one Scratchpad window open at a time.
3. WHEN the Scratchpad opens without a Try_It_Button, THE Scratchpad SHALL start with an empty Code_Box and an empty Output_Area.
4. WHEN the player activates the Run_Button or presses Ctrl+Enter in the Code_Box while the Python_Runner status is `ready`, THE Scratchpad SHALL clear the Output_Area and SHALL pass the exact Code_Box text, unchanged, to the Python_Runner `run` once.
5. THE Scratchpad SHALL handle Code_Box keys with the Code_Box_Keys, so that every key in the Code_Box calls the Desktop's `noteKeystroke`, Ctrl+Enter runs, and Tab moves focus without inserting a tab character.
6. WHILE the Python_Runner status is not `ready`, THE Scratchpad SHALL keep the Run_Button disabled, SHALL ignore Ctrl+Enter, and SHALL show the matching `STATUS_TEXT` ("Loading Python..." or "Running...").
7. WHEN a run resolves with `stdout`, THE Scratchpad SHALL show the `stdout` text in the Output_Area with every space and line break kept.
8. WHEN a run resolves with empty `stdout`, THE Scratchpad SHALL show "The program printed nothing." (proposed) in the Output_Area.
9. WHEN a run rejects with the type `error`, `timeout`, or `output-overflow`, THE Scratchpad SHALL show the text of `buildFeedback` for that rejection in the Output_Area, so that the Friendly_Messages are the same as in the puzzles.
10. WHEN the Python_Runner status becomes `load-error`, THE Scratchpad SHALL show the `buildFeedback` text for `load-error` and a button labeled with `RETRY_BUTTON_LABEL` ("Try again") that calls the Python_Runner `restart`.
11. WHEN a run rejects with the type `not-ready` or `superseded`, THE Scratchpad SHALL change nothing in the Output_Area.
12. THE Scratchpad SHALL subscribe to Python_Runner status changes in a way that keeps every status update of an open Puzzle_Dialog, for every order of opening and closing the Scratchpad and the Puzzle_Dialog.
13. IF a Run_Result arrives after the Scratchpad closed, after a newer run started in the Scratchpad, or after a Try_It_Button replaced the Code_Box text, THEN THE Scratchpad SHALL ignore that Run_Result.
14. THE Scratchpad SHALL check no answer, SHALL call neither `checkOutput` nor `checkAnswer`, SHALL show no hint, SHALL save no code or result to localStorage or Progress, and SHALL change no Progress field.
15. WHEN the Scratchpad window closes, THE Desktop SHALL discard the Code_Box text and the Output_Area text.
16. THE Scratchpad SHALL use the one Python_Runner the Desktop already uses for puzzles, with its existing `EXECUTION_LIMIT_MS` and `OUTPUT_CAP`, and SHALL create no other worker.

### Requirement 7: Dialogs, scares, and Calm Mode

**User Story:** As a player, I want practice to stay calm and out of the way of the story, so that nothing jumps at me while I learn.

#### Acceptance Criteria

1. WHILE a Desktop_Dialog is open, THE Desktop SHALL open no Notes_Folder_Window, no Note_Window, and no Scratchpad, and a Try_It_Button request SHALL change no Code_Box.
2. WHILE a Desktop_Dialog is open, THE Scratchpad SHALL make no Live_Region announcement.
3. THE Python_Notes_App, the Note_Windows, and the Scratchpad SHALL request no scare and SHALL call none of `canFire`, `fireScare`, and `registerScare`.
4. THE Python_Notes_App modules SHALL not import `src/game/scares.js`, and SHALL reach the Scare_Gate only through the `noteKeystroke` function the Desktop passes in.
5. WHILE Calm_Mode is on, THE Python_Notes_App, the Note_Windows, and the Scratchpad SHALL work exactly as with Calm_Mode off.
6. WHILE Calm_Mode is on or Reduced_Motion applies, THE Python_Notes_App, the Note_Windows, and the Scratchpad SHALL show and hide every element with no animation or transition.
7. THE Python_Notes_App SHALL play no sound.

### Requirement 8: Accessibility and layout

**User Story:** As a player who uses a keyboard, a screen reader, or a small screen, I want Python Notes to work as well as the rest of the desktop.

#### Acceptance Criteria

1. THE Notes_Folder_Window, the Note_Windows, and the Scratchpad SHALL be fully usable with the keyboard alone, and every focusable element in them SHALL show a visible focus indicator.
2. THE Notes_Folder_Window SHALL expose its rows as a list with the accessible name "Python Notes", and each row SHALL have the accessible name "<Note_File_Name>, <title>, unlocked" when unlocked and "<Note_File_Name>, locked. Solve a puzzle to unlock." when locked (proposed wording).
3. WHEN a run finishes, THE Scratchpad SHALL announce the text shown in the Output_Area once through the Live_Region, or "The program printed <n> lines." (proposed) when that text is longer than 500 characters.
4. THE Scratchpad SHALL announce the `STATUS_TEXT` of `loading` and `ready` once per status change through the Live_Region, and SHALL not announce `running`.
5. THE Python_Notes_App styles SHALL use a font size of at least 16px (1rem) for every text, including code, output, row, and button text.
6. THE Python_Notes_App styles SHALL give every text color a contrast ratio of at least 4.5:1 against its background, including the status text, the locked row text, and the focus indicator against its surroundings.
7. THE Python_Notes_App styles SHALL use system font stacks only, including a system monospace stack for code and output.
8. FOR ALL viewport sizes in the Viewport_Range, THE Notes_Folder_Window, each Note_Window, and the Scratchpad SHALL open with the whole window inside the Work_Area.
9. WHILE the viewport is 1280x720, THE Scratchpad SHALL show the Code_Box, the Run_Button, the status line, and at least four lines of the Output_Area inside the window without scrolling the page, and SHALL scroll long content inside the window.
10. THE Notes_Folder_Window, the Note_Windows, and the Scratchpad SHALL move, resize, minimize, maximize, and close through the Window_Manager like the existing Notes windows, each with one Taskbar task button.

### Requirement 9: New note quest notifications

**User Story:** As a player, I want to be told when Mira leaves me a new note, so that I know where to review what I just learned.

#### Acceptance Criteria

1. THE Quest_Catalog SHALL append these seven Note_Quests at its end, in this order, each with the kind `learn`, the text "Mira left a note about this." (proposed), an `afterNotification` trigger, an `openFile` action, and a Note_Relevance:

   | id | title | trigger Leader (`afterId`) | action `fileId` | relevance |
   |---|---|---|---|---|
   | `note-print` | "New note: print()" | `find-diary` | `01_print.txt` | `note1Unlocked` |
   | `note-variables` | "New note: variables" | `diary-unlocked` | `02_variables.txt` | `note2Unlocked` |
   | `note-slicing` | "New note: slicing" | `messages-unlocked` | `03_slicing.txt` | `note3Unlocked` |
   | `note-lists` | "New note: lists" | `contacts-unlocked` | `04_lists.txt` | `note4Unlocked` |
   | `note-loops` | "New note: for loops" | `private-unlocked` | `05_loops.txt` | `note5Unlocked` |
   | `note-if-else` | "New note: if and else" | `door-log-unlocked` | `06_if_else.txt` | `note6Unlocked` |
   | `note-functions` | "New note: functions" | `trace-unlocked` | `07_functions.txt` | `note7Unlocked` |

2. FOR ALL Progress values, each Note_Relevance SHALL return the same boolean as the Note_Unlock_Rule of the Note named by its Note_Quest's action, without throwing.
3. THE Quest_Catalog SHALL keep every existing Quest_Definition, its order, and every existing Relevance_Condition unchanged.
4. THE Quest_Catalog module SHALL keep having no imports, and every Note_Quest SHALL pass `validateQuestDefinition` and be deeply frozen.
5. THE Quest_Catalog module SHALL export the seven Note_Quest ids as a frozen list in Quest_Catalog order (proposed name `NOTE_QUEST_IDS`).
6. WHEN the Desktop_Shown_Event follows the tutorial on a fresh save, THE Quest_Engine SHALL queue `note-print` directly after `find-diary`.
7. WHEN a Chapter 1 to 6 Success_Flow reports its reward, THE Quest_Engine SHALL queue that chapter's Note_Quest directly after the existing Quest_Definitions the same event queues today.
8. WHEN the Desktop_Shown_Event occurs for a version 7 save, THE Quest_Engine SHALL queue every Note_Quest whose Note is unlocked and whose id is not in Shown_Quest_Ids, not queued, and not visible, in Quest_Catalog order, after the existing catch-up quests.
9. THE Quest_Notifier SHALL show each Note_Quest at most once per save, including across page reloads, by the existing Shown_Quest_Ids rules.
10. THE Quest_Notifier SHALL apply the existing holds to Note_Quests: one Quest_Toast at a time, no start while a Desktop_Dialog is open, while the player is typing, while the Wallpaper_Scare_Toast is visible, or while the page is hidden.
11. WHEN the player activates a Note_Quest's Quest_Toast, THE Quest_Notifier SHALL call the Desktop's `openFile` with the Note_File_Name, and THE Desktop SHALL open that Note's Note_Window.
12. THE Note_Quests SHALL show in Calm_Mode with the existing Quest_Toast behavior, because they are help, not scares.
13. THE Note_Quests SHALL never become the Active_Quest, so that the idle reminder for `find-diary` keeps its existing behavior.
14. THE Quest_Engine (`src/game/questEngine.js`) and the Quest_Notifier (`src/os/questNotifier.js`) SHALL stay unchanged.
15. THE Note_Quest titles and texts SHALL contain no HTML, no link, none of the Brand_Words, Dark_Words, or Threat_Words as whole words, and neither "F12" nor "console".
16. WHEN a player on a fresh save completes the tutorial through the Success_Transition, THE Desktop SHALL show the "New note: print()" Quest_Toast after the `find-diary` Quest_Toast in the same session, without a reload, exactly once, and SHALL record `note-print` in Shown_Quest_Ids.
17. WHEN a player who completed the tutorial through the Success_Transition solves the Chapter 1 puzzle in the same session, without a reload, THE Desktop SHALL show the "New note: variables" Quest_Toast after the Quest_Toasts the Chapter 1 Success_Flow queues today.

### Requirement 10: Saved progress version 7 and note catch-up

**User Story:** As a returning player, I want my old save to keep working without a flood of "New note" notifications.

#### Acceptance Criteria

1. THE Progress_Store SHALL increase `PROGRESS_VERSION` from 6 to 7, and SHALL keep `PROGRESS_KEYS`, their order, and every default value unchanged apart from `version`.
2. THE Progress_Store SHALL accept as a valid version 7 save exactly the objects that are valid version 6 saves apart from `version`.
3. WHEN a valid version 7 save is loaded, THE Progress_Store SHALL return a copy with Shown_Quest_Ids and `shownThoughtIds` cleaned by their existing id rules, and SHALL add no catch-up ids.
4. WHEN a valid version 1 to 6 save is migrated, THE Progress_Store SHALL apply the existing migration rules for that version, SHALL set `version` to 7, and SHALL then append to Shown_Quest_Ids every Note_Catch_Up_Id of the migrated Progress that is not already present, in Quest_Catalog order.
5. WHEN a valid version 1 to 5 save is migrated, THE Progress_Store SHALL set `shownThoughtIds` to the existing thought Catch_Up_Ids, as before this feature.
6. WHEN a valid version 6 save is migrated, THE Progress_Store SHALL keep its `shownThoughtIds` as stored (cleaned) and SHALL add no thought Catch_Up_Ids.
7. IF the saved data is not a valid version 1 to 7 save, including versions newer than 7, THEN THE Progress_Store SHALL return default Progress, and `loadProgress` SHALL apply the existing reduced-motion Calm_Mode default.
8. THE migration function SHALL be pure and SHALL return valid version 7 Progress for any input without throwing.
9. FOR ALL valid version 7 Progress, deserialize then serialize SHALL produce the same string as serialize alone (round trip).
10. THE `mergeProgress` function SHALL keep its existing merge rule for every field, including the ordered union of Shown_Quest_Ids.
11. WHEN the player confirms "Reset game", THE Progress_Store SHALL reset every field to its default and SHALL keep only `calmMode`, so that every Note locks again and every Note_Quest can show again.
12. THE `src/game/progress.js` module SHALL keep importing only `./quests.js` and `./thoughts.js`.
13. THE Progress_Store SHALL save no Scratchpad code, no Run_Result, and no window state.
14. THE Team_Page restore decision (`src/game/teamRestore.js` and `vellum-labs/team.js`) SHALL keep its existing result for every stored value, including version 7 saves.

### Requirement 11: Wiring and integration

**User Story:** As a developer, I want Python Notes added beside the existing flows, so that no chapter, ending, or quest flow changes.

#### Acceptance Criteria

1. THE Desktop SHALL keep every existing Success_Flow step, order, callback, save, scare request, and Countdown step unchanged.
2. THE Desktop SHALL fire no new hook during a Success_Flow, so that the existing hook lists stay the same.
3. WHEN the Notes_Folder_Window opens newly, THE Desktop SHALL report it through the existing `onAppOpened` callback with the app id `pythonNotes`, and THE Quest_Engine SHALL queue nothing for that app id.
4. THE `src/main.js` wiring of the Quest_Notifier, the Atmosphere, and the Thought_Bubble SHALL stay unchanged.
5. WHEN the Desktop is destroyed or the player confirms "Reset game", THE Desktop SHALL close the Notes_Folder_Window, every Note_Window, and the Scratchpad, SHALL ignore every later Run_Result, and SHALL keep no Python Notes state.
6. IF a Python_Notes_App renderer or an injected callback throws, THEN THE Desktop SHALL keep working and SHALL leave every other window working.
7. THE File_Catalog (`src/game/files.js`), `routeOpen`, the File_Explorer list, the Thought_Catalog, and the Thought_Engine SHALL stay unchanged.
8. THE feature SHALL add no file under `assets/` and no new sound, image, or font file.
9. THE feature SHALL place the new code in the existing folders: the Note_Catalog in `src/game/`, the Notes_Folder_Window and Note_Window app in `src/apps/` (proposed `src/apps/pythonNotes.js`), the Scratchpad app in `src/apps/` (proposed `src/apps/pythonEditor.js`), and the styles in a new partial under `styles/` imported from `styles/main.css` (proposed `styles/pythonNotes.css`).
10. THE new visible strings of this feature SHALL contain none of the Brand_Words as whole words, compared without regard to letter case, and SHALL say "Notes" or "Python Notes", never a Microsoft product name.
11. THE Desktop SHALL return the Tutorial_Session_Update method from `mountDesktop`. When called, the method SHALL set `tutorialComplete` to `true` in the Session_Progress, SHALL keep every other Session_Progress field unchanged, SHALL save nothing, SHALL fire no hook, SHALL move no focus, and SHALL update the rows of an open Notes_Folder_Window as in Requirement 3.12. For a valid Session_Progress, the result SHALL equal `mergeProgress(sessionProgress, { tutorialComplete: true })`. For any other Session_Progress, the method SHALL make a plain copy with `tutorialComplete: true`, as `setShownThoughtIds` does, so that an unusual session object is never replaced with defaults.
12. IF the Tutorial_Session_Update method is called after the Desktop was destroyed, THEN THE Desktop SHALL change nothing, and the method SHALL return without throwing.
13. WHEN the Success_Transition has attempted to save `tutorialComplete: true`, THE Success_Transition SHALL call the Tutorial_Session_Update method of the Desktop it mounted. The call SHALL happen in the same synchronous run, after the save attempt and before `runSuccessTransition` returns, so that the Session_Progress holds `tutorialComplete: true` before `markShown` reports the Desktop_Shown_Event and before the Quest_Engine checks the relevance of `note-print`.
14. IF the save of `tutorialComplete: true` throws, THEN THE Success_Transition SHALL still call the Tutorial_Session_Update method, so that the Notes and the Note_Quests work for the rest of the session, as the Desktop already stays unlocked for the session when storage is blocked.
15. IF the Desktop returned by `mountDesktop` has no Tutorial_Session_Update method, or the method throws, THEN THE Success_Transition SHALL go on with the fade and the timer exactly as before and SHALL return `{ desktop, done }` as before.
16. THE Success_Transition SHALL keep its saved object `{ ...load(), tutorialComplete: true }`, its call order (feedback text, announce, chime, Desktop mount, fade start, save), `FADE_MS`, its parameters, its imports, and its return value unchanged, apart from the added call of Requirement 11.13.
17. WHEN the Success_Transition has finished its synchronous run after a successful save, THE stored `tutorialComplete` and the Session_Progress `tutorialComplete` SHALL both be `true`.
18. THE fix of Requirement 11.11 to Requirement 11.17 SHALL leave `src/main.js`, `src/game/questEngine.js`, `src/os/questNotifier.js`, `DESKTOP_FIELDS` in `src/os/desktop.js`, and every existing Desktop method unchanged. The Success_Transition SHALL stay the only writer of `tutorialComplete`.

### Requirement 12: New automated tests

**User Story:** As a developer, I want Python Notes tested without a browser, so that regressions are caught fast.

#### Acceptance Criteria

1. THE Note_Catalog module, the Note_Unlock_Rule functions, the Note_Relevance, and the Progress_Store migration SHALL be pure and importable by `node --test` with no DOM, Pyodide, storage, or real timer access.
2. THE Test_Suite SHALL include example-based unit tests for:
   a. the Note_Catalog: the exact ids, Note_File_Names, order, unlock conditions, titles, example code, and example output of Requirement 1, unique ids and file names, the line counts and lengths of Requirement 1.5, deep freezing, no imports, and the lookup function on Note_File_Names, unknown strings, `"__proto__"`, `"constructor"`, and non-strings;
   b. the content rules of Requirement 4: no Starter_Code, no Answer_Code of a Chapter_Puzzle, no Answer_Text of a Chapter_Puzzle, no Starter_Code line other than `else:`, no `___`, no Brand_Words, Dark_Words, or Threat_Words, no "F12" or "console", no "debugger", "outerWidth", or "outerHeight", and no HTML or link, in every Note_Text; and the tutorial answer rules of Requirement 4.12 to Requirement 4.14: no match of the Tutorial_Answer_Code_Pattern in any Note_Text; the Tutorial_Answer_Checker rejecting the Example_Stdout of every Note with and without its last newline; the pattern itself matching `print("open")`, `print('open')`, `print( "open" )`, and `print ("open")`, and not matching `print("OPEN")`, `print("opened")`, or the sentence "Double click a note to open it."; and no check that bans the word "open" in prose;
   c. the example output of every Note equal to the output of an independent JavaScript model of its example code (for example the string reversed with `Array.from(word).reverse().join("")` for `03_slicing.txt`), with lines joined by newlines;
   d. the Notes_Folder_Window on a fake DOM at every Chapter_Level from 0 to 6, with and without Tutorial_Done: the row order, the unlocked rows with title and status text, the locked rows with the padlock and "Solve a puzzle to unlock.", the accessible names, the keyboard model, the Not_Available_Dialog for a locked row with focus return, and the live update after a Success_Flow;
   e. the Note_Window: the order of its parts, monospace code with kept spaces, `textContent` only, the accessible name, and the Try_It_Button prefill into a closed and into an already open Scratchpad, with the Output_Area cleared and focus in the Code_Box;
   f. the Scratchpad with a fake Python_Runner: run by button and by Ctrl+Enter, the exact code passed to `run`, Tab focus movement, `noteKeystroke` on every key, the disabled Run_Button while loading and running, `stdout` shown with kept spaces, the empty-output text, the `error` (with and without a line number), `timeout`, and `output-overflow` Friendly_Messages, the `load-error` text with the "Try again" button calling `restart`, `not-ready` and `superseded` ignored, stale Run_Results ignored after close, after a newer run, and after a Try_It_Button prefill, the announcements of Requirement 8.3 and Requirement 8.4, no announcement while a Desktop_Dialog is open, and the status updates of a Puzzle_Dialog kept for both open and close orders;
   g. the Scratchpad static rules: its module never calls `checkOutput`, `checkAnswer`, `canFire`, `fireScare`, or `registerScare`, never imports `src/game/scares.js`, `src/game/puzzle.js`, `src/game/answerChecker.js`, or `src/game/progress.js`, and never references `localStorage`;
   h. the app lists: the four Pinned_Apps in order, the fourth Desktop icon, Taskbar button, and Start_Menu button with the name "Python Notes" and an inline SVG icon marked `aria-hidden="true"`, the unchanged Recommended list, and the Notes_Folder_Window open and focus behavior;
   i. the Desktop's `openFile` for each Note_File_Name in the unlocked and the locked state, and unchanged results for `thoughts.txt`, a Story_File, and an unknown id;
   j. Requirement 7.1: no Python Notes window opens and no Code_Box changes while each kind of Desktop_Dialog is open;
   k. the Note_Quests: the exact definitions of Requirement 9.1, validation, freezing, `NOTE_QUEST_IDS`, `note-print` queued after `find-diary` on a fresh save, each chapter's Note_Quest queued after the existing quests of its Success_Flow event, each Note_Quest shown once across a reload, the reload catch-up of Requirement 9.8, the Quest_Toast action opening the Note_Window, and no Note_Quest queued after the Desktop_Shown_Event of a migrated version 1 to 6 save at every Chapter_Level;
   l. version 7 Progress: `PROGRESS_VERSION`, the unchanged key order and defaults, the Note catch-up of one valid version 1, 3, 5, and 6 save each (literal expected Shown_Quest_Ids), a version 6 save without Tutorial_Done, a save with chapter flags out of order, a valid version 7 save with no catch-up, a newer version 8, and Reset;
   m. the styles: every font size in the new partial at least 1rem, a system monospace stack for code, contrast ratios of at least 4.5:1 for the declared text and background color pairs, no animation or transition under `.calm-mode` and under `prefers-reduced-motion: reduce`, and the import from `styles/main.css`;
   n. the window sizes: the Notes_Folder_Window, a Note_Window, and the Scratchpad opened through the Window_Manager inside the Work_Area at 1280x720, 1366x768, 1600x900, and 1920x1080;
   o. a required integration test of the fresh tutorial finish (proposed file `tests/pythonNotes.tutorialFlow.test.js`). It SHALL start from a fresh save in one fake store shared by every `load` and `save`. It SHALL call the real `runSuccessTransition` with a `mountDesktop` built like the `src/main.js` wrapper: the real `mountDesktop` of `src/os/desktop.js` with a fake Python_Runner, and the real `installQuestNotifier` with `getProgress: () => desktop.getProgress()`, on the shared fake DOM, with a fake clock and timer queue. It SHALL use no browser, Pyodide, real storage, or real timers. It SHALL assert all of these:
      - the Desktop is mounted while the stored `tutorialComplete` is still `false`;
      - after `runSuccessTransition` returns, the stored progress and `desktop.getProgress()` both have `tutorialComplete: true`;
      - after the fade timer and `markShown`, the `find-diary` Quest_Toast shows first;
      - after that toast closes (by its close button and, in a second case, by auto-dismiss), the "New note: print()" Quest_Toast shows in the same session with no reload and no second Desktop;
      - "New note: print()" shows exactly once over the rest of the run, including later `tick`, `activity`, and dialog events;
      - the stored Shown_Quest_Ids end as `["find-diary", "note-print"]`;
      - in the same session, the Notes_Folder_Window shows `01_print.txt` as unlocked;
      - in the same session, solving the Chapter 1 puzzle shows "New note: variables" after the existing Chapter 1 Quest_Toasts (Requirement 9.17);
   p. the Tutorial_Session_Update method and its call (in the same proposed file):
      - the method sets only `tutorialComplete` in the Session_Progress, saves nothing, fires no hook, keeps an unusual Session_Progress object's other fields, and does nothing after `destroy`;
      - the Success_Transition calls the method once, after the save attempt and before it returns, and still calls it when the save throws;
      - with a Desktop that has no such method, as in `tests/screens.test.js`, or a method that throws, the Success_Transition keeps its existing fade, timer, saved object, and return value.
3. THE Test_Suite SHALL include fast-check property tests for:
   a. a Note is unlocked exactly when its Note_Unlock_Rule holds: for any Progress value, including `fc.anything()`, records with arbitrary flag values, objects with throwing getters, and Proxies whose traps throw, the Note_Status of every Note equals an independent oracle of the Requirement 2.1 table, and no call throws;
   b. Notes never unlock out of order: for any such Progress value, the unlocked Notes form a prefix of the Note_Catalog order;
   c. the Scratchpad forwards code unmodified: for any string in the Code_Box (including empty text, spaces, tabs, line breaks, quotes, backslashes, and non-ASCII characters), set by typing or by a Try_It_Button, each run passes exactly that string to the fake Python_Runner `run` exactly once;
   d. Note_Relevance matches the Note_Unlock_Rule: for any such Progress value, each Note_Relevance returns the same boolean as the Note_Status function for its Note, without throwing;
   e. migration keeps every field and catches up Note_Quests: for any valid version 1 to 6 save, migration returns valid version 7 Progress with every existing field kept, `shownThoughtIds` by Requirement 10.5 and Requirement 10.6, and Shown_Quest_Ids equal to the cleaned stored ids followed by the missing Note_Catch_Up_Ids from an independent oracle; for any valid version 7 save, migration adds nothing; for any other input, migration returns default Progress without throwing;
   f. no flood for older saves: for any valid version 1 to 6 save, after migration a fresh Quest_Engine state from its Shown_Quest_Ids queues no Note_Quest on the Desktop_Shown_Event.
4. THE Test_Suite SHALL put each property test in its own file under `tests/`, with `numRuns` of at least 100, tagged with the feature name `hallowin-python-notes`, the property number, and the requirements it validates.
5. THE Test_Suite SHALL treat every test in this Requirement as required; none SHALL be marked optional.
6. THE Test_Suite SHALL run with `npm test` (`node --test`) as a single run, with no watch mode.

### Requirement 13: Existing tests stay green

**User Story:** As a maintainer, I want every earlier test to keep passing, with only the edits that the requested changes make necessary.

#### Acceptance Criteria

1. THE Test_Suite SHALL pass every existing test after this feature is added.
2. THE Test_Suite SHALL limit edits to existing test files to the files and edits listed in Requirement 13.3 to Requirement 13.6.
3. THE Test_Suite SHALL apply these app list edits only:
   a. `tests/late.static.test.js`, only the test "the pinned app list is still File Explorer, Notes, and Recycle Bin": the expected id list becomes `["explorer", "notes", "recycle", "pythonNotes"]`, the `DESKTOP_ICONS === PINNED_APPS` check and the Recommended check stay, and the test name may name Python Notes;
   b. `tests/thoughts.wiring.test.js`, only the constant `EXISTING_APP_IDS`: it becomes `["explorer", "notes", "recycle", "pythonNotes"]`, and the names of the two tests that use it may name Python Notes;
   c. `tests/desktop.test.js`, only the tests "single click selects an icon without opening a window" and "arrow keys move selection and focus following moveIndex": each expected `aria-selected` list gains a fourth `"false"`, the expected element after End becomes `f.icons[3]`, and the three `f.icons[2]` references of the bottom-edge block become `f.icons[3]`.
4. THE Test_Suite SHALL apply these Quest_Catalog edits only:
   a. `tests/quests.test.js`, only the `EXPECTED` list: it gains the seven Note_Quest definitions of Requirement 9.1, appended in order;
   b. `tests/quests.chapters.test.js`, only the `CATALOG_ORDER` list: it gains the seven Note_Quest ids, appended in order;
   c. `tests/quests.late.test.js`, only the `CATALOG_ORDER` list: it gains the seven Note_Quest ids after `send-evidence`, and the name of the test that checks it may mention the Note_Quests;
   d. `tests/quests.relevanceChain.property.test.js`, only the `RELEVANCE_KEYS` list: it gains the seven Note_Relevance names, and the name of the key test may say fifteen keys.
5. THE Test_Suite SHALL apply these version 7 edits only, and only where a check would otherwise fail:
   a. the current version 6 becomes 7 in expected values, version checks, and valid current-version fixtures and generators;
   b. valid version 6 saves count as older saves: expected migration results of valid version 1 to 6 saves have `version` 7 and Shown_Quest_Ids equal to the cleaned stored ids followed by the missing Note_Catch_Up_Ids, written as a literal list in example tests and computed by an independent oracle of the Requirement 2.1 table in property tests;
   c. the "unknown or newer version" example 7 becomes 8, generated invalid version ranges that start at 7 start at 8, and the value 7 leaves lists of invalid versions;
   d. independent per-version validity oracles gain a version 7 entry with the version 6 fields;
   e. test names and comments that say "v6" or "version 6" for the current version may say "v7" or "version 7".
6. THE edits of Requirement 13.5 SHALL apply only to these files: `tests/progress.migrate.property.test.js`, `tests/progress.migrate.test.js`, `tests/progress.reset.property.test.js`, `tests/progress.shownIds.property.test.js`, `tests/progress.v1.property.test.js`, `tests/progress.v2tov3.property.test.js`, `tests/progress.v3.test.js`, `tests/progress.v4.legacy.property.test.js`, `tests/progress.v4.migrate.property.test.js`, `tests/progress.v4.reset.property.test.js`, `tests/progress.v4.roundtrip.property.test.js`, `tests/progress.v4.test.js`, `tests/progress.v5.legacy.property.test.js`, `tests/progress.v5.migrate.property.test.js`, `tests/progress.v5.reset.property.test.js`, `tests/progress.v5.roundtrip.property.test.js`, `tests/progress.v5.test.js`, `tests/progress.v6.migrate.property.test.js`, `tests/progress.v6.roundtrip.property.test.js`, `tests/progress.v6.test.js`, and `tests/thoughts.catchUp.test.js` (only its `version` check of 6). The files `tests/progress.merge.property.test.js`, `tests/progress.roundtrip.property.test.js`, `tests/progress.v4.merge.property.test.js`, `tests/progress.v5.merge.property.test.js`, and `tests/progress.v6.merge.property.test.js` read `PROGRESS_VERSION` and SHALL be edited only if one of their checks fails because of the bump, and then only with the edit kinds of Requirement 13.5.
7. WHEN an existing test is edited under this Requirement, THE edited test SHALL still check the same kinds of behavior as before, with the same or larger `numRuns`.
8. THE Test_Suite SHALL keep every other existing test file unchanged, including `tests/imports.test.js`, `tests/startMenu.test.js`, `tests/taskbar.test.js`, `tests/chapters.static.test.js`, `tests/story.changes.test.js`, `tests/package.test.js`, `tests/thoughts.content.test.js`, `tests/quests.validate.property.test.js`, every `tests/questEngine.*` file, `tests/questNotifier.test.js`, every `tests/desktop*` file other than `tests/desktop.test.js`, `tests/lateChapters.flow.test.js`, `tests/endings.test.js`, every `tests/files*` file, `tests/explorer.test.js`, every `tests/teamPage*`, `tests/teamRestore*`, and `tests/restore.ending*` file, `tests/progress.corrupt.property.test.js`, `tests/progress.reset.v2.property.test.js`, `tests/progress.calmDefault.property.test.js`, `tests/questSim.js`, `tests/thoughtSim.js`, and `tests/fakeDom.js` (which may only gain new helpers).
9. THE fix of Requirement 11.11 to Requirement 11.18 SHALL need no edit to an existing test file. The checks are:
   - `tests/screens.test.js` calls `runSuccessTransition` with a fake Desktop `{ element, destroy }` that has no Tutorial_Session_Update method, and checks `saved[0].tutorialComplete`, the opacity, and the 2000 ms timer. Requirement 11.15 and Requirement 11.16 keep these checks passing.
   - `tests/imports.test.js` pins only the imports of `progress.js`, `questEngine.js`, and `questNotifier.js`, and the set of files that import `questNotifier.js`. The fix adds no import.
   - `tests/progress.v6.test.js`, `tests/progress.v6.merge.property.test.js`, and the other merge tests read `DESKTOP_FIELDS` from the source of `src/os/desktop.js` and treat the Success_Transition as the writer of `tutorialComplete`. Requirement 11.18 keeps both facts.
   - No existing test lists the keys of the object that `mountDesktop` returns, so the added method needs no edit.
   - The `src/main.js` checks in `tests/chapters.static.test.js` and `tests/late.static.test.js` look at the `mountRealDesktop` call, and `src/main.js` stays unchanged.

   `tests/screens.test.js` and `tests/boot.title.test.js` stay unchanged under Requirement 13.8.

### Requirement 14: Documentation

**User Story:** As a maintainer or judge, I want the docs to match the game.

#### Acceptance Criteria

1. THE README SHALL describe Python Notes: the app on the Desktop, the Taskbar, and the Start_Menu, the seven Notes and when each unlocks, the locked rows and the Not_Available_Dialog, the Note_Window and the Try_It_Button, the Scratchpad with its limits and Friendly_Messages, the fact that the Scratchpad checks and saves nothing, the "New note" Quest_Toasts, and the behavior in Calm_Mode and with Reduced_Motion.
2. THE README SHALL note that saved progress moved to version 7 with no new field, that version 1 to 6 saves migrate automatically, and that their already unlocked Notes are recorded as shown so that no "New note" toasts flood in.
3. THE README SHALL list the new files in the file map and the new tests in the test list, and SHALL list each edited existing test file with the reason for the edit.
4. THE README Credits section SHALL state that Python Notes adds no sound, image, or font file and that the Python_Notes_Icon is drawn in code.
5. THE manual QA checklist (`docs/manual-qa.md`) SHALL gain a Python Notes section that covers the app entry points, the folder at several Chapter_Levels, a locked Note, a Note_Window, the Try_It_Button, Scratchpad runs with output, a Python error, an endless loop (timeout), a very long output (overflow), the Pyodide load error, keyboard-only use, a screen reader pass, Calm_Mode, Reduced_Motion, the "New note" Quest_Toasts, a fresh save that finishes the tutorial and sees "New note: print()" after the `find-diary` Quest_Toast without a reload, a version 6 save migration with no toast flood, and the window sizes at 1280x720 and 1920x1080.
6. THE manual QA checklist SHALL update its existing Desktop icon, Taskbar, and Start_Menu items to name the four Pinned_Apps, and its saved progress items to name version 7.
