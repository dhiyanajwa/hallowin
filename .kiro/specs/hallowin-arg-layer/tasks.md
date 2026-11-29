# Implementation Plan: HalloWin ARG Layer

## Overview

Plain HTML, CSS, and ES modules. Pure modules first, then the page, then the small additive edits, then docs.

Rules for every task:
- Changes to existing modules are additive only (design.md "Changes to existing modules").
- Run `npm test` at the end of each top-level task. Every existing test stays green.
- No external links, no real companies or people, no Microsoft names or branding.
- Each property test goes in its own file under `tests/` with `numRuns >= 100`, tagged `// Feature: hallowin-arg-layer, Property N: <text>` and `// **Validates: Requirements X.Y**`.
- No task is optional. Every test task is required.

## Tasks

- [x] 1. Pure modules
  - [x] 1.1 Create `src/game/devConsole.js` with `CONSOLE_LINES` and `logConsoleMessage`
    - _Requirements: 1.1, 1.2, 1.3_
  - [x] 1.2 Create `src/game/teamRestore.js` with `MIRA_CARD`, `shouldRestoreMira`, and `readSavedProgress`
    - _Requirements: 4.1, 4.2, 4.3, 4.6_
  - [x] 1.3 Write `tests/devConsole.test.js`
    - _Requirements: 1.1, 1.2, 1.3_
  - [x] 1.4 Write unit tests in `tests/teamRestore.test.js`
    - _Requirements: 4.1, 4.2, 4.3, 4.6, 6.1_
  - [x] 1.5 Write property test in `tests/teamRestore.match.property.test.js`
    - **Property 1: A valid v3 save is restored exactly when chapter1Complete is true**
    - **Validates: Requirements 4.1, 4.2, 6.1**
  - [x] 1.6 Write property test in `tests/teamRestore.total.property.test.js`
    - **Property 2: The Restore_Decision is total**
    - Generators: `fc.anything()`, `fc.string()`, `fc.json()`, stringified `fc.jsonValue()`.
    - **Validates: Requirements 4.3, 6.1**
  - [x] 1.7 Write property test in `tests/teamRestore.broken.property.test.js`
    - **Property 3: A save with a missing or mistyped field is never restored**
    - **Validates: Requirements 4.3, 6.1**
  - [x] 1.8 Write property test in `tests/teamRestore.legacy.property.test.js`
    - **Property 4: Older saves follow the game's migration**
    - **Validates: Requirements 4.1, 4.2**
  - [x] 1.9 Write property test in `tests/teamRestore.read.property.test.js`
    - **Property 5: readSavedProgress is total and read-only**
    - Recording storage with throwing or any-valued `getItem`, a throwing `getItem` getter, and `fc.anything()` as storage.
    - **Validates: Requirements 4.5, 4.6**
  - [x] 1.10 Write property test in `tests/devConsole.once.property.test.js`
    - **Property 7: The Console_Message is tried at most once per page load and never throws**
    - Each run imports a fresh module instance (`devConsole.js?load=N`) so the once flag starts unset.
    - **Validates: Requirements 1.1, 1.2, 1.3**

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
  - [x] 2.6 Write property test in `tests/teamPage.restore.property.test.js`
    - **Property 6: The Restore_Effect matches the Restore_Decision and never writes**
    - Saved values weighted toward valid v3 saves; storage readable, throwing, or missing.
    - **Validates: Requirements 4.4, 4.5, 4.6**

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
