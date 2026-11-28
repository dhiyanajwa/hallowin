# HalloWin: Search History, The Last Login

An educational horror game that teaches Python. Solve small Python
problems to unlock a missing programmer's laptop and uncover what
happened to her.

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

## File map

```
index.html
src/
  main.js                 Start-up and screen switching
  os/
    boot.js               Boot screen
    lockscreen.js         Lock screen
    controls.js           Calm Mode toggle and "Reset game"
    successTransition.js  Tutorial success: save, fade, mount the desktop
    desktop.js            Desktop shell: wallpaper, icons, file opening
    taskbar.js            Taskbar, task buttons, clock, Calm Mode indicator
    startMenu.js          Start menu
    windowManager.js      Window DOM: drag, resize, buttons, move mode
    windowModel.js        Pure window geometry, stacking, and focus
    iconGrid.js           Pure arrow-key navigation for icon grids and lists
    clockText.js          Pure clock text (date fixed to Oct 31)
    atmosphere.js         Wallpaper scare and toast
  apps/
    explorer.js           File Explorer and Recycle Bin view
    notes.js              Sticky note and Notes window
  game/
    unlockDialog.js       Shared "Access Denied" dialog shell
    puzzleDialog.js       Shared puzzle dialog
    puzzle.js             Pure output checker and puzzle validation
    answerChecker.js      Tutorial checker (uses puzzle.js)
    files.js              Pure file catalog, status, and open routing
    progress.js           Saved progress (version 2) and migration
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
  hallowin-logo.svg, mira-avatar.svg, wallpaper.svg
tests/                    Unit and property tests (node --test, fast-check)
docs/manual-qa.md         Manual QA checklist
```

New in Phase 2: `desktop.js`, `taskbar.js`, `startMenu.js`,
`windowManager.js`, `windowModel.js`, `iconGrid.js`, `clockText.js`,
`atmosphere.js`, `successTransition.js`, `explorer.js`, `puzzleDialog.js`,
`puzzle.js`, `files.js`, `chime.js`, `chapter1.js`, the matching CSS
partials, and `wallpaper.svg`. The Phase 1 `placeholderDesktop.js` was
removed. Its chime moved to `src/game/chime.js` and its success transition
moved to `src/os/successTransition.js`.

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

### Sounds
- Success chime: synthesized in code with the Web Audio API
  (`src/game/chime.js`). Used for the tutorial and Chapter 1 unlocks. No
  audio file is used.
- Message notification sound: synthesized in code with the Web Audio API
  (`src/game/notifySound.js`). No audio file is used.

### Images
- HalloWin logo: self-made SVG (`assets/images/hallowin-logo.svg`). Made in
  Phase 1 and reused in the Start menu.
- Mira's avatar: self-made SVG.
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
