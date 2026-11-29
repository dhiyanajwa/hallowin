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
- `messages.db` and `contacts.zip` show "Not available yet". They belong to a
  later phase.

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
  messages.db" (Coming soon...).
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
    atmosphere.js         Wallpaper scare and toast
    questNotifier.js      Quest notification toasts (rendering, actions, focus)
  apps/
    explorer.js           File Explorer and Recycle Bin view
    notes.js              Sticky note and Notes window
  game/
    devConsole.js         ARG console message (logged once)
    teamRestore.js        Pure team page restore decision (reads the save)
    unlockDialog.js       Shared "Access Denied" dialog shell
    puzzleDialog.js       Shared puzzle dialog
    puzzle.js             Pure output checker and puzzle validation
    answerChecker.js      Tutorial checker (uses puzzle.js)
    files.js              Pure file catalog, status, and open routing
    progress.js           Saved progress (version 3), migration, and merged saves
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
  workers/
    pythonWorker.js       Pyodide Web Worker
styles/
  main.css                Imports every partial below
  a11y.css, boot.css, lockscreen.css, controls.css, notes.css,
  unlockDialog.css, desktop.css, taskbar.css, startMenu.css,
  windows.css, explorer.css, puzzle.css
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
  progress.v3.test.js                 Version 3 saves, migration, and merged saves
  progress.v2tov3.property.test.js    Version 2 saves migrate to version 3
  progress.shownIds.property.test.js  Shown notification ids are cleaned on load
  progress.merge.property.test.js     Merged saves never revert other fields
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

### Sounds
- Success chime: synthesized in code with the Web Audio API
  (`src/game/chime.js`). Used for the tutorial and Chapter 1 unlocks. No
  audio file is used.
- Message notification sound: synthesized in code with the Web Audio API
  (`src/game/notifySound.js`). No audio file is used.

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
