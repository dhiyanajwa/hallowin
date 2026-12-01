# HalloWin manual QA checklist

This checklist covers what the automated tests cannot: real pointer input,
focus order, animation, sound, Pyodide output, and screen size. Phase 1,
Phase 2, Phase 3 (Quest Notifications, section 19), the Full Screen
button (section 20), the ARG layer (section 21), Chapters 2 and 3
(section 22), Chapters 4 to 6 and the endings (section 23), the
inner thoughts (section 24), Python Notes (section 25), and the fourth
wall scares (section 26) are covered.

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
- [ ] The sticky note window titled "note.txt" appears with Mira's nine
  lines: eight lines up to "- Mira", then the last line "P.S. Not
  everything I left is on the screen.". It has an "OK, I'll help" button
  that has focus.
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

- [ ] Four icons sit in a column at the top left (top to bottom, then left
  to right): File Explorer, Notes, Recycle Bin, and Python Notes, in that
  order. The Python Notes icon is a small notebook drawn in code (an inline
  `svg` element, no `img`).
- [ ] Single click on an icon selects it and clears any other selection.
- [ ] Click on empty wallpaper. The selection clears.
- [ ] Double click File Explorer. A "File Explorer" window opens.
- [ ] Double click Notes. A "Notes" window opens with "Nothing here yet."
- [ ] Double click Recycle Bin. A "Recycle Bin" window opens with "Recycle Bin
  is empty."
- [ ] Double click Python Notes. A "Python Notes" window opens with the
  seven note rows (section 25).
- [ ] Double click an icon whose window is already open (or minimized). The
  existing window is restored and focused. No second window opens.
- [ ] Tab reaches the icon grid as one stop. Up and Down move the selection
  between icons and stop at the first and last icon. Left and Right stop at
  the edge (only one column fits at normal sizes).
- [ ] With an icon focused, Enter opens its app.

## 4. Taskbar and System_Tray

- [ ] The taskbar sits at the bottom. The Start_Button and the four pinned
  app buttons are centered. The pinned buttons are File Explorer, Notes,
  Recycle Bin, and Python Notes, in that order, each with its accessible
  name. Activating one opens its app, or focuses its window when it is
  already open.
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
- [ ] The menu shows "Pinned" (File Explorer, Notes, Recycle Bin, Python
  Notes, in that order) and "Recommended" (`note.txt`, `mira_diary.txt`,
  `messages.db`, `contacts.zip`).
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

- [ ] File Explorer lists nine files: `mira_diary.txt`, `messages.db`,
  `contacts.zip`, `note.txt`, `thoughts.txt`, `Private/`, `door_log.csv`,
  `trace.exe`, and `send_evidence.exe`, in that order (`thoughts.txt`
  directly after `note.txt`). Each shows a padlock or a file icon, the
  name, and a status ("locked", "not available yet", or "unlocked").
  `Private/` to `send_evidence.exe` are covered in section 23 and
  `thoughts.txt` in section 24.
- [ ] A screen reader reads each row as "<name>, <status>".
- [ ] The list is one Tab stop. Arrow keys and single click select. Double
  click or Enter opens.
- [ ] Open `note.txt`. A "note.txt" window shows Mira's nine lines in the
  handwriting font, ending with "- Mira" and then "P.S. Not everything I
  left is on the screen.", with no "OK, I'll help" button.
- [ ] Before Chapter 1, open `messages.db`. A dialog titled "Not available
  yet" says "messages.db is not available yet." and, on its own line below
  it, "Solve mira_diary.txt first.". It has one "Close" button that has
  focus. No code box or Python status appears.
- [ ] Open `contacts.zip`. Same as above, with "contacts.zip is not
  available yet." and the line "Solve messages.db first.".
- [ ] After Chapter 1, open `messages.db`. The Access Denied dialog opens
  with the Chapter 2 puzzle (section 22), not the "Not available yet"
  dialog.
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
  with 8 lines, starting "October 30. I keep telling myself I'm being silly."
  The seventh line is the one about `messages.db`, and the last line is the
  team page line (section 21).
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
- [ ] `localStorage.getItem('hallowin.progress')` shows `"version":8` and
  `"chapter1Complete":true`, with keys in this order (version 8 adds
  `shownScareIds` and `lastSeenAt`): `version`, `bootSeen`,
  `stickyDismissed`, `hintLevel`, `tutorialComplete`, `chapter1Complete`,
  `chapter1HintLevel`, `chapter2Complete`, `chapter2HintLevel`,
  `chapter3Complete`, `chapter3HintLevel`, `chapter4Complete`,
  `chapter4HintLevel`, `chapter5Complete`, `chapter5HintLevel`,
  `chapter6Complete`, `chapter6HintLevel`, `endingChosen`, `shownQuestIds`,
  `shownThoughtIds`, `shownScareIds`, `lastSeenAt`, `calmMode`.
- [ ] `lastSeenAt` is a number (milliseconds since 1970) close to
  `Date.now()`: the Desktop saves it when it appears and each time the tab
  is hidden. `shownScareIds` is `[]` until a fourth wall scare has shown
  (section 26).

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
  `"version":8`, `"hintLevel":2`, `"chapter1Complete":false`,
  `"chapter1HintLevel":1`, the four Chapter 2 and 3 fields at their
  defaults (`false`, `0`, `false`, `0`), the six Chapter 4 to 6 fields at
  their defaults (`false`, `0`, `false`, `0`, `false`, `0`),
  `"endingChosen":null`,
  `"shownQuestIds":["note-print","find-diary"]` (plus
  `"learn-print"` if that quest notification was shown; `note-print` is
  the note catch-up for a finished tutorial, so no "New note: print()"
  toast shows), and
  `"shownThoughtIds":["t-desktop"]` (the catch-up for a finished
  tutorial; no thought bubble shows for it), `"shownScareIds":[]`, and a
  number for `lastSeenAt`. (The migration happens when the save is loaded.
  The migrated value is stored as soon as a Desktop saves `lastSeenAt`:
  when the old Desktop's tab is hidden during the reload, or at the latest
  when the new Desktop appears.)
- [ ] Corrupt save: `localStorage.setItem('hallowin.progress', '{oops');
  location.reload();`. The game starts at the boot screen with no error.
- [ ] Newer version: set `{"version":9}` the same way and reload. The game
  starts at the boot screen with no error.
- [ ] Version 6 saves (the paste-in saves of sections 21 to 24) still load.
  They migrate to version 8, and the notes they already unlocked are
  recorded as shown (section 25, "Version 6 save migration"). Version 7
  saves also migrate to version 8 (section 26, "Version 7 save
  migration").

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
  `tutorialComplete: false`, `shownQuestIds: []`, `shownThoughtIds: []`,
  `shownScareIds: []`, `lastSeenAt: null`, and the same `calmMode`.
- [ ] Repeat with Calm Mode off. It stays off after reset.

## 13. Calm Mode

Turn Calm Mode on in the Start_Menu.

- [ ] Solve Chapter 1. The padlock shows a static "unlocked" state with no
  motion or flicker, and the diary opens within 1 second.
- [ ] No darkening and no toast appear, even after waiting 10 seconds.
  Thought bubbles at the bottom center still appear: they are story, not
  scares (section 24).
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

- [ ] Icons are read as "File Explorer", "Notes", "Recycle Bin", and "Python
  Notes", with their selected state.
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
- [ ] `learn-print` only for File Explorer: on a fresh run, let "New Quest:
  Find Mira's diary" and then "New note: print()" (section 25) close, then
  open Notes, Recycle Bin, and Python Notes first. No quest notification
  appears for them. Restoring or
  focusing an already open File Explorer window does not show it either.
- [ ] `diary-unlocked`: turn Calm Mode on (so the Wallpaper_Scare does not
  replace it), solve Chapter 1 with the mouse. Right after the dialog closes
  and the "mira_diary.txt" window opens, a quest notification shows "Quest
  complete: Mira's diary unlocked" and "Read what Mira wrote.".
- [ ] `diary-unlocked` only once: close the diary and open `mira_diary.txt`
  again from File Explorer. No quest notification appears.
- [ ] `messages-db` follows directly: after `diary-unlocked` closes, "New
  Quest: messages.db" and "Read the signature backwards." show within half
  a second.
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
  The Desktop shows "New Quest: messages.db" and "Read the signature
  backwards.". "New
  Quest: Find Mira's diary" and "Quest complete: Mira's diary unlocked" do
  not appear. `mira_diary.txt` is unlocked. No thought bubble shows (the
  Chapter 1 thoughts are caught up into `thoughts.txt`, section 24).
  Reload again: nothing shows.
- [ ] `find-diary-reminder`: see "Idle reminder" below.
- [ ] No notification text mentions violence or gore, and none contains a
  link, image, or icon.

### Queue order

- [ ] While "New Quest: Find Mira's diary" is visible, double click File
  Explorer. The Explorer window opens, but "Learn: print() shows text" does
  not appear yet. After the first one closes, "New note: print()" shows
  within half a second (it was queued directly after `find-diary`, section
  25). "Learn: print() shows text" shows within half a second after that
  one closes.
- [ ] After the Chapter 1 solve (Calm Mode on), the order is `diary-unlocked`,
  then `messages-db`, then `note-variables` ("New note: variables"). Only
  one quest notification is visible at any time.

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

- [ ] Typing hold: on a fresh run, close "New Quest: Find Mira's diary" and
  then "New note: print()" with the mouse. Tab to the icon grid, arrow to File Explorer, and press Enter. Then keep
  pressing an arrow key in the Explorer list about once a second for 10
  seconds. "Learn: print() shows text" does not appear while you keep
  pressing keys. It appears about 3 seconds after your last key press.
- [ ] Dialog hold: on a fresh run, while "New Quest: Find Mira's diary" is
  visible, double click File Explorer, then at once double click
  `mira_diary.txt` in it. The Access Denied dialog opens and the visible
  quest notification closes at the same moment. No quest notification
  appears while the dialog is open, even after 20 seconds.
- [ ] Click Cancel with the mouse. "New note: print()" appears within half a
  second, and "Learn: print() shows text" follows after it closes.
- [ ] Repeat the dialog hold with the "Not available yet" dialog (double
  click `messages.db` instead of `mira_diary.txt`; before Chapter 1 it
  also shows "Solve mira_diary.txt first."). It holds the same way.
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

- [ ] On a fresh run, let "New Quest: Find Mira's diary" and then "New note:
  print()" close by themselves (or close them with the mouse). Then do
  nothing (no clicks, keys, or scrolling) for 60 seconds. A quest notification shows "Still looking for Mira's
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
- [ ] Finish the whole Phase 3 flow (all five Phase 3 notifications), reload
  several times.
  No quest notification shows again.

### Version 2 save migration

- [ ] Check the migration on its own (nothing is saved):
  ```js
  const v2 = { version: 2, bootSeen: true, stickyDismissed: true, hintLevel: 3,
    tutorialComplete: true, chapter1Complete: false, chapter1HintLevel: 1,
    calmMode: false };
  import('./src/game/progress.js').then((m) => console.log(m.migrateProgress(v2)));
  ```
  The result has `version: 8`, every value from `v2`,
  `shownQuestIds: ['note-print']` (the note catch-up for a finished
  tutorial), the four Chapter 2 and 3 fields at their defaults, the six
  Chapter 4 to 6 fields and `endingChosen: null` at their defaults,
  `shownThoughtIds: ['t-desktop']`, `shownScareIds: []`, and
  `lastSeenAt: null`, in the key order of section 11.
- [ ] Store the same save and reload:
  ```js
  localStorage.setItem('hallowin.progress', JSON.stringify(v2));
  location.reload();
  ```
  The Desktop shows directly, Calm Mode is off, and `mira_diary.txt` is
  locked. "New Quest: Find Mira's diary" shows, and no thought bubble
  and no "New note: print()" toast shows. The save now has
  `"version":8`, the same values as `v2`, the four Chapter 2 and 3 fields
  and the seven Chapter 4 to 6 and ending fields at their defaults,
  `"shownQuestIds":["note-print","find-diary"]`
  (the note catch-up, then the id of the notification that just showed),
  `"shownThoughtIds":["t-desktop"]`, `"shownScareIds":[]`, and a number
  for `lastSeenAt`.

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
  screen, before and after using the button (still `"version":8`).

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
  live site ("Deploy" below and section 24).
- Save with Chapter 1 complete (paste in the console on the game or team
  page, then reload):
  `localStorage.setItem('hallowin.progress', '{"version":6,"bootSeen":true,"stickyDismissed":true,"hintLevel":0,"tutorialComplete":true,"chapter1Complete":true,"chapter1HintLevel":0,"chapter2Complete":false,"chapter2HintLevel":0,"chapter3Complete":false,"chapter3HintLevel":0,"chapter4Complete":false,"chapter4HintLevel":0,"chapter5Complete":false,"chapter5HintLevel":0,"chapter6Complete":false,"chapter6HintLevel":0,"endingChosen":null,"shownQuestIds":[],"shownThoughtIds":["t-desktop","t-diary","t-teamlink"],"calmMode":false}')`
- Save after Ending_A ("Send the evidence"), all six chapters done:
  `localStorage.setItem('hallowin.progress', '{"version":6,"bootSeen":true,"stickyDismissed":true,"hintLevel":0,"tutorialComplete":true,"chapter1Complete":true,"chapter1HintLevel":0,"chapter2Complete":true,"chapter2HintLevel":0,"chapter3Complete":true,"chapter3HintLevel":0,"chapter4Complete":true,"chapter4HintLevel":0,"chapter5Complete":true,"chapter5HintLevel":0,"chapter6Complete":true,"chapter6HintLevel":0,"endingChosen":"A","shownQuestIds":[],"shownThoughtIds":["t-desktop","t-diary","t-teamlink","t-messages","t-underneath","t-contacts","t-checkaddress","t-private","t-lookdeeper","t-doorlog","t-trace","t-choice"],"calmMode":false}')`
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

- [ ] Open DevTools > Console, then reload the game. Exactly four lines
  appear, in this order, each as its own entry:
  "If you can read this, you're already learning.",
  "They erased me from the team page. Look at what's left.",
  "I'm not where they think I am.",
  "— M".
- [ ] Each entry is plain text: nothing to expand, and no object or
  getter in it.
- [ ] Click "Reset game" and confirm. The four lines do not appear again.
- [ ] The lines appear on every screen the game starts on (boot screen with
  no save, lock screen, Desktop).

### Diary clue

- [ ] Solve Chapter 1 and open `mira_diary.txt`. The last line reads "They
  took my name off our team page. If you need proof I existed, it's still
  there: /vellum-labs/team", after the line about `messages.db`. The diary
  has 8 lines.
- [ ] The address `/vellum-labs/team` is plain text: it is not underlined,
  the pointer does not change over it, and clicking it does nothing. In
  DevTools, the diary window contains no `a` element.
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
- [ ] Same result with the Chapter 1 save above. Finishing Chapter 1 (or
  any chapter) no longer restores the card. Only Ending_A does.

### Team page after Ending_A

- [ ] Use the Ending_A save above (or play Ending_A, section 23), then open
  or reload the team page. The blank card now shows Mira's avatar (the
  same one as on the lock screen), the name "Mira Hale", and "Lead
  Developer, creator of HalloWin". The card looks like the other three.
- [ ] Daniel Corvin's card now reads "Senior Developer" (without ", creator
  of HalloWin"). His name and avatar are unchanged.
- [ ] The change is there at once on load, with no animation.
- [ ] Back in the game, "Reset game" and then reload the team page. The
  card is blank again and Daniel's role reads "Senior Developer, creator
  of HalloWin" again.
- [ ] Ending_B and the other ending cases are in section 23 ("Team page
  after the endings").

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
  placeholder image has empty alt text). After the restore (Ending_A) it
  reads "Mira Hale", then the role, and Daniel's card reads "Daniel
  Corvin", then "Senior Developer".

### Deploy

- [ ] After a push to `main`, the Pages site serves
  `<Site_Base>vellum-labs/team.html` and `<Site_Base>vellum-labs/team`,
  with styles and avatars. `<Site_Base>` is the game's own address,
  `https://<owner>.github.io/<repo>/`. The full check is in section 24
  ("Team page on the live site").

---

## 22. Chapters 2 and 3

Chapter 2 unlocks `messages.db` (string slicing). Chapter 3 unlocks
`contacts.zip` (lists and indexing). The files open in story order:
`mira_diary.txt`, then `messages.db`, then `contacts.zip`.

### Before you start

- Use the toast log snippet from section 19 ("Before you start"). It lists
  the n_corvin message toast as `wallpaper toast`, because it has no quest
  id.
- Paste-in saves (version 6, keys in the order of section 11). The object
  inside `JSON.stringify` is valid JSON. Paste one in the console, then the
  page reloads. Each one migrates to version 8 on load and records the
  notes it already unlocked as shown, so no "New note" toast shows on load
  (section 25). `shownThoughtIds` lists the thoughts of the chapters already
  done, so no thought bubble shows on load. A thought bubble does show at
  the bottom center after each solve in this section (section 24); it does
  not change these checks.
- Save C1, Chapter 1 done, no quest notification pending:
  ```js
  localStorage.setItem('hallowin.progress', JSON.stringify({
    "version": 6, "bootSeen": true, "stickyDismissed": true, "hintLevel": 0,
    "tutorialComplete": true, "chapter1Complete": true, "chapter1HintLevel": 0,
    "chapter2Complete": false, "chapter2HintLevel": 0,
    "chapter3Complete": false, "chapter3HintLevel": 0,
    "chapter4Complete": false, "chapter4HintLevel": 0,
    "chapter5Complete": false, "chapter5HintLevel": 0,
    "chapter6Complete": false, "chapter6HintLevel": 0,
    "endingChosen": null,
    "shownQuestIds": ["find-diary", "learn-print", "diary-unlocked", "messages-db"],
    "shownThoughtIds": ["t-desktop", "t-diary", "t-teamlink"],
    "calmMode": false
  }));
  location.reload();
  ```
- Save C2, Chapter 2 done, `contacts-zip` not shown yet:
  ```js
  localStorage.setItem('hallowin.progress', JSON.stringify({
    "version": 6, "bootSeen": true, "stickyDismissed": true, "hintLevel": 0,
    "tutorialComplete": true, "chapter1Complete": true, "chapter1HintLevel": 0,
    "chapter2Complete": true, "chapter2HintLevel": 0,
    "chapter3Complete": false, "chapter3HintLevel": 0,
    "chapter4Complete": false, "chapter4HintLevel": 0,
    "chapter5Complete": false, "chapter5HintLevel": 0,
    "chapter6Complete": false, "chapter6HintLevel": 0,
    "endingChosen": null,
    "shownQuestIds": ["find-diary", "learn-print", "diary-unlocked", "messages-db",
      "messages-unlocked"],
    "shownThoughtIds": ["t-desktop", "t-diary", "t-teamlink", "t-messages",
      "t-underneath"],
    "calmMode": false
  }));
  location.reload();
  ```
- Save C3, Chapter 3 done, `private-folder` not shown yet:
  ```js
  localStorage.setItem('hallowin.progress', JSON.stringify({
    "version": 6, "bootSeen": true, "stickyDismissed": true, "hintLevel": 0,
    "tutorialComplete": true, "chapter1Complete": true, "chapter1HintLevel": 0,
    "chapter2Complete": true, "chapter2HintLevel": 0,
    "chapter3Complete": true, "chapter3HintLevel": 0,
    "chapter4Complete": false, "chapter4HintLevel": 0,
    "chapter5Complete": false, "chapter5HintLevel": 0,
    "chapter6Complete": false, "chapter6HintLevel": 0,
    "endingChosen": null,
    "shownQuestIds": ["find-diary", "learn-print", "diary-unlocked", "messages-db",
      "messages-unlocked", "contacts-zip", "contacts-unlocked"],
    "shownThoughtIds": ["t-desktop", "t-diary", "t-teamlink", "t-messages",
      "t-underneath", "t-contacts", "t-checkaddress"],
    "calmMode": false
  }));
  location.reload();
  ```
- For Calm Mode checks, turn Calm Mode on in the Start_Menu after the
  reload (or paste the save with `"calmMode": true`).

### Not available yet and the Prerequisite_Line

- [ ] From a clean save, finish the tutorial and open `messages.db`. The
  "Not available yet" dialog shows "messages.db is not available yet.",
  then on its own line "Solve mira_diary.txt first.", then the "Close"
  button, which has focus. No code box or Python status appears.
- [ ] Open `contacts.zip` at the same point. The dialog shows
  "contacts.zip is not available yet." and "Solve messages.db first.".
- [ ] With Save C1, open `contacts.zip`. It still shows "Solve messages.db
  first.".
- [ ] Open `note.txt`. It opens in a window as before (no dialog).
- [ ] Close the dialog with Close and with Escape. Focus returns to the
  row or menu item that opened it. No window opens.
- [ ] File Explorer and the Start_Menu show, before Chapter 1:
  `mira_diary.txt` locked, `messages.db` and `contacts.zip` not available
  yet. With Save C1: `mira_diary.txt` unlocked, `messages.db` locked,
  `contacts.zip` not available yet. With Save C2: `messages.db` unlocked,
  `contacts.zip` locked. With Save C3: all four unlocked.

### Chapter 2 puzzle

Load Save C1 and open `messages.db` from File Explorer.

- [ ] The Access Denied dialog shows "To unlock this file, solve the
  problem below.", then the lesson lines "Text is a sequence of
  characters." and "text[::-1] reads it backwards.", then the prompt "The
  messages are signed with a name written backwards. Fill in the blank so
  the script prints the real name.", then the code box with:
  ```
  signature = "nivroc_n"
  print(___)
  ```
- [ ] Cancel, Escape, the focus trap, and `inert` work as in section 9.
- [ ] Hint reveals, one per click: "Try reading the signature backwards.",
  "Slicing with a step of -1 reverses text.", "print(signature[::-1])".
  Earlier hints stay visible. A fourth click adds nothing.
- [ ] Reveal 2 hints, Cancel, and reopen. The 2 hints are still shown.
  Reload and reopen. They are still shown, and the save has
  `"chapter2HintLevel":2`.

Failure paths (the dialog stays open after each):

- [ ] Unfilled starter code `print(___)`: "The laptop is resisting you.
  NameError: name '___' is not defined".
- [ ] `print(signature)` (prints `nivroc_n`): "That is not the real name.
  messages.db stays locked."
- [ ] `print("n_corvin ")` (extra space): the same wrong text.

Happy path (Calm Mode on, so the n_corvin toast does not interfere):

- [ ] Run `print(signature[::-1])`. The padlock shows the static "unlocked"
  state, the chime plays (if audio is allowed), and the screen reader hears
  "Access granted. messages.db is open." once.
- [ ] Within about 1.2 seconds the dialog closes and a "messages.db" window
  opens (see "Messages window" below).
- [ ] File Explorer and the Start_Menu now show `messages.db` unlocked and
  `contacts.zip` locked.
- [ ] With Calm Mode off, the padlock breaks apart (about 1 second) before
  the window opens.
- [ ] Other programs with the same output also unlock (load Save C1 again
  before each): `print("n_corvin")`, `print("".join(reversed(signature)))`,
  and `print(signature[::-1], end="")`.

### Messages window

- [ ] The "messages.db" window shows these 6 lines, in order, in the normal
  font (not the handwriting font):
  "[00:14] Hi Mira. Working late again? So am I. - nivroc_n"
  "[01:02] I read your commit notes tonight. Very tidy work. - nivroc_n"
  "[01:47] Your desk lamp is still on. You should get some rest. - nivroc_n"
  "[02:30] I would love to see what you found. Only if you want to share. - nivroc_n"
  "[03:05] You moved some files today. I noticed. - nivroc_n"
  "[03:41] No reply again. That's fine. I'm patient too. - nivroc_n"
- [ ] No line contains a threat, violence, or gore.
- [ ] The window moves, resizes, minimizes, maximizes, and closes with the
  pointer and the keyboard, as in sections 6 and 7.
- [ ] Make the window small (about 320 by 200). The text scrolls with the
  mouse wheel. Tab to the text area (it shows a focus ring) and use the
  arrow keys. It scrolls with the keyboard too.

### n_corvin message toast

Calm Mode off. Load Save C1 before each item, because the toast is
requested once per Chapter 2 solve.

- [ ] Normal mode: type `print(signature[::-1])`, wait 4 seconds without
  pressing any key, then click Run Code with the mouse. The toast does not
  appear while the Access Denied dialog is open. Right after the
  "messages.db" window opens, a toast shows the sender line "n_corvin" and
  under it "Hi! I think you have my colleague's old laptop. It has company
  data on it. I can collect it, no questions.", with a Close button.
- [ ] The wallpaper keeps its normal brightness (no darkening). A short
  notification sound may play.
- [ ] The screen reader hears "n_corvin: Hi! I think you have my
  colleague's old laptop. It has company data on it. I can collect it, no
  questions." once.
- [ ] The toast has text only (no images or links). After 8 seconds it
  disappears. On a second run, the Close button removes it at once.
- [ ] Calm Mode: turn Calm Mode on and solve. No n_corvin toast appears,
  even after waiting 10 seconds.
- [ ] Calm Mode mid-toast: while the toast is showing, open the Start_Menu
  and turn Calm Mode on. The toast vanishes at once.
- [ ] Typing, then shows once: solve with Ctrl+Enter. The toast does not
  show at once. It shows about 4 seconds after the last key (the
  "messages.db" window opens first, then the retry waits out the 3 second
  typing window). It shows only once.
- [ ] Typing, then dropped: solve with Ctrl+Enter, then keep pressing a key
  (for example an arrow key) about once a second for 5 seconds. No toast
  appears, not even later.
- [ ] Turning Calm Mode on during the 3 second wait drops the retry.
- [ ] Reload, or close and reopen `messages.db`. The toast does not appear
  again.
- [ ] Solving Chapter 1 shows only the "1 new message from n_corvin"
  wallpaper toast (section 15), never this message toast. Solving Chapter 3
  shows neither.
- [ ] No announcement is made when the toast is blocked or dropped.
- [ ] The wallpaper toast and the n_corvin toast are never visible together
  (hard to set up by hand; it is covered by `tests/corvin.test.js`).

### Chapter 3 puzzle

Load Save C2. Close the "New Quest: contacts.zip" notification, then open
`contacts.zip` from File Explorer.

- [ ] The dialog shows "To unlock this file, solve the problem below.",
  then the lesson lines "A list holds items in order." and "Counting starts
  at 0, so the third item is [2].", then the prompt "One of Mira's contacts
  never replied. Fill in the blank so the script prints that contact's
  name.", then the code box with:
  ```
  contacts = ["Iris Navarro", "Tomas Reyes", "Daniel Corvin", "Mira Hale"]
  # The third contact never replied.
  print(contacts[___])
  ```
- [ ] Hint reveals, one per click: "Lists start counting at 0.", "The third
  item has index 2.", "print(contacts[2])". Earlier hints stay visible.
- [ ] Reveal 1 hint, reload, and reopen. The hint is still shown, and the
  save has `"chapter3HintLevel":1`.

Failure paths (the dialog stays open after each):

- [ ] Unfilled starter code: "The laptop is resisting you. NameError: name
  '___' is not defined".
- [ ] `print(contacts[3])` (prints "Mira Hale"): "That is not the contact
  who never replied. contacts.zip stays locked."
- [ ] `print(contacts[4])`: feedback starts with "The laptop is resisting
  you. IndexError".

Happy path:

- [ ] Run `print(contacts[2])`. The padlock breaks apart (static under Calm
  Mode), the chime plays (if audio is allowed), and the screen reader hears
  "Access granted. contacts.zip is open." once.
- [ ] Within about 1.2 seconds the dialog closes and a "contacts.zip"
  window opens (see "Contacts window" below).
- [ ] File Explorer and the Start_Menu now show `contacts.zip` unlocked.
- [ ] No toast other than quest notifications appears, even after waiting
  10 seconds with Calm Mode off.
- [ ] Also accepted (load Save C2 again before each): `print(contacts[-2])`
  and `print("Daniel Corvin")`.

### Contacts window

- [ ] The "contacts.zip" window lists four cards, in order: "Iris Navarro"
  with "QA Lead", "Tomas Reyes" with "Sound Designer", "Daniel Corvin" with
  "never replied", and a card with an empty name line and only the word
  "Developer".
- [ ] The cards are text only: no images, links, or icons.
- [ ] Names are larger and bold, details are normal text. All text is at
  least 16px.
- [ ] The window moves, resizes, minimizes, maximizes, and closes as in
  sections 6 and 7. Make it small; the list scrolls with the mouse wheel,
  and with the arrow keys after you Tab to the list (it shows a focus
  ring).

### Quest notifications

Start from Save C1 with Calm Mode on, so the n_corvin toast does not
replace any notification. Use the mouse.

- [ ] Solve Chapter 2. Right after the "messages.db" window opens, a quest
  notification shows "Quest complete: messages.db" and "Read the
  late-night messages.".
- [ ] After it closes, "New Quest: contacts.zip" and "Find the contact who
  never replied." show within half a second. After that one closes, "New
  note: slicing" follows (section 25).
- [ ] Solve Chapter 3. Right after the "contacts.zip" window opens, "Quest
  complete: contacts.zip" and "See who is on Mira's list." show. After it
  closes, "New Quest: Private/" and "Join the path pieces with a for
  loop." show within half a second, then "New note: lists".
- [ ] Only one quest notification is visible at any time, and each one
  shows only once (reopening `messages.db` or `contacts.zip` shows nothing).
- [ ] Actions, by clicking the body (repeat each with Tab to the body and
  Enter):
  - "Quest complete: messages.db" focuses the open "messages.db" window. No
    second window opens. If you closed it first, it opens again.
  - "New Quest: contacts.zip" opens the Access Denied dialog with the
    Chapter 3 puzzle while `contacts.zip` is locked.
  - "Quest complete: contacts.zip" focuses the open "contacts.zip" window.
  - "New Quest: Private/" only closes. Nothing opens.
  The notification closes after each action.
- [ ] With Calm Mode off, solve Chapter 2 with the mouse after not pressing
  a key for 4 seconds. When the n_corvin toast appears, "Quest complete:
  messages.db" closes at that moment (it may not be visible at all). "New
  Quest: contacts.zip" does not appear while the n_corvin toast is
  visible. It appears about 1 second after that toast closes: in the log,
  the gap between the line with `[]` and the line with `contacts-zip` is
  between 900 and 1500 milliseconds. The log never lists a quest id and
  `wallpaper toast` in the same line.
- [ ] No new notification text mentions violence or gore, and none
  contains a link, image, or icon. No idle reminder exists for Chapters 2
  and 3: after either solve, wait 2 minutes idle; no "Still looking"
  notification appears.

### Catch-up after reload

- [ ] Load Save C2. Right after the Desktop appears, "New Quest:
  contacts.zip" and "Find the contact who never replied." show, and no
  other quest notification. Reload again: nothing shows.
- [ ] Load Save C3. Right after the Desktop appears, "New Quest: Private/"
  and "Join the path pieces with a for loop." show, and no other quest
  notification. Reload again: nothing shows.
- [ ] Load Save C1. No quest notification shows (`messages-db` is already
  in `shownQuestIds`).

### Reopening unlocked files

- [ ] With Save C3, open `messages.db` and `contacts.zip` from File
  Explorer and from the Start_Menu. Each opens straight in its window, with
  no dialog and no toast.
- [ ] Open each file again while its window is open (or minimized). The
  existing window is restored and focused. No second window opens.

### Version 3 save migration

- [ ] Check the migration on its own (nothing is saved):
  ```js
  const v3 = { version: 3, bootSeen: true, stickyDismissed: true, hintLevel: 3,
    tutorialComplete: true, chapter1Complete: true, chapter1HintLevel: 2,
    shownQuestIds: ['find-diary', 'learn-print', 'diary-unlocked', 'messages-db'],
    calmMode: false };
  import('./src/game/progress.js').then((m) => console.log(m.migrateProgress(v3)));
  ```
  The result has `version: 8`, every value from `v3` (with
  `'note-print', 'note-variables'` appended to `shownQuestIds`, the note
  catch-up for Chapter 1),
  `chapter2Complete: false`, `chapter2HintLevel: 0`,
  `chapter3Complete: false`, `chapter3HintLevel: 0`, the six Chapter 4 to
  6 fields at `false` and `0`, `endingChosen: null`,
  `shownThoughtIds: ['t-desktop', 't-diary', 't-teamlink']` (the
  catch-up for Chapter 1), `shownScareIds: []`, and `lastSeenAt: null`,
  in the key order of section 11.
- [ ] Store the same save and reload:
  ```js
  localStorage.setItem('hallowin.progress', JSON.stringify(v3));
  location.reload();
  ```
  The Desktop shows directly. `mira_diary.txt` is unlocked, `messages.db`
  is locked, and `contacts.zip` is not available yet. No quest notification
  and no thought bubble shows.
- [ ] Open `messages.db` and click Hint once. The save now has
  `"version":8`, `"hintLevel":3`, `"chapter1Complete":true`,
  `"chapter1HintLevel":2`, `"chapter2Complete":false`,
  `"chapter2HintLevel":1`, `"chapter3Complete":false`,
  `"chapter3HintLevel":0`, `"chapter4Complete":false`,
  `"chapter4HintLevel":0`, `"chapter5Complete":false`,
  `"chapter5HintLevel":0`, `"chapter6Complete":false`,
  `"chapter6HintLevel":0`, `"endingChosen":null`, the same
  `shownQuestIds` followed by `"note-print","note-variables"`,
  `"shownThoughtIds":["t-desktop","t-diary","t-teamlink"]`,
  `"shownScareIds":[]`, a number for `lastSeenAt`, and
  `"calmMode":false`, in that key order.
- [ ] Repeat with `shownQuestIds: ['find-diary', 'learn-print',
  'diary-unlocked']`. After the reload, "New Quest: messages.db" and "Read
  the signature backwards." show.

### Reset

- [ ] With Save C3, Calm Mode on, and the "messages.db" and "contacts.zip"
  windows open, use "Reset game" > "Yes, reset". The game restarts at the
  boot screen and all windows are gone.
- [ ] The save has `chapter2Complete: false`, `chapter2HintLevel: 0`,
  `chapter3Complete: false`, `chapter3HintLevel: 0`, `chapter1Complete:
  false`, `shownQuestIds: []`, `shownThoughtIds: []`, and the same
  `calmMode`.
- [ ] With Calm Mode off, solve Chapter 2 from Save C1 and use Reset while
  the n_corvin toast is visible. The toast is gone and does not come back.
- [ ] Play through the tutorial and Chapter 1 again. `messages.db` is
  locked (Chapter 2 puzzle, no hints shown) and `contacts.zip` is not
  available yet.

### Keyboard-only pass

Unplug or ignore the mouse. Load Save C1.

- [ ] Tab to the icon grid, open File Explorer with Enter, arrow to
  `messages.db`, and press Enter. The Chapter 2 dialog opens with focus in
  the code box.
- [ ] Replace `___` with `signature[::-1]` and press Ctrl+Enter. The
  "messages.db" window opens and gets focus.
- [ ] Tab to the message text and scroll it with the arrow keys. Close the
  window with Tab to Close and Enter.
- [ ] Back in File Explorer, open `contacts.zip` with Enter, replace `___`
  with `2`, and press Ctrl+Enter. The "contacts.zip" window opens and gets
  focus.
- [ ] Tab to the contact list, move the window with the keyboard (title
  bar, Enter, arrows, Enter), then close it.
- [ ] Tab to a quest notification body, press Enter, and check that its
  action runs. Press Escape on another one; it closes and focus returns as
  in section 19.
- [ ] Load Save C1 again and open `contacts.zip` from the Start_Menu with
  the keyboard. The "Not available yet" dialog opens with focus on Close.
  Escape closes it. The menu closed when you activated the item, so focus
  goes to the icon grid, as in section 9.
- [ ] Every focused element showed a visible focus ring along the way.

### Screen reader

Use NVDA, VoiceOver, or another screen reader.

- [ ] The "Not available yet" dialog reads the message line and then the
  Prerequisite_Line ("Solve mira_diary.txt first." or "Solve messages.db
  first.").
- [ ] The Chapter 2 and Chapter 3 dialogs read as dialogs. Hints and
  feedback are announced when they appear. "Access granted. messages.db is
  open." and "Access granted. contacts.zip is open." are announced once.
- [ ] The message text area is read as "messages.db" when it gets focus,
  and each message line is readable.
- [ ] The contacts area is read as "contacts.zip", then a list "Contacts"
  with 4 items: "Iris Navarro, QA Lead", "Tomas Reyes, Sound Designer",
  "Daniel Corvin, never replied", and "Developer".
- [ ] The n_corvin toast text is announced once when it appears, and
  nothing is announced when it is blocked. Its close button is read as
  "Close notification".
- [ ] Each new quest notification is read once, with its title and text.

### Screen sizes

Check at 1280x720 and at 1920x1080.

| Check | 1280x720 | 1920x1080 |
|---|---|---|
| Chapter 2 and 3 dialogs: all buttons visible, body scrolls if needed | [ ] | [ ] |
| "Not available yet" dialog shows the Prerequisite_Line and Close | [ ] | [ ] |
| "messages.db" window fits above the taskbar, longest line readable | [ ] | [ ] |
| "contacts.zip" window fits above the taskbar, all four cards readable | [ ] | [ ] |
| Maximized "messages.db" and "contacts.zip" fill the area above the taskbar | [ ] | [ ] |
| n_corvin toast fits inside the viewport, text wraps, Close visible | [ ] | [ ] |
| n_corvin toast does not cover the taskbar controls | [ ] | [ ] |
| New quest notifications fit and wrap as in section 19 | [ ] | [ ] |

- [ ] Text in the two new windows and the n_corvin toast is at least 16px,
  with a contrast of at least 4.5:1 (check with the DevTools color picker).
- [ ] No Microsoft product name, logo, or branding appears in the new
  dialogs, windows, toasts, or notifications. DevTools > Network shows no
  new image, sound, or font file.

---

## 23. Chapters 4 to 6 and the endings

Chapter 4 unlocks `Private/` (`for` loops). Chapter 5 unlocks
`door_log.csv` (`if`/`else`). After the Chapter 5 reward, a second n_corvin
message toast and a cosmetic Countdown in the System_Tray follow. Chapter 6
unlocks `trace.exe` (functions and `return`) and stops the Countdown.
`send_evidence.exe` then opens with no puzzle and offers Ending_A ("Send
the evidence") and Ending_B ("Close the laptop"). The files open in story
order: `contacts.zip`, then `Private/`, then `door_log.csv`, then
`trace.exe`, then `send_evidence.exe`. The new files are in File Explorer
only. The Start_Menu Recommended list does not change.

### Before you start

- Use the toast log snippet from section 19 ("Before you start"). It lists
  the second n_corvin toast, the sign-in toast, and the Mira toast as
  `wallpaper toast`, because they have no quest id.
- Read the Countdown (`null` means no Countdown is shown):
  ```js
  const cd = document.querySelector('.taskbar__countdown');
  cd && [cd.textContent, cd.getAttribute('role'), cd.getAttribute('aria-label')];
  ```
- Read the System_Tray order:
  `[...document.querySelector('.taskbar__tray').children].map((el) => el.className)`
- The Countdown runs for 10 minutes. The checks that wait for "00:00" take
  that long, with no dialog open, the tab visible, and Calm Mode off.
- Paste-in saves (version 6, keys in the order of section 11). The object
  inside `JSON.stringify` is valid JSON. Paste one in the console, then the
  page reloads. Save C3 (Chapter 3 done, `private-folder` not shown yet) is
  in section 22. As there, each save migrates to version 8 on load with
  its unlocked notes recorded as shown (section 25), and
  `shownThoughtIds` lists the thoughts of the chapters already done, so no
  thought bubble shows on load. The thought bubbles after each solve are
  checked in section 24.
- Save C4, Chapter 4 done, `door-log` not shown yet:
  ```js
  localStorage.setItem('hallowin.progress', JSON.stringify({
    "version": 6, "bootSeen": true, "stickyDismissed": true, "hintLevel": 0,
    "tutorialComplete": true, "chapter1Complete": true, "chapter1HintLevel": 0,
    "chapter2Complete": true, "chapter2HintLevel": 0,
    "chapter3Complete": true, "chapter3HintLevel": 0,
    "chapter4Complete": true, "chapter4HintLevel": 0,
    "chapter5Complete": false, "chapter5HintLevel": 0,
    "chapter6Complete": false, "chapter6HintLevel": 0,
    "endingChosen": null,
    "shownQuestIds": ["find-diary", "learn-print", "diary-unlocked", "messages-db",
      "messages-unlocked", "contacts-zip", "contacts-unlocked", "private-folder",
      "private-unlocked"],
    "shownThoughtIds": ["t-desktop", "t-diary", "t-teamlink", "t-messages",
      "t-underneath", "t-contacts", "t-checkaddress", "t-private", "t-lookdeeper"],
    "calmMode": false
  }));
  location.reload();
  ```
- Save C5, Chapter 5 done, `trace-exe` not shown yet:
  ```js
  localStorage.setItem('hallowin.progress', JSON.stringify({
    "version": 6, "bootSeen": true, "stickyDismissed": true, "hintLevel": 0,
    "tutorialComplete": true, "chapter1Complete": true, "chapter1HintLevel": 0,
    "chapter2Complete": true, "chapter2HintLevel": 0,
    "chapter3Complete": true, "chapter3HintLevel": 0,
    "chapter4Complete": true, "chapter4HintLevel": 0,
    "chapter5Complete": true, "chapter5HintLevel": 0,
    "chapter6Complete": false, "chapter6HintLevel": 0,
    "endingChosen": null,
    "shownQuestIds": ["find-diary", "learn-print", "diary-unlocked", "messages-db",
      "messages-unlocked", "contacts-zip", "contacts-unlocked", "private-folder",
      "private-unlocked", "door-log", "door-log-unlocked"],
    "shownThoughtIds": ["t-desktop", "t-diary", "t-teamlink", "t-messages",
      "t-underneath", "t-contacts", "t-checkaddress", "t-private", "t-lookdeeper",
      "t-doorlog"],
    "calmMode": false
  }));
  location.reload();
  ```
- Save C6, Chapter 6 done, no ending yet, `send-evidence` not shown yet:
  ```js
  localStorage.setItem('hallowin.progress', JSON.stringify({
    "version": 6, "bootSeen": true, "stickyDismissed": true, "hintLevel": 0,
    "tutorialComplete": true, "chapter1Complete": true, "chapter1HintLevel": 0,
    "chapter2Complete": true, "chapter2HintLevel": 0,
    "chapter3Complete": true, "chapter3HintLevel": 0,
    "chapter4Complete": true, "chapter4HintLevel": 0,
    "chapter5Complete": true, "chapter5HintLevel": 0,
    "chapter6Complete": true, "chapter6HintLevel": 0,
    "endingChosen": null,
    "shownQuestIds": ["find-diary", "learn-print", "diary-unlocked", "messages-db",
      "messages-unlocked", "contacts-zip", "contacts-unlocked", "private-folder",
      "private-unlocked", "door-log", "door-log-unlocked", "trace-exe",
      "trace-unlocked"],
    "shownThoughtIds": ["t-desktop", "t-diary", "t-teamlink", "t-messages",
      "t-underneath", "t-contacts", "t-checkaddress", "t-private", "t-lookdeeper",
      "t-doorlog", "t-trace", "t-choice"],
    "calmMode": false
  }));
  location.reload();
  ```
- Save EA, after Ending_A: Save C6 with `"endingChosen": "A"` (the same
  `shownQuestIds`, so `send-evidence` is not in it):
  ```js
  localStorage.setItem('hallowin.progress', JSON.stringify({
    "version": 6, "bootSeen": true, "stickyDismissed": true, "hintLevel": 0,
    "tutorialComplete": true, "chapter1Complete": true, "chapter1HintLevel": 0,
    "chapter2Complete": true, "chapter2HintLevel": 0,
    "chapter3Complete": true, "chapter3HintLevel": 0,
    "chapter4Complete": true, "chapter4HintLevel": 0,
    "chapter5Complete": true, "chapter5HintLevel": 0,
    "chapter6Complete": true, "chapter6HintLevel": 0,
    "endingChosen": "A",
    "shownQuestIds": ["find-diary", "learn-print", "diary-unlocked", "messages-db",
      "messages-unlocked", "contacts-zip", "contacts-unlocked", "private-folder",
      "private-unlocked", "door-log", "door-log-unlocked", "trace-exe",
      "trace-unlocked"],
    "shownThoughtIds": ["t-desktop", "t-diary", "t-teamlink", "t-messages",
      "t-underneath", "t-contacts", "t-checkaddress", "t-private", "t-lookdeeper",
      "t-doorlog", "t-trace", "t-choice"],
    "calmMode": false
  }));
  location.reload();
  ```
- Save EB, after Ending_B: the same as Save EA with `"endingChosen": "B"`:
  ```js
  localStorage.setItem('hallowin.progress', JSON.stringify({
    "version": 6, "bootSeen": true, "stickyDismissed": true, "hintLevel": 0,
    "tutorialComplete": true, "chapter1Complete": true, "chapter1HintLevel": 0,
    "chapter2Complete": true, "chapter2HintLevel": 0,
    "chapter3Complete": true, "chapter3HintLevel": 0,
    "chapter4Complete": true, "chapter4HintLevel": 0,
    "chapter5Complete": true, "chapter5HintLevel": 0,
    "chapter6Complete": true, "chapter6HintLevel": 0,
    "endingChosen": "B",
    "shownQuestIds": ["find-diary", "learn-print", "diary-unlocked", "messages-db",
      "messages-unlocked", "contacts-zip", "contacts-unlocked", "private-folder",
      "private-unlocked", "door-log", "door-log-unlocked", "trace-exe",
      "trace-unlocked"],
    "shownThoughtIds": ["t-desktop", "t-diary", "t-teamlink", "t-messages",
      "t-underneath", "t-contacts", "t-checkaddress", "t-private", "t-lookdeeper",
      "t-doorlog", "t-trace", "t-choice"],
    "calmMode": false
  }));
  location.reload();
  ```
- For Calm Mode checks, turn Calm Mode on in the Start_Menu after the
  reload (or paste the save with `"calmMode": true`).

### Not available yet and the Prerequisite_Line

- [ ] From a clean save, finish the tutorial and open each new file from
  File Explorer. Each opens the "Not available yet" dialog with the message
  line, then on its own line the Prerequisite_Line, then the "Close"
  button, which has focus. No code box or Python status appears, and no
  window opens:
  - `Private/`: "Private/ is not available yet." and "Solve contacts.zip
    first."
  - `door_log.csv`: "door_log.csv is not available yet." and "Solve
    Private/ first."
  - `trace.exe`: "trace.exe is not available yet." and "Solve door_log.csv
    first."
  - `send_evidence.exe`: "send_evidence.exe is not available yet." and
    "Solve trace.exe first."
- [ ] One step before each file the same lines show: with Save C3,
  `door_log.csv` shows "Solve Private/ first."; with Save C4, `trace.exe`
  shows "Solve door_log.csv first."; with Save C5, `send_evidence.exe`
  shows "Solve trace.exe first.".
- [ ] Close the dialog with Close and with Escape. Focus returns to the
  File Explorer row that opened it.
- [ ] File Explorer shows these statuses for the new rows. The four
  earlier files show "unlocked" with Saves C3 to C6.

  | Save | `Private/` | `door_log.csv` | `trace.exe` | `send_evidence.exe` |
  |---|---|---|---|---|
  | Clean, after the tutorial | not available yet | not available yet | not available yet | not available yet |
  | C3 | locked | not available yet | not available yet | not available yet |
  | C4 | unlocked | locked | not available yet | not available yet |
  | C5 | unlocked | unlocked | locked | not available yet |
  | C6 | unlocked | unlocked | unlocked | unlocked |

- [ ] `send_evidence.exe` never shows "locked" (it has no puzzle).
- [ ] With every save, the Start_Menu Recommended list still shows exactly
  `note.txt`, `mira_diary.txt`, `messages.db`, and `contacts.zip`. The
  Desktop icons, the Taskbar pinned app buttons, and the Start_Menu
  Pinned list are still the four Pinned_Apps (File Explorer, Notes,
  Recycle Bin, Python Notes). No chapter file adds an icon or app.

### Chapter 4 puzzle (Private/)

Load Save C3. Close the "New Quest: Private/" notification, then open
`Private/` from File Explorer.

- [ ] The Access Denied dialog shows "To unlock this file, solve the
  problem below.", then the lesson line "A for loop repeats code for each
  item in a list.", then the prompt "Mira split a file path into pieces.
  Fill in the blank so the loop joins the pieces and prints the path.",
  then the code box with (the fourth line starts with four spaces):
  ```
  fragments = ["designs/", "hallowin", "_draft", ".png"]
  path = ""
  for part in fragments:
      path = ___
  print(path)
  ```
- [ ] Cancel, Escape, the focus trap, and `inert` work as in section 9.
- [ ] Hint reveals, one per click: "Each loop adds one fragment to path.",
  "Join path and part with +.", "path = path + part". Earlier hints stay
  visible. A fourth click adds nothing.
- [ ] Reveal 2 hints, Cancel, and reopen. The 2 hints are still shown.
  Reload and reopen. They are still shown, and the save has
  `"chapter4HintLevel":2`.

Failure paths (the dialog stays open after each):

- [ ] Unfilled starter code: feedback starts with "The laptop is resisting
  you. NameError: name '___' is not defined".
- [ ] `path = part` (prints `.png`): "That is not the right path. Private/
  stays locked."
- [ ] `path = part + path` (prints `.png_drafthallowindesigns/`): the same
  wrong text.

Happy path:

- [ ] Run with `path = path + part`. The padlock breaks apart (static under
  Calm Mode or reduced motion), the chime plays (if audio is allowed), and
  the screen reader hears "Access granted. Private/ is open." once.
- [ ] Within about 1.2 seconds the dialog closes and a "Private/" window
  opens (see "Reward windows" below).
- [ ] File Explorer now shows `Private/` unlocked and `door_log.csv`
  locked.
- [ ] No toast other than quest notifications appears and no Countdown
  shows, even after waiting 10 seconds with Calm Mode off.
- [ ] Other programs with the same output also unlock (load Save C3 again
  before each): `path = "".join(fragments)` in the blank,
  `print(path, end="")` as the last line, and the whole code replaced by
  `print("designs/hallowin_draft.png")`.

### Chapter 5 puzzle (door_log.csv)

Load Save C4 with Calm Mode on, so the n_corvin toast does not interfere.
Close the "New Quest: door_log.csv" notification, then open `door_log.csv`
from File Explorer.

- [ ] The dialog shows "To unlock this file, solve the problem below.",
  then the lesson lines "if runs code only when something is true." and
  "== checks if two things are equal.", then the prompt "The door log marks
  one entry as unknown. Fill in the blank so the script prints ALERT.",
  then the code box with (the third and fifth lines start with four
  spaces):
  ```
  entry = "unknown"
  if entry == ___:
      print("ALERT")
  else:
      print("ok")
  ```
- [ ] Hint reveals, one per click: "Compare entry with the word in the
  log.", "Text needs quotes.", `if entry == "unknown":`. Earlier hints stay
  visible. A fourth click adds nothing.
- [ ] Reveal 1 hint, reload, and reopen. The hint is still shown, and the
  save has `"chapter5HintLevel":1`.

Failure paths (the dialog stays open after each):

- [ ] Unfilled starter code: feedback starts with "The laptop is resisting
  you. NameError: name '___' is not defined".
- [ ] `if entry == "ok":` (prints `ok`): "No alert. door_log.csv stays
  locked."
- [ ] `if entry == unknown:` (no quotes): feedback starts with "The laptop
  is resisting you. NameError: name 'unknown' is not defined".

Happy path:

- [ ] Run with `if entry == "unknown":`. The padlock shows the static
  "unlocked" state, the chime plays (if audio is allowed), and the screen
  reader hears "Access granted. door_log.csv is open." once.
- [ ] Within about 1.2 seconds the dialog closes and a "door_log.csv"
  window opens (see "Reward windows" below).
- [ ] File Explorer now shows `door_log.csv` unlocked, `trace.exe` locked,
  and `send_evidence.exe` not available yet.
- [ ] Right after the window opens, the System_Tray shows the Countdown at
  "10:00" (it does not count in Calm Mode; see "Countdown" below).
- [ ] With Calm Mode off, the padlock breaks apart (about 1 second) before
  the window opens.
- [ ] Other programs with the same output also unlock (load Save C4 again
  before each): `if entry == 'unknown':` and the whole code replaced by
  `print("ALERT")`.

### Chapter 6 puzzle (trace.exe)

Load Save C5 with Calm Mode on. Close the "New Quest: trace.exe"
notification, then open `trace.exe` from File Explorer.

- [ ] The dialog shows "To unlock this file, solve the problem below.",
  then the lesson lines "A function is a named block of code." and "return
  sends a result back.", then the prompt "trace.exe needs a function that
  names the login source. Fill in the blank so the script prints where the
  login came from.", then the code box with (the second line starts with
  four spaces):
  ```
  def find_source(ip):
      return "login from " + ___
  print(find_source("mira-laptop"))
  ```
- [ ] Hint reveals, one per click: "The function gets the source as ip.",
  "Use the parameter name.", `return "login from " + ip`. Earlier hints
  stay visible. A fourth click adds nothing.
- [ ] Reveal 3 hints, reload, and reopen. All 3 are still shown, and the
  save has `"chapter6HintLevel":3`.

Failure paths (the dialog stays open after each):

- [ ] Unfilled starter code: feedback starts with "The laptop is resisting
  you. NameError: name '___' is not defined".
- [ ] `"ip"` in the blank (prints `login from ip`): "That is not the login
  source. trace.exe stays locked."
- [ ] `"mira_laptop"` in the blank (underscore instead of a hyphen): the
  same wrong text.

Happy path:

- [ ] Run with `ip` in the blank. The padlock shows the static "unlocked"
  state, the chime plays (if audio is allowed), and the screen reader hears
  "Access granted. trace.exe is open." once.
- [ ] The Countdown disappears from the System_Tray right after the correct
  run.
- [ ] Within about 1.2 seconds the dialog closes and a "trace.exe" window
  opens (see "Reward windows" below).
- [ ] File Explorer now shows `trace.exe` and `send_evidence.exe`
  unlocked.
- [ ] With Calm Mode off, no toast other than quest notifications appears,
  even after waiting 10 seconds.
- [ ] Other programs with the same output also unlock (load Save C5 again
  before each): `"mira-laptop"` in the blank and the whole code replaced by
  `print("login from mira-laptop")`.

### Reward windows

- [ ] The "Private/" window shows these 5 lines, in order, in the normal
  font (not the handwriting font), with no image:
  "File: hallowin_draft.png"
  "Path: Private/designs/hallowin_draft.png"
  "Author: Mira Hale"
  "Created: June 14, 2025"
  "Note: On September 30, 2025, the Vellum Labs investor pitch credited
  this design to Daniel Corvin."
- [ ] The "door_log.csv" window shows these 8 lines, in order, in the
  normal font, with two spaces between each time and its event:
  "October 31, 2025"
  "10:02 PM  front door locked"
  "10:40 PM  living room motion"
  "11:15 PM  living room lights off"
  "11:47 PM  front door unknown entry"
  "11:48 PM  hallway motion"
  "11:49 PM  bedroom window sensor opened"
  "11:50 PM  no more events"
- [ ] The door log has only sensor events. No line mentions violence,
  injury, or gore.
- [ ] The "trace.exe" window, in the normal font, starts with "Remote login
  history" and ends with "She is still logging in.". The line before the
  last one is today's login: `YYYY-10-31 HH:MM  login from mira-laptop`
  with the current local year and the local 24-hour time when the window
  opened (for example `2025-10-31 21:07  login from mira-laptop`). The date
  is always October 31, like the taskbar clock.
- [ ] The three fixed logins show only when dated before October 31 of the
  current year. In 2025 none of them shows. In 2026 or later all three
  show, in this order, before today's line:
  "2025-11-01 02:14  login from mira-laptop"
  "2025-11-04 03:02  login from mira-laptop"
  "2025-11-12 01:37  login from mira-laptop"
- [ ] Every login line names `mira-laptop` as the source.
- [ ] Close the "trace.exe" window, wait a minute, and open it again.
  Today's line shows the new time.
- [ ] With Save C6, open `Private/`, `door_log.csv`, and `trace.exe` from
  File Explorer. Each opens straight in its window, with no dialog, no
  toast, and no quest notification. Open each again while its window is
  open (or minimized). The existing window is restored and focused. No
  second window opens.
- [ ] The windows move, resize, minimize, maximize, and close with the
  pointer and the keyboard, as in sections 6 and 7.
- [ ] Make each window small (about 320 by 200). The text wraps and
  scrolls with the mouse wheel. Tab to the text area (it shows a focus
  ring) and use the arrow keys. It scrolls with the keyboard too.

### Second n_corvin toast (after Chapter 5)

Calm Mode off. Load Save C4 before each item, because the toast is
requested once per Chapter 5 solve.

- [ ] Normal mode: type `"unknown"` in the blank, wait 4 seconds without
  pressing any key, then click Run Code with the mouse. The toast does not
  appear while the Access Denied dialog is open. Right after the
  "door_log.csv" window opens, a toast shows the sender line "n_corvin"
  and under it "You're looking for someone who doesn't exist. Turn it
  off.", with a Close button.
- [ ] The wallpaper keeps its normal brightness (no darkening). A short
  notification sound may play.
- [ ] The screen reader hears "n_corvin: You're looking for someone who
  doesn't exist. Turn it off." once.
- [ ] The toast has text only (no images or links). After 8 seconds it
  disappears. On a second run, the Close button removes it at once.
- [ ] The Countdown shows "10:00" right after the toast appears.
- [ ] Calm Mode: turn Calm Mode on and solve. No toast appears, even after
  waiting 10 seconds. The Countdown still appears (static).
- [ ] Calm Mode mid-toast: while the toast is showing, open the Start_Menu
  and turn Calm Mode on. The toast vanishes at once.
- [ ] Typing, then shows once: solve with Ctrl+Enter. The toast does not
  show at once. It shows about 4 seconds after the last key (the
  "door_log.csv" window opens first, then the retry waits out the 3 second
  typing window). It shows only once.
- [ ] Typing, then dropped: solve with Ctrl+Enter, then keep pressing a key
  (for example an arrow key) about once a second for 5 seconds. No toast
  appears, not even later.
- [ ] Turning Calm Mode on during the 3 second wait drops the retry.
- [ ] Reload, or close and reopen `door_log.csv`. The toast does not appear
  again.
- [ ] Solving Chapter 4 or Chapter 6 shows no n_corvin toast. Solving
  Chapter 2 still shows only its own message (section 22).
- [ ] No announcement is made when the toast is blocked or dropped.
- [ ] Only one toast is visible at a time: the toast log never lists two
  `wallpaper toast` entries in one line.

### Countdown

The Countdown is cosmetic. It counts only while no dialog is open, the tab
is visible, and Calm Mode is off. Use the Countdown snippet from "Before
you start".

- [ ] Start: load Save C4 with Calm Mode off and solve Chapter 5. Right
  after the "door_log.csv" window opens, the System_Tray shows "10:00"
  directly before the clock. The tray order is the Full Screen button, the
  Calm indicator, the Countdown (`taskbar__countdown`), and the clock
  (`taskbar__clock`). The screen reader hears "A countdown started:
  10:00." once.
- [ ] Counting: the text goes down one second at a time ("09:59",
  "09:58", ...). Over 60 seconds by a stopwatch it drops by one minute,
  within a second.
- [ ] The snippet shows role `timer` and an accessible name with the
  current time, for example "Countdown: 09:41 left".
- [ ] On load: load Save C5. Right after the Desktop appears, the tray
  shows "10:00" and it starts counting. The time is not saved, so every
  reload starts at "10:00" again.
- [ ] Not shown at other points: with a clean save and with Saves C3, C4,
  C6, and EA, no Countdown shows. The tray holds only the Full Screen
  button, the Calm indicator, and the clock.
- [ ] Dialog pause: with Save C5, wait until the Countdown shows about
  "09:40", then open `trace.exe` (the Chapter 6 dialog). Leave it open for
  30 seconds and read the Countdown with the snippet. It shows the same
  time as when the dialog opened. Cancel. It counts on from that time.
- [ ] The "Not available yet" dialog pauses it the same way (open
  `send_evidence.exe` with Save C5).
- [ ] Hidden tab: note the time, switch to another browser tab for 1
  minute, and come back. The Countdown shows the time it showed when you
  left (within a second), then counts on. It does not jump.
- [ ] Calm Mode: while it counts, turn Calm Mode on in the Start_Menu. It
  stops and keeps showing the current time. After 30 seconds it is
  unchanged. Turn Calm Mode off. It counts on from that time.
- [ ] Load Save C5 with `"calmMode": true`. The Countdown shows "10:00" and
  never changes.
- [ ] Reduced motion: set `prefers-reduced-motion: reduce` with Calm Mode
  off and load Save C5. The Countdown counts down at the normal rate. The
  text changes at once, with no fade, slide, blink, or color change. In
  the console,
  `getComputedStyle(document.querySelector('.taskbar__countdown')).animationName`
  is `none` and `.transitionDuration` is `0s`.
- [ ] Stop at "00:00": load Save C5 with Calm Mode off, keep no dialog
  open, keep the tab visible, and wait 10 minutes. The Countdown stops at
  "00:00" and stays visible. The screen reader hears "The countdown
  stopped at 00:00." once. A quest notification shows "Hint: trace.exe"
  and "The timer stopped. Open trace.exe to see who keeps logging in." (it
  may wait until 3 seconds after your last key press).
- [ ] Cosmetic only: before the Countdown ends, open the "door_log.csv"
  window and copy the save. At "00:00" the window is still open, every
  file keeps its status, and the save only gained `"countdown-ended"` in
  `shownQuestIds`.
- [ ] Click the body of "Hint: trace.exe". The Chapter 6 dialog opens and
  the notification closes. Repeat with Tab to the body and Enter.
- [ ] Reload after the hint showed. The Countdown starts at "10:00" again.
  When it reaches "00:00" again, no hint shows.
- [ ] Removal after Chapter 6: solve Chapter 6 while the Countdown is
  counting. It disappears from the tray right after the correct run, and
  the tray holds only its three earlier children. Reload. No Countdown
  shows.
- [ ] Reset: with Save C5 and the Countdown counting, use "Reset game" >
  "Yes, reset". The Countdown is gone with the Desktop. After the tutorial,
  the new Desktop shows no Countdown.
- [ ] The screen reader does not read the Countdown on each update. It
  announces only the start and the stop.

### Ending choice (send_evidence.exe)

Load Save C6. Close the "New Quest: Send the evidence" notification, then
open `send_evidence.exe` from File Explorer.

- [ ] A dialog titled "send_evidence.exe" shows "Mira's evidence is ready.
  What do you do?" and the buttons "Send the evidence" and "Close the
  laptop", in that order. No code box, hint, or Python status appears.
- [ ] Focus is on "Send the evidence". Tab and Shift+Tab cycle only
  between the two buttons. Clicking a window behind the dialog does
  nothing (the Desktop is `inert`).
- [ ] Press Escape. The dialog closes with no ending. The save still has
  `"endingChosen":null`, and focus returns to the File Explorer row. Open
  the file again. The dialog opens again.
- [ ] No quest notification appears while the dialog is open.

### Ending_A (Send the evidence)

Load Save C6 with Calm Mode off and reduced motion off before each run.
Time the steps with a stopwatch started at "Send the evidence", and keep
your hands off the keyboard unless an item says to press a key. In normal
mode the steps come at these times:

| Time after "Send the evidence" | What happens |
|---|---|
| 0 s | "mira.txt" opens and starts typing the letter |
| about 20.3 s | The letter is complete |
| about 22.3 s | The Mira toast shows |
| about 25.3 s | The Title_Card fades in |
| about 26.8 s | "She does." and "Continue" show; the "Credits" window opens behind the card |

Read the lines of a typed window (each paragraph and each blank line is
one entry). Use `file:unknown.txt` or `ending:credits` in place of
`file:mira.txt` for the other windows:

```js
[...document.querySelectorAll('[data-window-id="file:mira.txt"] .notes-article__line')]
  .map((p) => p.textContent);
```

Letter:

- [ ] Activate "Send the evidence". The dialog closes and a "mira.txt"
  window opens in the normal font (not the handwriting font). It starts
  empty, then the letter types itself one character at a time (about 25
  characters per second), line by line, in about 20 seconds.
- [ ] No skip button, hint text, or other new control shows in the window.
- [ ] When complete, the window shows these nine paragraphs, in order,
  with exactly one blank line between two paragraphs:
  "If you're reading this, you sent it."
  "A year ago I locked everything inside this laptop and hoped someone
  would care enough to learn how to open it."
  "You did. One print() at a time."
  "Daniel took my work, and then he took my name. He made it look like I
  was never here."
  "But code keeps records. Every file you opened was proof that I
  existed."
  "I'm safe. I have been for a while. I just couldn't come back while
  nobody believed me."
  "Now they will."
  "Thank you for not closing the laptop."
  "— Mira Hale, developer"
- [ ] The apostrophes are straight (`'`), and the last line starts with a
  long dash (—) and one space.
- [ ] Each blank line shows as one line of empty space between two
  paragraphs (the paragraphs do not run together). The snippet lists 17
  entries, and every second entry is `""`.
- [ ] Scrolling: when the typed text reaches the bottom of the window, the
  window scrolls by itself so the line being typed stays visible. If the
  whole letter fits, make the window small (about 320 by 200) with the
  pointer while it types, and check again.
- [ ] The save has `"endingChosen":"A"` right after the choice, and every
  chapter field is unchanged.
- [ ] While the letter types, open `send_evidence.exe` from File Explorer.
  No second choice dialog opens.

Mira toast:

- [ ] About 2 seconds after the letter is complete, a toast shows the
  sender line "mira_hale" and under it "See you on the team page.", with
  a Close button. It looks like the n_corvin toasts: text only, no image
  or link.
- [ ] The wallpaper keeps its normal brightness (no darkening). A short
  notification sound plays once (if audio is allowed).
- [ ] The toast closes after 8 seconds, unless the Title_Card covers it
  first. On another run, the Close button removes it at once. The
  Title_Card still appears about 3 seconds after the toast showed.
- [ ] Calm Mode mid-toast: while the toast shows, turn Calm Mode on in the
  Start_Menu. The toast vanishes at once. The Title_Card still appears
  about 3 seconds after the toast showed, with no fade.

Title_Card:

- [ ] About 3 seconds after the toast shows, the screen fades to black
  over about 1.5 seconds. The Title_Card covers the whole viewport,
  including the taskbar and the toast, and shows "Searching for the
  Developer That Doesn't Exist" in large light text.
- [ ] Focus is on the card itself (no focus ring shows on it). Tab and
  Shift+Tab keep focus on the card. Clicking where a window or the taskbar
  was does nothing.
- [ ] Press Escape before "She does." shows. Nothing happens, and the card
  stays.
- [ ] About 1.5 seconds after the card appears, "She does." fades in under
  the title, with a "Continue" button under it. Focus moves to
  "Continue", which shows a visible focus ring.
- [ ] Tab and Shift+Tab stay on "Continue".
- [ ] No quest notification or thought bubble appears while the card is
  shown.
- [ ] Click "Continue". The card is gone, the Desktop works again, and
  focus is in the "Credits" text area (it shows a focus ring).
- [ ] On three more runs, close the card with Enter on "Continue", with
  Space on "Continue", and with Escape after "She does." shows. Each works
  like the click.

Credits:

- [ ] The "Credits" window was already open behind the card. It shows
  these seven lines, in order, in the normal font, and nothing else:
  "What you learned"
  "print() · variables · slicing · lists · for loops · if / else ·
  functions"
  "You can open Python Notes any time."
  "Written and built by Dhiya Najwa"
  "Made with Kiro for Kiroween 2026"
  "All characters are fictional."
  "Thank you for learning."
- [ ] In the second line, each item is separated by a middle dot (·) with
  one space on each side. The game title is not a credits line (it shows
  only on the Title_Card).
- [ ] The "mira.txt" and "Credits" windows stay open after the ending.
  Both move, resize, minimize, maximize, and close like the other windows.
  Made small, they scroll with the mouse wheel and with the arrow keys
  after Tab to the text area.

Closing early:

- [ ] Choose "Send the evidence" and close "mira.txt" before the typing
  ends. The typing stops. About 2 seconds after the close the Mira toast
  shows, then the Title_Card about 3 seconds later, then "She does.",
  "Continue", and the "Credits" window about 1.5 seconds after that.

Typing_Shortcut (finishing the typing early):

- [ ] Click: choose "Send the evidence", wait until a few lines have typed,
  and click the typed text (a typed paragraph or a blank line between two
  paragraphs). The full letter shows at once, with its blank lines,
  and the window scrolls to its end. No more characters are added. The
  screen reader does not read the letter again.
- [ ] Timing after the shortcut: start the stopwatch at the click. The Mira
  toast shows once, at about 2 seconds. The Title_Card appears about 3
  seconds after that (about 5 seconds after the click). "She does.",
  "Continue", and the "Credits" window follow about 1.5 seconds later
  (about 6.5 seconds after the click).
- [ ] Enter with the text focused: choose "Send the evidence". The text
  area has focus as soon as the window opens (it shows a focus ring).
  Press Enter while the letter types. The full letter shows at once, and
  the toast and the Title_Card follow with the same timing as after the
  click.
- [ ] Enter without focus on the text: choose "Send the evidence", press
  Shift+Tab four times so the "mira.txt" title bar has focus (past Close,
  Maximize, and Minimize), and press Enter. The title bar enters move mode
  (section 7) and the letter keeps typing. Press Enter again to end move
  mode. The letter still keeps typing.
- [ ] After the end: once the letter is complete (by typing or by an
  earlier click or Enter), click the text and press Enter with the text
  focused. Nothing changes: the text stays the same, nothing new is read,
  and the toast and the Title_Card keep their times.

Calm Mode and reduced motion:

- [ ] Calm Mode: turn Calm Mode on and choose "Send the evidence". The
  full letter shows at once, with its blank lines. About 2 seconds later
  the Mira toast shows, with no sound. About 3 seconds after that the
  Title_Card appears at once, with no fade. "She does." appears about 1.5
  seconds later, also with no fade, with "Continue" and the "Credits"
  window as above. Clicking the text or pressing Enter on it changes
  nothing.
- [ ] Reduced motion: set `prefers-reduced-motion: reduce` with Calm Mode
  off. Same result as with Calm Mode: the full letter at once, the toast
  with no sound, and the Title_Card and "She does." with no fade.
- [ ] Calm Mode after the choice: choose "Send the evidence" with Calm
  Mode off, then turn Calm Mode on in the Start_Menu while the letter
  types. The letter keeps typing. The Mira toast still shows, with no
  sound, and the Title_Card and "She does." appear with no fade.

Replay:

- [ ] After "Continue", leave "mira.txt" and "Credits" open and open
  `send_evidence.exe` again. The choice dialog opens again. Choose "Send
  the evidence". The old "mira.txt" and "Credits" windows close, a new
  "mira.txt" opens empty and types the letter again, and the whole
  sequence plays again in order: the Mira toast, the Title_Card, "She
  does.", "Continue", and the "Credits" window.
- [ ] The save still has `"endingChosen":"A"`.
- [ ] Reload. "New Quest: Send the evidence" does not show, and
  `send_evidence.exe` is still unlocked.

### Ending_B (Close the laptop)

Load Save C6 with Calm Mode off and reduced motion off before each run.
Time the steps with a stopwatch started at "Close the laptop". In normal
mode the steps come at these times:

| Time after "Close the laptop" | What happens |
|---|---|
| 0 s | The sign-in toast shows |
| about 2 s | "unknown.txt" opens and starts typing |
| about 5.3 s | The note is complete |
| about 8.3 s | The black screen fades in |

- [ ] Activate "Close the laptop". The dialog closes and a toast shows "New
  sign-in from an unknown device" with a Close button. A short
  notification sound may play. The screen reader hears "New sign-in from
  an unknown device" once.
- [ ] About 2 seconds later an "unknown.txt" window opens by itself in the
  normal font (not the handwriting font). It starts empty, then types
  these three lines one character at a time, in about 3.3 seconds, with
  no blank lines between them:
  "Good choice."
  "Some things are better left closed."
  "She was never really here anyway."
- [ ] No skip button, hint text, or other new control shows in the window.
- [ ] Made small (about 320 by 200) while it types, the window scrolls by
  itself so the line being typed stays visible.
- [ ] About 8.3 seconds after "Close the laptop" (about 3 seconds after the
  note is complete), the screen fades to black over about 1.5 seconds.
  The black screen covers the whole viewport, including the taskbar, and
  shows, in this order: "11:52 PM" in large text, "October 31", "The
  laptop is off. The logins aren't.", and a "Try again" button.
- [ ] Focus is on "Try again". Tab and Shift+Tab stay on it. Clicking
  where a window was does nothing.
- [ ] The save now has `"endingChosen":"B"`.
- [ ] No quest notification appears while the black screen is shown.
- [ ] Activate "Try again". The black screen is gone, focus is on the
  Desktop icon grid, and the Desktop works again. The "unknown.txt"
  window is still open. `send_evidence.exe` is still unlocked. Open it.
  The choice dialog opens again.
- [ ] Repeat and press Escape on the black screen. It works like "Try
  again".
- [ ] Closing early: close "unknown.txt" before the typing ends. The typing
  stops, and the black screen still appears about 8.3 seconds after
  "Close the laptop".

Typing_Shortcut (finishing the typing early):

- [ ] Click: wait until "unknown.txt" has typed a few characters and click
  its typed text. The full note shows at once. No more characters are
  added. The screen reader does not read the note again. The black screen
  still appears about 8.3 seconds after "Close the laptop", not earlier.
- [ ] Enter with the text focused: the text area of "unknown.txt" has
  focus as soon as the window opens (it shows a focus ring). Press Enter
  while the note types. The full note shows at once, and the black screen
  still appears about 8.3 seconds after "Close the laptop".
- [ ] Enter without focus on the text: right after "unknown.txt" opens,
  press Shift+Tab four times so its title bar has focus, and press Enter.
  The title bar enters move mode and the note keeps typing. Press Enter
  again to end move mode.
- [ ] After the end: once the note is complete, click it several times and
  press Enter with the text focused. Nothing changes, and the black screen
  appears on time.

Calm Mode, reduced motion, and replay:

- [ ] Calm Mode: turn Calm Mode on and choose "Close the laptop". The
  sign-in toast still shows (it is part of the chosen ending, not a
  scare), with no sound. About 2 seconds later "unknown.txt" opens with
  the full note at once. About 8.3 seconds after the choice the black
  screen appears at once, with no fade, with the same four lines. Clicking
  the note or pressing Enter on it changes nothing.
- [ ] Reduced motion: set `prefers-reduced-motion: reduce` with Calm Mode
  off. Same result as with Calm Mode: the toast with no sound, the full
  note at once, then the black screen with no fade.
- [ ] Replay: after "Try again", leave "unknown.txt" open and choose "Close
  the laptop" again. About 2 seconds later the old "unknown.txt" closes, a
  new one opens in its place and types the note again, and the black
  screen appears about 8.3 seconds after the choice.
- [ ] After Ending_A: load Save EA, open `send_evidence.exe`, and choose
  "Close the laptop". Ending_B plays in full, but the save keeps
  `"endingChosen":"A"` (the evidence stays sent).

### Team page after the endings

Open the team page as in section 21 after each item.

- [ ] After Ending_A (played from Save C6, or Save EA): Mira's card is
  restored ("Mira Hale", "Lead Developer, creator of HalloWin", her
  avatar), and Daniel Corvin's role reads "Senior Developer".
- [ ] After Ending_B (played from Save C6, or Save EB): the card stays
  blank with only "Developer", and Daniel's role reads "Senior Developer,
  creator of HalloWin".
- [ ] After Ending_A and then Ending_B (last item of "Ending_B"): the page
  stays restored.
- [ ] After "Reset game" in the game: the card is blank again and Daniel's
  role reads "Senior Developer, creator of HalloWin".
- [ ] The team page never changes the save: compare
  `localStorage.getItem('hallowin.progress')` before and after loading it.

### Quest notifications

Start from Save C3 with Calm Mode on, so the n_corvin toast does not
replace any notification. Use the mouse.

- [ ] Right after the Desktop appears, "New Quest: Private/" and "Join the
  path pieces with a for loop." show. Clicking its body only closes it.
  Nothing opens.
- [ ] Solve Chapter 4. Right after the "Private/" window opens, "Quest
  complete: Private/" and "Look at the design file's details." show. After
  it closes, "New Quest: door_log.csv" and "Find the entry that needs an
  alert." show within half a second, then "New note: for loops" (section
  25).
- [ ] Solve Chapter 5. Right after the "door_log.csv" window opens, "Quest
  complete: door_log.csv" and "Read what happened on Halloween night."
  show. After it closes, "New Quest: trace.exe" and "Write a function that
  returns the login source." show within half a second, then "New note: if
  and else".
- [ ] Solve Chapter 6. Right after the "trace.exe" window opens, "Quest
  complete: trace.exe" and "See where every login came from." show. After
  it closes, "New Quest: Send the evidence" and "Open send_evidence.exe and
  choose what to do." show within half a second, then "New note:
  functions".
- [ ] "Hint: trace.exe" is checked in "Countdown" above.
- [ ] Only one quest notification is visible at any time, and each one
  shows only once (reopening a file shows nothing).
- [ ] Actions, by clicking the body (repeat each with Tab to the body and
  Enter):
  - "Quest complete: Private/" focuses the open "Private/" window. No
    second window opens. If you closed it first, it opens again.
  - "New Quest: door_log.csv" opens the Chapter 5 dialog while
    `door_log.csv` is locked.
  - "Quest complete: door_log.csv" focuses the open "door_log.csv" window.
  - "New Quest: trace.exe" opens the Chapter 6 dialog while `trace.exe` is
    locked.
  - "Hint: trace.exe" opens the Chapter 6 dialog.
  - "Quest complete: trace.exe" focuses the open "trace.exe" window.
  - "New Quest: Send the evidence" opens the send_evidence.exe choice
    dialog.
  The notification closes after each action.
- [ ] With Calm Mode off, solve Chapter 5 with the mouse after not pressing
  a key for 4 seconds. When the n_corvin toast appears, "Quest complete:
  door_log.csv" closes at that moment (it may not be visible at all). "New
  Quest: trace.exe" does not appear while the toast is visible. It appears
  about 1 second after that toast closes: in the log, the gap between the
  line with `[]` and the line with `trace-exe` is between 900 and 1500
  milliseconds. The log never lists a quest id and `wallpaper toast` in
  the same line.
- [ ] No idle reminder exists for Chapters 4 to 6: after each solve, wait 2
  minutes idle. No "Still looking" notification appears.
- [ ] No new notification text mentions violence, gore, or threats, and
  none contains a link, image, icon, or Microsoft product name.

### Catch-up after reload

- [ ] Load Save C4. Right after the Desktop appears, "New Quest:
  door_log.csv" and "Find the entry that needs an alert." show, and no
  other quest notification. Reload again: nothing shows.
- [ ] Load Save C5. "New Quest: trace.exe" and "Write a function that
  returns the login source." show, and no other quest notification. The
  Countdown shows "10:00". Reload again: no quest notification shows.
- [ ] Load Save C6. "New Quest: Send the evidence" and "Open
  send_evidence.exe and choose what to do." show, and no other quest
  notification. Reload again: nothing shows.
- [ ] Load Save EA. No quest notification shows: the evidence is already
  sent, even though `send-evidence` is not in `shownQuestIds`.
- [ ] Load Save EB. "New Quest: Send the evidence" shows, because Ending_A
  has not been chosen yet.

### Version 4 save migration

- [ ] Check the migration on its own (nothing is saved):
  ```js
  const v4 = { "version": 4, "bootSeen": true, "stickyDismissed": true, "hintLevel": 3,
    "tutorialComplete": true, "chapter1Complete": true, "chapter1HintLevel": 2,
    "chapter2Complete": true, "chapter2HintLevel": 2,
    "chapter3Complete": true, "chapter3HintLevel": 1,
    "shownQuestIds": ["find-diary", "learn-print", "diary-unlocked", "messages-db",
      "messages-unlocked", "contacts-zip", "contacts-unlocked"],
    "calmMode": false };
  import('./src/game/progress.js').then((m) => console.log(m.migrateProgress(v4)));
  ```
  The result has `version: 8`, every other value from `v4` (with
  `"note-print", "note-variables", "note-slicing", "note-lists"` appended
  to `shownQuestIds`, the note catch-up for Chapter 3),
  `chapter4Complete: false`, `chapter4HintLevel: 0`,
  `chapter5Complete: false`, `chapter5HintLevel: 0`,
  `chapter6Complete: false`, `chapter6HintLevel: 0`,
  `endingChosen: null`, the Chapter 3 catch-up
  `shownThoughtIds: ['t-desktop', 't-diary', 't-teamlink', 't-messages',
  't-underneath', 't-contacts', 't-checkaddress']`, `shownScareIds: []`,
  and `lastSeenAt: null`, in the key order of section 11.
- [ ] Store the same save and reload:
  ```js
  localStorage.setItem('hallowin.progress', JSON.stringify(v4));
  location.reload();
  ```
  The Desktop shows directly. The four earlier files are unlocked,
  `Private/` is locked, and the other new files are not available yet.
  "New Quest: Private/" and "Join the path pieces with a for loop." show.
  No thought bubble shows.
- [ ] The save now has `"version":8`, the same values as `v4`, the seven
  Chapter 4 to 6 and ending fields at their defaults, `shownQuestIds`
  with the four note ids above and ending with `"private-folder"`, the
  seven `shownThoughtIds` above, `"shownScareIds":[]`, and a number for
  `lastSeenAt`, in the key order of section 11. No "New note" toast
  showed.
- [ ] Open `Private/` and click Hint once. The save has
  `"chapter4HintLevel":1`.

### Reset

- [ ] Load Save EA with Calm Mode on, and open the "Private/",
  "door_log.csv", and "trace.exe" windows. Use "Reset game" > "Yes,
  reset". The game restarts at the boot screen and all windows are gone.
- [ ] The save has every chapter flag `false` (`chapter1Complete` to
  `chapter6Complete`), every hint level `0` (including
  `chapter4HintLevel`, `chapter5HintLevel`, and `chapter6HintLevel`),
  `endingChosen: null`, `shownQuestIds: []`, `shownThoughtIds: []`, and
  the same `calmMode`.
- [ ] Reset during an ending: load Save C6 before each step below, start
  the ending, and at that step use "Reset game" > "Yes, reset". The game
  restarts at the boot screen. Wait 30 seconds. No "mira.txt",
  "unknown.txt", or "Credits" window, no Mira toast, no Title_Card, and no
  black screen appears, and no sound plays. The save is the reset save
  above. The steps:
  - Ending_A while "mira.txt" is still typing.
  - Ending_A after the letter is complete, before the Mira toast.
  - Ending_A while the Mira toast shows, before the Title_Card.
  - Ending_B within 2 seconds of the choice, before "unknown.txt" opens.
  - Ending_B while "unknown.txt" is typing.
  - Ending_B after the note is complete, before the black screen.
- [ ] The Title_Card and the black screen cover the taskbar, so "Reset
  game" cannot be reached while they show. Use the reload checks below for
  those steps.
- [ ] Reload during an ending: load Save C6 before each step, start the
  ending, and reload at each Reset step above, while the Title_Card shows
  (before and after "She does."), and while the black screen shows. After
  each reload the Desktop shows with no ending window, no Mira toast, no
  Title_Card, and no black screen, and none of them appears in the next 30
  seconds. The save keeps the chosen ending (`"endingChosen":"A"` or
  `"endingChosen":"B"`), and `send_evidence.exe` opens the choice dialog
  again.
- [ ] Reset with the Countdown showing is checked in "Countdown" above.
- [ ] Play through the tutorial again. All four new files are not
  available yet.

### Keyboard-only pass

Unplug or ignore the mouse. Load Save C3.

- [ ] Tab to the icon grid, open File Explorer with Enter, arrow to
  `Private/`, and press Enter. The Chapter 4 dialog opens with focus in the
  code box.
- [ ] Replace `___` with `path + part` and press Ctrl+Enter. The
  "Private/" window opens and gets focus. Tab to its text, scroll it with
  the arrow keys, then close the window with Tab to Close and Enter.
- [ ] Do the same for `door_log.csv` (replace `___` with `"unknown"`) and
  `trace.exe` (replace `___` with `ip`).
- [ ] Open `send_evidence.exe` with Enter. Focus is on "Send the evidence".
  Press Escape. Focus returns to the File Explorer row.
- [ ] Open it again, Tab to "Close the laptop", and press Enter. When
  "unknown.txt" opens, its text area has focus. Press Enter: the full note
  shows at once. On the black screen, focus is on "Try again". Press
  Enter. Focus is on the icon grid. Close "unknown.txt" (Tab to its Close
  button and Enter).
- [ ] Open `send_evidence.exe` again and press Enter on "Send the
  evidence". The "mira.txt" window opens with focus on its text area.
  Press Enter: the full letter shows at once. When the Title_Card
  appears, Tab does not move focus off it, and Escape does nothing. When
  "She does." shows, focus is on "Continue". Press Enter. Focus is in the
  "Credits" text area.
- [ ] Repeat the ending and press Space on "Continue". It works like
  Enter.
- [ ] Move the "Credits" window with the keyboard (title bar, Enter,
  arrows, Enter), then close the "Credits" and "mira.txt" windows.
- [ ] Tab to a quest notification body and press Enter. Its action runs.
- [ ] Every focused element showed a visible focus ring along the way.

### Screen reader

Use NVDA, VoiceOver, or another screen reader.

- [ ] The "Not available yet" dialog reads the message line and then the
  Prerequisite_Line of each new file.
- [ ] The Chapter 4, 5, and 6 dialogs read as dialogs. Hints and feedback
  are announced when they appear. "Access granted. Private/ is open.",
  "Access granted. door_log.csv is open.", and "Access granted. trace.exe
  is open." are announced once.
- [ ] Each reward text area is read with its file name ("Private/",
  "door_log.csv", or "trace.exe") when it gets focus, and each line is
  readable. The "mira.txt", "unknown.txt", and "Credits" text areas are
  read the same way.
- [ ] The second n_corvin toast is read once when it appears, and nothing
  is read when it is blocked. Its close button is read as "Close
  notification".
- [ ] The Countdown is read as a timer with its current time, for example
  "Countdown: 09:41 left". Only "A countdown started: 10:00." and "The
  countdown stopped at 00:00." are announced.
- [ ] The choice dialog is read as a dialog named "send_evidence.exe",
  with the message and two buttons.
- [ ] Ending_A: "mira.txt opened" and then the full letter, from "If
  you're reading this, you sent it." to "— Mira Hale, developer", are
  announced once. Single letters or parts of the letter are never read
  while it types, and nothing more is read after a click or Enter on the
  text.
- [ ] The Mira toast is read once as "mira_hale: See you on the team
  page.". The toast is a group named "Message from mira_hale", and its
  close button is read as "Close notification".
- [ ] The Title_Card is read as a dialog named "Searching for the
  Developer That Doesn't Exist", and the title is announced once. When the
  second line shows, "Credits opened" may be read, then "She does." is
  announced once, last. "Continue" is read as a button.
- [ ] After "Continue", the "Credits" text area is read with its name
  "Credits" and its seven lines.
- [ ] Ending_B: "New sign-in from an unknown device" is announced once.
  "unknown.txt opened" and then the full note, from "Good choice." to "She
  was never really here anyway.", are announced once, never single
  letters, and nothing more after a click or Enter on the text.
- [ ] The black screen is read as a dialog named "11:52 PM", with "October
  31", the description "The laptop is off. The logins aren't.", and the
  "Try again" button.
- [ ] Each new quest notification is read once, with its title and text.

### Screen sizes

Check at 1280x720 and at 1920x1080.

| Check | 1280x720 | 1920x1080 |
|---|---|---|
| Chapter 4, 5, and 6 dialogs: all buttons visible, body scrolls if needed | [ ] | [ ] |
| Code box shows the starter code with its indentation, no line cut off | [ ] | [ ] |
| "Not available yet" dialog shows the Prerequisite_Line and Close | [ ] | [ ] |
| "Private/", "door_log.csv", and "trace.exe" windows fit above the taskbar | [ ] | [ ] |
| Longest line ("Note: On September 30, 2025, ...") wraps and is readable | [ ] | [ ] |
| "mira.txt", "unknown.txt", and "Credits" windows fit above the taskbar | [ ] | [ ] |
| "mira.txt": long paragraphs wrap, blank lines show, the typed line stays visible | [ ] | [ ] |
| "Credits": the second line ("print() · variables · ...") wraps and is readable | [ ] | [ ] |
| Choice dialog: message and both buttons visible | [ ] | [ ] |
| Title_Card covers the whole viewport; the title wraps to at most two lines; "She does." and "Continue" visible with no scrolling | [ ] | [ ] |
| Black screen covers the whole viewport; time, date, "The laptop is off. The logins aren't.", and "Try again" visible | [ ] | [ ] |
| Taskbar fits with the Countdown: tray button, Calm indicator, Countdown, and clock fully visible | [ ] | [ ] |
| Second n_corvin toast, Mira toast, and sign-in toast fit, text wraps, Close visible | [ ] | [ ] |
| New quest notifications fit and wrap as in section 19 | [ ] | [ ] |

### Contrast, branding, and assets

- [ ] Text in the new windows, dialogs, toasts, the Countdown, the
  Title_Card, and the black screen is at least 16px, with a contrast of at
  least 4.5:1. Check with the DevTools color picker or any contrast
  checker:
  - Countdown: `#ff9e8a` on the taskbar `#10162a` (about 9:1).
  - Sign-in toast and Mira toast: `#f2f5fa` on `#161c30` (about 15:1),
    for both the sender line and the message.
  - Title_Card: `#f2f5fa` on `#000` (about 18:1) for the title, "She
    does.", and "Continue" (also while "Continue" is hovered).
  - Black screen: `#f2f5fa` on `#000` (about 18:1), also for "The laptop
    is off. The logins aren't." and "Try again".
  - Reward windows, "mira.txt", "unknown.txt", "Credits", the choice
    dialog, and the second n_corvin toast: check each with the color
    picker.
- [ ] Nothing graphic: read the letter, the Mira toast, the Title_Card,
  the Credits lines, the "unknown.txt" note, and the black screen line.
  What happened to Mira is only implied. No text describes violence,
  injury, or gore, and none makes an explicit threat.
- [ ] No Microsoft product name, logo, or branding appears in the new
  dialogs, windows, toasts, notifications, the Title_Card, or the black
  screen. The text windows are the game's own Notes windows.
- [ ] DevTools > Network shows no new image, sound, or font file during
  Chapters 4 to 6 and both endings. The Mira toast sound is the same
  synthesized notification sound as the other toasts.

---

## 24. Inner thoughts

After the player finds a clue, a short italic line in the player
character's voice shows in a thought bubble at the bottom center of the
Desktop, above the taskbar and left of the toast area. Each thought shows
once per save and is collected in `thoughts.txt`, a Notes window listed in
File Explorer directly after `note.txt`. Thoughts are story, not scares:
Calm Mode does not hide them. They wait while a dialog is open, while the
player is typing, and while the tab is hidden.

### Before you start

- The twelve thoughts, in catalog order. A follow-up shows 1 second after
  the bubble of the thought it follows closes.

  | Id | Shows after | Text |
  |---|---|---|
  | `t-desktop` | the Desktop appears | Someone's laptop, still logged in. Nobody's touched it in a year... except someone has. |
  | `t-diary` | the diary window opens after Chapter 1 | She knew someone was watching her. And she hid something "inside the computer." For whoever found it. For me? |
  | `t-teamlink` | `t-diary` closes | /vellum-labs/team... that's part of a web address. The page might be on this same site. |
  | `t-messages` | the "messages.db" window opens after Chapter 2 | nivroc_n backwards is n_corvin. The same name that just messaged me. That's not a coincidence. |
  | `t-underneath` | `t-messages` closes | Developers never trust what's on the screen. They look underneath. |
  | `t-contacts` | the "contacts.zip" window opens after Chapter 3 | Daniel Corvin never replied. And her own card is blank, like someone erased her. |
  | `t-checkaddress` | `t-contacts` closes | A blank card, just like she said about the team page. I should check that address from her diary. |
  | `t-private` | the "Private/" window opens after Chapter 4 | She made this in June. The pitch was in September. It was hers first. He took it. |
  | `t-lookdeeper` | `t-private` closes | Where would a developer hide something? Not in a file... in the page itself. |
  | `t-doorlog` | the "door_log.csv" window opens after Chapter 5 | Someone came in at 11:47. Her window opened at 11:49. She didn't wait for them. She got out. |
  | `t-trace` | the "trace.exe" window opens after Chapter 6 | Every login comes from her laptop. The last one is today. She's still out there. |
  | `t-choice` | `t-trace` closes | I could send all of this. Or close the laptop and pretend I never saw any of it. |

- Thought log. It prints a line with the time in milliseconds each time a
  bubble starts or closes (`[]` means no bubble), with the bubble's
  position, and a line for each key press and tab change. A reload clears
  it, so paste it again after each reload. A bubble that starts in the
  first second after a reload is usually not logged; with Save T1, paste
  the log while `t-diary` shows, and it records the `t-diary` close and
  every later bubble:
  ```js
  let lastThought = null;
  const logThought = () => {
    const b = document.querySelector('.thought-bubble:not(.is-leaving)');
    const id = b ? b.dataset.thoughtId : null;
    if (id === lastThought) return;
    lastThought = id;
    const t = Math.round(performance.now());
    if (!b) return console.log(t, '[]');
    const r = b.getBoundingClientRect();
    const bar = document.querySelector('.taskbar').getBoundingClientRect();
    console.log(t, id, {
      center: Math.round((r.left + r.right) / 2 - innerWidth / 2),
      aboveTaskbar: Math.round(bar.top - r.bottom),
      clearOfToasts: Math.round(innerWidth - 12 - 440 - r.right),
      width: Math.round(r.width),
      fade: b.classList.contains('thought-bubble--fade'),
    });
  };
  new MutationObserver(logThought).observe(document.body,
    { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  document.addEventListener('keydown', () => console.log(Math.round(performance.now()), 'key'));
  document.addEventListener('visibilitychange', () =>
    console.log(Math.round(performance.now()), document.visibilityState));
  ```
- Read the stored thought ids (works on the game page and on the team
  page, which share the save):
  `JSON.parse(localStorage.getItem('hallowin.progress')).shownThoughtIds`
- Every key press counts as typing for 3 seconds, including arrow keys,
  Tab, and Shift. Use the mouse for the checks that need "no typing".
- The version 6 saves of sections 22 and 23 (C1 to C6, EA, EB) list the
  thoughts of the chapters already done. Two more version 6 saves replay
  thoughts without solving a puzzle (paste, then the page reloads):
- Save T0, tutorial done, no thought shown yet (`t-desktop` shows after
  each load until it has shown once):
  ```js
  localStorage.setItem('hallowin.progress', '{"version":6,"bootSeen":true,"stickyDismissed":true,"hintLevel":0,"tutorialComplete":true,"chapter1Complete":false,"chapter1HintLevel":0,"chapter2Complete":false,"chapter2HintLevel":0,"chapter3Complete":false,"chapter3HintLevel":0,"chapter4Complete":false,"chapter4HintLevel":0,"chapter5Complete":false,"chapter5HintLevel":0,"chapter6Complete":false,"chapter6HintLevel":0,"endingChosen":null,"shownQuestIds":["find-diary","learn-print"],"shownThoughtIds":[],"calmMode":false}');
  location.reload();
  ```
- Save T1, Chapter 1 done, only `t-desktop` shown (as if the page was
  reloaded before `t-diary` could show):
  ```js
  localStorage.setItem('hallowin.progress', '{"version":6,"bootSeen":true,"stickyDismissed":true,"hintLevel":0,"tutorialComplete":true,"chapter1Complete":true,"chapter1HintLevel":0,"chapter2Complete":false,"chapter2HintLevel":0,"chapter3Complete":false,"chapter3HintLevel":0,"chapter4Complete":false,"chapter4HintLevel":0,"chapter5Complete":false,"chapter5HintLevel":0,"chapter6Complete":false,"chapter6HintLevel":0,"endingChosen":null,"shownQuestIds":["find-diary","learn-print","diary-unlocked","messages-db"],"shownThoughtIds":["t-desktop"],"calmMode":false}');
  location.reload();
  ```
- For the hidden-tab checks, open a second tab on the team page of the
  same address (for example http://localhost:8000/vellum-labs/team.html).
  Switch tabs by clicking them with the mouse.

### Each thought after its trigger

Calm Mode on, so the n_corvin toasts do not distract. Use the thought log.
After typing an answer, wait 4 seconds without pressing a key, then click
Run Code with the mouse.

- [ ] `t-desktop`: from a clean save, finish the tutorial. About 1 second
  after the Desktop appears, the bubble shows the `t-desktop` text.
- [ ] `t-diary` and `t-teamlink`: solve Chapter 1. About 1 second after the
  "mira_diary.txt" window opens, `t-diary` shows. After it closes,
  `t-teamlink` shows.
- [ ] `t-messages` and `t-underneath`: load Save C1 and solve Chapter 2.
- [ ] `t-contacts` and `t-checkaddress`: load Save C2 and solve Chapter 3.
- [ ] `t-private` and `t-lookdeeper`: load Save C3 and solve Chapter 4.
- [ ] `t-doorlog`: load Save C4 and solve Chapter 5. No follow-up shows.
- [ ] `t-trace` and `t-choice`: load Save C5 and solve Chapter 6.
- [ ] In each case the bubble text matches the table exactly, including
  the ASCII double quotes around `inside the computer.` in `t-diary`.
- [ ] Reopening an unlocked file (for example `messages.db` again) shows no
  thought. Failed runs, hints, Cancel, and opening `note.txt` show none.
- [ ] With Calm Mode off, a thought bubble and an n_corvin toast can be
  visible at the same time. Neither waits for the other, and the bubble
  does not cover the toast.

### Delay, visible time, and follow-ups

Load Save T1 with Calm Mode off, paste the thought log while `t-diary`
shows, and then do not touch the mouse or keyboard.

- [ ] `t-diary` starts about 1 second after the Desktop appears (by eye,
  or with a stopwatch).
- [ ] `t-diary` stays about 7 seconds.
- [ ] `t-teamlink` starts 1000 ms after the `[]` line of `t-diary` (within
  100 ms in the log), then closes 7000 ms after it started (within 100
  ms). No other bubble follows.
- [ ] Only one bubble is visible at any time.

### Dialog hold and forced close

- [ ] Load Save T1. When `t-diary` shows, open `messages.db` from File
  Explorer with a double click. The Chapter 2 dialog opens and the bubble
  disappears at once, with no fade.
- [ ] Wait 10 seconds with the dialog open. No bubble shows.
- [ ] Click Cancel with the mouse. `t-teamlink` shows within 1 second.
- [ ] `t-diary` never shows again: not after the dialog closes, not after
  opening and closing another dialog, and not after a reload.
- [ ] Open `thoughts.txt`. It lists `t-desktop`, `t-diary`, and
  `t-teamlink`, in that order.
- [ ] The "Not available yet" dialog holds thoughts the same way: load
  Save T1. While `t-diary` shows, open `contacts.zip` from File Explorer
  with a double click. The bubble disappears at once. No bubble shows
  while the dialog is open. Click Close with the mouse. `t-teamlink` shows
  within 1 second.

### Typing hold

- [ ] Load Save T1. While `t-diary` shows, paste the thought log, click the
  wallpaper, then press Shift about once a second. The bubble stays (typing never closes it) and
  closes on its normal time.
- [ ] Keep pressing Shift for 10 more seconds. `t-teamlink` does not show
  while you press. Stop. `t-teamlink` shows 3000 to 3300 ms after the last
  `key` line.
- [ ] Typing hold and the `thoughts.txt` empty state: from a clean save,
  finish the tutorial with Ctrl+Enter and keep pressing a key at most 2
  seconds apart from then on: Shift while the Desktop appears, then Tab to
  the File Explorer icon, Enter, arrow keys to `thoughts.txt`, and Enter.
  The "thoughts.txt" window shows the single line "Nothing yet.". (If
  `t-desktop` showed first, use "Reset game" and try again.)
- [ ] Stop pressing keys. About 3 seconds later `t-desktop` shows, and in
  the open window the `t-desktop` line replaces "Nothing yet.". Focus
  stays where it was (check `document.activeElement`).

### Hidden tab

- [ ] Thought waits while hidden: in the game console, paste the
  `localStorage.setItem(...)` line of Save T0 without its
  `location.reload();` line. Then run
  `setTimeout(() => location.reload(), 3000)` and click the team page tab
  before 3 seconds pass, so the game reloads while its tab is hidden. Wait
  30 seconds there. In the team page console, the stored thought ids are
  still `[]`.
- [ ] Click the game tab. `t-desktop` shows right after you come back
  (within about 1 second), not before. The stored ids are now
  `["t-desktop"]`.
- [ ] Bubble visible while hidden: load Save T0. When `t-desktop` shows,
  paste the thought log and click the team page tab at once. Wait 20
  seconds. Click the game tab. The bubble is still there.
- [ ] Keep the pointer away from it. It closes 7000 ms after the `visible`
  line (within 100 ms), a full 7 seconds, not the time that was left.

### Hover and focus pause

- [ ] Load Save T0. When `t-desktop` shows, move the pointer over it (the
  pointer is a hand) and keep it there for 15 seconds. The bubble stays.
  Move the pointer away. It closes about 7 seconds later, not sooner.
- [ ] Load Save T0. When `t-desktop` shows, press Tab until the bubble has
  focus (it shows a focus ring). Wait 15 seconds. The bubble stays. Press
  Tab to move focus away. It closes about 7 seconds later.

### Closing by click, Enter, and Escape

- [ ] Load Save T0. Click the bubble. It closes (with a 300 ms fade outside
  Calm Mode) and nothing else happens. Focus does not move.
- [ ] Load Save T0. When `t-desktop` shows, press Tab until the bubble has
  focus and press Enter. It closes, and focus goes back to the element
  that had focus just before the bubble (`document.activeElement` is not
  `body`). Enter does not activate anything else.
- [ ] Repeat with Escape. Same result.
- [ ] Clicking the bubble never opens anything, and it has no close
  button.

### Calm Mode and reduced motion

Paste the thought log while `t-diary` shows, and read `fade` on the
`t-teamlink` line.

- [ ] Calm Mode off, reduced motion off: load Save T1. The log shows
  `fade: true`. The bubble fades in and out over about 300 ms.
- [ ] Calm Mode on: paste Save T1 with `"calmMode":false` changed to
  `"calmMode":true`. The thoughts still show, with the same timing as in
  "Delay, visible time, and follow-ups" (1000 ms to the follow-up, 7000
  ms visible). The log shows `fade: false`. The bubble appears and
  disappears at once.
- [ ] Reduced motion: set `prefers-reduced-motion: reduce`, Calm Mode off,
  load Save T1. Same as Calm Mode: `fade: false`, no fade.
- [ ] Calm Mode stops no thought: load Save T1. While `t-diary` shows,
  turn Calm Mode on and off in the Start_Menu with the mouse.
  `t-teamlink` still shows after `t-diary` closes.

### Screen reader

Use NVDA, VoiceOver, or another screen reader.

- [ ] Load Save T1. The screen reader reads `t-diary` once when it appears
  and `t-teamlink` once when it appears. Nothing is read twice, and nothing
  is read when a bubble closes.
- [ ] Tab to a bubble. It is read as "Thought: " followed by the text.
- [ ] In DevTools, the bubble has `role="note"` and no `aria-live` or
  `role="status"`. It is not inside `.desktop__toasts` and has no `toast`
  class.
- [ ] The "thoughts.txt" text area is read as "thoughts.txt" when it gets
  focus, and each line is readable.

### Position and screen sizes

Load Save T1 at each size, paste the thought log while `t-diary` shows,
and read the fields on the `t-teamlink` line. `t-diary`, the longest text,
is checked by eye. Both texts are wider than the bubble's maximum width at
these sizes, so they wrap.

| Check | 1280x720 | 1920x1080 |
|---|---|---|
| `center` is -1, 0, or 1 | [ ] | [ ] |
| `aboveTaskbar` is at least 12 (16 expected) | [ ] | [ ] |
| `clearOfToasts` is at least 16 | [ ] | [ ] |
| `width` is at most 336 (1280) or 576 (1920) | [ ] | [ ] |
| The whole `t-diary` and `t-teamlink` text is visible and wraps inside the bubble | [ ] | [ ] |
| The bubble does not cover the taskbar or a toast at the bottom right | [ ] | [ ] |

- [ ] Narrower window: set 1024x768 and load Save T1. While `t-diary`
  shows,
  `getComputedStyle(document.querySelector('.thought-bubble')).maxWidth`
  is `288px` (the minimum, not smaller) and the text wraps. With the log
  pasted, `t-teamlink` has `width` 288. (At this size the bubble may touch
  the toast area. That is expected.)
- [ ] Load Save T1. While `t-diary` shows, open File Explorer with a double
  click and click Maximize. The bubble stays on top of the maximized
  window, and `t-teamlink` also shows on top of it.
- [ ] Text is italic, at least 16px, and light on dark (`#e6e9f2` on
  `#0f1424`, about 15:1).
- [ ] The bubble has text only: no image, icon, link, title line, or close
  button. No sound plays.

### thoughts.txt

- [ ] File Explorer lists `thoughts.txt` fifth, directly after `note.txt`,
  with a file icon and "unlocked", on a clean save after the tutorial and
  with Saves C3 and C6. The screen reader reads "thoughts.txt, unlocked".
- [ ] The Start_Menu Recommended list still shows exactly `note.txt`,
  `mira_diary.txt`, `messages.db`, and `contacts.zip`. The Desktop icons
  and Taskbar pinned app buttons are still the four Pinned_Apps (File
  Explorer, Notes, Recycle Bin, Python Notes); `thoughts.txt` adds none.
- [ ] Open `thoughts.txt` with a double click and with Enter. A Notes
  window titled "thoughts.txt" opens, with no dialog, no puzzle, and no
  quest notification. No bubble shows because of it.
- [ ] Open it again while it is open (or minimized). The same window is
  restored and focused. No second window opens.
- [ ] The text is italic, in the normal font (not the handwriting font),
  at least 16px, with a contrast of at least 4.5:1.
- [ ] Order: load Save C6. The window lists the twelve texts of the table,
  one per line, in table order.
- [ ] Live update: load Save T1. While `t-diary` shows, open
  `thoughts.txt` with a double click. It lists the `t-desktop` and
  `t-diary` lines. Click inside the window's text and leave it open. When
  `t-teamlink` starts, its line is added at the end, and focus does not
  move.
- [ ] Scrolling: with Save C6, make the window small (about 320 by 200).
  The text scrolls with the mouse wheel. Tab to the text area (it shows a
  focus ring) and use the arrow keys. It scrolls with the keyboard too.
- [ ] The window moves, resizes, minimizes, maximizes, and closes as in
  sections 6 and 7, and fits above the taskbar at 1280x720 and 1920x1080.

### No repeat after reload

- [ ] Load Save T0 and let `t-desktop` show and close. Reload. No bubble
  shows. `thoughts.txt` still lists `t-desktop`.
- [ ] After playing Chapter 1 (both diary thoughts shown), reload and
  reopen `mira_diary.txt`. No bubble shows.
- [ ] Reload during the delay: load Save T0, let `t-desktop` close, and
  solve Chapter 1. Reload (F5) within 1 second of the diary window
  opening, before `t-diary` shows. After the reload, `t-diary` shows about
  1 second after the Desktop appears, then `t-teamlink`. Each shows only
  once. (Save T1 sets up the same state.)
- [ ] A missing follow-up: load Save T1, let `t-diary` show, and reload
  before `t-teamlink` shows. After the reload, `t-teamlink` shows about 1
  second after the Desktop appears. `t-diary` does not show again.

### Catch-up for version 5 saves

Paste each save, wait 10 seconds, then open `thoughts.txt`. Check the
migrated list with
`import('./src/game/progress.js').then((m) => console.log(m.loadProgress().shownThoughtIds))`.

- Save V5-T, tutorial done, no chapter:
  ```js
  localStorage.setItem('hallowin.progress', '{"version":5,"bootSeen":true,"stickyDismissed":true,"hintLevel":0,"tutorialComplete":true,"chapter1Complete":false,"chapter1HintLevel":0,"chapter2Complete":false,"chapter2HintLevel":0,"chapter3Complete":false,"chapter3HintLevel":0,"chapter4Complete":false,"chapter4HintLevel":0,"chapter5Complete":false,"chapter5HintLevel":0,"chapter6Complete":false,"chapter6HintLevel":0,"endingChosen":null,"shownQuestIds":["find-diary","learn-print"],"calmMode":false}');
  location.reload();
  ```
- Save V5-1, Chapter 1 done:
  ```js
  localStorage.setItem('hallowin.progress', '{"version":5,"bootSeen":true,"stickyDismissed":true,"hintLevel":0,"tutorialComplete":true,"chapter1Complete":true,"chapter1HintLevel":0,"chapter2Complete":false,"chapter2HintLevel":0,"chapter3Complete":false,"chapter3HintLevel":0,"chapter4Complete":false,"chapter4HintLevel":0,"chapter5Complete":false,"chapter5HintLevel":0,"chapter6Complete":false,"chapter6HintLevel":0,"endingChosen":null,"shownQuestIds":["find-diary","learn-print","diary-unlocked","messages-db"],"calmMode":false}');
  location.reload();
  ```
- Save V5-3, Chapters 1 to 3 done:
  ```js
  localStorage.setItem('hallowin.progress', '{"version":5,"bootSeen":true,"stickyDismissed":true,"hintLevel":0,"tutorialComplete":true,"chapter1Complete":true,"chapter1HintLevel":0,"chapter2Complete":true,"chapter2HintLevel":0,"chapter3Complete":true,"chapter3HintLevel":0,"chapter4Complete":false,"chapter4HintLevel":0,"chapter5Complete":false,"chapter5HintLevel":0,"chapter6Complete":false,"chapter6HintLevel":0,"endingChosen":null,"shownQuestIds":["find-diary","learn-print","diary-unlocked","messages-db","messages-unlocked","contacts-zip","contacts-unlocked"],"calmMode":false}');
  location.reload();
  ```
- Save V5-6, all six chapters done, Ending_A chosen:
  ```js
  localStorage.setItem('hallowin.progress', '{"version":5,"bootSeen":true,"stickyDismissed":true,"hintLevel":0,"tutorialComplete":true,"chapter1Complete":true,"chapter1HintLevel":0,"chapter2Complete":true,"chapter2HintLevel":0,"chapter3Complete":true,"chapter3HintLevel":0,"chapter4Complete":true,"chapter4HintLevel":0,"chapter5Complete":true,"chapter5HintLevel":0,"chapter6Complete":true,"chapter6HintLevel":0,"endingChosen":"A","shownQuestIds":["find-diary","learn-print","diary-unlocked","messages-db","messages-unlocked","contacts-zip","contacts-unlocked","private-folder","private-unlocked","door-log","door-log-unlocked","trace-exe","trace-unlocked"],"calmMode":false}');
  location.reload();
  ```
- Save V5-gap, Chapter 2 flag set without Chapter 1:
  ```js
  localStorage.setItem('hallowin.progress', '{"version":5,"bootSeen":true,"stickyDismissed":true,"hintLevel":0,"tutorialComplete":true,"chapter1Complete":false,"chapter1HintLevel":0,"chapter2Complete":true,"chapter2HintLevel":0,"chapter3Complete":false,"chapter3HintLevel":0,"chapter4Complete":false,"chapter4HintLevel":0,"chapter5Complete":false,"chapter5HintLevel":0,"chapter6Complete":false,"chapter6HintLevel":0,"endingChosen":null,"shownQuestIds":["find-diary","learn-print"],"calmMode":false}');
  location.reload();
  ```

| Save | Migrated `shownThoughtIds` and `thoughts.txt` lines | Result |
|---|---|---|
| V5-T | `t-desktop` | [ ] |
| V5-1 | `t-desktop`, `t-diary`, `t-teamlink` | [ ] |
| V5-3 | the V5-1 ids, then `t-messages`, `t-underneath`, `t-contacts`, `t-checkaddress` | [ ] |
| V5-6 | all twelve, in table order | [ ] |
| V5-gap | `t-desktop` only (no Chapter 2 thoughts) | [ ] |

- [ ] With every save above, no thought bubble shows, even after 10
  seconds.
- [ ] With Save V5-1, solve Chapter 2. `t-messages` and `t-underneath`
  show as bubbles, and `thoughts.txt` lists them after the three
  caught-up lines.

### Reset

- [ ] Load Save T1. While `t-diary` shows, open `thoughts.txt`, then use
  "Reset game" > "Yes, reset". The bubble and the window are gone, and
  `t-teamlink` does not appear later.
- [ ] The save has `shownThoughtIds: []` and keeps only `calmMode`.
- [ ] Play the tutorial again. `t-desktop` shows again, and `thoughts.txt`
  lists only it.

### The last thought and the ending choice

- [ ] Load Save C5 with Calm Mode on and solve Chapter 6 with the mouse.
  When `t-trace` shows, double click `send_evidence.exe` in File Explorer
  at once. The bubble disappears with no fade and the choice dialog opens.
- [ ] Click "Send the evidence". Ending_A plays as in section 23.
  `t-choice` never shows as a bubble, even 20 seconds after the "Credits"
  window opens.
- [ ] `thoughts.txt` lists `t-choice` last, and the stored ids end with
  `"t-choice"`.

### Story changes

- [ ] Sticky note: Mira's nine lines, ending "- Mira" and then "P.S. Not
  everything I left is on the screen.", are all readable with the "OK,
  I'll help" button visible at 1280x720 and 1920x1080 (sections 1 and 8).
- [ ] Diary: the last line is "They took my name off our team page. If
  you need proof I existed, it's still there: /vellum-labs/team", as plain
  text with no link (section 21).
- [ ] Console: four lines, with "I'm not where they think I am." directly
  before "— M" (section 21).
- [ ] None of the thoughts, "Nothing yet.", the diary, the note, or the
  console lines names a key (such as F12, Enter, Escape, or Tab) or says
  "console". Nothing in the game tells the player to open the developer
  tools.

### Team page on the live site

`<Site_Base>` is the game's own address on GitHub Pages,
`https://<owner>.github.io/<repo>/` (for the live demo,
https://dhiyanajwa.github.io/hallowin/). Check after a push to `main` and
a finished Pages run.

- [ ] Open `<Site_Base>vellum-labs/team`. The team page shows with its
  styles and all four avatars.
- [ ] Open `<Site_Base>vellum-labs/team.html`. Same page, same look.
- [ ] For both addresses, DevTools > Network shows `team.css`, `team.js`,
  and the `team-*.svg` avatars loaded with status 200 from
  `<Site_Base>vellum-labs/` and `<Site_Base>assets/images/`, and no
  request to another site.
- [ ] Both addresses read the game's save: after Ending_A in the game at
  `<Site_Base>`, both show Mira's restored card.
- [ ] The host root (`https://<owner>.github.io/vellum-labs/team`) is not
  part of the game and is not checked.

### Branding and assets

- [ ] No Microsoft product name, logo, or branding appears in the bubble,
  the "thoughts.txt" window, or File Explorer. The window is the game's own
  Notes window.
- [ ] DevTools > Network shows no new image, sound, or font file while
  thoughts show.

---

## 25. Python Notes

Python Notes is the fourth pinned app. Its window, "Python Notes", lists
Mira's seven study notes. A note unlocks when the player solves the puzzle
that teaches it. An unlocked note opens in a Note_Window with a "Try it"
button, which opens the "Scratchpad" with the note's example code. The
Scratchpad runs Python on the same runner as the puzzles. It checks no
answer, shows no hint, and saves nothing. When a note unlocks, a quest
notification "New note: <concept>" shows once per save. Python Notes adds
no key to saved progress (now version 8, section 11).

### Before you start

- The seven notes, in folder order:

  | File | Title | Unlocks after | Output of the example |
  |---|---|---|---|
  | `01_print.txt` | print() shows text | the tutorial | `Hello from the laptop`, `Halloween is coming` |
  | `02_variables.txt` | Variables store values | Chapter 1 | `orange`, `3` |
  | `03_slicing.txt` | Strings and slicing | Chapter 2 | `l`, `ant`, `nretnal` |
  | `04_lists.txt` | Lists and indexing | Chapter 3 | `red`, `black`, `3` |
  | `05_loops.txt` | for loops | Chapter 4 | `1`, `2`, `3`, `total: 6` |
  | `06_if_else.txt` | if and else | Chapter 5 | `Stay inside` |
  | `07_functions.txt` | Functions and return | Chapter 6 | `Hello, Iris`, `Hello, Tomas` |

- The "New note" quest notifications. Each has the text "Mira left a note
  about this." and follows the listed notification directly:

  | Id | Title | Follows | Opens |
  |---|---|---|---|
  | `note-print` | New note: print() | `find-diary` ("New Quest: Find Mira's diary") | `01_print.txt` |
  | `note-variables` | New note: variables | `diary-unlocked`, then `messages-db` | `02_variables.txt` |
  | `note-slicing` | New note: slicing | `messages-unlocked`, then `contacts-zip` | `03_slicing.txt` |
  | `note-lists` | New note: lists | `contacts-unlocked`, then `private-folder` | `04_lists.txt` |
  | `note-loops` | New note: for loops | `private-unlocked`, then `door-log` | `05_loops.txt` |
  | `note-if-else` | New note: if and else | `door-log-unlocked`, then `trace-exe` | `06_if_else.txt` |
  | `note-functions` | New note: functions | `trace-unlocked`, then `send-evidence` | `07_functions.txt` |

- Saves: Save T0 (tutorial done, no chapter) is in section 24. Saves C1 to
  C3 are in section 22, and Saves C4 to C6 in section 23. They are version
  6 saves. Each one migrates to version 8 on load, and the notes it
  already unlocked are recorded as shown, so no "New note" toast shows on
  load. Save N6 is under "Version 6 save migration" below.
- Use the toast log snippet from section 19 ("Before you start"). "New
  note" notifications show their id (for example `note-print`).
- Read the window positions (each line ends with `true` when the window is
  fully inside the area above the taskbar):
  ```js
  const bar = document.querySelector('.taskbar').getBoundingClientRect();
  [...document.querySelectorAll('.window')].map((w) => {
    const r = w.getBoundingClientRect();
    return [w.dataset.windowId, Math.round(r.width), Math.round(r.height),
      r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= bar.top];
  });
  ```
- Pyodide loads from
  `https://cdn.jsdelivr.net/pyodide/v0.27.7/full/pyodide.mjs` (see
  `src/workers/pythonWorker.js`). The load error checks block that address.

### Entry points

Load Save T0.

- [ ] Desktop icon: double click Python Notes (the fourth icon). A window
  titled "Python Notes" opens with its own Task_Button "Python Notes".
- [ ] Double click the icon again, and also minimize the window and double
  click the icon. The same window is restored and focused. No second
  window opens.
- [ ] Taskbar: close the window and activate the fourth pinned app button
  ("Python Notes"). The window opens. Activate the button again while the
  window is open. It is focused, with no second window.
- [ ] Start_Menu: close the window, open the Start_Menu, and activate
  "Python Notes" in Pinned. The menu closes and the window opens.
  Activating it again with the window open focuses the window.
- [ ] Opening Python Notes shows no quest notification.
- [ ] File Explorer still lists its nine files and no Python Notes entry or
  note file. The Start_Menu Recommended list is still `note.txt`,
  `mira_diary.txt`, `messages.db`, and `contacts.zip`.

### The folder at several Chapter_Levels

Open the "Python Notes" window after loading each save.

| Save | Unlocked rows | Locked rows | Result |
|---|---|---|---|
| T0 (tutorial done) | `01_print.txt` | `02` to `07` | [ ] |
| C1 | `01` and `02` | `03` to `07` | [ ] |
| C3 | `01` to `04` | `05` to `07` | [ ] |
| C5 | `01` to `06` | `07_functions.txt` | [ ] |
| C6 | all seven | none | [ ] |
| V5-gap (section 24, Chapter 2 flag without Chapter 1) | `01_print.txt` | `02` to `07` | [ ] |

- [ ] The rows are always in the order of the table in "Before you start",
  one row per note.
- [ ] An unlocked row shows the file name, the title, and "Unlocked".
- [ ] A locked row shows a padlock, the file name, and "Solve a puzzle to
  unlock.". It shows no title and no other note text.
- [ ] Live update: load Save C1 with Calm Mode on and open the "Python
  Notes" window. Click the `03_slicing.txt` row to select it. Open
  `messages.db` from File Explorer and solve Chapter 2 with
  `print(signature[::-1])`. Without closing the "Python Notes" window,
  `03_slicing.txt` now shows "Strings and slicing" and "Unlocked". The
  window stayed open, and the row is still selected.

### Locked note

Load Save T0 and open the "Python Notes" window.

- [ ] Double click `02_variables.txt`. A dialog titled "Not available yet"
  shows "02_variables.txt is not available yet.", then on its own line
  "Solve a puzzle to unlock.", then a "Close" button, which has focus. No
  code box, hint, or Python status appears, and no window opens.
- [ ] Tab and Shift+Tab stay inside the dialog. The Desktop behind it is
  `inert`.
- [ ] Close it with Close. Focus returns to the `02_variables.txt` row.
  Reopen it with Enter on the row and close it with Escape. Same result.
- [ ] No puzzle starts and the save does not change (compare
  `localStorage.getItem('hallowin.progress')` before and after).
- [ ] While the dialog is open, no quest notification starts.

### Note_Window

Load Save C6 and open the "Python Notes" window.

- [ ] Double click `01_print.txt`. A window titled "01_print.txt" opens and
  shows, in order: the title "print() shows text", the three explanation
  lines, "Example", the example code, "Output", the example output,
  "Change the words inside the quotes, then run it.", "Every program I
  ever wrote started with one print(). - M", and the "Try it" button.
- [ ] The example code and the output use a monospace font. In
  `05_loops.txt`, the two lines under `for step in [1, 2, 3]:` start with
  four spaces. In `06_if_else.txt`, the lines under `if` and `else:` do
  too.
- [ ] Open each of the seven notes. Each title matches the table in
  "Before you start". All text is plain text: no link, no bold, no image.
- [ ] Open `01_print.txt` again while its window is open (or minimized).
  The same window is restored and focused. No second window opens.
- [ ] Make a Note_Window small (about 320 by 200). The text scrolls with
  the mouse wheel. Tab to the text area (it shows a focus ring) and use
  the arrow keys. It scrolls with the keyboard too.
- [ ] Each window moves, resizes, minimizes, maximizes, and closes as in
  sections 6 and 7, with one Task_Button named after the file.

### Try it

Load Save C6.

- [ ] Open `02_variables.txt` and activate "Try it". A window titled
  "Scratchpad" opens with its own Task_Button. The code box holds exactly
  the four example lines, the output area is empty, and focus is in the
  code box.
- [ ] Type something into the code box and run it, so it holds other code
  and output. Open `06_if_else.txt` and activate "Try it". The same
  Scratchpad window comes to the front (no second Scratchpad), its code is
  replaced by the five example lines with their four-space indents, the
  output area is empty, and focus is in the code box.
- [ ] For each of the seven notes, activate "Try it" and then "Run Code".
  The output area shows exactly the "Output" block of the note.
- [ ] Close the Scratchpad and activate "Try it" again. It opens with only
  the example code. The old output is gone.

### Scratchpad runs

Load Save C6, open `01_print.txt`, and activate "Try it". Wait for "Python
is ready.". Replace the code for each check.

- [ ] Before Python is ready (reload and open the Scratchpad at once), the
  status shows "Loading Python...", "Run Code" is disabled, and Ctrl+Enter
  does nothing. Then it shows "Python is ready.".
- [ ] `print("Hello")` with "Run Code": the output area shows `Hello`.
  Run it again with Ctrl+Enter. Same result.
- [ ] `print("a    b")` (four spaces): the output keeps all four spaces.
  Three `print()` lines show on three lines.
- [ ] While a run is going, the status shows "Running..." and "Run Code" is
  disabled.
- [ ] `x = 1` (prints nothing): the output area shows "The program printed
  nothing.".
- [ ] Tab in the code box moves focus to "Run Code". It never inserts a tab
  character.
- [ ] No check: run `print("open")`, then `print("I think someone is
  following me")` with Save C1 loaded. The output shows the text, and
  nothing unlocks. No "Access granted" text, hint, or chime appears.
- [ ] Nothing saved: compare `localStorage.getItem('hallowin.progress')`
  before and after several runs. It is the same. Reload: no Scratchpad
  window is open and no code is kept.

### Python error

- [ ] In the Scratchpad, change `print(pumpkin)` of the `02_variables.txt`
  example to `print(pumpkn)` and run it. The output area starts with "The
  laptop is resisting you. NameError: name 'pumpkn' is not defined".
- [ ] Remove the closing bracket from the last line of the `01_print.txt`
  example (`print("Halloween is coming"`) and run it. The output area
  starts with "The laptop is resisting you. SyntaxError:" and ends with
  "(line 2)".
- [ ] After each error, "Python is ready." shows and "Run Code" works
  again.

### Endless loop (timeout)

- [ ] Run `while True: pass`. After about 5 seconds the output area shows
  "The laptop is stuck in a loop. Try again.". The status shows "Loading
  Python..." and then "Python is ready.". "Run Code" works again.
- [ ] Run `while True: pass` and close the Scratchpad at once. Wait 6
  seconds and open it again with "Try it". The output area is empty and no
  late message appears.
- [ ] Run `while True: pass`, then activate "Try it" on another note before
  the 5 seconds end. The new example code shows and the timeout message
  never appears in the output area.

### Very long output (overflow)

- [ ] Run `for i in range(100000): print(i)`. The output area shows "The
  laptop is overwhelmed. Try again.". Python reloads and "Run Code" works
  again.
- [ ] Run `for i in range(200): print(i)` (long, but under the limit). The
  output shows `0` to `199`, one per line, and scrolls inside the output
  area. The page does not scroll.

### Pyodide load error

Use DevTools with "Disable cache" ticked in the Network panel.

- [ ] Block Pyodide. In a Chromium-based browser: DevTools > More tools >
  Network request blocking, tick "Enable network request blocking", and
  add the pattern `cdn.jsdelivr.net/pyodide`. In Firefox: in the Network
  panel, open the request blocking sidebar and add the same pattern.
  Load Save C6 (the page reloads).
- [ ] Open `01_print.txt` and activate "Try it". The status line shows "The
  laptop can't think right now. Check your connection and reload.", a "Try
  again" button shows next to "Run Code", and "Run Code" is disabled.
  Ctrl+Enter does nothing. The output area stays empty.
- [ ] Remove the block pattern (or untick blocking), then activate "Try
  again". The status shows "Loading Python...", then "Python is ready.".
  The "Try again" button disappears and "Run Code" works.
- [ ] If request blocking is not available: load Save C6, open the
  Scratchpad, and wait for "Python is ready.". Set Network throttling to
  "Offline" and run `while True: pass`. After the timeout Python reloads
  and fails, and the same load error text and "Try again" show. Set
  throttling back to "No throttling" and activate "Try again".

### Shared runner with the puzzles

Load Save C1 with Calm Mode on.

- [ ] Open `01_print.txt`, activate "Try it", and leave the Scratchpad
  open. Open `messages.db` from File Explorer. The Chapter 2 dialog shows
  "Python is ready.", and a wrong run shows its wrong text. Cancel. The
  Scratchpad still runs code.
- [ ] Close the Scratchpad, then open `messages.db` again. The dialog
  status still changes ("Running..." during a run, then "Python is
  ready.").
- [ ] While the dialog is open, the Scratchpad code box and output area do
  not change, and the screen reader hears no Scratchpad announcement. (Its
  status line may show "Running..." while the dialog runs code, because the
  runner is shared.)

### "New note" quest notifications

Calm Mode on, so the n_corvin toasts do not replace a notification. Use
the mouse and the toast log.

- [ ] For each row, load the save, solve the chapter, and watch the log.
  The "New note" notification shows after the listed ones, within half a
  second of the last one closing:

  | Save | Solve | Shown first | Then | Result |
  |---|---|---|---|---|
  | T0 | Chapter 1 | "Quest complete: Mira's diary unlocked", "New Quest: messages.db" | "New note: variables" | [ ] |
  | C1 | Chapter 2 | "Quest complete: messages.db", "New Quest: contacts.zip" | "New note: slicing" | [ ] |
  | C2 | Chapter 3 | "Quest complete: contacts.zip", "New Quest: Private/" | "New note: lists" | [ ] |
  | C3 | Chapter 4 | "Quest complete: Private/", "New Quest: door_log.csv" | "New note: for loops" | [ ] |
  | C4 | Chapter 5 | "Quest complete: door_log.csv", "New Quest: trace.exe" | "New note: if and else" | [ ] |
  | C5 | Chapter 6 | "Quest complete: trace.exe", "New Quest: Send the evidence" | "New note: functions" | [ ] |

  (Saves C2 to C5 show their own "New Quest" notification on load first;
  let it close before solving.)
- [ ] Each one has the text "Mira left a note about this." and a "Close"
  button, like the other quest notifications.
- [ ] Click the body of a "New note" notification. That note's window
  opens (or is focused, with no second window) and the notification
  closes. Repeat with Tab to the body and Enter.
- [ ] Each "New note" shows only once. Reload, and reopen the unlocked
  file. It does not show again, and its id is in `shownQuestIds`.
- [ ] Catch-up after reload: load Save C1, solve Chapter 2, and reload
  while "Quest complete: messages.db" is still visible. After the reload,
  "New Quest: contacts.zip" and then "New note: slicing" show. Reload
  again: nothing shows.
- [ ] Holds: a "New note" notification waits while a dialog is open, while
  you type (also in the Scratchpad code box), and while the n_corvin toast
  is visible, as in section 19. Only one notification is visible at a
  time.
- [ ] With Calm Mode off, they still show at the same points (after the
  n_corvin toast closes when one appears).
- [ ] "New note" notifications never change the idle reminder: on a fresh
  run, the "Still looking for Mira's diary?" reminder still shows 60 idle
  seconds after the last notification closed (section 19).

### Fresh save: "New note: print()" without a reload

- [ ] Case A: clear the save (`localStorage.removeItem('hallowin.progress');
  location.reload();`), play the boot, the note, and the tutorial with
  `print("open")`. As soon as the Desktop shows, paste the toast log.
  "New Quest: Find Mira's diary" shows first. Click its "Close" button.
  Within half a second "New note: print()" and "Mira left a note about
  this." show. There was no reload and no second Desktop.
- [ ] `shownQuestIds` is now `["find-diary","note-print"]`.
- [ ] Open the "Python Notes" window in the same session. `01_print.txt`
  is unlocked and opens.
- [ ] "New note: print()" shows exactly once: open and close apps, open
  and cancel a dialog, and wait 2 minutes. It never shows again (the idle
  reminder may show; that is expected).
- [ ] Still in the same session, turn Calm Mode on and solve Chapter 1.
  "Quest complete: Mira's diary unlocked", then "New Quest: messages.db",
  then "New note: variables" show.
- [ ] Case B: use "Reset game" > "Yes, reset" and play the tutorial again.
  This time let "New Quest: Find Mira's diary" close by itself after 8
  seconds. "New note: print()" shows within half a second after it.
- [ ] If the "Python Notes" window is open when the tutorial finishes (not
  possible by hand; covered by `tests/pythonNotes.tutorialFlow.test.js`),
  the `01_print.txt` row turns unlocked in place.

### Version 6 save migration

- Save N6: Chapter 3 done, tutorial done, version 6, every quest
  notification of that point already shown (the Save C3 ids plus
  `private-folder`):
  ```js
  localStorage.setItem('hallowin.progress', JSON.stringify({
    "version": 6, "bootSeen": true, "stickyDismissed": true, "hintLevel": 0,
    "tutorialComplete": true, "chapter1Complete": true, "chapter1HintLevel": 0,
    "chapter2Complete": true, "chapter2HintLevel": 0,
    "chapter3Complete": true, "chapter3HintLevel": 0,
    "chapter4Complete": false, "chapter4HintLevel": 0,
    "chapter5Complete": false, "chapter5HintLevel": 0,
    "chapter6Complete": false, "chapter6HintLevel": 0,
    "endingChosen": null,
    "shownQuestIds": ["find-diary", "learn-print", "diary-unlocked", "messages-db",
      "messages-unlocked", "contacts-zip", "contacts-unlocked", "private-folder"],
    "shownThoughtIds": ["t-desktop", "t-diary", "t-teamlink", "t-messages",
      "t-underneath", "t-contacts", "t-checkaddress"],
    "calmMode": false
  }));
  location.reload();
  ```

- [ ] After the reload, the Desktop shows directly. No quest notification
  shows, even after 10 seconds: no "New note" toast for the four notes
  already unlocked. No thought bubble shows.
- [ ] Check the migration (nothing is saved):
  `import('./src/game/progress.js').then((m) => console.log(m.loadProgress()))`.
  It has `version: 8`, every other value as stored, and `shownQuestIds`
  equal to the eight stored ids followed by `'note-print',
  'note-variables', 'note-slicing', 'note-lists'`. `shownThoughtIds` is
  unchanged. `shownScareIds` is `[]` and `lastSeenAt` is a number.
- [ ] The "Python Notes" window shows `01_print.txt` to `04_lists.txt`
  unlocked and `05_loops.txt` to `07_functions.txt` locked.
- [ ] The stored value already says `"version":8` once the Desktop shows,
  because the Desktop saves `lastSeenAt` when it appears (section 26).
  Open `Private/` and click Hint once. The save now has `"version":8`,
  `"chapter4HintLevel":1`, and the twelve `shownQuestIds` above, in the
  key order of section 11.
- [ ] Reload. Still no quest notification.
- [ ] Turn Calm Mode on and solve Chapter 4. "Quest complete: Private/",
  "New Quest: door_log.csv", and then only one "New note" ("New note: for
  loops") show.
- [ ] Load Save C5 (version 6, six notes unlocked). Only "New Quest:
  trace.exe" shows, never a "New note" toast.

### Reset

- [ ] Load Save C6. Open the "Python Notes" window, two Note_Windows, and
  the Scratchpad, and start `while True: pass`. Use "Reset game" > "Yes,
  reset". All Python Notes windows are gone, and no late Scratchpad
  message appears anywhere.
- [ ] The save has `shownQuestIds: []` and keeps only `calmMode`.
- [ ] Play the tutorial again. Every note except `01_print.txt` is locked,
  and "New note: print()" shows again after "New Quest: Find Mira's
  diary".

### Keyboard-only use

Unplug or ignore the mouse. Load Save C1.

- [ ] Tab to the icon grid, press End (or Down to the fourth icon), and
  press Enter. The "Python Notes" window opens.
- [ ] Tab to the list. One row is in the Tab order. Up and Down move one row
  and stop at the first and last row. Home and End jump to the first and
  last row. Left and Right keep the selection. Focus follows the
  selection, with a visible focus ring.
- [ ] Arrow to `03_slicing.txt` (locked) and press Enter. The "Not
  available yet" dialog opens with focus on Close. Press Escape. Focus is
  back on `03_slicing.txt`.
- [ ] Arrow to `02_variables.txt` and press Enter. Its window opens. Tab to
  the note text and scroll it with the arrow keys.
- [ ] Tab to "Try it" and press Enter. The Scratchpad opens with focus in
  the code box. Press Ctrl+Enter. The output shows `orange` and `3`.
- [ ] Press Tab in the code box. Focus moves to "Run Code". Tab again to
  the output area, which shows a focus ring and scrolls with the arrow
  keys.
- [ ] Move the Scratchpad with the keyboard (title bar, Enter, arrows,
  Enter), then close each Python Notes window with Tab to Close and Enter.
- [ ] Every focused element showed a visible focus ring along the way.

### Screen reader

Use NVDA, VoiceOver, or another screen reader. Load Save C1.

- [ ] The fourth Desktop icon, the fourth Taskbar pinned button, and the
  Start_Menu Pinned entry are read as "Python Notes". The icon picture is
  not read.
- [ ] The folder is read as a list named "Python Notes". Rows are read as
  "01_print.txt, print() shows text, unlocked" and "03_slicing.txt,
  locked. Solve a puzzle to unlock.", with their selected state.
- [ ] Enter on an unlocked row announces "Opening 02_variables.txt".
- [ ] The locked note dialog reads "Not available yet", the message line,
  and "Solve a puzzle to unlock.".
- [ ] A Note_Window's text area is read as its file name (for example
  "02_variables.txt") when it gets focus, and each line is readable.
- [ ] In the Scratchpad, the code box is read as "Python code" and the
  output area as "Output". "Loading Python..." and "Python is ready." are
  announced once per change. "Running..." is never announced.
- [ ] After a run, the output is announced once, for example "orange 3".
  After `for i in range(200): print(i)`, "The program printed 200 lines."
  is announced instead of the numbers.
- [ ] Error, timeout, overflow, and load error texts are announced once.
- [ ] Each "New note" notification is read once, with its title and text.

### Calm Mode and reduced motion

- [ ] With Calm Mode on, every check above gives the same result. "New
  note" notifications still show.
- [ ] Calm Mode off: using Python Notes and the Scratchpad for 2 minutes
  (with no puzzle solved) shows no Wallpaper_Scare, no n_corvin toast, no
  darkening, and plays no sound.
- [ ] With Calm Mode on, and separately with `prefers-reduced-motion:
  reduce` and Calm Mode off, the Python Notes windows, the Scratchpad, and
  the "Not available yet" dialog appear and disappear at once. In the
  console,
  `['.python-notes', '.python-note', '.scratchpad'].map((s) => { const el = document.querySelector(s); return el && [getComputedStyle(el).animationName, getComputedStyle(el).transitionDuration]; })`
  gives `['none', '0s']` for each open window type.

### Screen sizes

Check at 1280x720 and at 1920x1080. Use the window position snippet.

| Check | 1280x720 | 1920x1080 |
|---|---|---|
| Four Desktop icons visible; Taskbar with four pinned buttons and the tray fits | [ ] | [ ] |
| "Python Notes" window (about 600 by 480) opens fully above the taskbar (`true`) | [ ] | [ ] |
| All seven rows readable; rows scroll inside the window if made small | [ ] | [ ] |
| Each Note_Window (about 640 by 560) opens fully above the taskbar | [ ] | [ ] |
| Longest note line ("The names in the brackets are parameters. ...") wraps and is readable | [ ] | [ ] |
| Scratchpad (about 640 by 560) opens fully above the taskbar | [ ] | [ ] |
| Scratchpad shows the code box, "Run Code", the status line, and at least four output lines with no page scroll | [ ] | [ ] |
| Long output scrolls inside the output area, not the page | [ ] | [ ] |
| Maximized Python Notes windows fill the area above the taskbar | [ ] | [ ] |
| "Not available yet" dialog for a note shows both lines and Close | [ ] | [ ] |
| "New note" notifications fit and wrap as in section 19 | [ ] | [ ] |

### Contrast, branding, and assets

- [ ] Text is at least 16px, code and output included, with a contrast of
  at least 4.5:1. Check with the DevTools color picker:
  - Rows and note text: `#f2f5fa` on `#151b2e` (about 15.6:1).
  - Locked rows, status text, "Example" and "Output": `#c3cbdb` on
    `#151b2e` (about 10.5:1).
  - Code, output, and the code box: `#f2f5fa` on `#0b0f1a` (about 17.5:1).
  - "Try it", "Run Code", and "Try again": `#ffffff` on `#2b4a8a` (about
    8.6:1).
  - Focus ring `#ffd24a` on `#151b2e` (about 11.9:1).
- [ ] No Microsoft product name, logo, or branding appears in the icon,
  the windows, the dialog, or the notifications. The icon is the game's
  own notebook drawing, not the logo of the Python language.
- [ ] DevTools > Network shows no new image, sound, or font file while
  using Python Notes.

---

## 26. Fourth wall

The fourth wall scares reach a little outside the laptop. They read only
the local time and whether the tab is visible.

- Tab title (Chapter 2 done, may repeat): while the tab is hidden, its
  title reads "come back...". It changes back the moment the tab is
  visible again.
- File name glitch (Chapter 2 done, once per save): after 3 seconds
  without input while File Explorer is open and not minimized, one
  unlocked row shows the name "n_corvin" for 400 ms, then its real name.
- Late night message (once per save): when the Desktop appears between
  00:00 and 03:59 local time, an n_corvin toast says "Up late again? So
  was she.".
- Came back thought (once per save): when the Desktop appears at least 12
  hours after `lastSeenAt`, the thought "You came back. I knew you
  would." shows. It is a thought, not a scare, so it also shows in Calm
  Mode.
- Ghost cursor (Chapter 4 done, once per save, one retry): after 20
  seconds without input on the Desktop, a faint cursor drawn in code
  drifts for 2 seconds to `note.txt` in File Explorer (or to the File
  Explorer icon), waits 0.5 seconds, and opens `note.txt`. Then the
  thought "I didn't click that." shows.

Every scare except the thoughts is blocked in Calm Mode, within 3 seconds
of a key press, while a Desktop dialog is open, and during an ending.

### Before you start

- Input means a key press, a click, a scroll wheel turn, a touch, or a
  mouse move. Unlike section 19, moving the mouse counts. For the idle
  checks ("hands off"), do not touch the keyboard, mouse, or trackpad.
  Pointer moves over the DevTools panel and key presses in the DevTools
  console do not reach the page, so you can rest the pointer there.
- Switch tabs by clicking another tab with the mouse. Ctrl+Tab is a key
  press, so it blocks the tab title for 3 seconds. Leave full screen
  (section 20), so the tab strip is visible.
- Desktop dialogs are the Access Denied dialog, the "Not available yet"
  dialog, the `send_evidence.exe` choice dialog, the Ending_B black
  screen, and the Title_Card. The Start_Menu is not a dialog.
- Saves: use Saves C1, C2, and C3 (section 22) and Saves C4 and C6
  (section 23). They have no `shownScareIds` and no `lastSeenAt`, so each
  paste gives a fresh run: every once-only scare can show again. "Reset
  game" also clears both fields.
- Read the scare fields:
  ```js
  (({ version, shownScareIds, lastSeenAt }) => [version, shownScareIds, lastSeenAt,
    new Date(lastSeenAt).toString()])(JSON.parse(localStorage.getItem('hallowin.progress')))
  ```
- Log the file name glitch (run it after File Explorer is open, and again
  if you close and reopen it). Each line shows the time, the row name, its
  classes, and the row's accessible name:
  ```js
  new MutationObserver((ms) => ms.forEach((m) => {
    const el = m.target.closest && m.target.closest('.explorer__name');
    if (el) console.log(Math.round(performance.now()), el.textContent, el.className,
      el.parentElement.getAttribute('aria-label'));
  })).observe(document.querySelector('.explorer'),
    { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
  ```
- Log the ghost cursor (run it after the Desktop is showing):
  ```js
  new MutationObserver((ms) => ms.forEach((m) => {
    m.addedNodes.forEach((n) => n.classList && n.classList.contains('fourth-wall__ghost') &&
      console.log(Math.round(performance.now()), 'ghost shown'));
    m.removedNodes.forEach((n) => n.classList && n.classList.contains('fourth-wall__ghost') &&
      console.log(Math.round(performance.now()), 'ghost removed'));
  })).observe(document.querySelector('.desktop-root'), { childList: true });
  ```
- Use the toast log snippet from section 19 ("Before you start"). It lists
  the late night toast as `wallpaper toast`, because it has no quest id.
- Effect on the other sections: between 00:00 and 03:59 the late night
  toast may show once per save, after 20 idle seconds at Chapter 4 or
  later the ghost cursor may open `note.txt` once per save, and after 12
  hours away the came back thought may show. This is expected. Run the
  other sections outside 00:00 to 03:59, or account for these.

### Tab title

- [ ] Load Save C2 and wait until the Desktop shows. The tab reads
  "Searching for the Developer That Doesn't Exist".
- [ ] Click another tab. The game's tab now reads "come back...". Click
  the game's tab again. Its title is "Searching for the Developer That
  Doesn't Exist" again at once (check `document.title` in the console).
- [ ] Repeat twice. The title changes on every hide and comes back on
  every return.
- [ ] Nothing is announced and nothing is saved: `shownScareIds` stays
  `[]`.
- [ ] Load Save C1 (Chapter 1 only). Switch tabs. The title does not
  change.
- [ ] Typing: with Save C2, click into File Explorer, press an arrow key,
  and click another tab within 3 seconds. The title does not change. Come
  back, wait 4 seconds, and switch again. The title changes.
- [ ] Calm Mode on: switch tabs. The title does not change.
- [ ] Calm Mode on while hidden: with Calm Mode off, run
  `setTimeout(() => document.querySelector('.start-menu .calm-toggle').click(), 5000)`
  and click another tab within 5 seconds. The game's tab reads "come
  back...", then within about 6 seconds reads "Searching for the
  Developer That Doesn't Exist" again while you stay on the other tab.
  Come back: Calm Mode is on.
- [ ] Reset while hidden: run
  `setTimeout(() => document.querySelector('.start-menu .reset-yes').click(), 5000)`
  and click another tab within 5 seconds. The tab reads "come back...",
  then the original title once the Reset runs. Come back: the boot screen
  shows. `shownScareIds` is `[]` and `lastSeenAt` is `null`. Switch tabs
  again: the title does not change (no chapter is done).

### File name glitch

Load Save C2 before each item. The unlocked rows at that point are
`mira_diary.txt`, `messages.db`, `note.txt`, and `thoughts.txt`.

- [ ] Double click File Explorer, run the glitch log snippet, and go hands
  off. About 3 seconds after your last input, one unlocked row shows
  "n_corvin" with one dim flash, then its real name about 400 ms later.
  The log shows the name "n_corvin" with the class
  `explorer__name--glitch`, then the real name with the class removed.
  The accessible name in every line stays "<real name>, unlocked".
- [ ] The glitched row is an unlocked one (its accessible name ends with
  ", unlocked"). The row's icon, status text, selection, and position do
  not change. The row stays as tall as the others.
- [ ] `shownScareIds` is `["fileGlitch"]`. Wait 30 seconds more, close and
  reopen File Explorer, and wait again. No second glitch. Reload: none.
- [ ] Input restarts the count: open File Explorer and move the mouse
  about once a second for 10 seconds. No glitch. Stop. It shows about 3
  seconds later.
- [ ] Minimized: open File Explorer, minimize it, and wait 30 seconds
  hands off. Restore it with its task button. About 3 seconds after the
  click, the glitch shows (not while it was minimized).
- [ ] Closed: with File Explorer closed, wait 30 seconds. Open it. The
  glitch shows about 3 seconds later.
- [ ] Load Save C1 and open File Explorer. No glitch after 30 seconds.
- [ ] Reduced motion on (Calm Mode off): the name swaps to "n_corvin" and
  back with no flash. The log never shows `explorer__name--glitch`.
- [ ] Screen reader: click an unlocked row, then go hands off. The screen
  reader announces nothing when the glitch shows. Afterwards, press Down
  and Up. The row is read as "<real name>, unlocked", never "n_corvin".

### Late night message

The message checks the local hour when the Desktop appears. Use either
way to set the time.

- Device clock: set the computer's clock to 01:30 today (earlier than the
  real time), then reload a save that reaches the Desktop, for example
  Save C1. Set the clock back afterwards. If you moved the clock forward
  instead, use "Reset game" afterwards, because `lastSeenAt` never goes
  down.
- Console clock: Reset (Calm Mode off), skip the boot screen, dismiss the
  note, and type `print("open")` in the tutorial. Then run this, set to
  the time you want, and click Run Code with the mouse. The Desktop that
  appears reads the shifted clock. Reload to undo.
  ```js
  (() => {
    const H = 1, M = 30; // the local time to test
    const Real = Date;
    const target = new Real();
    target.setHours(H, M, 0, 0);
    if (target.getTime() > Real.now()) target.setDate(target.getDate() - 1);
    const offset = target.getTime() - Real.now();
    globalThis.Date = class extends Real {
      constructor(...args) { super(...(args.length ? args : [Real.now() + offset])); }
      static now() { return Real.now() + offset; }
    };
  })();
  ```

- [ ] At 01:30, when the Desktop appears, a toast shows "n_corvin" above
  "Up late again? So was she." with a Close button. A short notification
  sound may play. The screen reader hears "n_corvin: Up late again? So
  was she." once. The wallpaper does not darken.
- [ ] The toast closes after 8 seconds, or at once with its Close button.
  The toast log never lists a quest id and `wallpaper toast` in the same
  line.
- [ ] `shownScareIds` contains `"lateNight"`. Reload (still at 01:30). No
  second toast.
- [ ] Edges (console clock, Reset before each): 00:00 and 03:59 show the
  toast. 23:59 and 04:00 show no toast and record nothing.
- [ ] Retry after typing: with the console clock at 01:30, press Ctrl+Enter
  instead of clicking Run Code. The toast does not show when the Desktop
  appears. It shows a few seconds later, once 3 seconds have passed since
  your last key press (one retry).
- [ ] Calm Mode on (device clock at 01:30): no toast and no sound, and
  `"lateNight"` is not recorded. Turn Calm Mode off and reload. The toast
  shows.
- [ ] After using the console clock, the next reload may show the came
  back thought, because the shifted clock saved an old `lastSeenAt`. This
  is expected. Use "Reset game" if it is in the way.

### Came back thought

The game writes `lastSeenAt` when the Desktop appears and when its tab is
hidden, including during a reload. Edit it from the team page, which
never writes the save.

- [ ] Load Save C1 and wait until the Desktop shows. In the same tab, open
  `vellum-labs/team.html` and run this in its console:
  ```js
  const p = JSON.parse(localStorage.getItem('hallowin.progress'));
  p.lastSeenAt = Date.now() - 12 * 60 * 60 * 1000; // 12 hours ago
  localStorage.setItem('hallowin.progress', JSON.stringify(p));
  ```
  Then open the game address again: type it in the address bar and press
  Enter (the Back button may restore the old page from the browser cache
  instead of loading it). When the Desktop appears, a thought
  bubble at the bottom center shows "You came back. I knew you would."
  about 1 second later. No quest notification and no sound come with it.
- [ ] `thoughts.txt` lists "You came back. I knew you would." as its last
  line. `shownThoughtIds` ends with `"t-cameback"`.
- [ ] Repeat the edit and open the game address again. No bubble shows
  (once per save).
- [ ] Just under 12 hours: load Save C1 again, then use the same steps with
  `Date.now() - 12 * 60 * 60 * 1000 + 60 * 1000` (one minute less). No
  bubble shows.
- [ ] No `lastSeenAt`: a pasted save without `lastSeenAt` never shows the
  bubble on its first Desktop.
- [ ] Calm Mode on: load Save C1, turn Calm Mode on, and repeat the first
  item. The bubble shows, with no fade.

### Ghost cursor

Load Save C4 before each item and close "New Quest: door_log.csv" (or let
it close by itself). Then run the ghost log snippet and go hands off.

- [ ] File Explorer closed: about 20 seconds after your last input, a
  faint cursor shape appears at the edge of the screen above the taskbar.
  It drifts for about 2 seconds to the File Explorer icon, stays there
  for about half a second, and then the "note.txt" window opens with
  Mira's nine lines. About 1 second later the thought "I didn't click
  that." shows at the bottom center.
- [ ] Your own pointer did not move and kept its shape the whole time.
  The ghost cursor is a faint curved shape with a dot, not the system
  arrow, and it is drawn above the windows and the taskbar.
- [ ] `shownScareIds` is `["ghostCursor"]`, and `thoughts.txt` lists "I
  didn't click that." last. Wait another 60 seconds hands off and reload
  and wait again. The ghost cursor does not come back.
- [ ] File Explorer open (not minimized): the ghost cursor drifts to the
  `note.txt` row instead, then `note.txt` opens.
- [ ] File Explorer minimized: it drifts to the File Explorer icon.
- [ ] `note.txt` already open: the existing "note.txt" window comes to the
  front. No second window opens.
- [ ] Element: right after your last click in the page, run
  `setTimeout(() => { const g = document.querySelector('.fourth-wall__ghost'); console.log(g && [g.getAttribute('aria-hidden'), g.getAttribute('focusable'), getComputedStyle(g).pointerEvents, getComputedStyle(g).opacity]); }, 21000)`.
  It logs `['true', 'false', 'none', '0.45']`. Focus stays where it was
  until `note.txt` opens.
- [ ] Not before Chapter 4: load Save C3 and wait 60 seconds hands off.
  Nothing appears.
- [ ] Input restarts the count: wait 15 seconds, move the mouse once, and
  wait again. The ghost cursor appears about 20 seconds after the move,
  not 5.
- [ ] Cancel by moving the pointer: while the ghost cursor drifts, move
  the mouse over the page. The ghost cursor is gone at once. No window
  opens and no thought shows. The log shows `ghost removed` right after
  `ghost shown`.
- [ ] Cancel by a key press: while it drifts, press Shift. Same result.
- [ ] Retry: after one cancel, go hands off again. About 20 seconds after
  your last input it runs a second time. Let it finish. `note.txt` opens.
- [ ] No third attempt: cancel the first and the second attempt. Wait 60
  seconds hands off. Nothing appears. Reload and go hands off: it runs
  again (the count of two starts over on each load, until it has opened
  `note.txt` once).
- [ ] Reduced motion on (Calm Mode off): the ghost cursor appears directly
  on its target with no movement, and `note.txt` opens about 1 second
  later. The thought follows.
- [ ] Hidden tab: wait 15 seconds, switch to another tab for 30 seconds,
  and come back without input. The ghost cursor appears about 20 seconds
  after you came back.

### Calm Mode

Turn Calm Mode on in the Start_Menu after loading each save.

- [ ] Tab title (Save C2): switching tabs never changes the title.
- [ ] File name glitch (Save C2): File Explorer open, 30 seconds hands
  off. No glitch.
- [ ] Late night message: no toast at 01:30 (see "Late night message").
- [ ] Ghost cursor (Save C4): 60 seconds hands off. Nothing appears, and
  no "I didn't click that." thought.
- [ ] `shownScareIds` stays `[]` after all of the above. Turn Calm Mode
  off: each once-only scare can still show.
- [ ] The came back thought still shows in Calm Mode (see "Came back
  thought").

### No scare while typing

- [ ] Load Save C4. Open File Explorer, then open Python Notes,
  `01_print.txt`, and "Try it". Move the Scratchpad so the File Explorer
  list stays in view. Type in the code box at least once a second for 30
  seconds. No glitch and no ghost cursor appear.
- [ ] Stop typing and go hands off. The glitch shows about 3 seconds
  after your last key, and the ghost cursor about 20 seconds after it.
- [ ] Tab title while typing is covered under "Tab title".

### No scare with a Desktop dialog open

Open each dialog with the mouse, with File Explorer open behind it. Keep
the mouse moving until the dialog is open, so the glitch does not show
before it. Then switch tabs once and come back, and wait 30 seconds hands
off. Use Save C4 for the first two rows and Save C6 for the others (load
the save again before each row).

| Dialog | How to open it | Tab title unchanged | No glitch | No ghost cursor |
|---|---|---|---|---|
| Access Denied | open `door_log.csv` (Save C4) | [ ] | [ ] | [ ] |
| Not available yet | open `trace.exe` (Save C4) | [ ] | [ ] | [ ] |
| `send_evidence.exe` choice | open `send_evidence.exe` (Save C6) | [ ] | [ ] | [ ] |
| Ending_B black screen | "Close the laptop", wait for the black screen (Save C6) | [ ] | [ ] | [ ] |
| Title_Card | "Send the evidence", wait for "Continue" (Save C6) | [ ] | [ ] | [ ] |

- [ ] Close the Access Denied dialog with Cancel (mouse). The glitch shows
  about 3 seconds later, and the ghost cursor about 20 seconds later.

### No scare during an ending

- [ ] Load Save C6, open File Explorer, then open `send_evidence.exe` and
  choose "Send the evidence". Go hands off from the choice until
  "Continue" shows. No glitch and no ghost cursor appear while "mira.txt"
  types, the "Credits" window opens, the Mira toast shows, or the
  Title_Card is up. Switching tabs while "mira.txt" types leaves the
  title unchanged.
- [ ] Click "Continue". The scares are allowed again: the glitch may show
  about 3 seconds later and the ghost cursor about 20 seconds later.
- [ ] Load Save C6 and choose "Close the laptop". From the sign-in toast
  until the black screen, no glitch and no ghost cursor appear, and
  switching tabs leaves the title unchanged.

### Once per save across reloads

- [ ] Set the device clock to 01:30 and load Save C4. The late night
  message shows. Open File Explorer and let the glitch show, then the
  ghost cursor. `shownScareIds` lists each id once, in the order they
  showed: `["lateNight","fileGlitch","ghostCursor"]`. (Without the device
  clock, skip the late night message: `["fileGlitch","ghostCursor"]`.)
- [ ] Reload five times. Each time, open File Explorer and wait 60 seconds
  hands off. None of the three shows again. The tab title still
  changes on every hide (it is not recorded).
- [ ] "Reset game" > "Yes, reset": `shownScareIds` is `[]` and
  `lastSeenAt` is `null`. After the tutorial, each scare can show again
  at its trigger.

### Version 7 save migration

- [ ] Check the migration on its own (nothing is saved). Save F7 is Save C4
  as a version 7 save, with its five notes already shown:
  ```js
  const f7 = {
    "version": 7, "bootSeen": true, "stickyDismissed": true, "hintLevel": 0,
    "tutorialComplete": true, "chapter1Complete": true, "chapter1HintLevel": 0,
    "chapter2Complete": true, "chapter2HintLevel": 0,
    "chapter3Complete": true, "chapter3HintLevel": 0,
    "chapter4Complete": true, "chapter4HintLevel": 0,
    "chapter5Complete": false, "chapter5HintLevel": 0,
    "chapter6Complete": false, "chapter6HintLevel": 0,
    "endingChosen": null,
    "shownQuestIds": ["find-diary", "learn-print", "diary-unlocked", "messages-db",
      "messages-unlocked", "contacts-zip", "contacts-unlocked", "private-folder",
      "private-unlocked", "note-print", "note-variables", "note-slicing",
      "note-lists", "note-loops"],
    "shownThoughtIds": ["t-desktop", "t-diary", "t-teamlink", "t-messages",
      "t-underneath", "t-contacts", "t-checkaddress", "t-private", "t-lookdeeper"],
    "calmMode": false
  };
  import('./src/game/progress.js').then((m) => console.log(m.migrateProgress(f7)));
  ```
  The result has `version: 8`, every other value from `f7` unchanged
  (no ids added to `shownQuestIds` or `shownThoughtIds`),
  `shownScareIds: []`, and `lastSeenAt: null`, in the key order of
  section 11.
- [ ] Store it and reload:
  ```js
  localStorage.setItem('hallowin.progress', JSON.stringify(f7));
  location.reload();
  ```
  The Desktop shows directly with Chapters 1 to 4 done. "New Quest:
  door_log.csv" shows. No "New note" toast and no thought bubble show
  (no came back thought for a migrated save).
- [ ] The save now has `"version":8`, the same values as `f7`,
  `"shownScareIds":[]`, and a number for `lastSeenAt`. `shownThoughtIds`
  contains neither `"t-cameback"` nor `"t-ghostcursor"`.
- [ ] Go hands off. The ghost cursor runs once, as for a new save.

### Screen sizes

Check at 1280x720 and at 1920x1080.

| Check | 1280x720 | 1920x1080 |
|---|---|---|
| Ghost cursor starts on the screen edge above the taskbar and ends on its target, fully visible | [ ] | [ ] |
| Ghost cursor stays above the windows and the taskbar on its way | [ ] | [ ] |
| "note.txt" window opened by the ghost cursor is fully above the taskbar | [ ] | [ ] |
| "n_corvin" fits in the glitched row; the row keeps its height | [ ] | [ ] |
| Late night toast fits above the taskbar, text wraps, Close visible | [ ] | [ ] |
| Late night toast does not cover the taskbar controls or the clock | [ ] | [ ] |
| "You came back. I knew you would." and "I didn't click that." bubbles fit and are readable | [ ] | [ ] |

### Privacy and branding

- [ ] The browser asks for no permission (camera, microphone, location,
  notifications, clipboard, or files) at any point in this section.
- [ ] No new image, sound, or font file loads (DevTools > Network).
- [ ] No text in this section uses a Microsoft product name or logo.
