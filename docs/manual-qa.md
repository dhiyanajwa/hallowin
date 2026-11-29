# HalloWin manual QA checklist

This checklist covers what the automated tests cannot: real pointer input,
focus order, animation, sound, Pyodide output, and screen size. Phase 1,
Phase 2, Phase 3 (Quest Notifications, section 19), the Full Screen
button (section 20), and the ARG layer (section 21) are covered.

## How to run

1. Serve the repository root with a static server, for example `npx serve` or
   `python -m http.server 8000`, then open the printed address (for example
   http://localhost:8000). Opening `index.html` from disk will not work.
2. Use a desktop browser with DevTools. Pyodide loads from a CDN, so you need
   a network connection.
3. Run `npm test` first. All tests must pass before manual QA.

### Useful DevTools snippets

The save lives in localStorage under the key `hallowin.progress`.

- Start over: `localStorage.removeItem('hallowin.progress'); location.reload();`
- Read the save: `localStorage.getItem('hallowin.progress')`
- Reduced motion: DevTools > Rendering > "Emulate CSS media feature
  prefers-reduced-motion" > `reduce`.
- Screen size: DevTools device toolbar, "Responsive", type the width and height.

## Test run record

Copy this table for each run.

| Field | Value |
|---|---|
| Date | |
| Tester | |
| Browser and version | |
| Operating system | |
| Viewport sizes tested | |
| Commit | |
| `npm test` result | |
| Overall result (pass / fail) | |
| Notes and bug links | |

Mark each item `[x]` when it passes. For a failure, leave it unchecked and add
a note under the item.

---

## 1. Phase 1 regression

Start each part from a clean save unless the item says otherwise.

### Boot screen

- [ ] Reload with no save. The screen is black for about 1 second, then the
  HalloWin logo, the name "HalloWin", and a loading indicator show for about
  3 seconds. Then the lock screen appears.
- [ ] Reload with no save and press Enter (or Escape) during boot. The lock
  screen appears at once.
- [ ] With Calm Mode off, the logo may flicker once. With Calm Mode on, it
  never flickers.
- [ ] The Calm Mode toggle and "Reset game" are on the boot screen and work.

### Lock screen and sticky note

- [ ] The lock screen shows a clock, Mira's avatar, the name "Mira Hale", and
  an empty password box with a blinking cursor.
- [ ] The sticky note window titled "note.txt" appears with Mira's 8 lines,
  ending with "- Mira", and an "OK, I'll help" button that has focus.
- [ ] Activating "OK, I'll help" closes the note and shows the tutorial in
  place of the password box.
- [ ] Reload. Boot is skipped and the note does not show again (the tutorial
  shows directly).
- [ ] In Calm Mode the cursor blinks no faster than once per second.

### Tutorial

- [ ] The Access Denied dialog shows the prompt about the password "open",
  the code box with `print("___")`, "Run Code", and "Hint". There is no
  Cancel button.
- [ ] The code box has focus. Escape does not close the dialog.
- [ ] The status reads "Loading Python..." and then "Python is ready.". Run
  Code is disabled until ready.
- [ ] Run `print("___")`. Feedback: "Wrong password. The laptop stays locked."
- [ ] Hint reveals, one per click: "Look at what is between the quotation
  marks.", "Replace the underscores with the password word.", `print("open")`.
  Earlier hints stay visible. A fourth click adds nothing.
- [ ] Reload after 2 hints. The same 2 hints are visible.
- [ ] Tab in the code box moves focus. It never inserts a tab character.
- [ ] Run `print("open")` with Ctrl+Enter. Feedback: "Password accepted.
  Welcome back, Mira." The chime plays (if audio is allowed), the lock screen
  fades out over about 2 seconds, and the Desktop appears.
- [ ] Reload. The Desktop shows directly, with no boot or lock screen.

---

## 2. Desktop, wallpaper, and branding

- [ ] The Desktop fills the viewport with a dark blue gradient wallpaper.
- [ ] The Start_Button shows "HalloWin". The Start_Menu shows the HalloWin
  logo and the name "HalloWin".
- [ ] No Microsoft logo, name, or asset appears anywhere. In DevTools >
  Network, every image loads from `assets/images`.
- [ ] The old placeholder desktop never appears.

## 3. Desktop icons

- [ ] Icons for File Explorer, Notes, and Recycle Bin sit in a column at the
  top left (top to bottom, then left to right).
- [ ] Single click on an icon selects it and clears any other selection.
- [ ] Click on empty wallpaper. The selection clears.
- [ ] Double click File Explorer. A "File Explorer" window opens.
- [ ] Double click Notes. A "Notes" window opens with "Nothing here yet."
- [ ] Double click Recycle Bin. A "Recycle Bin" window opens with "Recycle Bin
  is empty."
- [ ] Double click an icon whose window is already open (or minimized). The
  existing window is restored and focused. No second window opens.
- [ ] Tab reaches the icon grid as one stop. Up and Down move the selection
  between icons and stop at the first and last icon. Left and Right stop at
  the edge (only one column fits at normal sizes).
- [ ] With an icon focused, Enter opens its app.

## 4. Taskbar and System_Tray

- [ ] The taskbar sits at the bottom. The Start_Button and app buttons are
  centered.
- [ ] Each open window has one Task_Button with its title. The focused
  window's button looks active.
- [ ] Click the active Task_Button. The window minimizes. Click it again. The
  window restores and gets focus. Click the button of an unfocused window.
  That window comes to the top and gets focus.
- [ ] The clock shows the local time and "Oct 31". Leave it open across a
  minute change; the time updates within 30 seconds.
- [ ] The Calm indicator shows "Calm" or "Calm off". Its accessible name is
  "Calm Mode on" or "Calm Mode off". Toggle Calm Mode in the Start_Menu; the
  indicator changes at once, without a reload.
- [ ] A screen reader does not read the clock on each update.

## 5. Start_Menu

- [ ] Activate the Start_Button. The menu opens above the taskbar with rounded
  corners. Activate it again. The menu closes.
- [ ] The menu shows "Pinned" (File Explorer, Notes, Recycle Bin) and
  "Recommended" (`note.txt`, `mira_diary.txt`, `messages.db`, `contacts.zip`).
- [ ] Before Chapter 1, `mira_diary.txt` shows a padlock and "Locked".
  `messages.db` and `contacts.zip` show a padlock and "Not available yet".
  `note.txt` shows a file icon and "Unlocked".
- [ ] Activate a Pinned app. The menu closes and the app opens.
- [ ] Activate a Recommended file. The menu closes and the file opens using
  the file rules in section 8.
- [ ] Press Escape while the menu is open. It closes and focus returns to the
  Start_Button.
- [ ] Click the wallpaper or a window while the menu is open. It closes.
- [ ] While the menu is open, Tab and Shift+Tab cycle only through the menu
  controls.
- [ ] The footer has the Calm Mode toggle and "Reset game".

## 6. Windows with a pointer

Open File Explorer and Notes for these checks.

- [ ] Drag a window by its title bar. It moves and never leaves the area
  above the taskbar.
- [ ] Drag the pointer outside the browser window and release. The drag ends
  cleanly; the window does not follow the pointer afterwards.
- [ ] Resize from each edge and each corner. The window never gets smaller
  than 320 by 200 pixels and never leaves the area above the taskbar.
  Resizing from the top or left edge keeps the opposite edge in place.
- [ ] Press on a window behind another. It comes to the top and gets focus.
- [ ] Minimize. The window hides, its Task_Button stays, and the next window
  down gets focus. The screen reader hears "<title> minimized".
- [ ] Maximize. The window fills the area above the taskbar ("<title>
  maximized"). Maximize again. It returns to its previous size and position
  ("<title> restored").
- [ ] Double click the title bar. Maximize toggles.
- [ ] Close. The window and its Task_Button are removed ("<title> closed").
  Focus goes to the next window, or to the icon grid when none remain.
- [ ] New windows open on top, focused, and cascaded (offset from the last
  one), fully inside the screen ("<title> opened").
- [ ] Make the browser window smaller. Every window is pushed or shrunk to
  stay inside the area above the taskbar.

## 7. Windows with the keyboard

- [ ] Tab reaches each window's title bar, then its Minimize, Maximize, and
  Close buttons. Each has a visible focus ring.
- [ ] With the title bar focused, press Enter (or Space). The screen reader
  hears "Move mode. Use arrow keys to move, Shift plus arrow keys to resize,
  Enter to finish."
- [ ] In move mode, arrow keys move the window by 16 pixels. Shift plus arrow
  keys resize it by 16 pixels. The window stays inside the work area and
  above the minimum size.
- [ ] Enter or Escape leaves move mode ("Move mode ended.").
- [ ] Press Escape on a focused window outside move mode. The window stays
  open.
- [ ] Opening a window moves focus into it.
- [ ] Minimizing or closing the focused window never leaves focus on a
  removed element (check `document.activeElement` in DevTools).

## 8. File Explorer and file states

- [ ] File Explorer lists `mira_diary.txt`, `messages.db`, `contacts.zip`,
  and `note.txt`. Each shows a padlock or a file icon, the name, and a status
  ("locked", "not available yet", or "unlocked").
- [ ] A screen reader reads each row as "<name>, <status>".
- [ ] The list is one Tab stop. Arrow keys and single click select. Double
  click or Enter opens.
- [ ] Open `note.txt`. A "note.txt" window shows Mira's 8 lines in the
  handwriting font, with no "OK, I'll help" button.
- [ ] Open `messages.db`. A dialog titled "Not available yet" says
  "messages.db is not available yet." with one "Close" button that has
  focus. No code box or Python status appears.
- [ ] Open `contacts.zip`. Same as above, with `contacts.zip` in the text.
- [ ] Close the "Not available yet" dialog with Close and with Escape. Focus
  returns to the row that opened it.
- [ ] Open a file that is already open in a window. That window is focused.
  No second window opens.
- [ ] DevTools console stays free of errors during all of the above.

## 9. Access Denied dialog and focus trap

Open File Explorer and Notes, then open `mira_diary.txt` (still locked).

- [ ] The dialog is titled "Access Denied" and shows, in order: "To unlock
  this file, solve the problem below.", the 3 lesson lines, the prompt, the
  code box, "Run Code", "Hint", "Cancel", the status line, feedback, and
  hints.
- [ ] The code box has focus.
- [ ] Tab and Shift+Tab cycle only through the dialog controls. Focus never
  reaches the windows, icons, or taskbar behind it.
- [ ] Clicking or dragging a window behind the dialog does nothing. In
  DevTools, the `.desktop` element has `inert` and `aria-hidden="true"`.
- [ ] Cancel closes the dialog. Nothing changes, `inert` is removed, and
  focus returns to the Explorer row.
- [ ] Reopen it and press Escape. Same result.
- [ ] Open it from the Start_Menu Recommended list, then Cancel. The menu item
  no longer exists, so focus goes to the icon grid.
- [ ] Type in the code box, Cancel, and reopen. The code box shows the starter
  code again.
- [ ] At 1280x720, all buttons are visible. When the content is taller than
  the viewport, the dialog body scrolls.

## 10. Chapter 1 puzzle

Open `mira_diary.txt` from File Explorer.

- [ ] The lesson lines read:
  "print() shows text on the screen."
  "A variable is a name that holds a value. Here, message holds Mira's last
  text."
  "Put the variable's name inside print(...), without quotation marks, and
  Python prints what it holds."
- [ ] The prompt is "Mira's script is broken. Fill in the blank so it prints
  her last message." The code box shows:
  ```
  message = "I think someone is following me"
  print(___)
  ```
- [ ] Hint reveals, one per click: "The first line stores Mira's message in a
  variable called message.", "Replace ___ with the name of that variable. Do
  not use quotation marks.", "print(message)". Earlier hints stay visible.
- [ ] Reload after 1 hint and reopen the file. The first hint is still shown.
- [ ] Ctrl+Enter runs the code. Tab moves focus and never inserts a tab.

### Failure paths (the dialog stays open after each)

- [ ] Unfilled starter code `print(___)`: "The laptop is resisting you.
  NameError: name '___' is not defined".
- [ ] Wrong text, for example `print("hello")` or
  `print("I think someone is following me ")` (extra space): "That is not
  Mira's last message. The laptop stays locked."
- [ ] Typo `print(mesage)`: feedback starts with "The laptop is resisting
  you. NameError: name 'mesage' is not defined".
- [ ] Endless loop `while True: pass`: after about 5 seconds, "The laptop is
  stuck in a loop. Try again." Run Code works again afterwards.
- [ ] Huge output `for i in range(100000): print(i)`: "The laptop is
  overwhelmed. Try again."
- [ ] Cancel during a run: run `while True: pass`, press Cancel at once, and
  wait 6 seconds. Nothing unlocks and no feedback appears. Reopen the file.
  The status shows the real runner state and Run Code is disabled until
  "Python is ready.".
- [ ] Cancel during a correct run: type `print(message)`, run, and press
  Cancel before the result shows. The file stays locked.

### Happy path

- [ ] Run `print(message)`. The padlock breaks apart (about 1 second), the
  chime plays (if audio is allowed), and the screen reader hears "Access
  granted. mira_diary.txt is open." once.
- [ ] The dialog feedback line shows "Access granted. mira_diary.txt is
  open.". The tutorial text "Password accepted. Welcome back, Mira." does not
  appear anywhere (feedback line or screen reader).
- [ ] Within 1.5 seconds the dialog closes and a "mira_diary.txt" window opens
  with 7 lines, starting "October 30. I keep telling myself I'm being silly."
  and ending with the line about `messages.db`.
- [ ] File Explorer and the Start_Menu now show `mira_diary.txt` with a file
  icon and "unlocked".
- [ ] Close the diary and open `mira_diary.txt` again. It opens straight in a
  window, with no dialog.
- [ ] Reset, replay to Chapter 1, and solve with
  `print("I think someone is following me")`. It unlocks the same way.
- [ ] Also accepted: `print(message, end="")` (no trailing newline).
- [ ] With audio blocked (mute the tab or deny autoplay), the unlock still
  completes.

## 11. Saved progress

- [ ] After Chapter 1, reload. The Desktop shows and `mira_diary.txt` is
  still unlocked. No windows are reopened (open windows are not saved).
- [ ] `localStorage.getItem('hallowin.progress')` shows `"version":3` and
  `"chapter1Complete":true`, with keys in this order: `version`, `bootSeen`,
  `stickyDismissed`, `hintLevel`, `tutorialComplete`, `chapter1Complete`,
  `chapter1HintLevel`, `shownQuestIds`, `calmMode`.

### Phase 1 save migration

- [ ] Paste this in the console:
  ```js
  localStorage.setItem('hallowin.progress', JSON.stringify({
    version: 1, bootSeen: true, stickyDismissed: true,
    hintLevel: 2, tutorialComplete: true, calmMode: false,
  }));
  location.reload();
  ```
  The Desktop shows directly. Calm Mode is off. `mira_diary.txt` is locked.
- [ ] Open `mira_diary.txt` and click Hint once. The save now has
  `"version":3`, `"hintLevel":2`, `"chapter1Complete":false`,
  `"chapter1HintLevel":1`, and `"shownQuestIds":["find-diary"]` (plus
  `"learn-print"` if that quest notification was shown). (The migration
  happens in memory; the stored value changes on the next save, which is
  the first quest notification shown after the reload.)
- [ ] Corrupt save: `localStorage.setItem('hallowin.progress', '{oops');
  location.reload();`. The game starts at the boot screen with no error.
- [ ] Newer version: set `{"version":4}` the same way and reload. The game
  starts at the boot screen with no error.

### Storage blocked (optional)

- [ ] Block site data for the local address in the browser's site settings
  and reload. The game still runs from the boot screen. Solve Chapter 1. The
  diary stays unlocked until the page is reloaded.

## 12. Reset

- [ ] With Chapter 1 done, Calm Mode on, and some windows open, open the
  Start_Menu and activate "Reset game". The question "Erase all progress?
  Calm Mode stays as it is." appears with "Yes, reset" and "Cancel".
- [ ] "Cancel" keeps everything.
- [ ] "Yes, reset" restarts at the boot screen. All windows, the toast, and
  the dimming are gone. Calm Mode is still on.
- [ ] The save has `chapter1Complete: false`, `chapter1HintLevel: 0`,
  `tutorialComplete: false`, `shownQuestIds: []`, and the same `calmMode`.
- [ ] Repeat with Calm Mode off. It stays off after reset.

## 13. Calm Mode

Turn Calm Mode on in the Start_Menu.

- [ ] Solve Chapter 1. The padlock shows a static "unlocked" state with no
  motion or flicker, and the diary opens within 1 second.
- [ ] No darkening and no toast appear, even after waiting 10 seconds.
- [ ] Window open, minimize, maximize, and Start_Menu changes are instant.
- [ ] Boot shows no flicker (Reset and watch the boot screen).
- [ ] Calm Mode survives a reload.

## 14. Reduced motion

Set `prefers-reduced-motion: reduce` in DevTools and turn Calm Mode off.

- [ ] Window, Start_Menu, and lock-break changes are instant. The unlock shows
  the static "unlocked" padlock.
- [ ] When the Wallpaper_Scare fires, the wallpaper darkens with no
  transition.
- [ ] Clear the save and reload with reduced motion on. Calm Mode starts on
  by default.

## 15. Wallpaper_Scare

Calm Mode off. Reset before each item, because the scare fires at most once
per solve.

- [ ] Fires once: type `print(message)`, wait 4 seconds without pressing any
  key, then click Run Code with the mouse. The toast does not appear while
  the Access Denied dialog is still open. It appears only after the dialog
  closes and the "mira_diary.txt" window is open. The wallpaper darkens
  slightly and a toast shows "1 new message from n_corvin" with a Close
  button. The screen reader hears the toast text once. A short notification
  sound may play.
- [ ] The toast has text only (no images or links).
- [ ] After 8 seconds the toast disappears and the wallpaper returns to
  normal brightness.
- [ ] The Close button removes the toast and the darkening at once.
- [ ] Blocked while typing, retried once: solve with Ctrl+Enter. The scare
  does not show at once. It shows about 4 seconds after the last key (the
  diary opens first, then the retry waits out the 3 second typing window),
  and only while the diary window is open.
- [ ] Dropped if still blocked: solve with Ctrl+Enter, then keep pressing a key
  (for example an arrow key) about once a second for 5 seconds. No toast
  appears, not even later.
- [ ] Never in Calm Mode: solve with Calm Mode on. Nothing appears.
- [ ] Calm Mode mid-scare: while the toast is showing, open the Start_Menu
  and turn Calm Mode on. The toast and the darkening vanish at once.
- [ ] Turning Calm Mode on during the 3 second wait drops the retry.
- [ ] Reload after the scare. It does not fire again.
- [ ] No announcement is made when the scare is blocked or dropped.

## 16. Screen sizes

Check at 1280x720 and at 1920x1080.

| Check | 1280x720 | 1920x1080 |
|---|---|---|
| Icons, taskbar, and tray fully visible | [ ] | [ ] |
| Start_Menu fits above the taskbar, all items reachable | [ ] | [ ] |
| Access Denied dialog buttons visible, body scrolls if needed | [ ] | [ ] |
| Maximized window fills the area above the taskbar | [ ] | [ ] |
| Text is readable (body 16px, clock and icon labels at least 14px) | [ ] | [ ] |
| Toast does not cover the taskbar controls | [ ] | [ ] |

## 17. Keyboard-only pass

Unplug or ignore the mouse. Start from a clean save.

- [ ] Boot: press Enter to skip.
- [ ] Lock screen: Enter on "OK, I'll help".
- [ ] Tutorial: type `print("open")`, press Ctrl+Enter. The Desktop appears.
- [ ] Desktop: Tab to the icon grid, arrow to File Explorer, press Enter.
- [ ] Explorer: arrow to `mira_diary.txt`, press Enter.
- [ ] Dialog: replace `___` with `message`, press Ctrl+Enter. The diary opens.
- [ ] Move the diary window with the keyboard (title bar, Enter, arrows,
  Enter), then close it with Tab to Close and Enter.
- [ ] Open the Start_Menu with Tab and Enter, toggle Calm Mode, press Escape.
- [ ] Every focused element showed a visible focus ring along the way.

## 18. Screen reader smoke test

Use NVDA, VoiceOver, or another screen reader.

- [ ] Icons are read as "File Explorer", "Notes", and "Recycle Bin", with
  their selected state.
- [ ] Taskbar buttons, the Start_Button ("Start"), and window buttons
  ("Minimize", "Maximize", "Close") have names.
- [ ] Window open, close, minimize, and maximize are announced.
- [ ] Explorer rows are read with name and status.
- [ ] The Access Denied dialog is read as a dialog. Hints and feedback are
  announced when they appear.
- [ ] "Access granted. mira_diary.txt is open." is announced on success.
- [ ] The toast text is announced only when the toast is shown.
- [ ] The clock is not announced on each update.

---

## 19. Quest Notifications (Phase 3)

Quest notifications appear one at a time in the bottom right corner, above
the clock, using the same toast style as the Wallpaper_Scare toast. Each one
has a title line, a text line, and a "Close" button.

Start each part from a clean save and play through the tutorial unless the
item says otherwise.

### Before you start

- Activity means a key press, a mouse button press, or a scroll wheel turn.
  Moving the mouse without clicking is not activity.
- A key press anywhere holds quest notifications for 3 seconds (the typing
  window). For timing checks, use the mouse and keep your hands off the
  keyboard unless the item says to type.
- Read the shown ids: `JSON.parse(localStorage.getItem('hallowin.progress')).shownQuestIds`
- Log every toast with a timestamp (run this after the Desktop is showing;
  run it again after a Reset or reload, because the Desktop is rebuilt):
  ```js
  new MutationObserver(() => console.log(Math.round(performance.now()),
    [...document.querySelectorAll('.desktop__toasts .toast')]
      .map((t) => t.dataset.questId || 'wallpaper toast')))
    .observe(document.querySelector('.desktop__toasts'), { childList: true });
  ```
  Each line shows the time in milliseconds and what is visible at that
  moment. An empty list means no toast is visible.

### Each quest notification at its trigger

- [ ] `find-diary`: finish the tutorial. After the lock screen fades out and
  the Desktop appears, a quest notification shows "New Quest: Find Mira's
  diary" and "Open File Explorer and solve the Python problem.". It may wait
  until 3 seconds after your last key press.
- [ ] `find-diary` on load: reload before solving Chapter 1 with a save where
  `find-diary` is not in `shownQuestIds` (for example the Phase 1 migration
  save in section 11). It shows right after the Desktop appears.
- [ ] `learn-print`: double click File Explorer (with the mouse). A quest
  notification shows "Learn: print() shows text" and "Fill in the blank to
  unlock the file.".
- [ ] `learn-print` only for File Explorer: on a fresh run, open Notes and
  Recycle Bin first. No quest notification appears for them. Restoring or
  focusing an already open File Explorer window does not show it either.
- [ ] `diary-unlocked`: turn Calm Mode on (so the Wallpaper_Scare does not
  replace it), solve Chapter 1 with the mouse. Right after the dialog closes
  and the "mira_diary.txt" window opens, a quest notification shows "Quest
  complete: Mira's diary unlocked" and "Read what Mira wrote.".
- [ ] `diary-unlocked` only once: close the diary and open `mira_diary.txt`
  again from File Explorer. No quest notification appears.
- [ ] `messages-db` follows directly: after `diary-unlocked` closes, "New
  Quest: messages.db" and "Coming soon..." show within half a second.
- [ ] `messages-db` catch-up (a player who finished Chapter 1 before Phase 3):
  paste this and reload:
  ```js
  localStorage.setItem('hallowin.progress', JSON.stringify({
    version: 2, bootSeen: true, stickyDismissed: true, hintLevel: 3,
    tutorialComplete: true, chapter1Complete: true, chapter1HintLevel: 3,
    calmMode: false,
  }));
  location.reload();
  ```
  The Desktop shows "New Quest: messages.db" and "Coming soon...". "New
  Quest: Find Mira's diary" and "Quest complete: Mira's diary unlocked" do
  not appear. `mira_diary.txt` is unlocked. Reload again: nothing shows.
- [ ] `find-diary-reminder`: see "Idle reminder" below.
- [ ] No notification text mentions violence or gore, and none contains a
  link, image, or icon.

### Queue order

- [ ] While "New Quest: Find Mira's diary" is visible, double click File
  Explorer. The Explorer window opens, but "Learn: print() shows text" does
  not appear yet. It shows within half a second after the first one closes.
- [ ] After the Chapter 1 solve (Calm Mode on), the order is `diary-unlocked`,
  then `messages-db`. Only one quest notification is visible at any time.

### Auto-dismiss

- [ ] Leave a quest notification alone. It closes after 8 seconds.
- [ ] Hover over it with the pointer for 15 seconds. It stays. Move the
  pointer away. It closes 8 seconds later (a full 8 seconds, not the time
  that was left).
- [ ] Tab into it and wait 15 seconds. It stays. Tab out of it. It closes
  8 seconds later.
- [ ] Tab into it and also hover over it. Move the pointer away while focus
  stays inside. It stays open. It starts the 8 seconds only when both focus
  and the pointer have left.

### Click and Enter actions

- [ ] Click the body of "New Quest: Find Mira's diary". File Explorer opens
  (or the open Explorer window is focused, with no second window) and the
  notification closes.
- [ ] Click the body of "Learn: print() shows text" while the diary is still
  locked. The Access Denied dialog for `mira_diary.txt` opens and the
  notification is gone.
- [ ] Click the body of "Quest complete: Mira's diary unlocked". The open
  "mira_diary.txt" window is focused, with no second window. The notification
  closes.
- [ ] Click the body of "New Quest: messages.db". It only closes. Nothing
  opens.
- [ ] Repeat the first two checks with the keyboard: Tab to the notification
  body and press Enter. The same action runs and the notification closes.

### Close button and Escape

- [ ] Click "Close" on a quest notification. It closes and nothing opens.
- [ ] Tab into a quest notification (body or Close button) and press Escape.
  It closes and nothing opens.

### Holding while typing or in a dialog

- [ ] Typing hold: on a fresh run, close "New Quest: Find Mira's diary". Tab
  to the icon grid, arrow to File Explorer, and press Enter. Then keep
  pressing an arrow key in the Explorer list about once a second for 10
  seconds. "Learn: print() shows text" does not appear while you keep
  pressing keys. It appears about 3 seconds after your last key press.
- [ ] Dialog hold: on a fresh run, while "New Quest: Find Mira's diary" is
  visible, double click File Explorer, then at once double click
  `mira_diary.txt` in it. The Access Denied dialog opens and the visible
  quest notification closes at the same moment. No quest notification
  appears while the dialog is open, even after 20 seconds.
- [ ] Click Cancel with the mouse. "Learn: print() shows text" appears within
  half a second.
- [ ] Repeat the dialog hold with the "Not available yet" dialog (double
  click `messages.db` instead of `mira_diary.txt`). It holds the same way.
- [ ] A quest notification that closed because a dialog opened is not shown
  again later (its id stays in `shownQuestIds`).

### Wallpaper_Scare toast

Calm Mode off. Use the toast log snippet from "Before you start".

- [ ] Visible quest notification closes at once: solve Chapter 1 with the
  mouse after not pressing a key for 4 seconds. When the wallpaper toast
  "1 new message from n_corvin" appears, the "Quest complete: Mira's diary
  unlocked" notification closes at that moment (it may not be visible at
  all, because both happen right after the diary opens). The log
  never lists a quest id and `wallpaper toast` in the same line.
- [ ] `diary-unlocked` still counts as shown: `shownQuestIds` contains
  `"diary-unlocked"` and it does not show again.
- [ ] Queued notification waits: "New Quest: messages.db" does not appear
  while the wallpaper toast is visible. Click the wallpaper toast's Close
  button. "New Quest: messages.db" appears about 1 second later. In the log,
  the gap between the line with `[]` and the line with `messages-db` is
  between 900 and 1500 milliseconds.
- [ ] Repeat and let the wallpaper toast close by itself after 8 seconds.
  Same result: about 1 second later, never overlapping.
- [ ] Solve with Ctrl+Enter instead. "Quest complete: Mira's diary unlocked"
  appears about 3 seconds after the last key, then closes at once when the
  wallpaper toast appears about a second later. "New Quest: messages.db"
  follows about 1 second after the wallpaper toast closes.
- [ ] The Wallpaper_Scare itself is unchanged: same text, 8 second timeout,
  darkening, and sound as in section 15.

### Idle reminder

The reminder shows only once per save, so Reset before each item. The
count only runs while no dialog is open, no quest notification is visible
or queued, and the tab is visible.

- [ ] On a fresh run, let "New Quest: Find Mira's diary" close by itself (or
  close it with the mouse). Then do nothing (no clicks, keys, or scrolling)
  for 60 seconds. A quest notification shows "Still looking for Mira's
  diary?" and "Open File Explorer, then open mira_diary.txt.".
- [ ] Click its body. File Explorer opens or is focused.
- [ ] Activity restarts the count: after 40 idle seconds, click the
  wallpaper once. The reminder appears 60 seconds after that click, not 20.
- [ ] Paused while a dialog is open: open the Access Denied dialog and leave
  it for 90 seconds. No reminder appears. Close it with the mouse. The
  reminder appears 60 seconds after the close.
- [ ] Hidden tab does not count: after 30 idle seconds, switch to another
  browser tab for 2 minutes. Come back without clicking. The reminder does
  not appear at once. It appears 60 seconds after you came back.
- [ ] Shows once: after the reminder has shown, wait another 2 minutes idle
  and reload and wait again. It never shows a second time.
- [ ] No reminder after Chapter 1: solve Chapter 1 before any reminder has
  shown, then wait 2 minutes idle. No reminder appears.

### Show once across reload

- [ ] After "New Quest: Find Mira's diary" has shown, reload. It does not
  show again. `shownQuestIds` lists each shown id once, in the order shown.
- [ ] Finish the whole flow (all five notifications), reload several times.
  No quest notification shows again.

### Version 2 save migration

- [ ] Check the migration on its own (nothing is saved):
  ```js
  const v2 = { version: 2, bootSeen: true, stickyDismissed: true, hintLevel: 3,
    tutorialComplete: true, chapter1Complete: false, chapter1HintLevel: 1,
    calmMode: false };
  import('./src/game/progress.js').then((m) => console.log(m.migrateProgress(v2)));
  ```
  The result has `version: 3`, every value from `v2`, and `shownQuestIds: []`.
- [ ] Store the same save and reload:
  ```js
  localStorage.setItem('hallowin.progress', JSON.stringify(v2));
  location.reload();
  ```
  The Desktop shows directly, Calm Mode is off, and `mira_diary.txt` is
  locked. "New Quest: Find Mira's diary" shows. The save now has
  `"version":3`, the same values as `v2`, and `"shownQuestIds":["find-diary"]`
  (the id of the notification that just showed).

### Reset

- [ ] After some quest notifications have shown, use "Reset game" > "Yes,
  reset". The save has `shownQuestIds: []` and keeps only `calmMode`.
- [ ] Play through the tutorial again. "New Quest: Find Mira's diary" shows
  again.
- [ ] A quest notification that was visible during the Reset is gone, and
  no quest notification from the old run appears later.

### Calm Mode and reduced motion

- [ ] With Calm Mode on, quest notifications still show at all their
  triggers. They appear and disappear instantly, with no slide or fade.
- [ ] Turn Calm Mode on in the Start_Menu while a quest notification is
  visible. It stays visible.
- [ ] Calm Mode off, `prefers-reduced-motion: reduce` on: quest notifications
  appear and disappear instantly, with no slide or fade.
- [ ] Run the same short timeline (finish the tutorial, open File Explorer
  with the mouse) with Calm Mode on and off. The same notifications show in
  the same order.

### Screen reader

- [ ] When a quest notification appears, the screen reader reads its title
  and text once, for example "New Quest: Find Mira's diary. Open File
  Explorer and solve the Python problem.". It is not read twice.
- [ ] Nothing is read while a notification is held (typing, dialog open,
  wallpaper toast visible). It is read only when it appears.
- [ ] In DevTools, the `.quest-toast` element has `role="group"` and
  `aria-label="Quest notification"`, and no `role="status"` or `aria-live`
  (the shared `#live-region` does the announcing).
- [ ] The body button's name is the title and text. The close button's name
  is "Close quest notification".

### Keyboard-only use

- [ ] When a quest notification appears, focus stays where it was (check
  `document.activeElement` before and after).
- [ ] Tab reaches the notification body and then its Close button. Both show
  a visible focus ring in the focus color.
- [ ] Note the element focused right before focus enters the notification
  (Tab or Shift+Tab into it), then press Escape. Focus returns to that
  element. The same happens after Enter on "New Quest: messages.db" (no
  action) and after Tab to Close and Enter.
- [ ] Tab into "Learn: print() shows text" and press Enter while the diary is
  locked. Focus moves into the Access Denied dialog (the action moved
  focus) and does not jump back to the old element.
- [ ] If the element that had focus no longer exists when the notification
  closes, focus goes to the Desktop icon grid. (Hard to set up by hand; it
  is covered by `tests/questNotifier.test.js`.)

### Screen sizes

Check at 1280x720 and at 1920x1080 with the longest text ("Quest complete:
Mira's diary unlocked" and "Open File Explorer, then open mira_diary.txt.").

| Check | 1280x720 | 1920x1080 |
|---|---|---|
| Quest notification fits inside the viewport, above the taskbar | [ ] | [ ] |
| Title and text wrap and are fully readable (text at least 16px) | [ ] | [ ] |
| Close button visible and reachable | [ ] | [ ] |
| Does not cover the taskbar controls or the clock | [ ] | [ ] |

### Branding

- [ ] Visible text and accessible names say "notification" or "quest" and
  contain no Microsoft product names, logos, or branding.

---

## 20. Full screen

The Full Screen button puts the whole page in full screen, so the boot
screen, the lock screen, and the Desktop all stay in full screen while the
screens change. One button is in the shared controls row (between the Calm
Mode toggle and "Reset game") on the boot screen, the lock screen, and the
Start_Menu footer. A second one is in the System_Tray, before the Calm
indicator. Both show "Full screen: Off" or "Full screen: On" and always
agree.

### Before you start

- Use a desktop browser that supports full screen (current Chrome, Edge,
  Firefox, or Safari on a computer).
- Read the state in the console: `document.fullscreenElement` is `null`
  outside full screen and `<html>` inside it.
- Read a button's state: `[...document.querySelectorAll('.fullscreen-toggle,
  .taskbar__fullscreen')].map((b) => [b.textContent, b.getAttribute('aria-pressed'), b.hidden])`
- The browser's own full screen key (F11 on most computers) is out of scope.
  It does not set `document.fullscreenElement`, so the button keeps showing
  "Full screen: Off". That is expected, not a bug.

### Entering and leaving from each screen

- [ ] Boot screen: reload with no save and click "Full screen: Off" before
  boot ends. The page goes full screen and the button shows "Full screen:
  On". Click it again. The page leaves full screen and the button shows
  "Full screen: Off".
- [ ] Lock screen: same check with the button in the lock screen controls.
- [ ] Start_Menu: on the Desktop, open the Start_Menu and use the button in
  the footer. Same result. The menu stays open after each click.
- [ ] System_Tray: use the button next to the Calm indicator. Same result.
- [ ] With the Start_Menu open, enter full screen from the System_Tray. The
  footer button also shows "Full screen: On" (the buttons stay in sync).
- [ ] Clicking twice quickly does not leave the page in a mixed state: the
  button text always matches `document.fullscreenElement` once the change
  is done.

### Leaving with Esc and browser controls

- [ ] Enter full screen, then press Escape with nothing open. The browser
  leaves full screen and every button shows "Full screen: Off".
- [ ] Enter full screen, then leave with the browser's own controls (for
  example the "Exit full screen" bar or button the browser shows at the top
  of the screen, or the browser menu). Every button shows "Full screen: Off".
- [ ] After leaving with Escape or browser controls, click the button once.
  The page goes full screen again (one click, not two).

### Full screen stays on across screen changes and Reset

- [ ] Clear the save and reload. On the boot screen, enter full screen.
  Let boot finish, dismiss the sticky note, and solve the tutorial with
  `print("open")`. The page stays in full screen the whole time. The lock
  screen button and, after the Desktop appears, the System_Tray and
  Start_Menu buttons all show "Full screen: On".
- [ ] In full screen on the Desktop, open the Start_Menu and activate
  "Reset game", then "Cancel". The page stays in full screen.
- [ ] Repeat and activate "Yes, reset". The game restarts at the boot
  screen, still in full screen, and the boot screen button shows "Full
  screen: On".
- [ ] Full screen is not saved: in full screen, reload the page. The browser
  leaves full screen, the game loads with "Full screen: Off", and the game
  does not try to enter full screen by itself (no console error, no browser
  prompt).
- [ ] `localStorage.getItem('hallowin.progress')` has no new key for full
  screen, before and after using the button (still `"version":3`).

### Not supported or blocked

- [ ] Unsupported browser: open the game in a browser on an iPhone. No Full
  Screen button shows on the boot screen, the lock screen, the Start_Menu,
  or the System_Tray. The Calm Mode toggle and "Reset game" are still there,
  in the same order, and work.
- [ ] Frame without permission: serve the game as usual on port 8000. In a
  separate folder, create `frame.html` with
  `<iframe src="http://localhost:8000/" width="1280" height="720"></iframe>`
  (no `allow="fullscreen"`) and serve that folder on another port, for
  example `python -m http.server 8001`. Open http://localhost:8001/frame.html.
  Inside the frame, no Full Screen button shows and the other controls work
  as in the check above. Do not add `frame.html` to the repository.
- [ ] Frame with permission: change the frame to
  `<iframe src="http://localhost:8000/" allow="fullscreen" width="1280" height="720"></iframe>`
  and reload. The button shows and works.
- [ ] Optional, without another device: in the console, run
  `Object.defineProperty(document, 'fullscreenEnabled', { get: () => false });
  Object.defineProperty(document, 'webkitFullscreenEnabled', { get: () => false });`
  then "Reset game" > "Yes, reset". The boot screen controls show no Full
  Screen button. Reload to undo.

### Rejected request

In a frame without permission the browser usually reports full screen as
not enabled, so the button is hidden and you cannot click it. Simulate a
rejected request instead.

- [ ] Outside full screen, run in the console:
  `document.documentElement.requestFullscreen = () => Promise.reject(new TypeError('Blocked for testing'));`
  Then click the Full Screen button. The page stays as it is, every button
  still shows "Full screen: Off", and the screen reader hears "Full screen
  is not available here." once. In DevTools, the `#live-region` element
  holds that text.
- [ ] Click the button again. The message is announced once more (once per
  request, never twice for one click).
- [ ] Undo with `delete document.documentElement.requestFullscreen;`, then
  click the button. Full screen works again and nothing is announced.
- [ ] A browser setting that blocks full screen for the site (if your browser
  has one) gives the same result: the button stays off, or is hidden.

### Keyboard-only use

- [ ] Tab through the boot screen, lock screen, and Start_Menu controls. The
  order is the Calm Mode toggle, then the Full Screen button, then "Reset
  game".
- [ ] On the Desktop, Tab reaches the System_Tray Full Screen button right
  after the Start_Button and the task buttons.
- [ ] With the button focused, press Enter. Full screen turns on. Press
  Space. Full screen turns off. Each key works like a click.
- [ ] After each change, focus is still on the same button (check
  `document.activeElement`). Leaving full screen with Escape also keeps
  focus on the element that had it.

### Screen reader

Use NVDA, VoiceOver, or another screen reader.

- [ ] The button is read as "Full screen" with a toggle button role and its
  pressed state, for example "Full screen, toggle button, not pressed". The
  name is the same in both states; only the pressed state changes.
- [ ] After entering full screen, the button is read as pressed. After
  leaving with Escape, it is read as not pressed.
- [ ] Nothing is announced when full screen turns on or off normally. Only a
  rejected request announces "Full screen is not available here.".

### Escape in menus and dialogs while in full screen

Most desktop browsers use the first Escape press to leave full screen and do
not pass it to the page. Some pass it to the page as well. Both are a pass;
write down which one your browser does.

- [ ] Start_Menu: in full screen, open the Start_Menu and press Escape. Either
  the browser leaves full screen, the buttons show "Full screen: Off", and
  the menu stays open; or the menu closes as usual. If the menu stayed open,
  press Escape again. It closes and focus returns to the Start_Button, as in
  section 5.
- [ ] Access Denied dialog: with the tutorial done and `mira_diary.txt`
  still locked, enter full screen and open `mira_diary.txt`. Press Escape.
  Either the browser leaves full screen and the dialog stays open with the
  code box unchanged; or the dialog closes as in section 9. If it stayed
  open, press Escape again. It closes and focus returns to the Explorer row.
- [ ] Quest notification: in full screen, Tab into a visible quest
  notification and press Escape. Either the browser leaves full screen and
  the notification stays (until its normal timeout); or it closes as in
  section 19. If it stayed, press Escape again. It closes.
- [ ] The Escape that leaves full screen never closes a window, never ends
  the Reset confirmation early, and never starts window move mode.

### No effect on Calm Mode, scares, or quests

- [ ] Turning full screen on and off does not change Calm Mode (the Calm
  toggle and the Calm indicator keep their state).
- [ ] Turning full screen on and off shows no Wallpaper_Scare toast and no
  quest notification, and does not close or restart one that is visible.
- [ ] Open windows keep their positions and stay inside the area above the
  taskbar after full screen turns on or off.

### Look, focus ring, contrast, and motion

- [ ] The button contains text only: no icon, image, or Microsoft product
  name or logo.
- [ ] Focus ring: Tab to each Full Screen button. It shows the same yellow
  focus ring (`--focus`, `#ffd24a`) as the Calm Mode toggle and the taskbar
  buttons.
- [ ] Contrast at least 4.5:1 in both states (the background does not change
  between Off and On). Check with the DevTools color picker or any contrast
  checker:
  - Shared controls button: text `#fff` on `#1b1b1f` (about 17:1), and on
    the hover color `#33333b` (about 12:1).
  - System_Tray button: text `#f2f5fa` on `#1c2440` (about 14:1), and on the
    hover color `#26305a` (about 11:1).
- [ ] No animation: the text and pressed state change at once, with no fade,
  slide, or color transition, with Calm Mode on and off and with
  `prefers-reduced-motion: reduce`.

### Screen sizes

Outside full screen, set the size with the DevTools device toolbar. In full
screen the page takes the size of the monitor, so use a monitor with that
resolution (or, for 1280x720, a 1920x1080 monitor at 150% display scaling).
Check the size in the console with `[innerWidth, innerHeight]`.

| Check | 1280x720 | 1920x1080 |
|---|---|---|
| Boot and lock screen controls row fits, all three controls visible | [ ] | [ ] |
| Start_Menu footer fits, all three controls visible | [ ] | [ ] |
| Taskbar fits: tray button, Calm indicator, and clock fully visible | [ ] | [ ] |
| "Full screen: Off" and "Full screen: On" not cut off | [ ] | [ ] |
| Same checks in full screen | [ ] | [ ] |

## 21. ARG layer

The game is titled "Searching for the Developer That Doesn't Exist". The OS
inside it is still HalloWin. Three clues lead outside the OS: a console
message, the last diary line, and the Vellum Labs team page at
`vellum-labs/team.html`.

### Before you start

- Open the team page on the same address as the game, for example
  http://localhost:8000/vellum-labs/team.html. The team page reads the
  game's save, and localStorage is shared only on the same origin.
- A plain local server needs the `.html` suffix. On GitHub Pages and
  Netlify, `vellum-labs/team` (no suffix) also works. Check both on the
  live site.
- Save with Chapter 1 complete (paste in the console on the game or team
  page, then reload):
  `localStorage.setItem('hallowin.progress', JSON.stringify({version:3,bootSeen:true,stickyDismissed:true,hintLevel:0,tutorialComplete:true,chapter1Complete:true,chapter1HintLevel:0,shownQuestIds:[],calmMode:false}))`
- Corrupt save: `localStorage.setItem('hallowin.progress', '{oops')`

### Title

- [ ] The browser tab of the game shows "Searching for the Developer That
  Doesn't Exist".
- [ ] Boot screen: the name "HalloWin" shows under the logo, and the game
  title shows in smaller, muted text under it. Both fit on one screen at
  1280x720.
- [ ] The lock screen, the Start_Menu, and the logo alt text still say
  HalloWin.

### Console message

- [ ] Open DevTools > Console, then reload the game. Exactly three lines
  appear, in this order, each as its own entry:
  "If you can read this, you're already learning.",
  "They erased me from the team page. Look at what's left.",
  "— M".
- [ ] Click "Reset game" and confirm. The three lines do not appear again.
- [ ] The lines appear on every screen the game starts on (boot screen with
  no save, lock screen, Desktop).

### Diary clue

- [ ] Solve Chapter 1 and open `mira_diary.txt`. The last line reads "They
  took my name off the team page. vellum-labs/team", after the line about
  `messages.db`.
- [ ] The whole diary is readable without cutting off the last line at
  1280x720.

### Team page before Chapter 1

- [ ] Start over (`localStorage.removeItem('hallowin.progress')`) and open
  the team page. It shows "Vellum Labs", the heading "Our team", and four
  cards: Daniel Corvin ("Senior Developer, creator of HalloWin"), Iris
  Navarro ("QA Lead"), Tomas Reyes ("Sound Designer"), and a card with a
  dashed placeholder avatar and only the word "Developer".
- [ ] The footer says "Vellum Labs is part of the HalloWin story. All
  characters are fictional."
- [ ] View the page source. It contains
  `<!-- removed 2025-11-01: Mira Hale, Lead Developer, creator of HalloWin -->`
  and `<!-- she still exists. -->`, next to the blank card.
- [ ] The page has no links. Nothing on it can be clicked.
- [ ] All four avatars load (no broken image icons). DevTools > Network
  shows no request to another site.
- [ ] Same result with a save where the tutorial is done but Chapter 1 is
  not.

### Team page after Chapter 1

- [ ] Finish Chapter 1 in the game (or use the snippet above), then open or
  reload the team page. The blank card now shows Mira's avatar (the same
  one as on the lock screen), the name "Mira Hale", and "Lead Developer,
  creator of HalloWin". The card looks like the other three.
- [ ] The change is there at once on load, with no animation.
- [ ] Back in the game, "Reset game" and then reload the team page. The
  card is blank again.

### Team page with bad or blocked storage

- [ ] Corrupt save (snippet above), reload the team page. The card stays
  blank and the console shows no error.
- [ ] Block site data (Chrome: Settings > Privacy and security > Site
  settings > the site > Cookies and site data > Block), reload the team
  page. The page still shows, the card stays blank, and the console shows
  no error from `team.js`.
- [ ] The team page never changes the save: compare
  `localStorage.getItem('hallowin.progress')` before and after loading it.

### Team page look and screen sizes

| Check | 375x667 | 1280x720 | 1920x1080 |
|---|---|---|---|
| Cards wrap, none cut off or overlapping | [ ] | [ ] | [ ] |
| Footer visible after scrolling, text not cut off | [ ] | [ ] | [ ] |

- [ ] Text on the blank card ("Developer") is readable. `#6b6557` on
  `#f0ece2` is about 4.9:1.
- [ ] A screen reader reads each card as a list item: the name as a
  heading, then the role. The blank card reads only "Developer" (its
  placeholder image has empty alt text). After the restore it reads "Mira
  Hale", then the role.

### Deploy

- [ ] After a push to `main`, the Pages site serves
  `/vellum-labs/team.html` and `/vellum-labs/team`, with styles and
  avatars.
