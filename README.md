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
  available yet". See [Chapters 2 and 3](#chapters-2-and-3) for the full
  unlock order.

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
  Private/" (Coming soon...). If the player reloads before the next "New
  Quest" notification has shown, it shows when the Desktop opens. Each
  notification still shows once per save.
- Saved progress moved to version 4 with the new fields `chapter2Complete`,
  `chapter2HintLevel`, `chapter3Complete`, and `chapter3HintLevel`. Version
  1, 2, and 3 saves migrate automatically. "Reset game" clears the new
  fields and keeps only Calm Mode.

## ARG

The game has a small alternate reality game (ARG) layer: some clues lead
outside the fake OS. Spoilers below.

- **Console message.** When the game loads, three lines from "M" appear once
  in the browser's developer console (`src/game/devConsole.js`). "Reset
  game" does not repeat them.
- **Diary clue.** The last line of `mira_diary.txt`, after Chapter 1, says
  "They took my name off the team page. vellum-labs/team".
- **Team page.** `vellum-labs/team.html` is the website of the fictional
  studio Vellum Labs. It shows Daniel Corvin as "Senior Developer, creator
  of HalloWin", two other staff, and a blank card that says only
  "Developer". Viewing the page source shows a comment about who was
  removed.
- **Restore effect.** The team page reads the game's save from localStorage
  (same key, same `deserializeProgress` logic as the game). Once Chapter 1 is
  complete, the blank card shows Mira Hale again. The decision is a pure
  function in `src/game/teamRestore.js`. Missing or corrupt storage leaves
  the card blank. The page never writes to the save.
- The team page is a plain static page with relative paths only, no
  external links, and no social accounts. On GitHub Pages and Netlify,
  `vellum-labs/team` opens `team.html`. A plain local server may need the
  full name `vellum-labs/team.html`.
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
    successTransition.js  Tutorial success: save, fade, mount the desktop
    desktop.js            Desktop shell: wallpaper, icons, file opening
    taskbar.js            Taskbar, task buttons, Full screen button, clock,
                          Calm Mode indicator
    startMenu.js          Start menu
    windowManager.js      Window DOM: drag, resize, buttons, move mode
    windowModel.js        Pure window geometry, stacking, and focus
    iconGrid.js           Pure arrow-key navigation for icon grids and lists
    clockText.js          Pure clock text (date fixed to Oct 31)
    atmosphere.js         Wallpaper scare, n_corvin message toast, and toasts
    questNotifier.js      Quest notification toasts (rendering, actions, focus)
  apps/
    explorer.js           File Explorer and Recycle Bin view
    notes.js              Sticky note, Notes window, and messages.db window
    contacts.js           contacts.zip window (contact cards)
  game/
    devConsole.js         ARG console message (logged once)
    teamRestore.js        Pure team page restore decision (reads the save)
    unlockDialog.js       Shared "Access Denied" dialog shell
    puzzleDialog.js       Shared puzzle dialog
    puzzle.js             Pure output checker and puzzle validation
    answerChecker.js      Tutorial checker (uses puzzle.js)
    files.js              Pure file catalog, chapter chain, status, open routing,
                          and "Solve ... first." lines
    progress.js           Saved progress (version 4), migration of versions 1
                          to 3, and merged saves
    quests.js             Pure quest catalog and quest validation
    questEngine.js        Pure quest queue, relevance, holds, and idle reminder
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
  workers/
    pythonWorker.js       Pyodide Web Worker
styles/
  main.css                Imports every partial below
  a11y.css, boot.css, lockscreen.css, controls.css, notes.css,
  unlockDialog.css, desktop.css, taskbar.css, startMenu.css,
  windows.css, explorer.css, contacts.css, puzzle.css
assets/images/
  hallowin-logo.svg, mira-avatar.svg, wallpaper.svg,
  team-daniel.svg, team-iris.svg, team-tomas.svg, team-blank.svg
vellum-labs/
  team.html               Fictional studio team page (ARG)
  team.css                Team page styles
  team.js                 Restore effect: fills the blank card after Chapter 1
tests/                    Unit and property tests (node --test, fast-check)
  quests.test.js                      Quest catalog examples
  quests.validate.property.test.js    Quest validation never throws, flags bad fields
  progress.v3.test.js                 Current-version saves, shown ids, and merged saves
  progress.v2tov3.property.test.js    Version 2 saves migrate to the current version
  progress.shownIds.property.test.js  Shown notification ids are cleaned on load
  progress.merge.property.test.js     Merged saves never revert other fields
  progress.v4.test.js                 Version 4 defaults, key order, migration, Reset
  questSim.js             Quest engine test harness (not a test file)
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

### Sounds
- Success chime: synthesized in code with the Web Audio API
  (`src/game/chime.js`). Used for the tutorial and Chapter 1, 2, and 3
  unlocks. No audio file is used.
- Message notification sound: synthesized in code with the Web Audio API
  (`src/game/notifySound.js`). Used for the wallpaper scare toast and the
  n_corvin message toast. No audio file is used.

### Images
- HalloWin logo: self-made SVG (`assets/images/hallowin-logo.svg`). Made in
  Phase 1 and reused in the Start menu.
- Mira's avatar: self-made SVG. Also used on the team page when her card
  is restored.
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
