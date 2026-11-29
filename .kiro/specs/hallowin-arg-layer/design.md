# Design Document: HalloWin ARG Layer

## Overview

Three clues, two new pure modules, one static page. Everything new is plain HTML, CSS, and ES modules, with no build step and no backend.

```
index.html  ── src/main.js ── src/game/devConsole.js       (Console_Message, once)
                     │
                     └── src/os/boot.js                    (Game_Title subtitle)

vellum-labs/team.html ── vellum-labs/team.js ── src/game/teamRestore.js ── src/game/progress.js
                              (DOM, Restore_Effect)   (Restore_Decision, pure)   (deserializeProgress)
```

## New modules

### `src/game/devConsole.js`

- `CONSOLE_LINES`: frozen array of the three lines from Requirement 1.1. The dash in "— M" is written as `\u2014` so the file stays ASCII.
- `logConsoleMessage(logger = globalThis.console)`: logs each line with its own `logger.log(line)` call. A module-level flag makes later calls no-ops. Returns `true` when it logged, `false` otherwise. Never throws: a missing logger or a throwing `log` is caught.
- No browser references at the top level, so it imports under Node.

`src/main.js` calls `logConsoleMessage()` once at module top level, outside `start()`. `resetToBoot()` calls `start()`, not the top level, so "Reset game" does not log again (Requirement 1.2).

### `src/game/teamRestore.js`

- Imports only `deserializeProgress` and `STORAGE_KEY` from `./progress.js`.
- `MIRA_CARD`: frozen `{ name: 'Mira Hale', role: 'Lead Developer, creator of HalloWin', avatar: 'assets/images/mira-avatar.svg', alt: 'Mira Hale' }`. The avatar path is relative to the site root. The page script adds `../`.
- `shouldRestoreMira(raw)`: pure. Returns `false` unless `raw` is a string. Otherwise returns `deserializeProgress(raw).chapter1Complete === true`. The whole body is wrapped in `try`, so it never throws (Requirement 4.3). Old v1 and v2 saves migrate through the same logic the game uses.
- `readSavedProgress(storage)`: returns `storage.getItem(STORAGE_KEY)` or `null` if `storage` is missing or `getItem` throws. It never calls `setItem` or `removeItem` (Requirement 4.6).

### `vellum-labs/team.js`

Page script, loaded with `<script type="module" src="team.js">`.

- `restoreTeamPage(doc, storage)`: reads the save with `readSavedProgress`, asks `shouldRestoreMira`. When `true`, it finds `[data-card="developer"]`, sets the avatar `src` to `../` + `MIRA_CARD.avatar` and its `alt`, sets the name and role text, and adds the class `team-card--restored`. Wrapped in `try`, so a missing element or storage error leaves the Blank_Card as it is.
- At the bottom: reads `globalThis.localStorage` inside `try` (the getter can throw when storage is blocked) and calls `restoreTeamPage(document, storage)`.
- No animation, so there is nothing for Calm Mode or reduced motion to turn off. The Team_Page has no scares.

## Team page

`vellum-labs/team.html`, `vellum-labs/team.css`, and four new SVGs in `assets/images/`:

| Card | Name | Role | Avatar |
|---|---|---|---|
| 1 | Daniel Corvin | Senior Developer, creator of HalloWin | `team-daniel.svg` |
| 2 | Iris Navarro | QA Lead | `team-iris.svg` |
| 3 | Tomas Reyes | Sound Designer | `team-tomas.svg` |
| 4 | (blank) | Developer | `team-blank.svg`, restored to `mira-avatar.svg` |

- The two HTML comments from Requirement 3.5 sit next to the Blank_Card, so "view source" shows them where Mira's card used to be.
- The page has no `<a>` elements and no absolute URLs. Every `href` and `src` is relative.
- The footer text is exactly Requirement 3.6.
- The page has its own small stylesheet, styled like a plain studio site, not like the HalloWin OS.

### URL

The diary says `vellum-labs/team`. GitHub Pages and Netlify both serve `team.html` for `/vellum-labs/team`. A plain local server such as `python -m http.server` needs the `.html` suffix. The manual QA doc says so.

### Deploy

`.github/workflows/pages.yml` copies only `index.html`, `src`, `styles`, and `assets`. The copy step gets `vellum-labs` added (additive). The Team_Page imports `../src/game/teamRestore.js`, which is already published.

## Changes to existing modules

All additive. No export is renamed or removed.

- `src/chapters/chapter1.js`: one new last line in `DIARY_LINES`.
- `src/main.js`: one import and one `logConsoleMessage()` call.
- `src/os/boot.js`: new export `GAME_TITLE`, and a `<p class="boot-subtitle">` with it after the existing `boot-title`. The `boot-title` stays "HalloWin".
- `styles/boot.css`: `.boot-subtitle` rule.
- `index.html`: `<title>` becomes the Game_Title.
- `.github/workflows/pages.yml`: copy `vellum-labs`.
- `README.md`: new title, "ARG" section, fiction disclaimer, file map, and credits for the new SVGs.
- `docs/manual-qa.md`: new section 21.
- `tests/chapter1.test.js`: one new test for the final diary line. The existing 6 to 8 line limit already allows 8 lines, so it stays.

There is no About screen in the game today, so the boot subtitle is the only in-game place that shows the Game_Title.

## Correctness Properties

Each property is tested with fast-check in its own file under `tests/`, with `numRuns >= 100`, tagged `// Feature: hallowin-arg-layer, Property N: <text>` and `// **Validates: Requirements X.Y**`.

| # | Property | File | Validates |
|---|---|---|---|
| 1 | For any valid v3 save, `shouldRestoreMira` returns exactly its `chapter1Complete` value. | `tests/teamRestore.match.property.test.js` | 4.1, 4.2, 6.1 |
| 2 | The Restore_Decision is total: for any value, string, or JSON text it returns a boolean without throwing, and `false` for every non-string. | `tests/teamRestore.total.property.test.js` | 4.3, 6.1 |
| 3 | A valid v3 save with `chapter1Complete: true` and one required field removed or retyped is never restored. | `tests/teamRestore.broken.property.test.js` | 4.3, 6.1 |
| 4 | Older saves follow the game's migration: a valid v2 save is restored exactly when its `chapter1Complete` is true, and a valid v1 save is never restored. | `tests/teamRestore.legacy.property.test.js` | 4.1, 4.2 |
| 5 | `readSavedProgress` is total and read-only: for any storage value (missing, wrongly typed, throwing getter, throwing or any-valued `getItem`) it never throws, returns the stored string or `null`, reads only `STORAGE_KEY`, and never calls `setItem`, `removeItem`, or `clear`. | `tests/teamRestore.read.property.test.js` | 4.5, 4.6 |
| 6 | The Restore_Effect matches the Restore_Decision: for any saved value and storage state (readable, throwing, missing), `restoreTeamPage` never throws or writes, and the Blank_Card shows Mira exactly when storage is readable and `shouldRestoreMira(raw)` is true; otherwise every field stays blank. | `tests/teamPage.restore.property.test.js` | 4.4, 4.5, 4.6 |
| 7 | For any sequence of `logConsoleMessage` calls with working, throwing, or missing loggers on a fresh module (one page load), no call throws, only the first call tries to log, and a working first logger gets the three lines in order with one `log` call each. | `tests/devConsole.once.property.test.js` | 1.1, 1.2, 1.3 |

The Team_Page markup, the diary line, and the boot title are fixed text, so they keep example tests only.

## Testing

| File | What it checks |
|---|---|
| `tests/teamRestore.test.js` | Examples: valid v3 save with `chapter1Complete` true or false, v1 and v2 saves, `null`, `undefined`, numbers, objects, empty string, bad JSON, JSON `null`, arrays, wrong field types. `readSavedProgress` with missing, throwing, and normal storage, and it never writes. |
| `tests/*.property.test.js` | Properties 1 to 7 above, one file each. |
| `tests/devConsole.test.js` | Exact three lines in order, one `log` call each, second call logs nothing, throwing or missing logger does not throw. |
| `tests/teamPage.static.test.js` | Reads `team.html`: both comments, footer text, four cards, the Blank_Card says only "Developer", no `<a>`, no `http`, no root-absolute `src`/`href`. `index.html` title. `pages.yml` copies `vellum-labs`. `src/game/teamRestore.js` imports only `progress.js`. |
| `tests/teamPage.test.js` | `restoreTeamPage` on a fake DOM: fills the card after Chapter 1, stays blank before it and with missing, corrupt, or throwing storage, never writes, never throws. |
| `tests/boot.title.test.js` | Boot_Screen order: logo, "HalloWin", Game_Title, spinner. |
| `tests/chapter1.test.js` | The new final line. |
