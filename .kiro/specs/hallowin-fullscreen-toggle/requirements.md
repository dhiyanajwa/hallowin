# Requirements Document

## Introduction

This feature adds a Full Screen button so the player can play HalloWin in full screen. The button uses the browser Fullscreen API on the document element (the whole page), so the boot screen, lock screen, and Desktop all stay in full screen while the screens change.

The button lives in two places that already exist:

- The Shared_Controls row (next to the Calm Mode toggle and "Reset game"). The Shared_Controls already appear on the Boot_Screen, on the Lock_Screen, and in the Start_Menu footer, so the button is available on every screen.
- The Taskbar System_Tray, next to the Calm_Indicator, so the player can reach the button on the Desktop without opening the Start_Menu.

The feature is small and additive. Full screen is not saved: browsers only allow full screen after a user gesture, so the Game cannot restore full screen on page load. The save format stays version 3 and no existing progress test changes. Full screen has no effect on scares, Calm_Mode, Quest_Toasts, or saved progress.

The project rules in `.kiro/steering/project-rules.md` apply: original assets only, no Microsoft logos, names, or branding, no scares while typing, Calm_Mode disables every scare, every locked item opens through the shared "Access Denied" dialog, and progress is saved in localStorage with "Reset game".

## Glossary

- **Game**: The whole HalloWin browser application.
- **Fullscreen_Toggle**: The new module that owns the full screen logic: support detection, enter and exit requests, state tracking, and keeping every Fullscreen_Button in sync.
- **Fullscreen_Button**: One button element built by the Fullscreen_Toggle that turns full screen on or off. More than one Fullscreen_Button can be mounted at the same time.
- **Fullscreen_API**: The browser Fullscreen API: `element.requestFullscreen()`, `document.exitFullscreen()`, `document.fullscreenElement`, `document.fullscreenEnabled`, and the `fullscreenchange` and `fullscreenerror` events, or the same members with the `webkit` prefix.
- **Fullscreen_Target**: The document element (`document.documentElement`), the element the Fullscreen_Toggle asks the browser to show in full screen.
- **Fullscreen_State**: `true` when the document's fullscreen element (standard or `webkit`-prefixed) is not `null`, otherwise `false`.
- **Fullscreen_Support**: `true` when the document reports full screen as enabled (`fullscreenEnabled` or `webkitFullscreenEnabled` is `true`) and the Fullscreen_Target has a request function (standard or `webkit`-prefixed), otherwise `false`.
- **Pending_Request**: The time between a Fullscreen_Button activation and the moment the browser accepts or rejects the enter or exit request.
- **Shared_Controls**: The existing controls row built by `mountControls` in `src/os/controls.js`, with the Calm Mode toggle and the "Reset game" control.
- **Boot_Screen**: The existing Phase 1 boot screen (`src/os/boot.js`).
- **Lock_Screen**: The existing Phase 1 lock screen (`src/os/lockscreen.js`).
- **Desktop**: The existing Phase 2 desktop screen created by `mountDesktop` in `src/os/desktop.js`.
- **Taskbar**: The existing Phase 2 taskbar created by `createTaskbar` in `src/os/taskbar.js`.
- **System_Tray**: The right end of the Taskbar with the Calm_Indicator and the Clock.
- **Calm_Indicator**: The existing Calm Mode status element in the System_Tray.
- **Start_Menu**: The existing Phase 2 Start menu (`src/os/startMenu.js`), which mounts the Shared_Controls in its footer.
- **Unlock_Dialog**: The existing shared "Access Denied" dialog shell (`src/game/unlockDialog.js`), including the Puzzle_Dialog and the "Not available yet" dialog.
- **Quest_Toast**: The existing Phase 3 quest notification (`src/os/questNotifier.js`).
- **Live_Region**: The existing shared `#live-region` element wrapped by `getSharedLiveRegion` (`src/game/liveRegion.js`).
- **Progress_Store**: The existing module `src/game/progress.js` (save version 3).
- **Calm_Mode**: The existing player setting that disables every scare and scary effect.
- **Scare_Gate**: The existing gate created by `createScareGate` in `src/game/scares.js`.
- **Test_Suite**: All tests under `tests/`, run with `npm test` (`node --test`).

## Requirements

### Requirement 1: Where the Full Screen button appears

**User Story:** As a player, I want a Full Screen button on every screen, so that I can switch to full screen whenever I want.

#### Acceptance Criteria

1. THE Shared_Controls SHALL contain one Fullscreen_Button, placed after the Calm Mode toggle and before the "Reset game" control.
2. THE Boot_Screen, the Lock_Screen, and the Start_Menu SHALL show the Fullscreen_Button through the Shared_Controls they already mount.
3. THE Taskbar SHALL contain one Fullscreen_Button in the System_Tray, placed before the Calm_Indicator.
4. WHEN a Fullscreen_Button is mounted, THE Fullscreen_Button SHALL show the current Fullscreen_State.
5. WHEN the Shared_Controls are unmounted or the Taskbar is destroyed, THE Fullscreen_Toggle SHALL stop updating the removed Fullscreen_Button and SHALL release every listener the removed Fullscreen_Button added.

### Requirement 2: Entering and leaving full screen

**User Story:** As a player, I want one button that turns full screen on and off, so that I can play without browser bars and leave full screen again.

#### Acceptance Criteria

1. WHEN the player activates a Fullscreen_Button while the Fullscreen_State is `false`, THE Fullscreen_Toggle SHALL request full screen for the Fullscreen_Target.
2. WHEN the player activates a Fullscreen_Button while the Fullscreen_State is `true`, THE Fullscreen_Toggle SHALL ask the browser to exit full screen.
3. WHILE a Pending_Request exists, THE Fullscreen_Toggle SHALL ignore further Fullscreen_Button activations.
4. THE Fullscreen_Toggle SHALL request full screen only from inside the Fullscreen_Button activation handler, so that the browser sees the request as a user gesture.
5. WHEN the screen changes between the Boot_Screen, the Lock_Screen, and the Desktop, THE Game SHALL keep the current Fullscreen_State.
6. WHEN the player confirms "Reset game", THE Game SHALL keep the current Fullscreen_State.

### Requirement 3: Button state stays in sync

**User Story:** As a player, I want the button to always show whether full screen is on, also when I leave full screen with the Esc key or the browser's own controls.

#### Acceptance Criteria

1. WHEN the Fullscreen_State changes (the browser fires `fullscreenchange` or `webkitfullscreenchange`), THE Fullscreen_Toggle SHALL update every mounted Fullscreen_Button to the new Fullscreen_State.
2. WHEN the player leaves full screen with the Esc key, a browser key, or browser controls, THE Fullscreen_Toggle SHALL set every mounted Fullscreen_Button to the off state.
3. THE Fullscreen_Button SHALL have `aria-pressed` equal to `"true"` while the Fullscreen_State is `true` and `"false"` while the Fullscreen_State is `false`.
4. THE Fullscreen_Button SHALL show the visible text "Full screen: On" while the Fullscreen_State is `true` and "Full screen: Off" while the Fullscreen_State is `false`, following the "Calm Mode: On" and "Calm Mode: Off" pattern of the Calm Mode toggle.
5. THE Fullscreen_Button SHALL have the constant accessible name "Full screen", so that the pressed state, not the name, tells a screen reader whether full screen is on.
6. FOR ALL sequences of activations, accepted requests, rejected requests, and browser-initiated exits, THE `aria-pressed` value of every mounted Fullscreen_Button SHALL equal the Fullscreen_State after each event (invariant).

### Requirement 4: Unsupported browsers and rejected requests

**User Story:** As a player on a browser or page that blocks full screen, I want the game to keep working without a broken button.

#### Acceptance Criteria

1. IF Fullscreen_Support is `false` (for example an iPhone browser, or the Game embedded in a frame without full screen permission), THEN THE Fullscreen_Toggle SHALL hide every Fullscreen_Button with the `hidden` attribute.
2. WHILE Fullscreen_Support is `false`, THE Shared_Controls and the System_Tray SHALL keep their other controls in the same order and working as before.
3. IF the browser rejects a full screen request (the request promise rejects or the browser fires `fullscreenerror`), THEN THE Fullscreen_Toggle SHALL keep every Fullscreen_Button in the off state and SHALL announce "Full screen is not available here." through the Live_Region once for that request.
4. IF the browser rejects an exit request, THEN THE Fullscreen_Toggle SHALL set every Fullscreen_Button to the current Fullscreen_State.
5. IF a Fullscreen_API call throws or returns no promise, THEN THE Fullscreen_Toggle SHALL end the Pending_Request and SHALL continue without throwing.
6. FOR ALL document-like inputs, including `null`, objects with missing members, and objects whose members have the wrong type, THE Fullscreen_Support check SHALL return `true` or `false` without throwing.

### Requirement 5: Keyboard, screen reader, and visual access

**User Story:** As a player who uses a keyboard or a screen reader, I want to reach and use the Full Screen button like the other controls.

#### Acceptance Criteria

1. THE Fullscreen_Button SHALL be a native `button` element with `type="button"`, reachable with the Tab key in the document order of the controls around the Fullscreen_Button.
2. WHEN the Fullscreen_Button has focus and the player presses Enter or Space, THE Fullscreen_Toggle SHALL behave as for a click on the Fullscreen_Button.
3. WHEN the Fullscreen_State changes, THE Game SHALL leave keyboard focus on the element that had focus before the change.
4. THE Fullscreen_Button in the Shared_Controls SHALL use the existing `control-button` styling, and the Fullscreen_Button in the System_Tray SHALL use the existing `taskbar__btn` styling.
5. THE Fullscreen_Button SHALL show a visible focus indicator using the existing `--focus` color.
6. THE Fullscreen_Button text SHALL have a contrast ratio of at least 4.5:1 against the Fullscreen_Button background in both states.
7. THE Fullscreen_Button SHALL contain text only, with no image files and no Microsoft product names, logos, icons, or branding.
8. THE Shared_Controls and the Taskbar SHALL fit inside the viewport with the added Fullscreen_Button at viewport sizes from 1280x720 to 1920x1080, in full screen and outside full screen.
9. THE Fullscreen_Button SHALL change state with no animation, so that Calm_Mode and reduced motion need no special case.

### Requirement 6: Escape key and existing dialogs

**User Story:** As a player in full screen, I want the Esc key to keep working in menus and dialogs as before.

#### Acceptance Criteria

1. THE Fullscreen_Toggle SHALL add no `keydown` listeners, so that the existing Escape handling of the Boot_Screen, the Start_Menu, the Unlock_Dialog, the Quest_Toast, the window move mode, and the "Reset game" confirmation stays unchanged.
2. WHEN the browser uses an Escape key press to leave full screen and does not deliver that key press to the page, THE Game SHALL update every Fullscreen_Button as in Requirement 3.2 and SHALL leave open menus, dialogs, and Quest_Toasts as they were.
3. WHEN the browser delivers an Escape key press to the page while the Fullscreen_State is `true`, THE existing Escape handlers SHALL run as they do outside full screen.

### Requirement 7: No effect on scares, Calm Mode, quests, or progress

**User Story:** As a maintainer, I want full screen to be a display setting only, so that the game rules stay the same.

#### Acceptance Criteria

1. THE Fullscreen_Toggle SHALL call neither `fireScare` nor any Scare_Gate function, and SHALL leave Calm_Mode unchanged.
2. WHEN the Fullscreen_State changes, THE Game SHALL leave the scare schedule, the Quest_Toast queue, open windows, and open dialogs unchanged.
3. THE Fullscreen_Toggle SHALL read and write nothing through the Progress_Store or localStorage, so that the saved progress stays at version 3 with the existing fixed key order.
4. WHEN the page loads, THE Game SHALL start with the browser's current Fullscreen_State and SHALL make no full screen request without a Fullscreen_Button activation.

### Requirement 8: Code structure and tests

**User Story:** As a developer, I want the full screen logic in one small tested module, so that it is easy to check without a browser.

#### Acceptance Criteria

1. THE Game SHALL place the Fullscreen_Toggle in `src/os/fullscreen.js` with no top-level browser references, so that `node --test` can import the module.
2. THE Fullscreen_Toggle SHALL take the document as an injectable option, so that tests use the fake DOM in `tests/fakeDom.js` or a small fake document.
3. THE Game SHALL keep every change to `src/os/controls.js`, `src/os/taskbar.js`, `src/os/startMenu.js`, `styles/controls.css`, and `styles/taskbar.css` additive, and SHALL keep their existing exports and behavior.
4. THE Test_Suite SHALL pass every existing test file without changes.
5. THE Test_Suite SHALL include a fast-check property test, with `numRuns` of at least 100, for the sync invariant of Requirement 3.6, using a fake document that can accept, reject, or exit full screen.
6. THE Test_Suite SHALL include a fast-check property test, with `numRuns` of at least 100, for the support check of Requirement 4.6.
7. THE Test_Suite SHALL include example-based tests for: entering and exiting on click, the label and `aria-pressed` in both states, the update after a browser-initiated exit, the ignored activation during a Pending_Request, the hidden button without Fullscreen_Support, the single announcement on a rejected request, the button order in the Shared_Controls and the System_Tray, and listener release on unmount and Taskbar destroy.
8. EACH property test SHALL be in its own file under `tests/`.

### Requirement 9: Documentation

**User Story:** As a maintainer or judge, I want the docs to match the game.

#### Acceptance Criteria

1. THE README SHALL describe the Full Screen button, where the button appears, that full screen is not saved across page loads, and that the button is hidden where the browser does not support full screen.
2. THE README file map SHALL list `src/os/fullscreen.js` and the new test files.
3. THE README credits section SHALL state that the Full Screen button adds no sound or image files.
4. THE `docs/manual-qa.md` file SHALL add manual checks for: entering and leaving full screen from the Boot_Screen, the Lock_Screen, the Start_Menu, and the System_Tray; leaving with the Esc key and with browser controls, with the button state updating; full screen staying on across screen changes and "Reset game"; the button hidden on a browser without full screen support or in a frame without permission; a rejected request announcing "Full screen is not available here."; keyboard-only use with Tab, Enter, and Space; screen reader reading the name "Full screen" and the pressed state; the Esc key in the Start_Menu, an Access Denied dialog, and a Quest_Toast while in full screen; and viewport sizes 1280x720 and 1920x1080.

## Out of Scope

Saving or auto-restoring full screen across page loads, a keyboard shortcut for full screen, detecting the browser's own full screen mode (for example F11, which does not set the document's fullscreen element), screen orientation lock, full screen for single windows or the Python editor, and any change to scares, Calm_Mode, quests, or the save format.
