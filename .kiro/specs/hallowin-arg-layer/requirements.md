# Requirements Document

## Introduction

This feature adds a small ARG (alternate reality game) layer around HalloWin. The game is renamed "Searching for the Developer That Doesn't Exist". The OS inside the game keeps the name HalloWin.

The layer has three clues that lead the player outside the fake OS:

- A message in the browser developer console when the game loads.
- A new last line in the Chapter 1 diary that names the path `vellum-labs/team`.
- A static team page for the fictional studio "Vellum Labs", with an HTML comment in the source, a blank "Developer" card, and a restore effect that fills the blank card with Mira Hale once the player has finished Chapter 1.

The feature is small and additive. The save format stays version 3, the team page only reads the save, and no existing export changes its name, signature, or behavior. The project rules in `.kiro/steering/project-rules.md` apply: original assets only, no Microsoft logos, names, or branding, murder only implied, and nothing graphic.

## Glossary

- **Game**: The whole browser application served from `index.html`.
- **Game_Title**: The text "Searching for the Developer That Doesn't Exist".
- **OS_Name**: The text "HalloWin", the name of the fake operating system.
- **Boot_Screen**: The existing boot screen (`src/os/boot.js`).
- **Lock_Screen**: The existing lock screen (`src/os/lockscreen.js`).
- **Console_Message**: The three lines the Game logs to the browser console.
- **Diary**: `DIARY_LINES` in `src/chapters/chapter1.js`, shown after Chapter 1 is solved.
- **Team_Page**: The new static page `vellum-labs/team.html`.
- **Team_Card**: One staff entry on the Team_Page: avatar, name, and role.
- **Blank_Card**: The Team_Card with no name and the role "Developer".
- **Restore_Decision**: The pure function that takes the raw saved progress string and returns `true` only when the save says Chapter 1 is complete.
- **Restore_Effect**: The Team_Page script that fills the Blank_Card with Mira Hale when the Restore_Decision is `true`.
- **Progress_Store**: The existing module `src/game/progress.js` (save version 3, key `hallowin.progress`), including `deserializeProgress`.
- **Test_Suite**: All tests under `tests/`, run with `npm test` (`node --test`).

## Requirements

### Requirement 1: Console message

**User Story:** As a curious player, I want a hidden message in the developer console, so that I learn there is more to find outside the game.

#### Acceptance Criteria

1. WHEN the Game loads, THE Game SHALL log these three lines to the console, in this order, as three separate `console.log` calls: "If you can read this, you're already learning.", "They erased me from the team page. Look at what's left.", "— M".
2. THE Game SHALL log the Console_Message at most once per page load, also when the player uses "Reset game".
3. IF the console is missing or a console call throws, THEN THE Game SHALL keep running.

### Requirement 2: Diary clue

**User Story:** As a player who solved Chapter 1, I want Mira's diary to point at the team page, so that I know where to look next.

#### Acceptance Criteria

1. THE Diary SHALL end with the line "They took my name off the team page. vellum-labs/team".
2. THE Diary SHALL keep its existing seven lines unchanged and in order, before the new line.
3. THE Diary SHALL have 6 to 8 lines.

### Requirement 3: Team page content

**User Story:** As a player, I want a believable studio team page, so that the missing developer feels real inside the story.

#### Acceptance Criteria

1. THE Team_Page SHALL be a static HTML file at `vellum-labs/team.html` that uses only relative paths, so it works under a GitHub Pages project path.
2. THE Team_Page SHALL show four Team_Cards for the fictional studio "Vellum Labs": Daniel Corvin, "Senior Developer, creator of HalloWin"; two other fictional staff; and the Blank_Card.
3. THE Blank_Card SHALL show a placeholder avatar, no name, and only the role "Developer" until the Restore_Effect runs.
4. Every Team_Card avatar SHALL be an original SVG.
5. THE Team_Page source SHALL contain these two HTML comments: `<!-- removed 2025-11-01: Mira Hale, Lead Developer, creator of HalloWin -->` and `<!-- she still exists. -->`.
6. THE Team_Page SHALL show the footer "Vellum Labs is part of the HalloWin story. All characters are fictional."
7. THE Team_Page SHALL contain no external links, no social accounts, and no real company names or real people.
8. THE static site deploy SHALL publish the `vellum-labs` folder.

### Requirement 4: Restore effect

**User Story:** As a player who finished Chapter 1, I want the team page to remember Mira, so that my progress in the game changes the world outside it.

#### Acceptance Criteria

1. THE Restore_Decision SHALL read the raw saved progress with the existing `deserializeProgress` from the Progress_Store.
2. THE Restore_Decision SHALL return `true` only when the deserialized progress has `chapter1Complete === true`, and `false` otherwise.
3. IF the saved progress is missing, not a string, not JSON, or not a valid save, THEN THE Restore_Decision SHALL return `false` and SHALL NOT throw.
4. WHEN the Restore_Decision is `true`, THE Restore_Effect SHALL fill the Blank_Card with Mira's avatar, the name "Mira Hale", and the role "Lead Developer, creator of HalloWin".
5. IF `localStorage` is missing or throws, THEN THE Restore_Effect SHALL leave the Blank_Card as it is and SHALL NOT throw.
6. THE Team_Page SHALL never write to `localStorage`.

### Requirement 5: Game title

**User Story:** As a player, I want the new title everywhere the game names itself, so that the story is consistent.

#### Acceptance Criteria

1. THE `index.html` `<title>` SHALL be the Game_Title.
2. THE Boot_Screen SHALL show the Game_Title below the OS_Name.
3. THE README title SHALL be the Game_Title.
4. THE Game SHALL keep the OS_Name "HalloWin" on the Boot_Screen, the logo alt text, the Start menu, and the Lock_Screen.

### Requirement 6: Tests and docs

**User Story:** As a maintainer, I want the new behavior covered by tests and docs, so that later changes do not break the clues.

#### Acceptance Criteria

1. THE Test_Suite SHALL test the Restore_Decision with `node --test`: restored only when `chapter1Complete` is `true`, and corrupt data never throws.
2. THE Test_Suite SHALL keep every existing test green.
3. THE README SHALL have an "ARG" section and a fiction disclaimer.
4. THE `docs/manual-qa.md` checklist SHALL cover the Console_Message, the Diary clue, the Team_Page, and the Restore_Effect.
