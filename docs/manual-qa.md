# HalloWin manual QA checklist

This checklist covers what the automated tests cannot: real pointer input,
focus order, animation, sound, Pyodide output, and screen size. Phase 1 and
Phase 2 are both covered.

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
- [ ] `localStorage.getItem('hallowin.progress')` shows `"version":2` and
  `"chapter1Complete":true`, with keys in this order: `version`, `bootSeen`,
  `stickyDismissed`, `hintLevel`, `tutorialComplete`, `chapter1Complete`,
  `chapter1HintLevel`, `calmMode`.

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
  `"version":2`, `"hintLevel":2`, `"chapter1Complete":false`, and
  `"chapter1HintLevel":1`. (The migration happens in memory; the stored
  value changes on the next save.)
- [ ] Corrupt save: `localStorage.setItem('hallowin.progress', '{oops');
  location.reload();`. The game starts at the boot screen with no error.
- [ ] Newer version: set `{"version":3}` the same way and reload. The game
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
  `tutorialComplete: false`, and the same `calmMode`.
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
