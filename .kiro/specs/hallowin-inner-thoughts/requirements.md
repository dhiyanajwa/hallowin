# Requirements Document

## Introduction

This feature adds the player character's inner thoughts to "Searching for the Developer That Doesn't Exist" (HalloWin). A thought is a short italic line that appears after the player discovers a clue and says what the clue means for the story.

- Each thought shows once per save as a Thought_Bubble at the bottom center of the Desktop, above the Taskbar and away from the bottom-right toasts.
- Every shown thought is also collected in a new, always-unlocked file `thoughts.txt` in the File_Explorer, which opens a Notes window that lists the thoughts shown so far.
- Thoughts are story, not scares. Calm_Mode does not hide them. They wait while a Desktop_Dialog is open, while the player is typing, or while the page is hidden. They read the Scare_Gate `isTyping()` only, and they read page visibility through an injected Visibility_Source. A visible Thought_Bubble does not time out while the page is hidden.
- Three story texts change so that the ARG clues line up with the thoughts: the last line of the Chapter 1 diary, a new last line in `note.txt`, and a new line in the Console_Message.
- Saved progress moves to version 6 with a new `shownThoughtIds` field. Older saves get their already-earned thoughts in `thoughts.txt` without bubbles.

Phases 1 to 3, the ARG layer, the full screen toggle, and Chapters 2 to 6 with the endings are done. This feature reuses their patterns and changes existing modules only by adding to them:

- a frozen, data-driven catalog in a pure leaf module, like the Quest_Catalog in `src/game/quests.js`;
- a pure reducer and a thin DOM shell, like the Quest_Engine (`src/game/questEngine.js`) and the Quest_Notifier (`src/os/questNotifier.js`);
- the existing Desktop callbacks of `mountDesktop` in `src/os/desktop.js`: `onDesktopShown` (reported through `markShown()`), `onDiaryOpenedAfterSolve`, `onFileOpenedAfterSolve(fileId)`, `onDialogOpen`, `onDialogClose`, and `onEndingChosen(choice)`, wired in `src/main.js`;
- the Scare_Gate `isTyping()` from `createScareGate` in `src/game/scares.js`, read only;
- the shared Live_Region (`getSharedLiveRegion` in `src/game/liveRegion.js`);
- the Notes renderer `renderNotes` in `src/apps/notes.js` and the File_Explorer `renderExplorer` in `src/apps/explorer.js`;
- the File_Catalog in `src/game/files.js`, with a separate list for the new file, as `LATE_FILES` did;
- the Progress_Store in `src/game/progress.js`: `PROGRESS_VERSION`, `PROGRESS_KEYS`, migration, `mergeProgress`, `updateProgress`, and `resetProgressObject`.

These existing behaviors change on purpose. They are the only non-additive changes:

- The last line of `DIARY_LINES` in `src/chapters/chapter1.js` changes from "They took my name off the team page. vellum-labs/team" to "They took my name off our team page. If you need proof I existed, it's still there: /vellum-labs/team".
- `NOTE_LINES` in `src/apps/notes.js` gains a ninth and last line, "P.S. Not everything I left is on the screen.". The Sticky_Note on the Lock_Screen and the `note.txt` Notes window both show it.
- `CONSOLE_LINES` in `src/game/devConsole.js` gains the line "I'm not where they think I am." directly before "— M", so the Console_Message has four lines.
- `PROGRESS_VERSION` goes from 5 to 6, and `PROGRESS_KEYS` gains `shownThoughtIds` directly after `shownQuestIds`.
- The File_Explorer lists nine files: the eight Story_Files with `thoughts.txt` inserted directly after `note.txt`.
- `src/game/progress.js` imports the new pure thought catalog module in addition to `./quests.js`, so that `shownThoughtIds` keeps catalog ids only and older saves can be caught up inside the pure migration. This is the same dependency pattern progress.js already uses for `QUEST_IDS`.

Requirement 14 lists every existing test file that must change and the only kinds of edit allowed. Every other spec stays unchanged.

The project rules in `.kiro/steering/project-rules.md` apply:

- No Microsoft logos, names, or branding. Original assets only. This spec says "Notes window", never the Microsoft product name for a text editor.
- Puzzles are still checked by program OUTPUT. This feature adds no puzzle.
- No scares while the player is typing. Calm_Mode disables every scare. Thoughts are not scares, so Calm_Mode does not hide them, but they still wait while the player types.
- Every locked item opens through the shared "Access Denied" dialog. `thoughts.txt` is never locked.
- Progress is saved in localStorage, with "Reset game".
- Murder is only implied through files and messages. Nothing is graphic.
- No new sound, image, or font files.

Strings shown in double quotes in this document are exact, user-facing text, unless an acceptance criterion marks them as proposed wording. Proposed wording may be changed during review without changing the rest of the criterion. Timing constants are exact values that tests check with a fake clock.

### Findings from the codebase that shape these requirements

- The given text of `t-diary` contains the word "watching", which is in the `THREAT_WORDS` list of `tests/quests.chapters.test.js`. The thought texts must stay exactly as given, so the Thought_Threat_Words list (Glossary) is that list without "watching". The thought describes what happened to Mira and is not a threat to the player.
- The texts of `t-messages` and `t-contacts` contain the expected outputs of the Chapter 2 and Chapter 3 puzzles ("n_corvin" and "Daniel Corvin"). Both thoughts trigger only after that puzzle is solved and its reward is open. "No puzzle answer in any text" therefore means: no thought contains the Answer_Code of any puzzle, and no thought contains the Answer_Text of a puzzle that is still unsolved when the thought can first trigger (Requirement 13).
- No player-visible text in the game or on the team page currently contains "F12" or "console". The word "console" appears only in code comments, identifiers, `README.md`, and `docs/manual-qa.md`, which are not player-visible. The existing window move help `MOVE_MODE_TEXT` in `src/os/windowManager.js` names keys ("Shift", "Enter") for keyboard and screen reader users. The rule "name no key" therefore applies to the Story_Texts (Glossary), and the rule "no F12, no console" applies to all Player_Visible_Text (Requirement 11).
- `routeOpen` in `src/game/files.js` must keep returning `unavailable` for ids outside the File_Catalog, because `tests/files.route.property.test.js` checks that for every id outside `FILES`. The Desktop therefore opens `thoughts.txt` itself, before it calls `routeOpen`.
- Chapter flags are saved before the reward window opens (the Lock_Break_Animation lasts at most 1.2 seconds). A saved chapter flag is the only evidence in a version 1 to 5 save that the reward opened. The Catch_Up_Rule treats a saved flag as "the reward opened" (Requirement 8).
- The Quest_Notifier saves `shownQuestIds` when a Quest_Toast starts showing. A reload during the 1 second Thought_Delay, or during a hold, would lose a pending thought for good, because the after-solve callbacks fire only from a Success_Flow. Requirement 8 adds a Desktop_Shown catch-up for version 6 saves so that such a thought shows on the next load.
- On a GitHub Pages project site, the Site_Base is `https://<owner>.github.io/<repo>/`. The existing workflow `.github/workflows/pages.yml` copies `vellum-labs/` into the published site, and GitHub Pages serves `team.html` for the path without the suffix. The diary text "/vellum-labs/team" starts with a slash. The player is meant to add the path to the game's own address; the host root (`https://<owner>.github.io/vellum-labs/team`) is outside the repository site and is not covered by this feature.

## Glossary

- **Game**: The whole HalloWin browser application.
- **Desktop**: The desktop screen created by `mountDesktop` in `src/os/desktop.js`.
- **Desktop_Shown_Event**: The existing moment the Desktop becomes visible, reported once per Desktop through `markShown()` and the `onDesktopShown` callback.
- **Diary_Event**: The existing `onDiaryOpenedAfterSolve` callback, called once when the Chapter 1 Success_Flow opens `mira_diary.txt`.
- **File_Event**: The existing `onFileOpenedAfterSolve(fileId)` callback, called once when a Chapter 2 to 6 Success_Flow opens its reward window, with the file id `messages.db`, `contacts.zip`, `Private/`, `door_log.csv`, or `trace.exe`.
- **Ending_Event**: The existing `onEndingChosen(choice)` callback, called once per choice with `"A"` or `"B"`.
- **Success_Flow**: The existing Desktop steps after a correct puzzle run: save, Lock_Break_Animation, Success_Chime, dialog close, reward window, quest callback, and the optional scare or Countdown request.
- **Desktop_Dialog**: Any dialog the Desktop reports through its `onDialogOpen` and `onDialogClose` callbacks: the Puzzle_Dialog, the Not_Available_Dialog, the Ending_Choice_Dialog, and the Ending_B_Screen.
- **Taskbar**: The existing bar along the bottom of the Desktop (`src/os/taskbar.js`), `TASKBAR_PX` (48) pixels high.
- **Toast_Host**: The existing `.desktop__toasts` element at the bottom right of the Desktop, which holds Atmosphere Toasts and Quest_Toasts.
- **Toast_Area**: The screen rectangle the Toast_Host can cover: from 12 pixels inside the right edge of the viewport, 440 pixels wide, from the top of the Taskbar upward.
- **Toast**: The existing text notification element with the class `toast`, inside the Toast_Host.
- **Quest_Toast**: One notification shown by the existing Quest_Notifier.
- **Window_Manager**: The existing module `src/os/windowManager.js`.
- **File_Explorer**: The existing app in `src/apps/explorer.js`, which lists Mira's folder with a status per file.
- **Start_Menu**: The existing Start menu (`src/os/startMenu.js`). Its Recommended section lists exactly `note.txt`, `mira_diary.txt`, `messages.db`, and `contacts.zip`.
- **File_Catalog**: The module `src/game/files.js`: `FILES`, `LATE_FILES`, `chapterLevel`, `getFileStatus`, `routeOpen`, `prerequisiteLine`, `listFiles`, `listStoryFiles`, and the additions of this feature.
- **Story_Files**: The existing eight files returned by `listStoryFiles`: `mira_diary.txt`, `messages.db`, `contacts.zip`, `note.txt`, `Private/`, `door_log.csv`, `trace.exe`, and `send_evidence.exe`, in that order.
- **Thoughts_File**: The new file `thoughts.txt`, with kind `text`, no puzzle, and no chapter. The Thoughts_File is never locked.
- **Explorer_Files**: The Story_Files with the Thoughts_File inserted directly after `note.txt`: nine files in total.
- **Notes_Renderer**: The existing function `renderNotes` in `src/apps/notes.js`.
- **Thoughts_Window**: The Notes window with the title "thoughts.txt" and the window id `file:thoughts.txt`, rendered by the Notes_Renderer in the Thought_Voice.
- **Thought_Voice**: The italic text style of thoughts, used by the Thought_Bubble and the Thoughts_Window, distinct from the Toast style.
- **Live_Region**: The existing shared `#live-region` element wrapped by `getSharedLiveRegion`.
- **Scare_Gate**: The existing gate from `createScareGate` in `src/game/scares.js`.
- **Typing_Window**: The existing 3000 millisecond window after a keystroke (`TYPING_WINDOW_MS`) during which the Scare_Gate `isTyping()` returns `true`.
- **Calm_Mode**: The existing player setting that disables every scare.
- **Reduced_Motion**: The browser state where `prefers-reduced-motion: reduce` matches.
- **Thought**: One entry of the Thought_Catalog: a unique `id`, exactly one of a Thought_Trigger or a Leader id (`after`), and a `text`.
- **Thought_Catalog**: The new frozen list of the twelve Thoughts, in a new pure module with no imports (proposed path `src/game/thoughts.js`).
- **Thought_Trigger**: The event that queues a Trigger_Thought: `desktopShown`, `diaryOpenedAfterSolve`, or `fileOpenedAfterSolve` with a `fileId`.
- **Trigger_Thought**: A Thought with a Thought_Trigger.
- **Follower_Thought**: A Thought with an `after` field. It is queued when its Leader's Thought_Bubble closes.
- **Leader**: The Thought named by a Follower_Thought's `after` field.
- **Thought_Engine**: The new pure reducer that owns the thought queue, the holds, and the timing (proposed path `src/game/thoughtEngine.js`). It has no DOM, storage, or real timer access.
- **Thought_Bubble**: The new DOM element that shows one Thought at a time, and the DOM shell that drives it from the Thought_Engine (proposed path `src/os/thoughtBubble.js`).
- **Thought_Queue**: The ordered list of Thoughts waiting to show, oldest first.
- **Due_Time**: The earliest time a queued Thought may start: Thought_Delay after its Thought_Trigger for a Trigger_Thought, or Thought_Gap after its Leader's Thought_Bubble closed for a Follower_Thought.
- **Thought_Delay**: 1000 milliseconds, from a Thought_Trigger to the Due_Time of its Trigger_Thought.
- **Thought_Gap**: 1000 milliseconds, the least time between the close of one Thought_Bubble and the start of the next.
- **Thought_Visible_Time**: 7000 milliseconds, how long a visible Thought_Bubble stays without a Bubble_Pause.
- **Bubble_Pause**: A state that pauses the Thought_Visible_Time of a visible Thought_Bubble: the pointer is over the Thought_Bubble, focus is inside the Thought_Bubble, or Page_Hidden applies.
- **Thought_Fade**: The opacity transition of the Thought_Bubble, 300 milliseconds (proposed), used only outside Calm_Mode and Reduced_Motion.
- **Typing_Recheck**: 250 milliseconds, the longest time between two `isTyping()` checks while typing is the only reason a due Thought waits. Typing_Recheck is a check interval, not a deadline: it never makes a Thought start while a Thought_Hold applies.
- **Page_Hidden**: The state in which the Visibility_Source reports the page as hidden. In the browser this is the state where `document.visibilityState` is `"hidden"`.
- **Visibility_Source**: The page visibility dependency injected into the Thought_Bubble: an `isPageHidden()` function that returns `true` during Page_Hidden, and a subscription that reports each `visibilitychange`. `src/main.js` builds the browser Visibility_Source, and tests pass a fake one.
- **Thought_Hold**: A state in which no Thought_Bubble starts: a Desktop_Dialog is open, the Scare_Gate `isTyping()` returns `true`, or Page_Hidden applies.
- **Shown_Thought_Ids**: The new saved progress field `shownThoughtIds`: the ids of the Thoughts already shown or recorded, oldest first.
- **Earliest_Level**: For each Thought, the Chapter_Level at which the Thought can first trigger, as listed in Requirement 1.
- **Chapter_Level**: The existing `chapterLevel` rule of the File_Catalog: the largest N from 0 to 6 such that `chapter1Complete` to `chapterNComplete` all read as exactly `true`.
- **Catch_Up_Condition**: For each Thought, the condition on a saved Progress that counts as "the trigger of this Thought already happened", as listed in Requirement 8.
- **Catch_Up_Ids**: The ids of every Thought whose Catch_Up_Condition holds for a Progress, in Thought_Catalog order.
- **Progress**: A progress object as loaded by the Progress_Store, or any other value passed in its place.
- **Progress_Store**: The existing module `src/game/progress.js`.
- **Desktop_Fields**: The existing progress fields the Desktop owns and saves (`DESKTOP_FIELDS` in `src/os/desktop.js`).
- **Diary_Lines**: The existing `DIARY_LINES` in `src/chapters/chapter1.js`.
- **Note_Lines**: The existing `NOTE_LINES` in `src/apps/notes.js`, shown by the Sticky_Note on the Lock_Screen and by the `note.txt` Notes window.
- **Console_Message**: The existing `CONSOLE_LINES` in `src/game/devConsole.js`, logged once per page load by `logConsoleMessage`.
- **Team_Page**: The existing fictional Vellum Labs page `vellum-labs/team.html`.
- **Pages_Workflow**: The existing GitHub Actions workflow `.github/workflows/pages.yml`.
- **Site_Base**: The address of the published game on GitHub Pages, `https://<owner>.github.io/<repo>/`.
- **Puzzle_Definition**: The existing puzzle objects `CHAPTER1_PUZZLE` to `CHAPTER6_PUZZLE`.
- **Answer_Code**: The last hint of a Puzzle_Definition, which is the solved line of code (for example "print(message)").
- **Answer_Text**: The `expectedOutput` of a Puzzle_Definition.
- **Story_Texts**: The Thought texts, the Thoughts_Window empty-state text, the Diary_Lines, the Note_Lines, the Console_Message lines, and the visible text of the Thought_Bubble.
- **Player_Visible_Text**: Every string the Game shows or announces to the player, the Console_Message, and the visible text of the Team_Page. Code comments, identifiers, `README.md`, and `docs/manual-qa.md` are not Player_Visible_Text.
- **Brand_Words**: The Microsoft product name list of `tests/quests.test.js` plus "notepad".
- **Dark_Words**: The gore word list `DARK_WORDS` of `tests/quests.test.js`.
- **Thought_Threat_Words**: The `THREAT_WORDS` list of `tests/quests.chapters.test.js` without "watching": "threat", "hurt", "revenge", "punish", "warn", "hunt".
- **Test_Suite**: All tests under `tests/`, run with `npm test` (`node --test`).

## Requirements

### Requirement 1: Thought catalog

**User Story:** As a developer, I want the thoughts as frozen data, so that the texts and their order are easy to read, test, and change.

#### Acceptance Criteria

1. THE Thought_Catalog SHALL contain exactly these twelve Thoughts, in this order, with these exact texts, triggers, Leaders, and Earliest_Levels:

   | id | Thought_Trigger or Leader | Earliest_Level | text |
   |---|---|---|---|
   | `t-desktop` | trigger `desktopShown` | 0 | Someone's laptop, still logged in. Nobody's touched it in a year... except someone has. |
   | `t-diary` | trigger `diaryOpenedAfterSolve` | 1 | She knew someone was watching her. And she hid something "inside the computer." For whoever found it. For me? |
   | `t-teamlink` | after `t-diary` | 1 | /vellum-labs/team... that's part of a web address. The page might be on this same site. |
   | `t-messages` | trigger `fileOpenedAfterSolve` `messages.db` | 2 | nivroc_n backwards is n_corvin. The same name that just messaged me. That's not a coincidence. |
   | `t-underneath` | after `t-messages` | 2 | Developers never trust what's on the screen. They look underneath. |
   | `t-contacts` | trigger `fileOpenedAfterSolve` `contacts.zip` | 3 | Daniel Corvin never replied. And her own card is blank, like someone erased her. |
   | `t-checkaddress` | after `t-contacts` | 3 | A blank card, just like she said about the team page. I should check that address from her diary. |
   | `t-private` | trigger `fileOpenedAfterSolve` `Private/` | 4 | She made this in June. The pitch was in September. It was hers first. He took it. |
   | `t-lookdeeper` | after `t-private` | 4 | Where would a developer hide something? Not in a file... in the page itself. |
   | `t-doorlog` | trigger `fileOpenedAfterSolve` `door_log.csv` | 5 | Someone came in at 11:47. Her window opened at 11:49. She didn't wait for them. She got out. |
   | `t-trace` | trigger `fileOpenedAfterSolve` `trace.exe` | 6 | Every login comes from her laptop. The last one is today. She's still out there. |
   | `t-choice` | after `t-trace` | 6 | I could send all of this. Or close the laptop and pretend I never saw any of it. |

2. THE Thought_Catalog SHALL store each text exactly as listed in Requirement 1.1, with ASCII apostrophes, three ASCII periods for each ellipsis, and the two ASCII double quote characters around `inside the computer.` in the `t-diary` text.
3. THE Thought_Catalog SHALL give every Thought a unique non-empty `id`, exactly one of a Thought_Trigger or an `after` field, and a non-empty `text`.
4. THE Thought_Catalog SHALL name in each `after` field a Trigger_Thought that comes earlier in the catalog, and SHALL give each Leader at most one Follower_Thought.
5. THE Thought_Catalog SHALL be deep-frozen, and SHALL export the ordered list of Thought ids for the Progress_Store.
6. THE Thought_Catalog module SHALL import nothing and SHALL have no DOM, storage, or timer access, so that `node --test` can import the module.
7. THE Thought_Catalog SHALL provide a validation function that returns one message per problem and an empty list for a valid Thought, and that returns a result without throwing for any input, including non-objects, unknown trigger types, missing `fileId`, and objects with throwing getters.
8. THE Thought_Catalog SHALL pass its own validation function for every Thought.

### Requirement 2: Thought queue and timing

**User Story:** As a player, I want each thought to appear shortly after I discover its clue, one at a time and in order, so that I can follow the story.

#### Acceptance Criteria

1. WHEN the Desktop_Shown_Event occurs, THE Thought_Engine SHALL queue `t-desktop` with a Due_Time of the event time plus Thought_Delay.
2. WHEN the Diary_Event occurs, THE Thought_Engine SHALL queue `t-diary` with a Due_Time of the event time plus Thought_Delay.
3. WHEN the File_Event occurs with a file id named by a `fileOpenedAfterSolve` Thought_Trigger, THE Thought_Engine SHALL queue that Trigger_Thought with a Due_Time of the event time plus Thought_Delay.
4. WHEN the File_Event occurs with any other value, THE Thought_Engine SHALL queue no Thought.
5. IF a Thought is in Shown_Thought_Ids, in the Thought_Queue, or in the visible Thought_Bubble, THEN THE Thought_Engine SHALL ignore a new Thought_Trigger for that Thought.
6. WHEN a Leader's Thought_Bubble closes, THE Thought_Engine SHALL place the Leader's Follower_Thought at the front of the Thought_Queue with a Due_Time of the close time plus Thought_Gap, unless the Follower_Thought is already in Shown_Thought_Ids.
7. THE Thought_Engine SHALL start the first Thought of the Thought_Queue at the earliest time at which all of these hold: the time is at or after the Thought's Due_Time, the time is at least Thought_Gap after the previous Thought_Bubble closed, no Thought_Bubble is visible, and no Thought_Hold applies.
8. THE Thought_Engine SHALL start each Thought no later than Typing_Recheck after the earliest time of Requirement 2.7.
9. THE Thought_Engine SHALL use Typing_Recheck only as the longest time between two checks of the typing state, and SHALL start no Thought because Typing_Recheck has passed.
10. WHILE a Thought_Hold applies, THE Thought_Engine SHALL keep every due Thought waiting in the Thought_Queue with no time limit, and SHALL start the first queued Thought only after every Thought_Hold has ended.
11. THE Thought_Engine SHALL show at most one Thought_Bubble at a time, and SHALL start queued Thoughts in Thought_Queue order (first in, first out, with Follower_Thoughts placed at the front by Requirement 2.6).
12. WHEN a Thought starts showing, THE Thought_Engine SHALL add the Thought's id to the end of Shown_Thought_Ids, and THE Thought_Bubble SHALL save Shown_Thought_Ids through `updateProgress` at once.
13. THE Thought_Engine SHALL show each Thought at most once per save, across reloads and new Desktops.
14. WHEN the Ending_Event occurs while `t-choice` is queued and has not started, THE Thought_Engine SHALL remove `t-choice` from the Thought_Queue and add `t-choice` to Shown_Thought_Ids without a Thought_Bubble, so that `t-choice` is listed in the Thoughts_Window and never shows after the choice is made.
15. THE Thought_Engine SHALL be a pure module with no DOM, storage, or real timer access, SHALL take the current time, the typing state, and the Page_Hidden state as inputs, SHALL report the next time it needs to be woken, and SHALL return a result without throwing for any sequence of events.

### Requirement 3: Holds

**User Story:** As a player, I want thoughts to wait while I am in a dialog, typing code, or away from the game's tab, so that they never interrupt me and I never miss one.

#### Acceptance Criteria

1. WHILE a Desktop_Dialog is open, THE Thought_Engine SHALL start no Thought_Bubble.
2. WHILE the Scare_Gate `isTyping()` returns `true`, THE Thought_Engine SHALL start no Thought_Bubble.
3. WHILE Page_Hidden applies, THE Thought_Engine SHALL start no Thought_Bubble.
4. WHEN a Desktop_Dialog opens while a Thought_Bubble is visible, THE Thought_Bubble SHALL close at once with no fade-out, and the close SHALL count as the Thought_Bubble's close for Requirement 2.6 and Requirement 2.7.
5. WHEN a Thought_Bubble closes by Requirement 3.4, THE Thought_Engine SHALL keep the Thought's id in Shown_Thought_Ids and SHALL discard the Thought as a bubble for good, so that the Thought never starts as a Thought_Bubble again in the same save, including after the Desktop_Dialog closes, after a reload, and after the Desktop_Shown catch-up of Requirement 8.7.
6. WHEN a Thought_Bubble closes by Requirement 3.4, THE Thoughts_Window SHALL keep listing the Thought's text at its position in Shown_Thought_Ids.
7. WHEN a Leader's Thought_Bubble closes by Requirement 3.4, THE Thought_Engine SHALL place the Leader's Follower_Thought at the front of the Thought_Queue by Requirement 2.6, with a Due_Time of the forced close time plus Thought_Gap, so that the Follower_Thought starts by Requirement 2.7 after the Desktop_Dialog has closed.
8. WHEN a Desktop_Dialog opens during the fade-out of a Thought_Bubble, THE Thought_Bubble SHALL remove the fading element at once, and the close time SHALL stay the moment the fade-out started.
9. WHEN a keystroke starts the Typing_Window while a Thought_Bubble is visible, THE Thought_Bubble SHALL stay visible.
10. WHEN Page_Hidden starts while a Thought_Bubble is visible, THE Thought_Bubble SHALL stay visible, with its Thought_Visible_Time paused by Requirement 4.3.
11. WHEN the last Thought_Hold ends, THE Thought_Engine SHALL start the first queued Thought by the rules of Requirement 2.7 and Requirement 2.8.
12. WHEN Page_Hidden ends, THE Thought_Engine SHALL keep the Due_Time of every queued Thought unchanged and SHALL add no extra delay beyond the rules of Requirement 2.7.
13. WHILE typing is the only Thought_Hold and a queued Thought is past its Due_Time, THE Thought_Bubble SHALL call `isTyping()` at least once every Typing_Recheck.
14. IF `isTyping()` throws, THEN THE Thought_Bubble SHALL treat the player as typing.
15. THE Thought_Bubble SHALL read Page_Hidden only through the injected Visibility_Source, and SHALL read no `document.visibilityState` and add no `visibilitychange` listener of its own.
16. WHEN the Visibility_Source reports a visibility change, THE Thought_Bubble SHALL pass the new Page_Hidden state and the current time to the Thought_Engine at once.
17. IF `isPageHidden()` throws, THEN THE Thought_Bubble SHALL treat the page as visible, so that a broken Visibility_Source can neither block Thoughts nor stop a visible Thought_Bubble from closing.
18. THE Thought_Bubble SHALL read only `isTyping()` from the Scare_Gate, and SHALL call no `canFire`, `fireScare`, `registerScare`, or `noteKeystroke`.
19. THE Thought_Engine SHALL treat Calm_Mode, Reduced_Motion, a visible Toast, and a visible Quest_Toast as no Thought_Hold.

### Requirement 4: Thought bubble display and dismiss

**User Story:** As a player, I want a thought to stay long enough to read, and to go away when I am done, so that it never gets in my way.

#### Acceptance Criteria

1. WHEN a Thought starts, THE Thought_Bubble SHALL show the Thought's text exactly, in the Thought_Voice, without moving focus.
2. WHEN Thought_Visible_Time has passed with no Bubble_Pause since the later of the Thought_Bubble's appearance and the end of its last Bubble_Pause, THE Thought_Bubble SHALL close.
3. WHILE a Bubble_Pause applies (the pointer is over the Thought_Bubble, focus is inside the Thought_Bubble, or Page_Hidden applies), THE Thought_Bubble SHALL stay visible and SHALL let no Thought_Visible_Time pass.
4. WHEN the last Bubble_Pause ends, including when the page becomes visible again while neither the pointer nor focus is in the Thought_Bubble, THE Thought_Bubble SHALL start a new full Thought_Visible_Time, not the time that remained before the Bubble_Pause.
5. WHEN the player clicks the Thought_Bubble, THE Thought_Bubble SHALL close.
6. WHEN the player presses Enter or Escape while focus is inside the Thought_Bubble, THE Thought_Bubble SHALL close.
7. WHEN a Thought_Bubble that holds focus closes, THE Thought_Bubble SHALL return focus to the element that had focus before it, or to the Desktop icon grid when that element no longer exists.
8. WHILE neither Calm_Mode nor Reduced_Motion is active, THE Thought_Bubble SHALL fade in and fade out with the Thought_Fade, apart from the immediate close of Requirement 3.4, and the close time SHALL be the moment the fade-out starts.
9. WHILE Calm_Mode or Reduced_Motion is active, THE Thought_Bubble SHALL appear and disappear at once, with no transition or animation.
10. WHILE Calm_Mode is on, THE Thought_Bubble SHALL keep showing Thoughts by the same rules as outside Calm_Mode.
11. WHEN a Thought starts, THE Thought_Bubble SHALL announce the Thought's text exactly once through the shared Live_Region.
12. THE Thought_Bubble SHALL not be a live region itself, so that each Thought is announced once.
13. THE Thought_Bubble SHALL show text only, with no image, icon file, or link.
14. WHEN the Desktop is destroyed or the player confirms "Reset game", THE Thought_Bubble SHALL remove the visible Thought_Bubble, cancel every timer, remove its listeners, end its Visibility_Source subscription, and save nothing afterward.

### Requirement 5: Thought bubble layout and accessibility

**User Story:** As a player, I want thoughts in their own quiet place on the screen, so that I can tell them apart from notifications.

#### Acceptance Criteria

1. THE Thought_Bubble SHALL be horizontally centered on the Desktop, within 1 pixel.
2. THE Thought_Bubble SHALL keep its bottom edge at least 12 pixels above the top of the Taskbar.
3. THE Thought_Bubble SHALL stay outside the Toast_Area at every viewport size from 1280x720 to 1920x1080, with at least 16 pixels between the Thought_Bubble and the left edge of the Toast_Area.
4. THE Thought_Bubble SHALL be drawn above the Desktop windows and below the `#dialog-layer`.
5. THE Thought_Bubble SHALL be a separate element outside the Toast_Host, without the `toast` class, so that the Atmosphere single toast slot and the Quest_Notifier are unchanged.
6. THE Thought_Bubble SHALL show its text in italics at 16px or larger, with a contrast ratio of at least 4.5:1 against its background.
7. THE Thought_Bubble SHALL look quieter than a Toast: no title line, no close button, and no notification sound.
8. WHILE a Thought_Bubble is visible, THE Thought_Bubble SHALL be reachable with the Tab key and SHALL have an accessible name that contains the Thought's text.
9. THE Thought_Bubble SHALL wrap long text inside its width, so that every Thought text is fully visible at 1280x720.

### Requirement 6: thoughts.txt

**User Story:** As a player, I want to reread every thought I have had, so that I can piece the story together.

#### Acceptance Criteria

1. THE File_Catalog SHALL add the Thoughts_File in a separate frozen entry, with the id and name `thoughts.txt`, kind `text`, no puzzle id, and no chapter.
2. THE File_Catalog SHALL keep `FILES`, `LATE_FILES`, `listFiles`, `listStoryFiles`, `getFileStatus`, `routeOpen`, and `prerequisiteLine` returning exactly their existing results for every input, including the input `"thoughts.txt"`.
3. THE File_Catalog SHALL provide a pure function that returns the Explorer_Files, each with its status for a given Progress, with the Thoughts_File `unlocked` for every Progress value, and that returns a result without throwing for any input.
4. THE Desktop SHALL pass the Explorer_Files to the File_Explorer when the File_Explorer opens and on every file state refresh, so that the File_Explorer lists nine files with `thoughts.txt` directly after `note.txt`.
5. THE Start_Menu SHALL keep its Recommended section unchanged, with exactly `note.txt`, `mira_diary.txt`, `messages.db`, and `contacts.zip`.
6. WHEN the player opens `thoughts.txt` from the File_Explorer or through `openFile("thoughts.txt")`, THE Desktop SHALL open the Thoughts_Window, or focus the Thoughts_Window if it is already open, with no puzzle, no Unlock_Dialog, and no call to `routeOpen`.
7. THE Thoughts_Window SHALL list the text of every Thought in Shown_Thought_Ids of the session, one line per Thought, in Shown_Thought_Ids order (oldest first), in the Thought_Voice.
8. WHILE Shown_Thought_Ids is empty, THE Thoughts_Window SHALL show the single line "Nothing yet.".
9. WHEN a Thought starts showing or is recorded without a bubble while the Thoughts_Window is open, THE Thoughts_Window SHALL add the Thought's line at the end without moving focus.
10. WHEN the player opens the Thoughts_Window, THE Desktop SHALL call no `onFileOpenedAfterSolve`, `onDiaryOpenedAfterSolve`, or `onAppOpened` callback, and THE Thought_Engine SHALL queue no Thought.
11. THE Notes_Renderer SHALL gain an optional Thought_Voice setting that is off by default, so that every existing Notes window renders exactly as before.
12. THE Thoughts_Window SHALL open, focus, move, resize, minimize, and close through the existing Window_Manager, SHALL scroll with the mouse and the keyboard when its content is longer than the window, and SHALL fit inside the screen area above the Taskbar at viewport sizes from 1280x720 to 1920x1080.
13. THE Thoughts_Window SHALL show text at 16px or larger, with a contrast ratio of at least 4.5:1 against its background.

### Requirement 7: Saved progress version 6

**User Story:** As a player, I want my shown thoughts saved, without losing an earlier save.

#### Acceptance Criteria

1. THE Progress_Store SHALL increase `PROGRESS_VERSION` from 5 to 6 and SHALL add the field `shownThoughtIds` with the default `[]`.
2. THE serialized Progress SHALL contain only known fields in this fixed key order: `version`, `bootSeen`, `stickyDismissed`, `hintLevel`, `tutorialComplete`, `chapter1Complete`, `chapter1HintLevel`, `chapter2Complete`, `chapter2HintLevel`, `chapter3Complete`, `chapter3HintLevel`, `chapter4Complete`, `chapter4HintLevel`, `chapter5Complete`, `chapter5HintLevel`, `chapter6Complete`, `chapter6HintLevel`, `endingChosen`, `shownQuestIds`, `shownThoughtIds`, `calmMode`.
3. THE Progress_Store SHALL keep in `shownThoughtIds` only ids of the Thought_Catalog, each once, at its first position, in stored order, through a pure function that returns an array without throwing for any input.
4. WHEN a saved version 6 object has valid version 5 fields and a `shownThoughtIds` array whose every slot holds a string, THE Progress_Store SHALL load the object with `shownQuestIds` and `shownThoughtIds` cleaned by their id rules.
5. WHEN a saved version 1, 2, 3, 4, or 5 object is valid, THE Progress_Store SHALL migrate the object to version 6 with the existing migration rules for that version and SHALL set `shownThoughtIds` to the Catch_Up_Ids of the object (Requirement 8).
6. IF the saved data is not a valid version 1 to 6 save, including invalid JSON, `null`, wrong types, missing fields, a `shownThoughtIds` that is not an array of strings, unknown versions, and versions newer than 6, THEN THE Progress_Store SHALL return default Progress, and `loadProgress` SHALL apply the Phase 1 reduced-motion Calm_Mode default.
7. THE migration function SHALL be pure and SHALL return valid version 6 Progress for any input without throwing.
8. FOR ALL valid version 6 Progress, deserialize then serialize SHALL produce the same string as serialize alone (round trip).
9. THE `mergeProgress` function SHALL merge `shownThoughtIds` as an ordered union (stored order first, then new catalog ids in patch order), and SHALL ignore a `shownThoughtIds` patch that is not an array of strings.
10. THE `mergeProgress` function SHALL keep its existing rules for every version 5 field: OR for chapter and screen flags, maximum for hint levels, highest Ending_Rank for `endingChosen`, ordered union for `shownQuestIds`, and replace for `calmMode`.
11. WHEN any module saves Progress, THE saved object SHALL keep every Shown_Thought_Ids entry already stored, so that a save from one module removes no shown thought id.
12. THE Thought_Bubble SHALL save Shown_Thought_Ids only through `updateProgress` with a patch that holds only `shownThoughtIds`, and THE Desktop_Fields SHALL stay unchanged.
13. WHEN the player confirms "Reset game", THE Progress_Store SHALL reset every field to its default, including `shownThoughtIds`, and SHALL keep only `calmMode`.
14. THE Progress_Store SHALL save no Thought_Queue, no Due_Time, no visible Thought_Bubble, and no timer state.

### Requirement 8: Catch-up for earlier progress

**User Story:** As a returning player, I want the thoughts I already earned to be in thoughts.txt, without a flood of old bubbles.

#### Acceptance Criteria

1. THE Progress_Store SHALL use these Catch_Up_Conditions, computed from the saved fields with the Chapter_Level chain rule:

   | Thought | Catch_Up_Condition |
   |---|---|
   | `t-desktop` | `tutorialComplete` is exactly `true`, or Chapter_Level is 1 or more |
   | `t-diary`, `t-teamlink` | Chapter_Level is 1 or more |
   | `t-messages`, `t-underneath` | Chapter_Level is 2 or more |
   | `t-contacts`, `t-checkaddress` | Chapter_Level is 3 or more |
   | `t-private`, `t-lookdeeper` | Chapter_Level is 4 or more |
   | `t-doorlog` | Chapter_Level is 5 or more |
   | `t-trace`, `t-choice` | Chapter_Level is 6 |

2. THE Progress_Store SHALL treat a saved chapter flag as proof that the chapter's reward window opened, even though the flag is saved up to 1.2 seconds before the reward window opens.
3. THE Progress_Store SHALL count a chapter flag only when that flag and every earlier chapter flag read as exactly `true`, so that a save with a later flag set and an earlier flag unset catches up no Thought of the later chapter.
4. THE Progress_Store SHALL ignore `endingChosen`, `shownQuestIds`, the hint levels, `bootSeen`, `stickyDismissed`, and `calmMode` when it computes Catch_Up_Ids.
5. WHEN a valid version 1 to 5 save is migrated, THE Progress_Store SHALL set `shownThoughtIds` to the Catch_Up_Ids in Thought_Catalog order, so that the Thoughts_Window lists those Thoughts and no Thought_Bubble shows for them.
6. WHEN a valid version 6 save is loaded, THE Progress_Store SHALL keep its `shownThoughtIds` as stored (cleaned by Requirement 7.3), and SHALL add no Catch_Up_Ids.
7. WHEN the Desktop_Shown_Event occurs, THE Thought_Engine SHALL queue, in Thought_Catalog order after `t-desktop`, every Thought other than `t-desktop` that is not in Shown_Thought_Ids, not queued, and not visible, whose Catch_Up_Condition holds for the session Progress, and that is a Trigger_Thought or a Follower_Thought whose Leader is in Shown_Thought_Ids.
8. THE Thought_Engine SHALL give each Thought queued by Requirement 8.7 a Due_Time of the Desktop_Shown_Event time plus Thought_Delay, and SHALL show the queued Thoughts by the rules of Requirement 2 and Requirement 3.
9. THE Catch_Up_Ids function SHALL be pure and SHALL return a list without throwing for any input, including non-objects, wrongly typed fields, and objects with throwing getters.

### Requirement 9: Story change, diary line and team page address

**User Story:** As a player, I want Mira's diary to tell me where the proof is, so that the team page clue makes sense.

#### Acceptance Criteria

1. THE Diary_Lines SHALL end with the line "They took my name off our team page. If you need proof I existed, it's still there: /vellum-labs/team", in place of the line "They took my name off the team page. vellum-labs/team".
2. THE Diary_Lines SHALL keep their first seven lines unchanged and SHALL have exactly eight lines, inside the existing range of 6 to 8 lines.
3. THE `mira_diary.txt` Notes window SHALL show the address `/vellum-labs/team` as plain text, with no link element, no click handler, and no automatic linking.
4. THE Pages_Workflow SHALL keep publishing the `vellum-labs/` folder, so that `<Site_Base>vellum-labs/team.html` and `<Site_Base>vellum-labs/team` both serve the Team_Page with its styles and avatars on the live GitHub Pages site.
5. THE Team_Page files `vellum-labs/team.html`, `vellum-labs/team.css`, and `vellum-labs/team.js` SHALL stay unchanged.

### Requirement 10: Story change, note.txt postscript

**User Story:** As a player, I want Mira's first note to hint that not everything is on the screen, so that I think about looking deeper.

#### Acceptance Criteria

1. THE Note_Lines SHALL keep their existing eight lines unchanged and in order, and SHALL add the line "P.S. Not everything I left is on the screen." as the ninth and last line.
2. THE Sticky_Note on the Lock_Screen and the `note.txt` Notes window SHALL show all nine Note_Lines, with the new line after "- Mira".
3. THE Sticky_Note SHALL show all nine lines readable at viewport sizes from 1280x720 to 1920x1080, with its "OK, I'll help" button visible.

### Requirement 11: Story change, console line and developer-tool rules

**User Story:** As a curious player, I want one more hint from Mira in a hidden place, without the game ever telling me where to look.

#### Acceptance Criteria

1. THE Console_Message SHALL have exactly these four lines, in order: "If you can read this, you're already learning.", "They erased me from the team page. Look at what's left.", "I'm not where they think I am.", and "— M" (an em dash, a space, and M).
2. THE Console_Message SHALL keep its existing logging rules: one log call per line, once per page load, never throwing.
3. THE Story_Texts SHALL name no keyboard key or key combination, including function keys such as "F12", modifier keys, "Enter", "Escape", and "Tab".
4. THE Player_Visible_Text SHALL contain neither "F12" nor the word "console" in any letter case, including all existing Player_Visible_Text.
5. THE Game SHALL contain no code that detects whether the browser's developer tools are open, including window size comparisons, timing checks around `debugger` statements, and getters that run when a logged value is inspected.
6. THE Console_Message SHALL log only plain strings.

### Requirement 12: Wiring and integration

**User Story:** As a developer, I want thoughts wired through the existing Desktop callbacks, so that no chapter or ending flow changes.

#### Acceptance Criteria

1. THE Game SHALL install the Thought_Bubble in `src/main.js` together with the Desktop, the Atmosphere, and the Quest_Notifier, and SHALL forward the Desktop_Shown_Event, the Diary_Event, the File_Event, `onDialogOpen`, `onDialogClose`, and the Ending_Event to both the Quest_Notifier and the Thought_Bubble.
2. THE Game SHALL pass the Scare_Gate `isTyping()` to the Thought_Bubble.
3. THE Game SHALL pass to the Thought_Bubble a Visibility_Source whose `isPageHidden()` reads `document.visibilityState` and whose subscription listens for the `visibilitychange` event.
4. WHEN the Desktop is destroyed or the player confirms "Reset game", THE Game SHALL destroy the Thought_Bubble before the Desktop.
5. THE Desktop SHALL keep every existing Success_Flow step, order, callback, save, scare request, and Countdown step unchanged.
6. THE Quest_Catalog, the Quest_Engine, the Quest_Notifier, the Atmosphere, and the Scare_Gate SHALL keep their existing behavior, texts, and timing.
7. WHERE the Thought_Bubble is not installed, THE Desktop SHALL behave exactly as before, apart from the File_Explorer listing the Thoughts_File.
8. THE Thought_Bubble SHALL keep its session Shown_Thought_Ids when a save fails, so that no Thought shows twice in the same session.
9. IF an injected callback of the Thought_Bubble throws, THEN THE Thought_Bubble SHALL keep working and SHALL leave the Desktop working.

### Requirement 13: Content rules for thoughts

**User Story:** As a parent or teacher, I want the thoughts to stay safe and to keep the puzzles a challenge.

#### Acceptance Criteria

1. THE Thought texts SHALL contain none of the Answer_Codes of `CHAPTER1_PUZZLE` to `CHAPTER6_PUZZLE`, compared without regard to letter case.
2. THE text of each Thought SHALL contain no Answer_Text of a Puzzle_Definition whose chapter number is greater than the Thought's Earliest_Level, compared without regard to letter case.
3. THE Thought_Catalog SHALL give every Thought a Thought_Trigger that fires only after a reward window opened or the Desktop was shown, or a Leader with such a Thought_Trigger.
4. THE Story_Texts SHALL contain none of the Brand_Words as whole words, compared without regard to letter case.
5. THE Thought texts and the Thoughts_Window text SHALL contain none of the Dark_Words and none of the Thought_Threat_Words as whole words, compared without regard to letter case.
6. THE Thought texts SHALL imply what happened to Mira only through what the player found, with no violence, injury, or gore.
7. THE feature SHALL add no new sound, image, or font files, and SHALL add no new app to the Desktop icons, the Taskbar pinned apps, or the Start_Menu.

### Requirement 14: Existing tests stay green

**User Story:** As a maintainer, I want every earlier test to keep passing, with only the edits that the requested changes make necessary.

#### Acceptance Criteria

1. THE Test_Suite SHALL pass every existing test after this feature is added.
2. THE Test_Suite SHALL limit edits to existing test files to the files listed in Requirement 14.3, and to these kinds of edit:
   a. the current version 5 becomes 6 in expected values, version checks, and valid current-version fixtures and generators;
   b. the field `shownThoughtIds` is added: with the default `[]` in expected default and reset objects; in valid current-version fixtures; as `fc.shuffledSubarray` of the exported Thought ids in valid current-version generators; and directly after `shownQuestIds` in expected key-order lists;
   c. expected migration results of valid version 1 to 5 saves gain `shownThoughtIds` equal to the Catch_Up_Ids of the save, written as a literal list in example tests and computed by an independent oracle of the Requirement 8.1 table in property tests;
   d. the "unknown or newer version" example 6 becomes 7, and generated invalid version ranges that start at 6 start at 7;
   e. the merge reference tables (writer ownership, list fields) gain a thought writer that owns `shownThoughtIds`, and the reference model merges `shownThoughtIds` by ordered union;
   f. independent per-version validity oracles gain a version 6 entry with `shownThoughtIds`;
   g. test names and comments that say "v5" or "version 5" for the current version may say "v6" or "version 6";
   h. in `tests/chapter1.test.js`, only the test "diary ends with the team page clue after the original lines": the expected last line becomes the line of Requirement 9.1; the length check of 8 and the check of the line before it stay;
   i. in `tests/screens.test.js`, only the test "Sticky_Note shows the exact message lines, title, and button label": the assertion that the last line is "- Mira" becomes an assertion that the last line is "P.S. Not everything I left is on the screen." and the line before it is "- Mira";
   j. in `tests/devConsole.test.js`, only the test "the console message is exactly three lines": the expected list gains "I'm not where they think I am." before "\u2014 M", and the test name may say four lines; and in the test "logs each line with its own log() call, then never again", only the final call count check `3` becomes `CONSOLE_LINES.length`;
   k. in `tests/lateChapters.flow.test.js`, only the test "the File_Explorer lists eight Story_Files and the Start_Menu four": the expected File_Explorer row ids gain `thoughts.txt` directly after `note.txt`, the status checks for the eight Story_Files stay, and the test name may say nine files;
   l. in `tests/imports.test.js`, only the test "src/game/progress.js imports only ./quests.js": the allowed set becomes `./quests.js` and the Thought_Catalog module, and the test name may name both.
3. THE edits of Requirement 14.2 SHALL apply only to these files:
   - version bump (edit kinds a to g): `tests/progress.merge.property.test.js`, `tests/progress.migrate.property.test.js`, `tests/progress.migrate.test.js`, `tests/progress.reset.property.test.js`, `tests/progress.roundtrip.property.test.js`, `tests/progress.shownIds.property.test.js`, `tests/progress.v1.property.test.js`, `tests/progress.v2tov3.property.test.js`, `tests/progress.v3.test.js`, `tests/progress.v4.legacy.property.test.js`, `tests/progress.v4.merge.property.test.js`, `tests/progress.v4.migrate.property.test.js`, `tests/progress.v4.reset.property.test.js`, `tests/progress.v4.roundtrip.property.test.js`, `tests/progress.v4.test.js`, `tests/progress.v5.legacy.property.test.js`, `tests/progress.v5.merge.property.test.js`, `tests/progress.v5.migrate.property.test.js`, `tests/progress.v5.reset.property.test.js`, `tests/progress.v5.roundtrip.property.test.js`, and `tests/progress.v5.test.js`;
   - diary line (edit kind h): `tests/chapter1.test.js`;
   - note.txt postscript (edit kind i): `tests/screens.test.js`;
   - console line (edit kind j): `tests/devConsole.test.js`;
   - new file in the File_Explorer (edit kind k): `tests/lateChapters.flow.test.js`;
   - progress.js import of the Thought_Catalog (edit kind l): `tests/imports.test.js`.
4. WHEN an existing test is edited under Requirement 14.2, THE edited test SHALL still check the same kinds of behavior as before, with the same or larger `numRuns`.
5. THE Test_Suite SHALL keep every other existing test file unchanged, including `tests/devConsole.once.property.test.js` (it reads `CONSOLE_LINES` and needs no edit), `tests/chapter1.flow.test.js`, every `tests/files*` file, `tests/explorer.test.js`, `tests/startMenu.test.js`, every `tests/desktop*` file, every `tests/quest*` and `tests/questEngine.*` file, every `tests/atmosphere*`, `tests/corvin*`, `tests/scares*`, and `tests/secondToast*` file, every `tests/teamPage*`, `tests/teamRestore*`, and `tests/restore.ending*` file, `tests/late.static.test.js`, `tests/chapters.static.test.js`, `tests/progress.corrupt.property.test.js`, `tests/progress.reset.v2.property.test.js`, `tests/progress.calmDefault.property.test.js`, `tests/questSim.js`, and `tests/fakeDom.js` (which may only gain new helpers).

### Requirement 15: New automated tests

**User Story:** As a developer, I want the thoughts tested without a browser, so that regressions are caught fast.

#### Acceptance Criteria

1. THE Thought_Catalog, the Thought_Engine, the Catch_Up_Ids function, the Explorer_Files function, and the Progress_Store migration and merge SHALL be pure modules with no DOM, Pyodide, storage, or real timer access, importable by `node --test`.
2. THE Test_Suite SHALL include example-based unit tests for:
   a. the Thought_Catalog: the exact ids, order, triggers, Leaders, Earliest_Levels, and texts of Requirement 1.1, unique ids, deep freezing, no imports, and the validation function on valid and broken Thoughts;
   b. the content rules: no Answer_Code in any Thought, no Answer_Text of a later puzzle by Earliest_Level, no Brand_Words, Dark_Words, or Thought_Threat_Words, and no key names, "F12", or "console" in the Story_Texts;
   c. the Thought_Bubble on a fake DOM with a fake clock: the Thought_Delay, the Thought_Gap, Follower_Thought chaining, first-in first-out order, the dialog hold, the typing hold with Typing_Recheck, a Thought that keeps waiting through a typing hold longer than Typing_Recheck (Requirement 2.9 and Requirement 2.10), the close when a Desktop_Dialog opens (Requirement 3.4), the force-closed Thought never shown again as a bubble but still listed in the Thoughts_Window (Requirement 3.5 and Requirement 3.6), the Follower_Thought of a force-closed Leader starting after the Desktop_Dialog closes (Requirement 3.7), the hidden-page hold with a fake Visibility_Source (a page hidden while a Thought is queued delays its start until the page is visible and no other Thought_Hold applies; a page hidden while a Thought_Bubble is visible keeps the Thought_Bubble open past Thought_Visible_Time, and a visible page then starts a new full Thought_Visible_Time), `isPageHidden()` throwing treated as visible, the Thought_Visible_Time, pause and restart on hover and focus, close by click, Enter, and Escape, focus return, one announcement per Thought, the fade outside Calm_Mode and Reduced_Motion, the instant show and hide under each of them, Thoughts still shown under Calm_Mode, the `t-choice` rule of Requirement 2.14, and removal on destroy, including the end of the Visibility_Source subscription;
   d. the layout rules that can be checked from styles: italic text, font sizes of at least 16px, the bottom offset above the Taskbar, and a maximum width that keeps the Thought_Bubble out of the Toast_Area at 1280x720;
   e. the Thoughts_File and the Thoughts_Window: the Explorer_Files order at every Chapter_Level, `thoughts.txt` always `unlocked`, `routeOpen("thoughts.txt")` unchanged, the Start_Menu unchanged, the Thoughts_Window lines in Shown_Thought_Ids order, the "Nothing yet." empty state, the live update while open, and no callback or Thought when it opens;
   f. the catch-up rules: the Catch_Up_Ids of one valid version 1, 2, 3, 4, and 5 save each, a save with chapter flags out of order, the Desktop_Shown catch-up of Requirement 8.7 for a version 6 save with a missing Thought and with a missing Follower_Thought, and no bubbles for migrated saves;
   g. version 6 Progress: `PROGRESS_VERSION`, defaults, key order, a newer version 7, an invalid `shownThoughtIds`, and Reset;
   h. the three story changes: the exact diary line and line count, the plain-text address in the `mira_diary.txt` window, the nine Note_Lines on the Sticky_Note and in the `note.txt` window, the four Console_Message lines, and the Pages_Workflow still copying `vellum-labs/`;
   i. the wiring: `src/main.js` forwards each Desktop callback of Requirement 12.1 to the Thought_Bubble and passes `isTyping` and a Visibility_Source (Requirement 12.3), the Thought_Bubble and Thought_Engine modules read no `document.visibilityState`, and the Thought_Bubble module never calls `canFire`, `fireScare`, `registerScare`, or `noteKeystroke`.
3. THE Test_Suite SHALL include fast-check property tests for:
   a. a Thought is never shown twice: for any timeline of Thought_Triggers, Desktop_Shown_Events, Ending_Events, dialog opens and closes, keystrokes, visibility changes, closes, time advances, reloads (a new Thought_Engine from the saved Progress), failed saves, and Progress changes through the six chapters, no Thought id starts showing twice per save;
   b. Thoughts show in queue order: for any such timeline, Thoughts start in Thought_Queue order, each Follower_Thought starts after its Leader closes and before any Thought queued after the Leader, and no Thought starts before its Due_Time or less than Thought_Gap after the previous close;
   c. holds are respected: for any timeline of dialog opens and closes, keystrokes, visibility changes through a fake Visibility_Source, Calm_Mode changes, and time advances, no Thought_Bubble starts while a Desktop_Dialog is open, while `isTyping()` returns `true`, or while Page_Hidden applies; no Thought_Bubble closes by Thought_Visible_Time while Page_Hidden applies or less than Thought_Visible_Time after the page last became visible; a due Thought that waits through any hold starts only after every Thought_Hold has ended; and Calm_Mode changes never stop a due Thought from starting;
   d. migration never throws and keeps every field: for any input, migration and deserialization return valid version 6 Progress with keys exactly in the Requirement 7.2 order; for any valid version 1 to 5 save, every existing field keeps its value and `shownThoughtIds` equals the Catch_Up_Ids; inputs that are not valid version 1 to 6 saves give default Progress;
   e. merge never removes a shown thought id: for any interleaving of saves from the Thought_Bubble, the Desktop, and the other existing writers through `updateProgress`, including stale snapshots, invalid values, failed saves, and Resets, the stored `shownThoughtIds` never loses an id except through Reset;
   f. deserialize then serialize is stable for any valid version 6 Progress.
4. THE Test_Suite SHALL put each property test in its own file under `tests/`, with `numRuns` of at least 100, tagged with the feature name `hallowin-inner-thoughts`, the property number, and the requirements it validates.
5. THE Test_Suite SHALL treat every test in this Requirement as required; none SHALL be marked optional.
6. THE Test_Suite SHALL run with `npm test` (`node --test`) as a single run, with no watch mode.

### Requirement 16: Documentation

**User Story:** As a maintainer or judge, I want the docs to match the game.

#### Acceptance Criteria

1. THE README SHALL describe the inner thoughts: the Thought_Bubble, its holds (open Desktop_Dialog, typing, and hidden page), its timing (including the paused Thought_Visible_Time while the page is hidden), Calm_Mode and Reduced_Motion behavior, the Thoughts_File, and the catch-up rules for older saves.
2. THE README ARG section SHALL quote the new diary line of Requirement 9.1 in place of the old line, SHALL say that the Console_Message has four lines, and SHALL mention the new `note.txt` postscript.
3. THE README SHALL explain that `/vellum-labs/team` in the diary is a path to add to the game's own address (`<Site_Base>vellum-labs/team`), and that both the path with and without `.html` work on GitHub Pages.
4. THE README SHALL list the new files in the file map and the new tests in the test list, SHALL list the edited existing test files with the reason for each edit, and SHALL note that progress moved to version 6 with automatic migration and catch-up of version 1 to 5 saves.
5. THE README credits section SHALL stay accurate and SHALL state that this feature adds no sound, image, or font files.
6. THE `docs/manual-qa.md` file SHALL add manual checks for: each Thought's bubble after its trigger; the Thought_Delay and Follower_Thought chaining; the dialog hold and the typing hold; the force-closed Thought not coming back when a dialog opens over a Thought_Bubble; the hidden-page hold (switch to another tab while a Thought waits, and while a Thought_Bubble shows, then come back to a full Thought_Visible_Time); hover and focus pause; close by click, Enter, and Escape; Calm_Mode (thoughts still show, no fade); Reduced_Motion (no fade); one screen reader announcement per Thought; the Thought_Bubble position clear of the Taskbar and the Toast_Area at 1280x720 and 1920x1080; `thoughts.txt` in the File_Explorer after `note.txt`, its empty state, its order, and its live update; no repeat after reload; the catch-up with paste-in version 5 saves at several Chapter_Levels; Reset clearing the thoughts; the three story changes; and `<Site_Base>vellum-labs/team` and `<Site_Base>vellum-labs/team.html` on the live site.
7. THE `docs/manual-qa.md` file SHALL update the existing checks that state Mira's 8 note lines ending with "- Mira" to nine lines ending with the postscript, the File_Explorer list of eight files to nine files with `thoughts.txt` after `note.txt`, the Console_Message check of three lines to four lines, the diary last-line check to the new line, the paste-in saves that state `"version":5` to `"version":6` with `shownThoughtIds` in the new key order, and the newer-version example `{"version":6}` to `{"version":7}`.

## Out of Scope

An in-game browser, the Python Notes folder, fourth-wall scares (fake cursor, glitch), new apps, new sound, image, or font files, changes to existing scares or quests (texts, triggers, timing, holds), changes to the Start_Menu Recommended list, changes to the Team_Page files, saving the Thought_Queue or timers, detecting developer tools, and serving `/vellum-labs/team` at the host root outside the repository site.
