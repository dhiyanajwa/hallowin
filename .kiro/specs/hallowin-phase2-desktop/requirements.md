# Requirements Document
## Introduction
HalloWin Phase 2 replaces the empty Placeholder_Desktop with a working desktop, adds a File Explorer with locked files, introduces one reusable unlock-puzzle component, and delivers Chapter 1 (`mira_diary.txt`, teaching `print` and variables). It also adds one small, gated scare that fires after a puzzle is solved.
The laptop belonged to Mira Hale, a programmer who vanished on Halloween a year ago. Everything on it is locked behind small Python problems.
Phase 1 (boot, lock screen, Mira's sticky note, tutorial unlock, Calm Mode, saved progress, Pyodide in a Web Worker, answer checker, scare gate) is done and must keep working. Phase 2 reuses the existing modules (Unlock_Dialog, Focus_Trap, Live_Region, Python_Runner, Progress_Store, Scare_Gate, Shared_Controls) and does not rewrite them. Changes to existing modules are additive, except where a requirement says otherwise.
The project rules in `.kiro/steering/project-rules.md` apply: original assets only, no Microsoft branding, validation by program OUTPUT, no scares while typing, Calm Mode disables every scare, every locked item opens through the shared "Access Denied" dialog, and murder is only implied.
## Glossary
- **HalloWin**: The fake Windows 11 style OS shown in the browser.
- **Desktop**: The screen shown after the tutorial is complete. It replaces the Placeholder_Desktop.
- **Wallpaper**: The dark blue gradient background of the Desktop, with original artwork.
- **Desktop_Icon**: A selectable icon on the Desktop: File Explorer, Notes, or Recycle Bin.
- **Taskbar**: The bar along the bottom of the Desktop with the Start_Button, centered app icons, Task_Buttons, and the System_Tray.
- **Task_Button**: A Taskbar button that represents one open Window.
- **System_Tray**: The right end of the Taskbar with the Clock and the Calm_Indicator.
- **Clock**: The live time display. Its date is fixed to October 31.
- **Calm_Indicator**: The System_Tray element that shows whether Calm_Mode is on.
- **Start_Menu**: The popup above the Taskbar with Pinned_Apps, a Recommended section, and the Shared_Controls.
- **Pinned_Apps**: The grid of app launchers in the Start_Menu.
- **Recommended**: The Start_Menu section that lists the story files.
- **Window**: An app window on the Desktop with a title bar, minimize, maximize, and close buttons, and resize handles.
- **Window_Manager**: The module that creates Windows and handles drag, resize, minimize, maximize, close, focus, and stacking.
- **Window_Model**: The pure module that holds window geometry, z-order, and focus state. It has no DOM access.
- **Work_Area**: The screen rectangle above the Taskbar. Windows must stay inside it.
- **File_Explorer**: The app that shows Mira's folder.
- **Mira_Folder**: The folder listing `mira_diary.txt`, `messages.db`, `contacts.zip`, and `note.txt`.
- **File_Item**: One entry in the Mira_Folder.
- **File_Status**: One of `unlocked`, `locked`, or `unavailable`. `locked` means a puzzle can open it. `unavailable` means it belongs to a later phase.
- **Padlock_Icon**: The icon shown on every File_Item whose File_Status is not `unlocked`.
- **Notes_App**: The app that shows a text file in a Window.
- **Puzzle_Definition**: A plain object that describes one unlock puzzle (see Requirement 8).
- **Puzzle_Dialog**: The one reusable unlock-puzzle component, built on the Unlock_Dialog and driven by a Puzzle_Definition.
- **Unlock_Dialog**: The existing shared "Access Denied" dialog shell from Phase 1.
- **Lesson**: The 2 to 3 line explanation shown before a puzzle.
- **Output_Checker**: The pure function that decides if captured output matches a Puzzle_Definition's expected output.
- **Chapter_1_Puzzle**: The Puzzle_Definition for `mira_diary.txt`.
- **Diary_Entry**: The text of `mira_diary.txt`.
- **Lock_Break_Animation**: The short animation of a padlock breaking, shown on a successful unlock.
- **Success_Chime**: The synthesized soft chime from Phase 1.
- **Progress_Store**: The existing module that saves and loads progress in localStorage.
- **Calm_Mode**: The existing player setting that disables every scare and scary effect.
- **Scare_Gate**: The existing gate that blocks scares in Calm_Mode and within 3 seconds of a keystroke.
- **Wallpaper_Scare**: The new scare: the Wallpaper darkens slightly and a Toast appears.
- **Toast**: A small text notification shown above the System_Tray.
- **Shared_Controls**: The existing Calm Mode toggle and "Reset game" control.
- **Python_Runner**: The existing main-thread owner of the Python_Worker.
## Requirements
### Requirement 1: Desktop shell, wallpaper, and branding
**User Story:** As a player, I want a believable desktop after unlocking the laptop, so that the game feels like exploring a real computer.
#### Acceptance Criteria
1. WHEN the tutorial unlock succeeds, THE Game SHALL show the Desktop in place of the Placeholder_Desktop, after the existing lock screen fade.
2. WHEN the Game loads and the tutorial is complete, THE Game SHALL show the Desktop.
3. THE Desktop SHALL fill the viewport and show the Wallpaper as a dark blue gradient with original artwork stored under `assets/images`.
4. THE Desktop SHALL show the name "HalloWin" and the original HalloWin logo on the Start_Button, the Start_Menu, or both.
5. THE Desktop SHALL NOT contain any Microsoft logo, name, or branding, and SHALL NOT load any Microsoft asset.
6. THE Game SHALL no longer render the Placeholder_Desktop.
### Requirement 2: Desktop icons
**User Story:** As a player, I want desktop icons I can select and open, so that I can reach the apps.
#### Acceptance Criteria
1. THE Desktop SHALL show Desktop_Icons for File Explorer, Notes, and Recycle Bin in a grid that starts at the top-left corner and fills top to bottom, then left to right.
2. WHEN the player single clicks a Desktop_Icon, THE Desktop SHALL select that icon and clear any other selection.
3. WHEN the player double clicks a Desktop_Icon, THE Desktop SHALL open the matching app.
4. WHEN the player clicks the Desktop background, THE Desktop SHALL clear the icon selection.
5. THE Desktop_Icon grid SHALL be one Tab stop. WHILE it has focus, THE Up, Down, Left, and Right arrow keys SHALL move the selection to the neighbouring icon and stop at the grid edges.
6. WHILE a Desktop_Icon is selected and focused, WHEN the player presses Enter, THE Desktop SHALL open the matching app.
7. WHEN the player activates the Notes icon, THE Notes_App SHALL open an empty Notes Window titled "Notes" with the text "Nothing here yet."
8. WHEN the player activates the Recycle Bin icon, THE File_Explorer SHALL open a Window titled "Recycle Bin" that shows the text "Recycle Bin is empty."
9. WHEN the app for an icon already has an open Window, THE Desktop SHALL restore (if minimized) and focus that Window instead of opening another one.
### Requirement 3: Taskbar and System_Tray
**User Story:** As a player, I want a taskbar with a clock and open windows, so that I can switch between things.
#### Acceptance Criteria
1. THE Taskbar SHALL sit at the bottom of the viewport with the Start_Button and app icons centered horizontally.
2. WHEN a Window is open, THE Taskbar SHALL show one Task_Button for it with the Window title. THE Task_Button of the focused Window SHALL be marked as active.
3. WHEN the player activates a Task_Button, THE Window_Manager SHALL restore and focus its Window if it is minimized or not focused, and minimize it if it is focused.
4. THE System_Tray SHALL show the Clock with the current local time of day and the fixed date "Oct 31", and SHALL update the time at least once every 30 seconds.
5. THE System_Tray SHALL show the Calm_Indicator with an accessible name that states "Calm Mode on" or "Calm Mode off".
6. WHEN Calm_Mode changes, THE Calm_Indicator SHALL update within the same animation frame batch, without a page reload.
7. THE Clock SHALL NOT be announced by screen readers on each update.
### Requirement 4: Start_Menu
**User Story:** As a player, I want a start menu, so that I can open apps and story files.
#### Acceptance Criteria
1. WHEN the player activates the Start_Button, THE Start_Menu SHALL open above the Taskbar with rounded corners. WHEN it is already open, THE Start_Button SHALL close it.
2. THE Start_Menu SHALL show a grid of Pinned_Apps (File Explorer, Notes, Recycle Bin) and a "Recommended" section that lists `note.txt`, `mira_diary.txt`, `messages.db`, and `contacts.zip`.
3. THE Recommended entries for files that are not `unlocked` SHALL show the Padlock_Icon.
4. WHEN the player activates a Pinned_App or a Recommended entry, THE Start_Menu SHALL close and the Desktop SHALL open the matching app or file using the same rules as Requirement 7.
5. WHEN the player presses Escape while the Start_Menu is open, THE Start_Menu SHALL close and focus SHALL return to the Start_Button.
6. WHEN the player clicks outside the Start_Menu and outside the Start_Button, THE Start_Menu SHALL close.
7. WHILE the Start_Menu is open, THE Tab key SHALL cycle only through the Start_Menu controls, and the Start_Menu SHALL use the existing Focus_Trap.
8. THE Start_Menu SHALL contain the Shared_Controls, so that Calm Mode and "Reset game" stay reachable from the Desktop.
9. WHEN the player confirms "Reset game", THE Game SHALL restart at the Boot_Screen as in Phase 1.
### Requirement 5: Window manager (pointer)
**User Story:** As a player, I want to move and resize windows, so that I can arrange my work.
#### Acceptance Criteria
1. THE Window_Manager SHALL create Windows that are draggable by the title bar, resizable from the edges and corners, and have minimize, maximize, and close buttons.
2. THE Window_Model SHALL keep every non-maximized Window fully inside the Work_Area after any drag, resize, maximize restore, or viewport resize. WHEN the Work_Area is smaller than a Window's minimum size, THE Window_Model SHALL shrink the Window to the Work_Area.
3. THE Window_Model SHALL enforce a minimum Window size of 320 by 200 pixels, limited by the Work_Area.
4. WHEN a Window is opened, THE Window_Model SHALL place it on top, focused, at a cascaded position inside the Work_Area.
5. WHEN the player presses a pointer on a Window, THE Window_Model SHALL bring it to the top and focus it.
6. THE Window_Model SHALL keep the stacking order as a list of the open Window ids that is always a permutation: each open id appears exactly once and no closed id appears.
7. WHEN the player minimizes a Window, THE Window SHALL hide and keep its Task_Button, and THE Window_Model SHALL focus the topmost non-minimized Window, or nothing if there is none.
8. WHEN the player maximizes a Window, THE Window SHALL fill the Work_Area. WHEN the player maximizes it again, THE Window SHALL return to its previous size and position.
9. WHEN the player double clicks a title bar, THE Window_Manager SHALL toggle maximize.
10. WHEN the player closes a Window, THE Window_Model SHALL remove it, its Task_Button SHALL be removed, and focus SHALL move to the topmost non-minimized Window, or to the Desktop_Icon grid if none remain.
11. WHEN the viewport is resized, THE Window_Manager SHALL clamp every Window to the new Work_Area.
12. WHILE the player drags or resizes, THE Window_Manager SHALL use pointer capture so the drag ends cleanly when the pointer is released outside the browser window.
### Requirement 6: Window manager (keyboard) and dialogs
**User Story:** As a keyboard user, I want to do everything with windows without a mouse, and I want dialogs to stay modal.
#### Acceptance Criteria
1. THE title bar of every Window SHALL be focusable and SHALL expose the window controls (minimize, maximize, close) as buttons reachable by Tab.
2. WHILE a title bar has focus, WHEN the player presses Enter or Space, THE Window_Manager SHALL enter move mode and announce "Move mode. Use arrow keys to move, Shift plus arrow keys to resize, Enter to finish."
3. WHILE in move mode, THE arrow keys SHALL move the Window by 16 pixels, Shift plus arrow keys SHALL resize it by 16 pixels, and Enter or Escape SHALL leave move mode. THE Window_Model SHALL apply the same bounds rules as for pointer input.
4. WHILE a Window has focus, WHEN the player presses Escape outside move mode, THE Window_Manager SHALL NOT close the Window.
5. WHEN the player opens a Window, THE Window_Manager SHALL move focus into that Window (its first focusable content, or its title bar).
6. WHEN a Window is minimized or closed while it had focus, THE Window_Manager SHALL move focus as defined in Requirement 5.7 and 5.10, and SHALL NOT leave focus on a removed element.
7. WHILE the Unlock_Dialog is open, THE Window_Manager SHALL mark the Desktop, Taskbar, Start_Menu, and all Windows as inert and `aria-hidden`, SHALL ignore window shortcuts and pointer drags, and SHALL leave the existing Focus_Trap of the dialog unchanged.
8. WHEN the Unlock_Dialog closes, THE Game SHALL remove the inert state and return focus to the element that opened it. WHEN that element no longer exists, THE Game SHALL focus the Desktop_Icon grid.
9. THE Window_Manager SHALL announce "<title> opened", "<title> closed", "<title> minimized", and "<title> maximized" through the shared Live_Region.
### Requirement 7: File Explorer and file states
**User Story:** As a player, I want to browse Mira's folder and see which files are locked, so that I know what to solve next.
#### Acceptance Criteria
1. WHEN the player opens File Explorer, THE File_Explorer SHALL open a Window titled "File Explorer" that shows the Mira_Folder with the File_Items `mira_diary.txt`, `messages.db`, `contacts.zip`, and `note.txt`.
2. THE File_Explorer SHALL show for each File_Item its name and either the Padlock_Icon (File_Status `locked` or `unavailable`) or a file icon (`unlocked`). THE File_Explorer SHALL also expose the status in text, such as "locked" or "unlocked", for screen readers.
3. THE File_Status of `note.txt` SHALL be `unlocked`. THE File_Status of `mira_diary.txt` SHALL be `locked` until Chapter 1 is complete, and `unlocked` afterwards. THE File_Status of `messages.db` and `contacts.zip` SHALL be `unavailable`.
4. THE File_Explorer list SHALL be one Tab stop with arrow key navigation. Single click or arrow keys select an item, and double click or Enter opens it.
5. WHEN the player opens `note.txt`, THE Notes_App SHALL open a Window titled "note.txt" that shows Mira's note with the same lines as the Phase 1 Sticky_Note, and without the "OK, I'll help" button.
6. WHEN the player opens a `locked` File_Item, THE Game SHALL open the Unlock_Dialog with the Puzzle_Dialog for that file (Requirement 9).
7. WHEN the player opens an `unlocked` text File_Item, THE Notes_App SHALL open it in a Window titled with the file name.
8. WHEN the player opens an `unavailable` File_Item, THE Game SHALL show a locked dialog through the Unlock_Dialog shell that says "Not available yet", with one button to close it. THE Game SHALL NOT throw, and SHALL NOT open the Python_Runner UI.
9. WHEN the file is already open in a Window, THE Game SHALL focus that Window instead of opening a second one.
10. WHEN a File_Item has an unknown id or its puzzle is missing, THE Game SHALL treat it as `unavailable` and show the "Not available yet" dialog.
### Requirement 8: Reusable puzzle component
**User Story:** As a developer, I want one unlock-puzzle component driven by data, so that later chapters only add definitions.
#### Acceptance Criteria
1. THE Game SHALL provide ONE Puzzle_Dialog component that renders any Puzzle_Definition inside the Unlock_Dialog shell, with the title "Access Denied".
2. A Puzzle_Definition SHALL contain: `id`, `prompt`, `starterCode`, `expectedOutput`, `hints` (exactly 3 strings), and `successText`. It MAY contain `lesson` (1 to 3 strings), `wrongText`, and `fileId`.
3. THE Game SHALL provide a pure `validatePuzzleDefinition` function that returns a list of problems and does not throw for any input.
4. THE Puzzle_Dialog SHALL show, in this order: the "To unlock this file, solve the problem below." text, the Lesson (when present), the prompt, the code box with the starter code, the Run Code and Hint and Cancel buttons, a status line, a feedback area, and the hints.
5. THE Puzzle_Dialog SHALL reuse the Phase 1 code box behavior: Tab moves focus (never inserts a tab), Ctrl+Enter runs, and every keystroke is reported to the Scare_Gate.
6. THE Puzzle_Dialog SHALL reuse the Python_Runner, the Phase 1 loading, running, ready, and load-error states, and the Phase 1 feedback functions.
7. THE Hint button SHALL reveal hints one level at a time up to level 3, keep earlier hints visible, and announce each new hint, as in Phase 1.
8. THE Output_Checker SHALL be pure, SHALL take `(stdout, expectedOutput)`, SHALL remove exactly one trailing `\n` from the output, and SHALL compare the rest for exact equality with `expectedOutput`. IT SHALL return `{ correct: false }` for non-string input.
9. THE existing `checkAnswer(stdout)` SHALL keep its Phase 1 behavior and SHALL be implemented through the Output_Checker with the expected output "open".
10. THE Tutorial_Problem from Phase 1 SHOULD be rendered by the Puzzle_Dialog with a tutorial Puzzle_Definition. IF doing so changes any Phase 1 test result or Phase 1 behavior, THEN the Tutorial_Problem SHALL stay as it is and the reason SHALL be recorded in the tasks file.
11. WHEN the dialog is closed (Cancel or Escape) while a run is in progress, THE Puzzle_Dialog SHALL ignore the late result and SHALL NOT unlock anything.
12. WHERE no `onCancel` is given (the lock screen tutorial), THE Puzzle_Dialog SHALL NOT show the Cancel button and SHALL NOT close on Escape.
### Requirement 9: Access Denied dialog behavior
**User Story:** As a player, I want clear feedback when I try a locked file.
#### Acceptance Criteria
1. WHEN a locked File_Item is opened, THE Unlock_Dialog SHALL show the text "To unlock this file, solve the problem below." with the code box, "Run Code", "Hint", and "Cancel".
2. WHEN the dialog opens, THE Game SHALL focus the code box.
3. WHEN the player activates Cancel or presses Escape, THE dialog SHALL close, nothing SHALL change, and focus SHALL return as in Requirement 6.8.
4. WHEN the player reopens the same puzzle, THE code box SHALL show the starter code again and the saved hint level SHALL still apply.
5. THE dialog SHALL be usable at 1280x720 without clipping its buttons, with the page scrolling or the dialog body scrolling when content is taller than the viewport.
### Requirement 10: Chapter 1 puzzle
**User Story:** As a player, I want to learn `print` and variables by fixing Mira's broken script.
#### Acceptance Criteria
1. BEFORE the player can run code, THE Puzzle_Dialog SHALL show this Lesson (2 to 3 lines) inside the Access Denied dialog:
   "print() shows text on the screen."
   "A variable is a name that holds a value. Here, message holds Mira's last text."
   "Put the variable's name inside print(...), without quotation marks, and Python prints what it holds."
2. THE Chapter_1_Puzzle SHALL have the prompt "Mira's script is broken. Fill in the blank so it prints her last message." and the starter code:
   `message = "I think someone is following me"`
   `print(___)`
3. THE Chapter_1_Puzzle `expectedOutput` SHALL be `I think someone is following me`.
4. THE Chapter_1_Puzzle SHALL have exactly 3 hints, in this order: "The first line stores Mira's message in a variable called message.", "Replace ___ with the name of that variable. Do not use quotation marks.", and "print(message)".
5. THE Game SHALL validate the answer by OUTPUT only: `print(message)`, `print("I think someone is following me")`, and any other program whose captured output equals the expected output with at most one trailing newline SHALL pass. THE Game SHALL NOT inspect the source code.
6. WHEN the output does not match, THE Puzzle_Dialog SHALL show the Chapter 1 wrong text "That is not Mira's last message. The laptop stays locked." and keep the dialog open.
7. WHEN the code raises a Python error, runs past the time limit, or overflows the output cap, THE Puzzle_Dialog SHALL show the Phase 1 feedback text for that case (including the prefix "The laptop is resisting you." for errors) and keep the dialog open.
8. WHEN the code box still contains the unfilled `print(___)`, THE run SHALL produce a Python error and the Phase 1 error feedback.
### Requirement 11: Chapter 1 success and diary
**User Story:** As a player, I want a satisfying reward when I fix the script.
#### Acceptance Criteria
1. WHEN the Chapter_1_Puzzle is solved, THE Game SHALL set `chapter1Complete` in the Progress_Store, play the Lock_Break_Animation, and play the Success_Chime.
2. THE Success_Chime SHALL be synthesized with Web Audio, SHALL reuse the Phase 1 chime, and SHALL NOT use an audio file. IF audio is blocked or missing, THEN the unlock SHALL still complete.
3. WHILE Calm_Mode is on OR the browser reports `prefers-reduced-motion: reduce`, THE Lock_Break_Animation SHALL be replaced by a static "unlocked" state with no motion and no flicker.
4. AFTER the animation (or immediately in the reduced case, within 1.5 seconds in all cases), THE Unlock_Dialog SHALL close and THE Notes_App SHALL open a Window titled "mira_diary.txt" with the Diary_Entry.
5. THE Diary_Entry SHALL have 6 to 8 lines, SHALL be spooky and without gore, and SHALL only imply a threat. IT SHALL say that a coworker keeps messaging Mira late at night, that the username looks odd (`n_corvin`), and that she hid something "inside the computer" for whoever finds it. IT SHALL end with a hint to open `messages.db` next.
6. AFTER success, THE File_Explorer and the Start_Menu SHALL show `mira_diary.txt` as `unlocked`, and later opens SHALL go straight to the Notes_App without a dialog.
7. WHEN the page is reloaded, `mira_diary.txt` SHALL still be `unlocked`.
8. IF saving fails (storage blocked), THEN `mira_diary.txt` SHALL stay unlocked for the rest of the session.
9. THE Game SHALL announce "Access granted. mira_diary.txt is open." through the Live_Region.
### Requirement 12: Saved progress
**User Story:** As a player, I want my Chapter 1 progress to survive a refresh without losing my Phase 1 save.
#### Acceptance Criteria
1. THE Progress_Store SHALL increase `PROGRESS_VERSION` from 1 to 2 and add the boolean `chapter1Complete` (default `false`).
2. THE Progress_Store SHALL add the integer `chapter1HintLevel` (0 to 3, default 0) so the Chapter 1 hint level survives a refresh like the tutorial hint level does.
3. WHEN a saved version 1 object is valid, THE Progress_Store SHALL migrate it to version 2 and keep every existing field value.
4. THE migration function SHALL be pure and SHALL NOT throw for any input (invalid JSON, wrong types, missing fields, unknown versions, `null`, or a version newer than 2). Invalid input SHALL give default progress.
5. THE serialized progress SHALL contain only known fields with fixed key order, and a deserialize then serialize round trip SHALL be stable.
6. THE Progress_Store SHALL NOT save which Windows are open.
7. "Reset game" SHALL clear all progress, including `chapter1Complete` and `chapter1HintLevel`, and SHALL keep only `calmMode`.
8. THE existing Phase 1 progress tests SHALL be updated only where they hard-code version 1, and SHALL still check the same behavior.
### Requirement 13: Atmosphere scare
**User Story:** As a player, I want one small unsettling moment after I solve a puzzle, and no scare when I don't want one.
#### Acceptance Criteria
1. WHEN the Chapter_1_Puzzle is solved and the Notes Window with the Diary_Entry is open, THE Game SHALL try to fire the Wallpaper_Scare through the existing `fireScare` and Scare_Gate.
2. THE Wallpaper_Scare SHALL darken the Wallpaper slightly (an overlay of at most 40% opacity) and show a Toast with the exact text "1 new message from n_corvin". THE Toast SHALL contain only text.
3. THE Wallpaper_Scare SHALL NOT fire while Calm_Mode is on. THE Wallpaper_Scare SHALL NOT fire within 3 seconds after the last keystroke anywhere in the Game.
4. IF the Scare_Gate blocks the Wallpaper_Scare, THEN THE Game SHALL try once more after the 3 second typing window, and SHALL drop the scare if it is still blocked.
5. WHEN Calm_Mode is turned on while the Wallpaper_Scare is showing, THE Game SHALL remove the darkening and the Toast immediately.
6. THE Toast SHALL disappear by itself after 8 seconds, SHALL have a close button, and SHALL be announced through the Live_Region only when it is actually shown.
7. THE Wallpaper SHALL return to normal brightness when the Toast disappears.
8. THE Wallpaper_Scare SHALL fire at most once per solved puzzle and SHALL NOT fire on page reload.
9. WHILE `prefers-reduced-motion: reduce` is active, THE darkening SHALL happen without a transition.
### Requirement 14: Keyboard access, readability, and motion
**User Story:** As a player with different needs, I want the Desktop to be readable and usable by keyboard.
#### Acceptance Criteria
1. THE Desktop SHALL be fully usable with the keyboard: icons, Start_Button, Start_Menu, Task_Buttons, Window controls, File_Explorer, and dialogs.
2. EVERY interactive element SHALL have a visible focus indicator using the existing `--focus` color and an accessible name.
3. THE Desktop SHALL be readable and not clip essential controls at viewport sizes from 1280x720 to 1920x1080.
4. THE text on the Desktop, Taskbar, Start_Menu, and Windows SHALL have a contrast ratio of at least 4.5:1, and the body text SHALL be at least 16px (the Taskbar clock and icon labels at least 14px).
5. WHILE `prefers-reduced-motion: reduce` is active or Calm_Mode is on, THE Desktop SHALL NOT run window open, minimize, maximize, Start_Menu, or lock-break animations, and SHALL use instant changes.
6. THE Phase 1 Boot_Screen, Lock_Screen, Sticky_Note, tutorial, Calm Mode, saved progress, and Reset behavior SHALL keep working, and the whole Phase 1 test suite SHALL still pass.
### Requirement 15: Automated tests and structure
**User Story:** As a developer, I want the logic tested without a browser.
#### Acceptance Criteria
1. THE Window_Model, puzzle definitions and validation, Output_Checker, file status and unlock state, progress migration, icon grid navigation, clock formatting, and file open routing SHALL be pure modules with no DOM, Pyodide, or storage access, and SHALL be importable by `node --test`.
2. THE test suite SHALL include fast-check property tests for:
   a. window stacking order is always a permutation of the open window ids;
   b. window position and size stay inside the Work_Area after any sequence of operations;
   c. the focused window is always the topmost non-minimized open window, or none;
   d. maximize followed by restore returns the previous rectangle;
   e. progress migration never throws for any input and always returns valid version 2 progress;
   f. migrating a valid version 1 object keeps all its fields;
   g. `resetProgressObject` keeps only `calmMode`, including the new fields;
   h. for every string, the Output_Checker accepts it if and only if it equals the expected output or the expected output plus one `\n`;
   i. any program from a generated set of valid Python programs that print the expected text (through `message`, a literal, an f-string, string concatenation, or a trailing `\n`) is accepted, using the known output of each template;
   j. the arrow key navigation on the icon grid always returns an index inside the grid;
   k. Phase 1 Scare_Gate properties still hold for the Wallpaper_Scare: it never fires when Calm_Mode is on or within 3 seconds of a keystroke.
3. THE tests SHALL also include example-based unit tests for the Chapter_1_Puzzle definition, the Diary_Entry line count, file statuses, "Not available yet" routing for unknown and later-phase files, and clock text.
4. EACH property test SHALL be in its own file under `tests/`, with `numRuns` of at least 100.
5. THE project SHALL keep one file per app (`explorer.js`, `notes.js`) plus `windowManager.js`, under the folder structure of `project-rules.md`.
### Requirement 16: Documentation
**User Story:** As a maintainer or judge, I want the docs to match the game.
#### Acceptance Criteria
1. THE README SHALL describe Phase 2 features, list the new files, and keep the credits section accurate for the wallpaper artwork and the chime.
2. THE project SHALL include `docs/manual-qa.md` with manual checks for: desktop icons, Start_Menu, window drag, resize, minimize, maximize, and close, keyboard-only use, dialog focus trap with windows open, locked and unavailable files, Chapter 1 happy path and each failure path, refresh persistence, reset, Calm Mode, reduced motion, the Wallpaper_Scare gate, and viewport sizes 1280x720 and 1920x1080.
## Out of Scope
Chapters 2 to 6, the Mail app, the Browser app, Task Manager, remote-login "ghost" scares, the ending choice, and sound files.
