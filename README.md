# Searching for the Developer That Doesn't Exist

An educational horror game that teaches Python. Solve small Python
problems to unlock a missing programmer's laptop and uncover what
happened to her. The game runs inside HalloWin, a fake desktop operating
system in the browser.

> **Fiction disclaimer:** This is a work of fiction. Mira Hale, Daniel
> Corvin, Vellum Labs, and every other person, company, and event in the
> game and on its team page are made up. Any resemblance to real people or
> companies is a coincidence.

Built for Kiroween 2026 (Costume Contest category) using Kiro.

The game is a static site built with plain HTML, CSS, and JavaScript. Python
runs in the browser through [Pyodide](https://pyodide.org/) inside a Web
Worker. There is no backend.

## Features

### Phase 1: Intro
- Boot screen, lock screen, and Mira's sticky note.
- Tutorial puzzle that unlocks the laptop.
- Calm Mode (turns off every scare) and "Reset game".
- Progress saved in localStorage.

### Phase 2: Desktop and Chapter 1
- Desktop with an original wallpaper and icons for File Explorer, Notes, and
  Recycle Bin. Icons work with the mouse (click, double click) and the
  keyboard (arrow keys, Enter).
- Taskbar with a Start button, one button per open window, a clock fixed to
  Oct 31, and a Calm Mode indicator.
- Start menu with pinned apps, a Recommended list of Mira's files (locked
  files show a padlock), and the Calm Mode and "Reset game" controls.
- Windows that can be moved, resized, minimized, maximized, and closed with
  the mouse or the keyboard (focus the title bar, press Enter for move mode).
- File Explorer with Mira's folder: `note.txt`, `mira_diary.txt`,
  `messages.db`, and `contacts.zip`. Files show whether they are locked.
- One shared puzzle dialog, driven by data, built on the "Access Denied"
  dialog. Answers are checked by program output only.
- Chapter 1: fix Mira's script with `print` and a variable to open
  `mira_diary.txt`. A padlock break animation (static in Calm Mode or with
  reduced motion) and a soft chime play on success.
- One small scare after Chapter 1: the wallpaper dims and a toast says
  "1 new message from n_corvin". It never fires in Calm Mode or while the
  player is typing.
- Saved progress moved to version 2. Phase 1 saves migrate automatically.
- Files open in story order: `mira_diary.txt`, then `messages.db`, then
  `contacts.zip`. Before Chapter 1, `messages.db` and `contacts.zip` show "Not
  available yet". See [Chapters 2 and 3](#chapters-2-and-3) and
  [Chapters 4 to 6 and the endings](#chapters-4-to-6-and-the-endings) for the
  full unlock order.

### Phase 3: Quest Notifications
- A small text-only quest notification appears in the existing toast area at
  the bottom right of the Desktop and tells the player what to do next. Only
  one shows at a time, in the order the quests became due.
- Quests are frozen plain data in `src/game/quests.js`. A pure quest engine
  (`src/game/questEngine.js`) decides which notification is due and when it
  may show. The notifier (`src/os/questNotifier.js`) only renders it.
- The Phase 3 quests: "New Quest: Find Mira's diary" when the Desktop
  appears, "Learn: print() shows text" when File Explorer opens, "Quest
  complete: Mira's diary unlocked" after Chapter 1, then "New Quest:
  messages.db". Chapters 2 and 3 changed its text from "Coming soon..." to
  "Read the signature backwards." and added more quests.
- Notifications wait while the player is typing, while an "Access Denied"
  dialog is open, while the wallpaper scare toast is visible, and while the
  tab is hidden. After the wallpaper scare toast closes, a waiting
  notification shows about 1 second later, so the two never overlap.
- A notification closes by itself after 8 seconds. The timer pauses while it
  has keyboard focus or the pointer is over it.
- Click the notification, or press Enter on it, to run its action (for
  example, open File Explorer or `mira_diary.txt`). The close button or
  Escape closes it without the action. Locked files still open through the
  shared "Access Denied" dialog.
- If the player does nothing for 60 seconds while looking for the diary, one
  gentle reminder appears. Time spent with the tab hidden does not count.
- Each notification shows once per save, also across page reloads. "Reset
  game" clears the list of shown notifications.
- Quest notifications are help, not scares. Calm Mode does not hide them, and
  they never go through the scare gate. In Calm Mode and with reduced motion
  they appear and disappear with no animation.
- Notifications are announced once through the shared screen reader live
  region and can be reached with the Tab key.
- Saved progress moved to version 3 with the new field `shownQuestIds` (the
  notifications already shown). Version 1 and version 2 saves migrate
  automatically.

### Full screen
- A "Full screen: Off" button turns full screen on for the whole page. Press
  it again ("Full screen: On") to leave full screen. The Esc key and the
  browser's own controls also leave full screen, and the button updates.
- The button sits next to the Calm Mode toggle and "Reset game" on the boot
  screen, the lock screen, and in the Start menu footer. On the Desktop it is
  also in the taskbar, next to the Calm Mode indicator.
- Full screen stays on when the screen changes from boot to lock screen to
  Desktop, and when the player confirms "Reset game".
- Full screen is not saved across page loads. Browsers only allow full screen
  after a click, so the game never turns it on by itself.
- The button is hidden where the browser does not support full screen (for
  example an iPhone browser, or the game embedded in a page that does not
  allow it). If the browser refuses a request, the game announces "Full
  screen is not available here." and the button stays off.
- The button is a normal button: Tab reaches it, Enter and Space press it,
  and a screen reader reads the name "Full screen" and whether it is pressed.
  It is text only and changes with no animation.
- Full screen does not change scares, Calm Mode, quest notifications, or
  saved progress.

### Chapters 2 and 3
- Unlock order: Chapter 1 opens `mira_diary.txt`, Chapter 2 opens
  `messages.db`, and Chapter 3 opens `contacts.zip`. Only the next file in
  the chain is locked with a puzzle. Files further ahead show "Not available
  yet", and the dialog names the file to solve first: "Solve mira_diary.txt
  first." for `messages.db` and "Solve messages.db first." for
  `contacts.zip`.
- Chapter 2 teaches string slicing. The lesson says text is a sequence of
  characters and `text[::-1]` reads it backwards. The messages are signed
  with a name written backwards, and the player fills in one blank so the
  script prints the real name.
- The Chapter 2 reward is the `messages.db` window: six late-night messages
  from Mira's inbox, each with a time and the signature "- nivroc_n". The
  tone is polite and unsettling, with no threats.
- When the `messages.db` window opens right after Chapter 2 is solved, a
  message toast from `n_corvin` appears in the bottom right. Reopening the
  file later does not show it again. It is a scare and goes through the
  same scare gate as the wallpaper scare:
  - It never shows in Calm Mode, and turning Calm Mode on removes it at once.
  - It never shows while the player is typing. A blocked toast tries once
    more about 3 seconds later and is dropped if it is still blocked.
  - It closes after 8 seconds or with its close button, reuses the existing
    message sound, and does not dim the wallpaper.
  - It never shows together with the wallpaper scare toast or a quest
    notification.
- Chapter 3 teaches lists and indexing. The lesson says a list holds items
  in order and counting starts at 0, so the third item is `[2]`. The player
  fills in the index of the contact who never replied.
- The Chapter 3 reward is the `contacts.zip` window: four text-only contact
  cards. A screen reader reads them as a list, one card at a time. Chapter 3
  triggers no scare.
- Both chapters use the shared puzzle dialog and the "Access Denied" dialog,
  check answers by program output only, save hints per chapter, and play the
  padlock break animation (static in Calm Mode or with reduced motion) and
  the success chime. Both reward windows move, resize, minimize, and close
  like the Notes window, and scroll with the mouse and the keyboard. Solved
  files reopen without a puzzle.
- New quest notifications follow the chapters: "New Quest: messages.db"
  ("Read the signature backwards."), "Quest complete: messages.db", "New
  Quest: contacts.zip", "Quest complete: contacts.zip", and "New Quest:
  Private/" (Coming soon...; Chapters 4 to 6 changed its text to "Join the
  path pieces with a for loop."). If the player reloads before the next "New
  Quest" notification has shown, it shows when the Desktop opens. Each
  notification still shows once per save.
- Saved progress moved to version 4 with the new fields `chapter2Complete`,
  `chapter2HintLevel`, `chapter3Complete`, and `chapter3HintLevel`. Version
  1, 2, and 3 saves migrate automatically. "Reset game" clears the new
  fields and keeps only Calm Mode.

### Chapters 4 to 6 and the endings
- Unlock order: Chapter 4 opens `Private/`, Chapter 5 opens `door_log.csv`,
  and Chapter 6 opens `trace.exe`. After Chapter 6, `send_evidence.exe`
  opens without a puzzle. File Explorer lists all eight files with their
  status (nine since [Inner thoughts](#inner-thoughts) added
  `thoughts.txt`). The Start menu Recommended list keeps its four files.
- Files further ahead show "Not available yet" with the file to solve first:
  "Solve contacts.zip first." for `Private/`, "Solve Private/ first." for
  `door_log.csv`, "Solve door_log.csv first." for `trace.exe`, and "Solve
  trace.exe first." for `send_evidence.exe`.
- Chapter 4 teaches `for` loops. The lesson says a `for` loop repeats code
  for each item in a list. The player fills in one blank so the loop joins
  four path pieces and prints `designs/hallowin_draft.png`.
- The Chapter 4 reward is the `Private/` window: the details of Mira's design
  file `hallowin_draft.png`, as text only. It names Mira Hale as the author,
  the creation date June 14, 2025, and a note that the Vellum Labs investor
  pitch on September 30, 2025 credited the design to Daniel Corvin.
- Chapter 5 teaches `if`/`else`. The lesson says `if` runs code only when
  something is true and `==` checks if two things are equal. The player fills
  in the value to compare so the script prints `ALERT`.
- The Chapter 5 reward is the `door_log.csv` window: the sensor log for
  Halloween night, October 31, 2025. An unknown entry at the front door at
  11:47 PM is followed by a bedroom window sensor at 11:49 PM, then no more
  events. The log only implies that Mira got out. Nothing is graphic.
- Chapter 6 teaches functions and `return`. The lesson says a function is a
  named block of code and `return` sends a result back. The player fills in
  the parameter name so the script prints `login from mira-laptop`.
- The Chapter 6 reward is the `trace.exe` window: a remote login history from
  `mira-laptop` that ends with a login dated today (October 31, at the
  current local time), then "She is still logging in." Logins dated on or
  after today's in-game date are left out, so the today line is always last.
- All three chapters use the shared puzzle dialog and the "Access Denied"
  dialog, check answers by program output only, save hints per chapter, and
  play the padlock break animation (static in Calm Mode or with reduced
  motion) and the success chime. The three reward windows are Notes windows
  that move, resize, minimize, close, and scroll like the `messages.db`
  window. Solved files reopen without a puzzle.
- When the `door_log.csv` window opens right after Chapter 5 is solved, a
  second message toast from `n_corvin` appears: "You're looking for someone
  who doesn't exist. Turn it off." It is a scare and follows the same rules
  as the first n_corvin toast:
  - It never shows in Calm Mode, and turning Calm Mode on removes it at once.
  - It never shows while the player is typing. A blocked toast tries once
    more about 3 seconds later and is dropped if it is still blocked.
  - It closes after 8 seconds or with its close button, reuses the existing
    message sound, and does not dim the wallpaper.
  - It never shows together with another toast from the wallpaper scare,
    n_corvin, or the sign-in notice.
- Right after that toast request, a countdown appears in the taskbar tray,
  just before the clock. It starts at 10:00 and counts down to 00:00 as
  `MM:SS`. It pauses while a dialog is open (puzzle, "Not available yet",
  the ending choice, or the Ending B screen) and while the tab is hidden.
  Hidden time does not count. In Calm Mode it shows its time without counting
  down. With reduced motion it keeps counting, and its text changes with no
  animation.
- The countdown is cosmetic. At 00:00 it stops and stays visible, and the
  quest "Hint: trace.exe" points to `trace.exe`. Nothing is lost: no file
  locks, no window closes, and no progress changes. Solving Chapter 6 removes
  it. Its time is not saved. After a reload between Chapters 5 and 6 it
  starts again at 10:00.
- `send_evidence.exe` opens a dialog with "Send the evidence" and "Close the
  laptop". Escape closes it with no ending. The file can be opened again
  after either ending.
- Ending A ("Send the evidence"):
  - A `mira.txt` Notes window types Mira's letter by itself: nine short
    paragraphs with a blank line between them, one character every 40 ms
    (about 20 seconds). The window scrolls so the line being typed stays
    visible. A screen reader hears the full letter once. In Calm Mode or
    with reduced motion the full letter shows at once.
  - About 2 seconds after the letter is complete (or the window is
    closed), a message toast from `mira_hale` says "See you on the team
    page." It is part of the chosen ending, not a scare, so it also shows
    in Calm Mode. It reuses the message sound, but is silent in Calm Mode
    and with reduced motion. It closes after 8 seconds or with its close
    button, and turning Calm Mode on removes it like every other toast.
  - About 3 seconds after the toast, a black title card covers the screen
    with the game title. About 1.5 seconds later it adds "She does." and a
    "Continue" button, which gets focus. The card fades in over 1.5 seconds,
    with no fade in Calm Mode or with reduced motion. It counts as a dialog
    like the Ending B screen. Escape does nothing until "Continue" shows,
    then acts like "Continue".
  - When "Continue" appears, a Credits window opens behind the card with
    seven lines: "What you learned", the seven Python topics of the game, a
    reminder that Python Notes can be opened any time, the author credit,
    "Made with Kiro for Kiroween 2026", "All characters are fictional.",
    and "Thank you for learning." "Continue" removes the card and moves
    focus to the Credits window (or to the Desktop icons if that window was
    closed).
- Ending B ("Close the laptop"):
  - The toast "New sign-in from an unknown device" appears, as before. It
    is part of the chosen ending, not a scare, so it also shows in Calm
    Mode, without sound.
  - Two seconds later an `unknown.txt` Notes window opens by itself and
    types three short lines, one character every 40 ms. A screen reader
    hears the full note once. In Calm Mode or with reduced motion the full
    note shows at once. Closing the window early stops the typing.
  - About 8.3 seconds after the choice (3 seconds after the note would
    finish typing), the screen fades to black and shows a clock, "11:52 PM"
    and "October 31", the new line "The laptop is off. The logins aren't.",
    and a "Try again" button. A note still typing at that moment completes
    at once. In Calm Mode or with reduced motion there is no fade and no
    sound. "Try again" or Escape returns to the Desktop.
- Finishing the typing early: click the typed text of the letter or of
  `unknown.txt`, or press Enter while that text has focus, and the full
  text shows at once. There is no visible skip button. Enter anywhere else
  leaves the typing running, and a click or Enter after typing has ended
  changes nothing. In Ending A the toast and the title card follow with
  their normal delays, counted from the moment the typing was finished. In
  Ending B the black screen keeps its time.
- The `mira.txt`, Credits, and `unknown.txt` windows stay open after their
  ending. Choosing an ending again closes the earlier windows first and
  plays the whole sequence again. `send_evidence.exe` does not open a
  second ending dialog while Ending A is still running, up to "Continue".
  Leaving the page or confirming "Reset game" during an ending stops every
  remaining step. No typing position, title card, or open window is saved.
- After Ending A, choosing "Close the laptop" still plays Ending B, but the
  evidence stays sent. The saved ending stays `"A"`, because saves merge the
  ending by rank (no ending, then B, then A), so the team page stays
  restored.
- New quest notifications follow the chapters: "Quest complete: Private/",
  "New Quest: door_log.csv", "Quest complete: door_log.csv", "New Quest:
  trace.exe", "Hint: trace.exe" (when the countdown ends), "Quest complete:
  trace.exe", and "New Quest: Send the evidence". "New Quest: Private/" now
  says "Join the path pieces with a for loop." The catch-up after a reload
  works as in Chapters 2 and 3.
- Saved progress moved to version 5 with the new fields `chapter4Complete`,
  `chapter4HintLevel`, `chapter5Complete`, `chapter5HintLevel`,
  `chapter6Complete`, `chapter6HintLevel`, and `endingChosen` (`"A"`, `"B"`,
  or `null`). Version 1, 2, 3, and 4 saves migrate automatically. "Reset
  game" clears the new fields and keeps only Calm Mode.

### Inner thoughts
- After the player finds a clue, a short italic line in the player
  character's voice says what the clue means, for example "Someone's laptop,
  still logged in. Nobody's touched it in a year... except someone has."
  when the Desktop first appears.
- There are twelve thoughts (fourteen since [Fourth wall](#fourth-wall)
  added two), frozen plain data in `src/game/thoughts.js`.
  Seven start from an event: the Desktop appearing, the diary opening after
  Chapter 1, and each Chapter 2 to 6 reward window opening after its solve.
  The other five follow one of those thoughts (for example, the team page
  address thought follows the diary thought). No thought contains a puzzle
  answer the player has not found yet.
- A thought shows in a thought bubble at the bottom center of the Desktop,
  above the taskbar and clear of the toast area at the bottom right. It is
  text only: no title, no close button, no sound, and no `toast` class, so
  it never shares the toast slot with notifications or scares.
- Timing: a thought shows 1000 ms after its trigger. Thoughts show one at a
  time, in the order they were triggered, with at least 1000 ms between the
  end of one bubble and the start of the next. A follow-up thought goes to
  the front of the queue and shows 1000 ms after the bubble of the thought
  it follows closes.
- A bubble stays for 7000 ms. The time pauses while the pointer is over the
  bubble, while it has keyboard focus, and while the tab is hidden. When the
  last pause ends, the bubble gets a new full 7000 ms, not the time that was
  left.
- Holds: no bubble starts while a dialog is open (puzzle, "Not available
  yet", the ending choice, or the Ending B screen), while the player is
  typing (the scare gate's `isTyping()`, read only), or while the tab is
  hidden. A waiting thought keeps waiting with no time limit and shows once
  every hold has ended. Typing never closes a visible bubble.
- If a dialog opens while a bubble is visible, the bubble closes at once with
  no fade. That thought never shows as a bubble again, but it stays in
  `thoughts.txt`. A thought that follows it still shows after the dialog
  closes.
- Click the bubble, or press Enter or Escape while it has focus, to close
  it. Tab reaches the bubble, and focus goes back to where it was when the
  bubble closes. Each thought is announced once through the shared screen
  reader live region.
- Thoughts are story, not scares. In Calm Mode they still show with the same
  timing, and they appear and disappear with no fade. With reduced motion
  there is no fade either. Outside both, the bubble fades in and out over
  300 ms.
- If "Send the evidence" or "Close the laptop" is chosen while the last
  thought ("I could send all of this...") is still waiting, it is recorded
  in `thoughts.txt` and never shows as a bubble.
- `thoughts.txt` is a new file in File Explorer, directly after `note.txt`,
  so File Explorer lists nine files. It is never locked and never opens a
  puzzle or an "Access Denied" dialog. It opens a Notes window that lists
  every thought shown so far, oldest first, in the same italic style, or
  "Nothing yet." before the first one. A new thought is added at the end
  while the window is open. The Start menu Recommended list keeps its four
  files.
- Each thought shows once per save, also across reloads. "Reset game" clears
  the shown thoughts.
- Catch-up for older saves: a version 1 to 5 save gets, in `thoughts.txt`,
  every thought the player already earned, with no bubbles. The Desktop
  thought counts as earned once the tutorial is solved, and the thoughts of
  each chapter (with their follow-ups) once that chapter and every earlier
  chapter are solved. A later chapter flag without the earlier ones catches
  up nothing from the later chapter. The saved ending, hints, and other
  fields do not matter.
- If the page reloads before a thought has shown (during the 1000 ms delay
  or a hold), the thought shows after the Desktop appears on the next load.
- Saved progress moved to version 6 with the new field `shownThoughtIds`
  (the thoughts already shown or recorded, oldest first), directly after
  `shownQuestIds`. Version 1 to 5 saves migrate automatically and get the
  catch-up above. Saves from other parts of the game never remove a shown
  thought.
- The game changes three story texts so the clues line up with the
  thoughts: the last diary line, a postscript in `note.txt`, and a fourth
  console line. See [ARG](#arg).

### Python Notes
- Python Notes is a fourth pinned app after File Explorer, Notes, and Recycle
  Bin. It is the fourth Desktop icon, the fourth pinned Taskbar button, and
  the fourth pinned app in the Start menu, each named "Python Notes" with a
  small notebook icon drawn in code. The Start menu Recommended list keeps
  its four files, and File Explorer keeps its nine files.
- Opening the app shows the Python Notes folder window with Mira's seven
  study notes, one row each, always in this order:

  | Note | Title | Unlocks after |
  |---|---|---|
  | `01_print.txt` | print() shows text | the tutorial |
  | `02_variables.txt` | Variables store values | Chapter 1 |
  | `03_slicing.txt` | Strings and slicing | Chapter 2 |
  | `04_lists.txt` | Lists and indexing | Chapter 3 |
  | `05_loops.txt` | for loops | Chapter 4 |
  | `06_if_else.txt` | if and else | Chapter 5 |
  | `07_functions.txt` | Functions and return | Chapter 6 |

  A note unlocks right when the puzzle that teaches its topic is solved, and
  only when the tutorial and every earlier chapter are solved too, so notes
  never unlock out of order. The notes are frozen plain data in
  `src/game/pythonNotesCatalog.js`. They explain the concept with their own
  examples and never contain a puzzle's starter code or answer.
- An unlocked row shows the file name, the title, and "Unlocked". A locked
  row shows a padlock, the file name, and "Solve a puzzle to unlock.", and
  nothing else of the note. Opening a locked row shows the shared "Not
  available yet" dialog with "<file name> is not available yet." and "Solve
  a puzzle to unlock.". It starts no puzzle, and focus goes back to the row
  when it closes. If a puzzle is solved while the folder is open, the row
  turns unlocked in place without moving focus.
- The folder works like File Explorer: one row in the Tab order, arrow keys,
  Home, and End move the selection, a click selects, and Enter or a double
  click opens. A screen reader reads the list as "Python Notes" and each row
  as "<file name>, <title>, unlocked" or "<file name>, locked. Solve a puzzle
  to unlock.".
- A note window, titled with the file name, shows the title, a few lines of
  explanation, the example code under "Example", what it prints under
  "Output", a line that suggests a change to try, a short closing line from
  Mira, and a "Try it" button. Code and output use a monospace font and keep
  every space and line break. All text is plain text, with no links.
- "Try it" opens the Scratchpad window with the note's example code in the
  code box, an empty output area, and focus in the code box. If the
  Scratchpad is already open, "Try it" focuses it, replaces the code, and
  clears the output. Only one Scratchpad is open at a time, and closing it
  throws its code and output away.
- In the Scratchpad, "Run Code" or Ctrl+Enter runs the code as typed on the
  same Python runner as the puzzles, with the same limits: 5 seconds per run
  and 10,000 characters of output. Tab moves focus and never types a tab
  character. While Python loads or runs, the button is disabled and the
  status line says "Loading Python..." or "Running...". The output area shows
  what the program printed, or "The program printed nothing.".
- Problems show the same friendly messages as the puzzles: "The laptop is
  resisting you." with the Python error (and the line number for a syntax
  error), "The laptop is stuck in a loop. Try again." after 5 seconds, "The
  laptop is overwhelmed. Try again." when the output is too long, and the
  load error message with a "Try again" button that reloads Python.
- The Scratchpad is free practice. It checks no answer, shows no hint, saves
  no code or result, and changes no saved progress.
- A finished run's output is announced once through the shared screen reader
  live region, or "The program printed <n> lines." when it is longer than
  500 characters. "Loading Python..." and "Python is ready." are announced
  once each, "Running..." is not.
- When a note unlocks, a quest notification tells the player: "New note:
  print()", "New note: variables", "New note: slicing", "New note: lists",
  "New note: for loops", "New note: if and else", and "New note: functions",
  each with "Mira left a note about this.". It shows after the notifications
  the same solve already shows ("New note: print()" after "New Quest: Find
  Mira's diary"). Click it, or press Enter on it, to open the note. These
  notifications follow every rule of the other quest notifications: one at a
  time, once per save, and never while a dialog is open, while the player is
  typing, while the wallpaper scare toast is visible, or while the tab is
  hidden. If the page reloads before one has shown, it shows when the
  Desktop opens. They never become the current quest, so the idle reminder
  for the diary works as before.
- Fresh-save fix: on the first tutorial finish the Desktop mounts before
  `tutorialComplete` is saved, so its session copy still said "not solved".
  The success transition now also tells the Desktop's session copy, right
  after the save (and also when the save fails). "New note: print()" now
  shows after "New Quest: Find Mira's diary" with no reload, and
  `01_print.txt` shows as unlocked.
- Python Notes has no scares, no sound, and no animation. It requests no
  scare and works the same with Calm Mode on or off. In Calm Mode and with
  reduced motion its windows and rows show and hide with no animation or
  transition. The "New note" notifications are help, not scares, so they
  also show in Calm Mode, with the existing notification behavior.
- Every Python Notes window moves, resizes, minimizes, maximizes, and closes
  like the other Notes windows, has one Taskbar button, and opens fully
  inside the screen from 1280x720 to 1920x1080. Python Notes windows do not
  open while a dialog is open. "Reset game" closes them.
- Saved progress moved to version 7 with no new field. Version 1 to 6 saves
  migrate automatically. Notes that an older save already unlocked are
  recorded as shown in `shownQuestIds`, so no flood of "New note"
  notifications appears after the update. "Reset game" locks every note
  again, so each "New note" notification can show again.

### Fourth wall
- Four small scares reach a little outside the fake laptop: the browser tab
  title, a file name, the player's local time, and a cursor that is not the
  player's. A new thought also notices when the player comes back after a
  long absence. Spoilers below.
- **Tab title** (after Chapter 2, may repeat). When the page is hidden (for
  example, the player switches to another tab), the tab title reads "come
  back...". The original title returns the moment the page is visible
  again. It can happen on every later hide, and it saves nothing.
- **File name glitch** (after Chapter 2, once per save). When File Explorer
  is open (not minimized) and the player has done nothing for 3 seconds,
  one unlocked file name, picked at random, shows "n_corvin" for 400 ms,
  then its real name again. Only the visible text changes: a screen reader
  still reads the real name and status, and the row's focus, selection,
  and keys stay the same. With reduced motion the name swaps instantly
  with no flicker. If File Explorer closes or redraws its list during the
  glitch, the real names come back.
- **Late-night message** (once per save). When the Desktop appears between
  00:00 and 03:59 local time, a message toast from `n_corvin` says "Up late
  again? So was she." It behaves like the other n_corvin toasts: it uses
  the same toast slot, plays the message sound, is announced once, closes
  after 8 seconds or with its close button, and tries once more about 3
  seconds later if the player was typing. It is dropped, and not counted as
  shown, if the tab is hidden, a dialog is open, an ending is running, or
  another toast is visible. It can then show the next time the Desktop
  appears inside those hours.
- **Ghost cursor** (after Chapter 4, once per save). After 20 seconds with
  no input on the Desktop, a faint cursor drifts in from the edge of the
  screen over 2 seconds to `note.txt` in File Explorer (or to the File
  Explorer icon when File Explorer is not visible), waits 500 ms, and opens
  `note.txt` through the normal file opening. Then the thought "I didn't
  click that." follows. With reduced motion the cursor appears on its
  target with no movement and the file opens after 1 second. The player's
  real pointer is never moved, captured, or hidden, and the ghost cursor
  never takes clicks.
- **Ghost cursor retry.** Any key press, mouse or pointer movement, click,
  wheel, or touch during an attempt removes the cursor at once and opens
  nothing. A dialog, an ending, a hidden tab, or Calm Mode also cancels it.
  After one cancelled attempt, the ghost cursor may try once more after
  another full 20 seconds of idle time. After two cancelled attempts it
  stops for that Desktop. A page load starts the count again.
- **Came back thought** (once per save). When the Desktop appears at least
  12 hours after the player was last seen, the thought "You came back. I
  knew you would." shows. The game saves the time it last saw the player
  when the Desktop opens and each time the tab is hidden. It is a thought,
  not a scare, so it follows the thought rules and also shows in Calm Mode.
- Shared rules: no scare starts in Calm Mode, while the player is typing,
  while a dialog is open (puzzle, "Not available yet", the ending choice,
  the Ending B screen, or the title card), or during an ending. Every
  scare goes through the existing scare gate. Turning Calm Mode on removes
  the late-night toast, ends a running glitch or ghost cursor, and puts the
  tab title back at once. "Reset game" and leaving the Desktop end every
  effect and restore the tab title.
- In Calm Mode and with reduced motion the new effects have no animation or
  transition. The tab title, the file name glitch, and the ghost cursor make
  no screen reader announcement, and nothing moves focus except opening
  `note.txt`.
- Privacy: the fourth wall reads only the local time and whether the page
  is visible. It uses no camera, microphone, location, clipboard, file
  picker, notification permission, pointer lock, or user name, and never
  checks for developer tools. Its input listeners are passive and never
  block or change an event.
- Saved progress moved to version 8 with the new fields `shownScareIds` (the
  once-per-save scares already shown: `fileGlitch`, `lateNight`,
  `ghostCursor`) and `lastSeenAt` (the time the player was last seen, or
  `null`), directly after `shownThoughtIds`. Version 1 to 7 saves migrate
  automatically and start with `shownScareIds: []` and `lastSeenAt: null`,
  so a returning player can see each once-per-save scare once and gets no
  came back thought on the first Desktop after the update. Migration never
  adds `t-cameback` or `t-ghostcursor`, so migrated saves get no bubble for
  either. "Reset game" clears both fields and keeps only Calm Mode.

## ARG

The game has a small alternate reality game (ARG) layer: some clues lead
outside the fake OS. Spoilers below.

- **Console message.** When the game loads, four lines from "M" appear once
  in the browser's developer console (`src/game/devConsole.js`). The third
  line, "I'm not where they think I am.", comes just before the signature
  "— M". "Reset game" does not repeat them. The game never tells the player
  to open the developer tools and never checks whether they are open.
- **Diary clue.** The last line of `mira_diary.txt`, after Chapter 1, says
  "They took my name off our team page. If you need proof I existed, it's
  still there: /vellum-labs/team". The address is plain text, not a link.
- **Note postscript.** Mira's note (the sticky note on the lock screen and
  the `note.txt` window) now ends with a ninth line after "- Mira": "P.S.
  Not everything I left is on the screen."
- **Team page.** `vellum-labs/team.html` is the website of the fictional
  studio Vellum Labs. It shows Daniel Corvin as "Senior Developer, creator
  of HalloWin", two other staff, and a blank card that says only
  "Developer". Viewing the page source shows a comment about who was
  removed.
- **Restore effect.** The team page reads the game's save from localStorage
  (same key, same `deserializeProgress` logic as the game). The blank card
  shows Mira Hale again only after Ending A ("Send the evidence"), when the
  saved `endingChosen` is `"A"`. Daniel Corvin's role then reads "Senior
  Developer". Before Ending A, after Ending B only, and for every save older
  than version 5, the card stays blank. This replaces the earlier rule that
  restored the card after Chapter 1. The decision is a pure function in
  `src/game/teamRestore.js`. Missing or corrupt storage leaves the card
  blank. The page never writes to the save, and `team.html` itself is
  unchanged.
- The team page is a plain static page with relative paths only, no
  external links, and no social accounts.
- **Finding the team page.** `/vellum-labs/team` in the diary is a path to
  add to the game's own address, `<Site_Base>vellum-labs/team`. On GitHub
  Pages the Site_Base is `https://<owner>.github.io/<repo>/`, so for the
  live demo the page is
  https://dhiyanajwa.github.io/hallowin/vellum-labs/team. Both
  `<Site_Base>vellum-labs/team` and `<Site_Base>vellum-labs/team.html` work
  on GitHub Pages: the Pages workflow (`.github/workflows/pages.yml`)
  publishes the `vellum-labs/` folder, GitHub Pages serves `team.html` for
  the path without `.html`, and `team.html` loads its styles, script, and
  avatars by relative paths, so both addresses load the same files. The
  host root (`https://<owner>.github.io/vellum-labs/team`) is outside the
  repository site and is not covered. Netlify also serves `team.html` for
  `vellum-labs/team`. A plain local server may need the full name
  `vellum-labs/team.html`.
- The team page has no scares and no animation, so Calm Mode has nothing to
  turn off there.

## File map

```
index.html
src/
  main.js                 Start-up and screen switching
  os/
    boot.js               Boot screen
    lockscreen.js         Lock screen
    controls.js           Calm Mode toggle, Full screen button, and "Reset game"
    fullscreen.js         Full screen support check, requests, and button sync
    successTransition.js  Tutorial success: save, fade, mount the desktop,
                          update the Desktop's session copy
    desktop.js            Desktop shell: wallpaper, icons, file opening,
                          Countdown owner, the ending flows, the
                          thoughts.txt window, the Python Notes windows,
                          and the opt-in fourth wall
    taskbar.js            Taskbar, task buttons, Full screen button, clock,
                          Calm Mode indicator, Countdown slot
    startMenu.js          Start menu, pinned apps, and the Python Notes icon
    windowManager.js      Window DOM: drag, resize, buttons, move mode
    windowModel.js        Pure window geometry, stacking, and focus
    iconGrid.js           Pure arrow-key navigation for icon grids and lists
    clockText.js          Pure clock text (date fixed to Oct 31)
    atmosphere.js         Wallpaper scare, both n_corvin message toasts, the
                          late-night n_corvin toast, the Ending B sign-in
                          toast, the Ending A mira_hale toast, and toasts
    fourthWall.js         Fourth wall shell: tab title, file name glitch,
                          ghost cursor, idle time, and lastSeenAt saves
    questNotifier.js      Quest notification toasts (rendering, actions, focus)
    thoughtBubble.js      Thought bubble DOM shell: timers, holds, pauses,
                          focus, announcements, and saving shown thoughts
    countdownClock.js     Countdown timer and its taskbar display
  apps/
    explorer.js           File Explorer and Recycle Bin view
    notes.js              Sticky note, Notes window (with the italic thought
                          style for thoughts.txt), and messages.db window
    contacts.js           contacts.zip window (contact cards)
    pythonNotes.js        Python Notes folder window and note windows
    pythonEditor.js       Scratchpad (runs code, checks and saves nothing)
  game/
    devConsole.js         ARG console message (logged once)
    teamRestore.js        Pure team page restore decision (reads the save)
    unlockDialog.js       Shared "Access Denied" dialog shell
    puzzleDialog.js       Shared puzzle dialog
    puzzle.js             Pure output checker and puzzle validation
    answerChecker.js      Tutorial checker (uses puzzle.js)
    files.js              Pure file catalog, chapter chain, status, open routing,
                          "Solve ... first." lines, and the File Explorer list
                          with thoughts.txt
    progress.js           Saved progress (version 8), migration of versions 1
                          to 7 with thought and note catch-up, merged saves,
                          and the Scare_Id list
    fourthWallRules.js    Pure fourth wall constants, texts, and decisions
    pythonNotesCatalog.js Pure catalog of the seven Python Notes and their
                          unlock rule
    countdown.js          Pure Countdown model: remaining time, pauses, MM:SS
    ending.js             Pure ending state machine and ending texts
    quests.js             Pure quest catalog and quest validation
    questEngine.js        Pure quest queue, relevance, holds, and idle reminder
    thoughts.js           Pure thought catalog, validation, and catch-up ids
    thoughtEngine.js      Pure thought queue, holds, timing, and pauses
    scares.js             Scare gate (Calm Mode and typing)
    chime.js              Synthesized success chime
    notifySound.js        Synthesized message sound
    focusTrap.js          Focus trap for dialogs and the Start menu
    liveRegion.js         Screen reader announcements
    pythonRunner.js       Main-thread owner of the Python worker
    outputCapture.js      Output capture and size cap
  chapters/
    tutorial.js           Tutorial puzzle
    chapter1.js           Chapter 1 puzzle, lesson, and diary text
    chapter2.js           Chapter 2 puzzle (string slicing) and message lines
    chapter3.js           Chapter 3 puzzle (lists and indexing) and contact cards
    chapter4.js           Chapter 4 puzzle (for loops) and design file lines
    chapter5.js           Chapter 5 puzzle (if/else) and door log lines
    chapter6.js           Chapter 6 puzzle (functions and return) and trace lines
  workers/
    pythonWorker.js       Pyodide Web Worker
styles/
  main.css                Imports every partial below
  a11y.css, boot.css, lockscreen.css, controls.css, notes.css,
  unlockDialog.css, desktop.css, taskbar.css, startMenu.css,
  windows.css, explorer.css, contacts.css, puzzle.css, endings.css,
  thoughts.css, pythonNotes.css, fourthWall.css
assets/images/
  hallowin-logo.svg, mira-avatar.svg, wallpaper.svg,
  team-daniel.svg, team-iris.svg, team-tomas.svg, team-blank.svg
vellum-labs/
  team.html               Fictional studio team page (ARG)
  team.css                Team page styles
  team.js                 Restore effect: fills the blank card and changes
                          Daniel's role after Ending A
tests/                    Unit and property tests (node --test, fast-check)
  quests.test.js                      Quest catalog examples
  quests.validate.property.test.js    Quest validation never throws, flags bad fields
  progress.v3.test.js                 Current-version saves, shown ids, and merged saves
  progress.v2tov3.property.test.js    Version 2 saves migrate to the current version
  progress.shownIds.property.test.js  Shown notification ids are cleaned on load
  progress.merge.property.test.js     Merged saves never revert other fields
  progress.v4.test.js                 Version 4 defaults, key order, migration, Reset
  progress.v5.test.js                 Version 5 defaults, key order, migration, merge, Reset
  progress.v6.test.js                 Version 6 defaults, key order, shown thoughts, Reset
  progress.v7.test.js                 Version 7 note catch-up, current-version check, Reset
  progress.v8.test.js                 Version 8 fields, Scare_Ids, migration, merge, Reset
  questSim.js             Quest engine test harness (not a test file)
  thoughtSim.js           Thought engine and bubble test harness (not a test file)
  fourthWallHarness.js    Fourth wall test harness (not a test file)
docs/manual-qa.md         Manual QA checklist
```

New in Phase 2: `desktop.js`, `taskbar.js`, `startMenu.js`,
`windowManager.js`, `windowModel.js`, `iconGrid.js`, `clockText.js`,
`atmosphere.js`, `successTransition.js`, `explorer.js`, `puzzleDialog.js`,
`puzzle.js`, `files.js`, `chime.js`, `chapter1.js`, the matching CSS
partials, and `wallpaper.svg`. The Phase 1 `placeholderDesktop.js` was
removed. Its chime moved to `src/game/chime.js` and its success transition
moved to `src/os/successTransition.js`.

New in Phase 3: `src/game/quests.js`, `src/game/questEngine.js`,
`src/os/questNotifier.js`, and the `.quest-toast` rules in
`styles/desktop.css`. `progress.js`, `desktop.js`, `atmosphere.js`, and
`main.js` got small additive hooks. New tests:

```
tests/
  questEngine.test.js                     Quest engine examples
  questEngine.once.property.test.js       Each notification shows once, across reloads
  questEngine.order.property.test.js      Shown order equals queue order
  questEngine.typing.property.test.js     No notification while typing
  questEngine.holds.property.test.js      Dialog, wallpaper scare, and hidden-tab holds
  questEngine.single.property.test.js     At most one notification visible
  questEngine.relevance.property.test.js  Outdated quests are never shown
  questEngine.idle.property.test.js       Idle reminder timing and uniqueness
  questEngine.hidden.property.test.js     Hidden time does not count as idle
  questEngine.calm.property.test.js       Calm Mode does not change quests
  questNotifier.test.js                   Notification DOM, keyboard, and focus
  desktop.quests.test.js                  Desktop quest hooks and merged saves
  atmosphere.quests.test.js               Wallpaper scare toast hooks
  imports.test.js                         Import graph of the quest modules
  quests.test.js                          Quest catalog examples
  quests.validate.property.test.js        Quest validation never throws, flags bad fields
  progress.v3.test.js                     Version 3 saves, migration, and merged saves
  progress.v2tov3.property.test.js        Version 2 saves migrate to version 3
  progress.shownIds.property.test.js      Shown notification ids are cleaned on load
  progress.merge.property.test.js         Merged saves never revert other fields
  questSim.js                             Shared harness for the engine tests
```

The five existing progress test files were updated for version 3.

New for Full screen: `src/os/fullscreen.js` and the `.fullscreen-toggle` and
`.taskbar__fullscreen` rules in `styles/controls.css` and
`styles/taskbar.css`. `controls.js` and `taskbar.js` got small additive
mounts. The boot screen, lock screen, and Start menu get the button through
the shared controls, so they did not change. New tests:

```
tests/
  fullscreen.test.js                      Button, labels, clicks, and listener release
  fullscreen.support.property.test.js     Support check never throws, hides the button
  fullscreen.sync.property.test.js        Every button matches the full screen state
  fullscreen.request.property.test.js     One correct request per click, none while pending
  fullscreen.reject.property.test.js      Failed requests end cleanly and announce once
  fullscreen.static.test.js               No keydown, scares, progress, or localStorage
  controls.fullscreen.test.js             Shared controls order, unmount, and Reset
  taskbar.fullscreen.test.js              Taskbar tray order, destroy, and open Start menu
  startMenu.fullscreen.test.js            One Full screen button in the Start menu footer
  fakeFullscreen.js                       Fake full screen document (not a test file)
```

No existing test file changed.

New for the ARG layer: `src/game/devConsole.js`, `src/game/teamRestore.js`,
the `vellum-labs/` folder, and four team avatars. `chapter1.js` got one diary
line, `main.js` one console call, `boot.js` the game title under the OS
name, and the Pages workflow now also publishes `vellum-labs/`. New tests:

```
tests/
  teamRestore.test.js                     Restore decision examples, storage reads only
  teamRestore.match.property.test.js      Valid save restored exactly after Chapter 1
  teamRestore.total.property.test.js      Restore decision never throws, always a boolean
  teamRestore.broken.property.test.js     Save with a missing or mistyped field never restored
  teamRestore.legacy.property.test.js     Version 1 and 2 saves follow the game's migration
  teamRestore.read.property.test.js       Save read never throws and never writes
  teamPage.test.js                        Restore effect on a fake team page
  teamPage.restore.property.test.js       Card restored exactly when the decision says so
  teamPage.static.test.js                 Team page comments, cards, footer, no links; title; deploy
  devConsole.test.js                      Exact console lines, logged once
  devConsole.once.property.test.js        Console message tried once per load, never throws
  boot.title.test.js                      Game title under the HalloWin name on the boot screen
```

`tests/chapter1.test.js` got one new test for the final diary line.

New for Chapters 2 and 3: `src/chapters/chapter2.js`,
`src/chapters/chapter3.js`, `src/apps/contacts.js`, and
`styles/contacts.css` (imported from `styles/main.css`). `files.js` got the
chapter chain and the "Solve ... first." lines, `quests.js` and
`questEngine.js` the new quests and the `fileOpenedAfterSolve` trigger,
`progress.js` version 4, `atmosphere.js` the n_corvin message toast,
`notes.js` a focusable option for the `messages.db` window, `desktop.js` the
puzzle and reward tables, and `main.js` two callbacks. Small rules were added
to `styles/notes.css`, `styles/desktop.css`, and `styles/unlockDialog.css`.
New tests:

```
tests/
  chapter2.test.js                          Chapter 2 puzzle and message lines
  chapter3.test.js                          Chapter 3 puzzle and contact cards
  puzzle.chapters.property.test.js          Right output accepted from any program, near misses rejected
  files.chapters.test.js                    File status and route for every chapter combination
  files.chapterOrder.property.test.js       A later file is never opened before the earlier chapter
  files.routeStatus.property.test.js        Routing never throws and matches the file status
  quests.chapters.test.js                   New quests, relevance rules, and catch-up
  quests.relevanceChain.property.test.js    Relevance rules never throw and follow the chapter chain
  chapters.quests.property.test.js          Chapter quests show once, in order, only when relevant
  progress.v4.test.js                       Version 4 defaults, key order, migration, Reset
  progress.v4.migrate.property.test.js      Migration never throws, always returns version 4
  progress.v4.legacy.property.test.js       Version 1, 2, and 3 saves migrate without losing a field
  progress.v4.roundtrip.property.test.js    Version 4 progress round-trips
  progress.v4.merge.property.test.js        Saves never revert the new chapter fields
  progress.v4.reset.property.test.js        Reset keeps only Calm Mode
  contacts.test.js                          Contact cards, list semantics, text only
  corvin.test.js                            n_corvin toast texts, close, Calm Mode, typing, no dimming
  corvin.gate.property.test.js              n_corvin toast obeys the scare gate, retries at most once
  corvin.quests.property.test.js            Quest notification and n_corvin toast never visible together
  desktop.chapters.test.js                  "Solve ... first." line, Chapter 2 and 3 solves and rewards
  chapters.static.test.js                   Import rules, wiring, no new assets, no brand names
```

These existing tests were updated for version 4 and the new unlock order:
`progress.migrate.test.js`, `progress.v1.property.test.js`,
`progress.migrate.property.test.js`, `progress.v2tov3.property.test.js`,
`progress.v3.test.js`, `progress.roundtrip.property.test.js`,
`progress.merge.property.test.js`, `progress.reset.property.test.js`,
`progress.shownIds.property.test.js`, `quests.test.js`, `files.test.js`,
`files.route.property.test.js`, `questEngine.relevance.property.test.js`,
and `questEngine.idle.property.test.js`. No other existing test file changed.

New for Chapters 4 to 6 and the endings: `src/chapters/chapter4.js`,
`src/chapters/chapter5.js`, `src/chapters/chapter6.js`,
`src/game/countdown.js`, `src/game/ending.js`, `src/os/countdownClock.js`,
and `styles/endings.css` (imported from `styles/main.css`). The three
chapter files import nothing. `files.js` got the four new files, the longer
chapter chain, and their "Solve ... first." lines, `quests.js` and
`questEngine.js` the new quests and the `countdownEnded` trigger,
`progress.js` version 5 and the ending merge, `atmosphere.js` the second
n_corvin toast and the sign-in toast, `taskbar.js` the Countdown slot,
`desktop.js` the new puzzles, rewards, Countdown, and endings,
`teamRestore.js` and `vellum-labs/team.js` the restore after Ending A, and
`main.js` the new callbacks. New tests:

```
tests/
  chapter4.test.js                          Chapter 4 puzzle and design file lines
  chapter5.test.js                          Chapter 5 puzzle and door log lines
  chapter6.test.js                          Chapter 6 puzzle and trace lines
  trace.lines.property.test.js              Trace lines put today last, keep only earlier logins
  puzzle.late.property.test.js              Right output accepted from any program, near misses rejected
  files.late.test.js                        Status, route, and "Solve ... first." line of every new file
  late.chapterOrder.property.test.js        Chapter order is never skipped, routing never throws
  quests.late.test.js                       New quests, relevance rules, countdownEnded, and catch-up
  late.quests.property.test.js              New quests show once and only while relevant
  progress.v5.test.js                       Version 5 defaults, key order, migration, merge, Reset
  progress.v5.migrate.property.test.js      Migration never throws, always returns version 5
  progress.v5.legacy.property.test.js       Version 1 to 4 saves migrate without losing a field
  progress.v5.roundtrip.property.test.js    Version 5 progress round-trips
  progress.v5.merge.property.test.js        Saves never downgrade endingChosen or revert new fields
  progress.v5.reset.property.test.js        Reset keeps only Calm Mode
  countdown.test.js                         Countdown model: start, MM:SS, pauses, stop at 00:00
  countdown.pause.property.test.js          Countdown never runs while paused
  countdownClock.test.js                    Countdown display, tray order, announcements, removal
  secondToast.test.js                       Second n_corvin toast and sign-in toast
  secondToast.gate.property.test.js         Second n_corvin toast obeys the scare gate
  lateChapters.flow.test.js                 Chapter 4 to 6 solves, rewards, toast request, Countdown
  endings.test.js                           Ending choice dialog, Ending A, Ending B, "Try again"
  ending.reducer.property.test.js           One save per ending choice, nothing after destroy
  restore.ending.test.js                    Team page restore after Ending A and Daniel's role
  restore.ending.property.test.js           Restore exactly when the saved ending is "A"
  late.static.test.js                       Imports, wiring, no new assets, no brand names
```

These existing tests were updated for version 5, the new quests, and the
team page rule: `progress.migrate.test.js`, `progress.v1.property.test.js`,
`progress.migrate.property.test.js`, `progress.v2tov3.property.test.js`,
`progress.v3.test.js`, `progress.roundtrip.property.test.js`,
`progress.merge.property.test.js`, `progress.reset.property.test.js`,
`progress.shownIds.property.test.js`, `progress.v4.test.js`,
`progress.v4.legacy.property.test.js`, `progress.v4.migrate.property.test.js`,
`progress.v4.merge.property.test.js`, `progress.v4.reset.property.test.js`,
`progress.v4.roundtrip.property.test.js`, `quests.test.js`,
`quests.chapters.test.js`, `quests.relevanceChain.property.test.js`,
`teamRestore.test.js`, `teamRestore.match.property.test.js`,
`teamRestore.legacy.property.test.js`, `teamRestore.broken.property.test.js`,
`teamPage.test.js`, and `teamPage.restore.property.test.js`. In
`desktop.chapters.test.js` only the `puzzleFor("chapter4")` check became
`puzzleFor("chapter7")`. No other existing test file changed.

New for the inner thoughts: `src/game/thoughts.js` (imports nothing),
`src/game/thoughtEngine.js` (imports only `thoughts.js`),
`src/os/thoughtBubble.js` (imported only by `main.js`, never imports
`scares.js`), and `styles/thoughts.css` (imported from `styles/main.css`).
`files.js` got the `thoughts.txt` entry and the File Explorer list,
`progress.js` version 6, `shownThoughtIds`, and the catch-up (it now also
imports `thoughts.js`), `desktop.js` the `thoughts.txt` window, `notes.js`
the italic thought style option and the `note.txt` postscript, `chapter1.js`
the new last diary line, `devConsole.js` the fourth console line, and
`main.js` the thought bubble with the page visibility source and the six
forwarded Desktop callbacks. New tests:

```
tests/
  thoughts.catalog.test.js                  Exact catalog, order, triggers, freezing, validation examples
  thoughts.validate.property.test.js        Thought validation never throws, flags broken thoughts
  thoughts.content.test.js                  No puzzle answers, brand, dark, or threat words, key names, "F12", or "console"
  thoughts.order.property.test.js           Thoughts start in queue order and never early
  thoughts.once.property.test.js            A thought is never shown twice, across reloads
  thoughts.holds.property.test.js           Dialog, typing, and hidden-tab holds; visible time pauses
  thoughts.explorerFiles.property.test.js   File Explorer list is the eight files plus an unlocked thoughts.txt
  thoughts.catchUp.property.test.js         Catch-up ids follow the chapter table; id cleaning never throws
  thoughts.catchUp.test.js                  Catch-up of version 1 to 5 saves and the Desktop catch-up
  thoughts.file.test.js                     thoughts.txt in File Explorer and its Notes window
  thoughts.styles.test.js                   Italic text, sizes, position, width, and stacking order
  thoughts.wiring.test.js                   main.js wiring, visibility source, import rules, no new assets
  thoughtBubble.test.js                     Bubble timing, holds, pauses, close, focus, motion, destroy
  progress.v6.test.js                       Version 6 defaults, key order, shown thoughts, Reset, save patch
  progress.v6.migrate.property.test.js      Migration never throws and keeps every field
  progress.v6.merge.property.test.js        Saves never remove a shown thought id
  progress.v6.roundtrip.property.test.js    Version 6 progress round-trips
  story.changes.test.js                     Diary line, note postscript, console lines, team page paths
  thoughtSim.js                             Engine and bubble harness with a fake clock (not a test file)
```

These existing tests were edited, each only for its reason:

- Version 6 (version number, `shownThoughtIds` in defaults, fixtures, and key
  order, catch-up ids in migration results, newer-version example `7`, and a
  thought writer in the merge model): `progress.merge.property.test.js`,
  `progress.migrate.property.test.js`, `progress.migrate.test.js`,
  `progress.reset.property.test.js`, `progress.roundtrip.property.test.js`,
  `progress.shownIds.property.test.js`, `progress.v1.property.test.js`,
  `progress.v2tov3.property.test.js`, `progress.v3.test.js`,
  `progress.v4.legacy.property.test.js`, `progress.v4.merge.property.test.js`,
  `progress.v4.migrate.property.test.js`, `progress.v4.reset.property.test.js`,
  `progress.v4.roundtrip.property.test.js`, `progress.v4.test.js`,
  `progress.v5.legacy.property.test.js`, `progress.v5.merge.property.test.js`,
  `progress.v5.migrate.property.test.js`, `progress.v5.reset.property.test.js`,
  `progress.v5.roundtrip.property.test.js`, and `progress.v5.test.js`.
- The new last diary line: `chapter1.test.js`.
- The `note.txt` postscript as the last sticky note line: `screens.test.js`.
- The fourth console line (and a call count of `CONSOLE_LINES.length`):
  `devConsole.test.js`.
- The nine-file File Explorer with `thoughts.txt` after `note.txt`:
  `lateChapters.flow.test.js`.
- The `progress.js` import of `thoughts.js`: `imports.test.js`.

No other existing test file changed.

New for Python Notes: `src/game/pythonNotesCatalog.js` (imports nothing),
`src/apps/pythonNotes.js` (the folder window and note windows),
`src/apps/pythonEditor.js` (the Scratchpad), and `styles/pythonNotes.css`.
The two app files never import `scares.js`, `puzzle.js`,
`answerChecker.js`, or `progress.js`, and never touch localStorage. Changed
files:

- `src/game/quests.js`: the seven "New note" quests and their seven
  relevance rules, appended at the end, and the frozen list
  `NOTE_QUEST_IDS`. It still imports nothing.
- `src/game/progress.js`: version 7, the note catch-up for version 1 to 6
  saves, and `isCurrentProgress`. It still imports only `quests.js` and
  `thoughts.js`.
- `src/os/desktop.js`: the Python Notes app, note file names in `openFile`,
  the Scratchpad on the shared Python runner, `markTutorialComplete` (sets
  `tutorialComplete` in the session copy only, saves nothing), and
  `PYTHON_NOTES_WINDOW_SIZES`.
- `src/os/successTransition.js`: calls the Desktop's `markTutorialComplete`
  after the save attempt, so the fresh-save "New note: print()"
  notification shows without a reload. It is still the only writer of
  `tutorialComplete`.
- `src/os/startMenu.js`: the fourth pinned app and its inline SVG icon.
- `src/os/taskbar.js`: an `svgIcon` slot for pinned app buttons.
- `styles/main.css`: the `@import` of `pythonNotes.css`.

`main.js`, `questEngine.js`, `questNotifier.js`, `files.js`, the thought
modules, and the `vellum-labs/` and `assets/` folders did not change. New
tests:

```
tests/
  pythonNotes.catalog.test.js                       Exact notes, order, unlock chapters, line limits, freezing, lookup
  pythonNotes.content.test.js                       No puzzle code or answers, brand, dark, or threat words, links, "F12", or "console"
  pythonNotes.output.test.js                        Example output equals a JavaScript model of each example
  pythonNotes.status.property.test.js               Note status matches the unlock rule and never throws
  pythonNotes.prefix.property.test.js               Unlocked notes form a prefix of the catalog order
  pythonNotes.relevance.property.test.js            Each "New note" relevance rule matches its note's status
  pythonNotes.quests.test.js                        "New note" quests: definitions, order, once per save, catch-up, action
  pythonNotes.folder.test.js                        Folder rows, locked rows, keyboard, dialog, focus return, live update
  pythonNotes.window.test.js                        Note window parts, monospace text, name, and "Try it"
  pythonNotes.scratchpad.test.js                    Scratchpad runs, keys, statuses, messages, stale results, announcements
  pythonNotes.scratchpad.property.test.js           Scratchpad passes the exact code once and ignores stale results
  pythonNotes.scratchpad.static.test.js             No answer checks, scares, storage, worker, or forbidden imports
  pythonNotes.apps.test.js                          Four pinned apps, icon, Recommended list, open and focus
  pythonNotes.openFile.test.js                      openFile for note file names, other ids unchanged
  pythonNotes.dialogGuard.test.js                   No Python Notes window or code change while a dialog is open
  pythonNotes.wiring.test.js                        Hooks, throwing renderers, destroy, Reset, window operations, Calm Mode
  pythonNotes.styles.test.js                        Font sizes, system fonts, contrast, focus ring, motion guards, import
  pythonNotes.layout.test.js                        Windows open inside the screen from 1280x720 to 1920x1080
  pythonNotes.tutorialFlow.test.js                  Fresh tutorial finish shows "New note: print()" with no reload
  pythonNotes.markTutorialComplete.property.test.js markTutorialComplete changes only tutorialComplete in the session copy
  progress.v7.test.js                               Version 7 note catch-up, current-version check, Reset, team page
  progress.v7.migrate.property.test.js              Migration keeps every field, catches up notes, never floods
  progress.v7.roundtrip.property.test.js            Version 7 progress round-trips
```

These existing tests were edited, each only for its reason:

- The seven "New note" quests (and fifteen relevance keys) appended to the
  quest catalog: `quests.test.js`, `quests.chapters.test.js`,
  `quests.late.test.js`, and `quests.relevanceChain.property.test.js`.
- Version 7 (version number, version 6 saves counted as older saves, note
  catch-up ids in expected migration results, and newer-version example
  `8`): `progress.migrate.property.test.js`, `progress.migrate.test.js`,
  `progress.v1.property.test.js`, `progress.v2tov3.property.test.js`,
  `progress.v3.test.js`, `progress.v4.legacy.property.test.js`,
  `progress.v4.migrate.property.test.js`, `progress.v4.reset.property.test.js`,
  `progress.v4.roundtrip.property.test.js`, `progress.v4.test.js`,
  `progress.v5.legacy.property.test.js`, `progress.v5.migrate.property.test.js`,
  `progress.v5.reset.property.test.js`, `progress.v5.roundtrip.property.test.js`,
  `progress.v5.test.js`, `progress.v6.migrate.property.test.js`,
  `progress.v6.roundtrip.property.test.js`, `progress.v6.test.js`, and
  `thoughts.catchUp.test.js` (only its version check).
- The fourth pinned app: `late.static.test.js` (pinned app list),
  `thoughts.wiring.test.js` (`EXISTING_APP_IDS`), and `desktop.test.js`
  (a fourth Desktop icon in the selection and arrow key tests).

No other existing test file changed.

New for the ending polish: no new source file. Changed files:

- `src/game/ending.js`: Mira's letter, the title card lines, the seven
  credits lines, the `unknown.txt` note, the Ending B note, the new timings,
  `typedLines`, and the reducer steps for the toast, the title card, and
  `unknown.txt`. It still imports nothing.
- `src/os/desktop.js`: one shared typing helper for the letter and
  `unknown.txt` (with the click and Enter shortcut), the title card, the
  `unknown.txt` window, the Ending B note, and their cancellation.
- `src/os/atmosphere.js`: the `mira_hale` toast (`showMiraToast`). Every
  existing toast keeps its DOM, text, timing, and sound rule.
- `src/main.js`: the `showMiraToast` callback, next to `showSignInToast`.
- `styles/endings.css`: the title card, the Ending B note, the blank lines
  of the typed windows, and the Calm Mode and reduced motion guards.

Saved progress stays at version 7 with no new field. New tests:

```
tests/
  endingPolish.texts.test.js                  Exact letter, credits, note, and toast texts; timings; no brand words
  endingPolish.reducer.test.js                New and changed reducer steps, destroy, ignored events
  endingPolish.reducer.property.test.js       Reducer never throws, saves only on a valid choice, inert after destroy
  endingPolish.typedText.property.test.js     typedLines matches typedPrefix and only reveals prefixes
  endingPolish.miraToast.test.js              mira_hale toast DOM, sound, Calm Mode, close, replace, destroy
  endingPolish.endingA.test.js                Letter typing, toast, title card, credits, Continue, replay, shortcut
  endingPolish.endingB.test.js                unknown.txt typing, Ending B note and timing, replay, shortcut
  endingPolish.cancel.test.js                 Destroy and Reset stop every ending step
  endingPolish.desktopTyping.property.test.js Typed text only grows as a prefix; the shortcut completes it once
  endingPolish.destroy.property.test.js       Nothing happens after destroy or Reset at any point
  endingPolish.static.test.js                 Imports, wiring, font sizes, motion guards, no new assets
  endingPolish.fixture.js                     Shared Desktop fixture with a fake clock (not a test file)
```

`endings.test.js` was edited only for the new texts and sequences: the new
timing imports, the `unknown` timer in the Ending B steps, the toast step
after the letter, the new first letters of `typedPrefix` results, the seven
credits lines, the letter read from all its lines, the later Credits window
time, and a "Continue" click before reopening `send_evidence.exe`. No other
existing test file changed.

New for the fourth wall: `src/game/fourthWallRules.js` (pure, imports only
`progress.js`), `src/os/fourthWall.js` (imported only by `desktop.js`, never
imports `thoughtBubble.js` or `questNotifier.js`), and
`styles/fourthWall.css`. Changed files:

- `src/game/progress.js`: version 8, `shownScareIds` and `lastSeenAt`, the
  frozen `SCARE_IDS` list and `normalizeShownScareIds`, the merge rules
  (ordered union for `shownScareIds`, maximum for `lastSeenAt`), and version
  7 saves counted as older saves. It still imports only `quests.js` and
  `thoughts.js`.
- `src/game/thoughts.js`: the thoughts `t-cameback` and `t-ghostcursor`
  appended after `t-choice`, the trigger types `cameBack` and
  `ghostCursorOpened`, and no catch-up for either thought. It still imports
  nothing.
- `src/game/thoughtEngine.js`: `applyEvent` got cases for the `cameBack`
  and `ghostCursorOpened` events. The design expected no change here, but
  without these cases the engine ignored both events, so this fix was added
  during implementation with the user's approval.
- `src/os/atmosphere.js`: the late-night toast (`requestLateNightMessage`,
  registered as `lateNight`) with the `onLateNightShown` and
  `isLateNightBlocked` options. Its text comes from `fourthWallRules.js`.
  Every existing toast keeps its DOM, text, timing, and sound rule.
- `src/os/desktop.js`: installs one fourth wall only when `mountDesktop`
  gets `fourthWall: true`, so every other Desktop behaves as before. It
  feeds the fourth wall the File Explorer rows, `openFile`, the Clock, the
  visibility source, and the dialog and ending state, fires the new
  `onCameBack` and `onGhostCursorOpened` hooks, requests the late-night
  toast when the Desktop appears, and destroys the fourth wall on "Reset
  game" and on destroy. `DESKTOP_FIELDS` did not change.
- `src/main.js`: passes `fourthWall: true`, `isTyping: () =>
  gate.isTyping()`, and `requestLateNightMessage` to the Desktop, forwards
  `onCameBack` and `onGhostCursorOpened` only to `think(...)`, and passes
  `onLateNightShown` and `isLateNightBlocked` to the Atmosphere. Its import
  statements did not change.
- `styles/main.css`: the `@import` of `fourthWall.css`.

The new tests and the edited existing tests are listed under
[Fourth wall tests](#fourth-wall-tests).

## How to run

Serve the repository root with any local static server, then open the printed
address in a desktop browser. For example:

```
npx serve
```

or

```
python -m http.server 8000
```

(then open http://localhost:8000).

The game uses ES modules and a Web Worker, and browsers block both on
`file://` pages. Opening `index.html` directly from disk will not run the
game.

Live demo: https://dhiyanajwa.github.io/hallowin/

## Tests

```
npm install
npm test
```

`npm test` runs `node --test` on the unit and property tests in `tests/`. The
tests need no browser, no Pyodide, and no DOM.

Pointer drag, real focus order, animation, sound, and real Python runs are
checked by hand with [docs/manual-qa.md](docs/manual-qa.md).

### Fourth wall tests

New tests for the [Fourth wall](#fourth-wall). The property tests run at
least 100 cases each.

```
tests/
  fourthWallRules.test.js                   Exact constants and texts, late-night hours, 12-hour edges, row pick, ghost start point
  fourthWall.tabTitle.test.js               "come back..." while hidden after Chapter 2, restore on return, destroy, Reset, Calm Mode, repeat
  fourthWall.tabTitle.property.test.js      The tab title is the original title whenever the page is visible
  fourthWall.fileGlitch.test.js             Glitch at 3000 ms, 400 ms name swap, unchanged row name for screen readers, flicker, reduced motion, early restore
  fourthWall.lateNight.test.js              Late-night hour edges, toast DOM, sound, 8000 ms timeout, one announcement, retry, drops
  fourthWall.lateNightRecord.test.js        A shown late-night toast records lateNight once, a dropped one records nothing
  fourthWall.lastSeen.test.js               lastSeenAt saves at install and on every hide, failing saves, no save after destroy
  fourthWall.cameBack.test.js               Came back hook at the 12-hour edges, t-cameback in Calm Mode and thoughts.txt, t-ghostcursor
  fourthWall.ghost.test.js                  Ghost cursor level and idle gates, element attributes, target, reduced motion, cancels, one retry
  fourthWall.ghostDesktop.test.js           Every dialog and ending cancels a ghost attempt; note.txt opens through openFile
  fourthWall.ghost.property.test.js         No window opens after input in an attempt, at most two attempts, at most one completes
  fourthWall.sharedRules.test.js            Calm Mode, typing window edges, each dialog kind, each ending phase, passive listeners
  fourthWall.sharedRules.property.test.js   No scare starts in Calm Mode, while typing, with a dialog open, or during an ending
  fourthWall.oncePerSave.test.js            Each once-per-save scare starts once, also after a reload and a failed save
  fourthWall.oncePerSave.property.test.js   Each once-per-save scare starts at most once per save, across reloads
  fourthWall.thoughts.test.js               The two new thoughts: entries, triggers, freezing, validation, engine events, no catch-up
  fourthWall.wiring.test.js                 No change without fourthWall: true, main.js options and hooks, import rules
  fourthWall.static.test.js                 Assets, banned names, CSS partial, motion guards, no cursor property, text rules
  fourthWallHarness.test.js                 Self-test of the shared fourth wall harness
  progress.v8.test.js                       Version 8 version, key order, defaults, Scare_Ids, migration, merge, Reset, imports
  progress.v8.migrate.property.test.js      Migration never throws and keeps every field
  progress.v8.merge.property.test.js        Merges never lower lastSeenAt or drop a Scare_Id
  progress.v8.roundtrip.property.test.js    Version 8 progress round-trips
  progress.v8.scareIds.property.test.js     Scare_Id cleaning keeps known ids in first-seen order, never throws
  fourthWallHarness.js                      Real fourth wall on the fake DOM with fake timers and store (not a test file)
```

These existing tests were edited, each only for its reason:

- Version 8 (version number 8, `shownScareIds: []` and `lastSeenAt: null`
  in defaults, fixtures, generators, and key order, version 7 saves counted
  as older saves, newer-version example `9`, a version 8 entry in the
  validity oracles, and a fourth wall writer in the merge models):
  `progress.merge.property.test.js`, `progress.migrate.property.test.js`,
  `progress.migrate.test.js`, `progress.reset.property.test.js`,
  `progress.roundtrip.property.test.js`, `progress.shownIds.property.test.js`,
  `progress.v1.property.test.js`, `progress.v2tov3.property.test.js`,
  `progress.v3.test.js`, `progress.v4.legacy.property.test.js`,
  `progress.v4.merge.property.test.js`, `progress.v4.migrate.property.test.js`,
  `progress.v4.reset.property.test.js`, `progress.v4.roundtrip.property.test.js`,
  `progress.v4.test.js`, `progress.v5.legacy.property.test.js`,
  `progress.v5.merge.property.test.js`, `progress.v5.migrate.property.test.js`,
  `progress.v5.reset.property.test.js`, `progress.v5.roundtrip.property.test.js`,
  `progress.v5.test.js`, `progress.v6.merge.property.test.js`,
  `progress.v6.migrate.property.test.js`, `progress.v6.roundtrip.property.test.js`,
  `progress.v6.test.js`, `progress.v7.migrate.property.test.js`,
  `progress.v7.roundtrip.property.test.js`, and `progress.v7.test.js`.
  In `progress.v4.migrate.property.test.js`,
  `progress.v5.migrate.property.test.js`, and
  `progress.v6.migrate.property.test.js`, the generator that removes,
  retypes, or breaks one field of a version 6 save now picks only `version`
  and the version 6 fields, because a version 6 save has no
  `shownScareIds` or `lastSeenAt` to break. This one-line change was
  approved by the user.
- Version 8 in Python Notes tests: `pythonNotes.markTutorialComplete.property.test.js`
  (its valid current-version generator and comments) and
  `pythonNotes.quests.test.js` (two version checks and comments).
- The two new thoughts: `thoughts.catalog.test.js` (the expected catalog
  gains `t-cameback` and `t-ghostcursor`, and the length check is 14),
  `thoughts.content.test.js` (`isSafeTrigger` accepts `cameBack` and
  `ghostCursorOpened`), and `thoughts.catchUp.test.js` (the level 6
  Thoughts window check compares with the twelve story thoughts, and its
  version check is 8).

No other existing test file changed.

## Known Limitations

- Python's module cache (`sys.modules`) is shared across runs. Each run gets a
  clean namespace, so variables, functions, and imports from an earlier run
  are not visible by name. Modules imported in an earlier run stay cached in
  the interpreter, though.

## Credits

All images and sounds are original or royalty-free. No Microsoft logos, names,
or branding are used anywhere in the game.

Quest Notifications (Phase 3) add no sound or image files. They are text only
and reuse the existing toast styling.

The Full screen button adds no sound or image files. It is text only and
reuses the existing control and taskbar button styling.

Chapters 2 and 3 add no sound or image files. The `messages.db` and
`contacts.zip` windows and the n_corvin message toast are text only. The
toast reuses the synthesized message notification sound, and the solves
reuse the success chime.

Chapters 4 to 6 and the endings add no sound, image, or font files. The
reward windows, the countdown, the ending dialog, the `mira.txt` and Credits
windows, and the Ending B screen are text only. The second n_corvin toast and
the sign-in toast reuse the synthesized message notification sound (the
sign-in toast is silent in Calm Mode and with reduced motion), and the solves
reuse the success chime. The team page reuses Mira's existing avatar.

The inner thoughts add no sound, image, or font files. The thought bubble
and the `thoughts.txt` Notes window are text only, use the system font
stack, and play no sound.

Python Notes adds no sound, image, or font file. Its notebook icon and the
padlock on locked rows are original inline SVGs drawn in code
(`src/os/startMenu.js` and `src/apps/pythonNotes.js`), with no logo of any
company or of the Python language. The folder, note, and Scratchpad windows
are text only, use system font stacks (a system monospace stack for code),
and play no sound.

The ending polish adds no sound, image, or font file. The title card, the
`unknown.txt` window, the new Credits window, and the Ending B note are text
only. The `mira_hale` toast reuses the synthesized message notification
sound and is silent in Calm Mode and with reduced motion.

The fourth wall adds no sound, image, or font file. The ghost cursor is an
original wisp shape drawn in code as an inline SVG (`src/os/fourthWall.js`),
not the system arrow and not an image file. The tab title, the file name
glitch, and the late-night toast are text only. The late-night toast reuses
the synthesized message notification sound.

### Sounds
- Success chime: synthesized in code with the Web Audio API
  (`src/game/chime.js`). Used for the tutorial and Chapter 1 to 6 unlocks.
  No audio file is used.
- Message notification sound: synthesized in code with the Web Audio API
  (`src/game/notifySound.js`). Used for the wallpaper scare toast, both
  n_corvin message toasts, the late-night n_corvin toast, the Ending B
  sign-in toast, and the Ending A `mira_hale` toast. No audio file is used.

### Images
- HalloWin logo: self-made SVG (`assets/images/hallowin-logo.svg`). Made in
  Phase 1 and reused in the Start menu.
- Mira's avatar: self-made SVG. Also used on the team page when her card
  is restored after Ending A.
- Team page avatars: self-made SVGs (`assets/images/team-daniel.svg`,
  `team-iris.svg`, `team-tomas.svg`, and the blank placeholder
  `team-blank.svg`).
- Desktop wallpaper: self-made original SVG artwork
  (`assets/images/wallpaper.svg`), with a CSS gradient fallback.

### Fonts
- The game uses system font stacks only, so no font files are bundled. If a
  font file is added to `assets/fonts`, list its name, author, and license
  here.

### Software
- [Pyodide](https://pyodide.org/) runs the player's Python in the browser
  (Mozilla Public License 2.0).
- [fast-check](https://github.com/dubzzz/fast-check) is used for property
  tests (MIT License).

## License

See [LICENSE](LICENSE).
