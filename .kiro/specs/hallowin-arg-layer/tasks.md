# Implementation Plan: HalloWin ARG Layer

## Overview

Plain HTML, CSS, and ES modules. Pure modules first, then the page, then the small additive edits, then docs.

Rules for every task:
- Changes to existing modules are additive only (design.md "Changes to existing modules").
- Run `npm test` at the end of each top-level task. Every existing test stays green.
- No external links, no real companies or people, no Microsoft names or branding.

## Tasks

- [x] 1. Pure modules
  - [x] 1.1 Create `src/game/devConsole.js` with `CONSOLE_LINES` and `logConsoleMessage`
    - _Requirements: 1.1, 1.2, 1.3_
  - [x] 1.2 Create `src/game/teamRestore.js` with `MIRA_CARD`, `shouldRestoreMira`, and `readSavedProgress`
    - _Requirements: 4.1, 4.2, 4.3, 4.6_
  - [x] 1.3 Write `tests/devConsole.test.js`
    - _Requirements: 1.1, 1.2, 1.3_
  - [x] 1.4 Write `tests/teamRestore.test.js` and `tests/teamRestore.property.test.js`
    - _Requirements: 4.2, 4.3, 4.6, 6.1_

- [x] 2. Team page
  - [x] 2.1 Create the original SVG avatars `team-daniel.svg`, `team-iris.svg`, `team-tomas.svg`, `team-blank.svg` in `assets/images/`
    - _Requirements: 3.4_
  - [x] 2.2 Create `vellum-labs/team.html` and `vellum-labs/team.css` with the four cards, the two comments, and the footer
    - _Requirements: 3.1, 3.2, 3.3, 3.5, 3.6, 3.7_
  - [x] 2.3 Create `vellum-labs/team.js` with `restoreTeamPage`, tested in `tests/teamPage.test.js`
    - _Requirements: 4.4, 4.5, 4.6_
  - [x] 2.4 Add `vellum-labs` to the copy step in `.github/workflows/pages.yml`
    - _Requirements: 3.8_
  - [x] 2.5 Write `tests/teamPage.static.test.js`
    - _Requirements: 3.1, 3.3, 3.5, 3.6, 3.7, 3.8, 5.1_

- [x] 3. Additive edits to the game
  - [x] 3.1 Add the final diary line to `src/chapters/chapter1.js` and its test in `tests/chapter1.test.js`
    - _Requirements: 2.1, 2.2, 2.3_
  - [x] 3.2 Call `logConsoleMessage()` once at the top level of `src/main.js`
    - _Requirements: 1.1, 1.2_
  - [x] 3.3 Set the `index.html` title, add `GAME_TITLE` and the boot subtitle in `src/os/boot.js` and `styles/boot.css`, tested in `tests/boot.title.test.js`
    - _Requirements: 5.1, 5.2, 5.4_

- [x] 4. Docs
  - [x] 4.1 Update `README.md`: title, "ARG" section, fiction disclaimer, file map, credits
    - _Requirements: 5.3, 6.3_
  - [x] 4.2 Add section 21 to `docs/manual-qa.md`
    - _Requirements: 6.4_

- [x] 5. Final check: `npm test` passes with every existing test unchanged except the new test in `tests/chapter1.test.js`
  - _Requirements: 6.2_
