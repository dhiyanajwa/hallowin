# HalloWin project rules

## About
- Educational horror game that teaches Python to beginners.
- Runs in the browser as a fake Windows 11 style OS called "HalloWin".
- Story: "Searching for the Developer That Doesn't Exist". The player opens
  locked files by solving small Python problems. ARG clues lead to the
  fictional Vellum Labs team page on the same site.

## Tech
- Plain HTML, CSS, JavaScript. Pyodide runs the player's Python in the browser.
- No backend. Must work as a static site (GitHub Pages or Netlify).

## Rules
- Never use Microsoft logos, names, or branding. Original assets only.
- Validate player Python by comparing program OUTPUT, never exact code.
- Scares must never trigger while the player is typing.
- Calm Mode must disable every scare.
- Every locked item opens through one shared "Access Denied" dialog component.
- Save progress in localStorage, with a "Reset game" option.
- Sounds and images must be self-made or royalty-free, and credited in README.
- Murder is only implied through files and messages, nothing graphic.

## Folder structure
- index.html at the root
- src/main.js
- src/os/ (boot, lockscreen, windowManager, taskbar, startMenu)
- src/apps/ (browser, mail, explorer, notes, taskManager, pythonEditor)
- src/game/ (unlockDialog, answerChecker, scares, progress)
- src/chapters/ (tutorial, chapter1, chapter2, chapter3)
- styles/main.css
- assets/images, assets/sounds, assets/fonts
- tests/

## Code style
- One file per app, plus a window manager module.
- Small, readable functions with short comments.