# Requirements Document

## Introduction

This feature adds "fourth wall" scares to "Searching for the Developer That Doesn't Exist" (HalloWin). The scares reach a little outside the fake laptop: the browser tab title, the player's local time, the player's absence, and a cursor that is not theirs.

- **Tab_Title_Scare** (after Chapter 2, may repeat): while the page is hidden, the tab title reads "come back...". It goes back to the original title the moment the page is visible again.
- **File_Name_Glitch** (after Chapter 2, once per save): when the File_Explorer is visible and the player has been idle for 3 seconds, one unlocked row briefly shows the name "n_corvin", then its real name again. The row's accessible name never changes.
- **Late_Night_Message** (once per save): when the Desktop is shown between 00:00 and 03:59 local time, an n_corvin message toast says "Up late again? So was she."
- **Came_Back_Thought** (once per save): when the Desktop is shown at least 12 hours after the player was last seen, the thought "You came back. I knew you would." is queued. It is a Thought, not a scare.
- **Ghost_Cursor** (after Chapter 4, once per save, one retry): after 20 seconds of idle time on the Desktop, a faint cursor drawn in code drifts to `note.txt` and opens it. Afterwards the thought "I didn't click that." is queued.
- Saved progress moves to version 8 with two new fields, `shownScareIds` and `lastSeenAt`.

Phases 1 to 3, the ARG layer, the full screen toggle, Chapters 2 to 6 with the endings, the inner thoughts, the ending polish, and Python Notes are done. This feature reuses their modules and changes them only by adding to them:

- the Scare_Gate and Scare_Registry of `src/game/scares.js`: `createScareGate`, `canFire`, `isTyping`, `noteKeystroke`, `TYPING_WINDOW_MS` (3000), `registerScare`, and `fireScare`;
- the Atmosphere of `src/os/atmosphere.js`: its single toast slot, its message toast builder `buildMessageToast(senderName, message)`, `mountToast`, the retry rule of `requestScare`, `TOAST_TIMEOUT_MS` (8000), `CORVIN_SENDER` ("n_corvin"), `playNotifySound`, `onToastChange`, `isToastVisible`, `visibleToastKind`, `cancel`, and `destroy`;
- Calm_Mode from `src/os/controls.js` (`isCalmMode`, `onCalmModeChange`);
- the Thought_Catalog of `src/game/thoughts.js` (`THOUGHT_CATALOG`, `THOUGHT_IDS`, `THOUGHT_TRIGGERS`, `validateThought`, `catchUpHolds`, `catchUpIds`), the Thought_Engine of `src/game/thoughtEngine.js` (`reduceThought`, `stepThought`, `THOUGHT_DELAY_MS`), and the Thought_Bubble of `src/os/thoughtBubble.js` (`installThoughtBubble`);
- the Desktop of `src/os/desktop.js` (`mountDesktop`): its hooks (`fireHook`, `onDesktopShown` through `markShown`, `onDialogOpen`, `onDialogClose`, `onEndingChosen`), `openFile`, `openApp`, `desktopDialogOpen`, the injected clock `opts.now`, the visibility options `opts.isHidden` and `opts.onVisibilityChange`, `prefersReducedMotion`, `getProgress`, `toastHost`, and `destroy`;
- the Window_Manager (`src/os/windowManager.js`, `src/os/windowModel.js`), whose window state has `minimized`;
- the File_Explorer `renderExplorer` of `src/apps/explorer.js`, whose rows carry `data-file-id`, an `aria-label` of the form "<name>, <status>", and an `aria-hidden` name span with the class `explorer__name`;
- the Ending_Reducer `createEndingState` and `reduceEnding` of `src/game/ending.js`;
- the Progress_Store of `src/game/progress.js`: `PROGRESS_VERSION`, `PROGRESS_KEYS`, `defaultProgress`, `migrateProgress`, `mergeProgress`, `updateProgress`, `isCurrentProgress`, `serializeProgress`, `deserializeProgress`, and `resetProgressObject`.

These existing behaviors change on purpose. They are the only non-additive changes:

- `PROGRESS_VERSION` goes from 7 to 8. `PROGRESS_KEYS` gains `shownScareIds` and `lastSeenAt`, in that order, directly after `shownThoughtIds`. Version 7 saves become older saves that migrate.
- The Thought_Catalog gains two Trigger_Thoughts, `t-cameback` and `t-ghostcursor`, appended after `t-choice`. `THOUGHT_TRIGGERS` gains two trigger types, `cameBack` and `ghostCursorOpened`. The twelve existing Thoughts keep their ids, order, triggers, Leaders, levels, and texts.
- `catchUpHolds` returns `false` for the two new Thoughts, so `catchUpIds` and the Desktop_Shown_Event catch-up walk of the Thought_Engine never offer them.

The project rules in `.kiro/steering/project-rules.md` apply:

- No Microsoft logos, names, or branding. Original assets only. The Ghost_Cursor is an original shape drawn in code, and not the system arrow.
- No scares while the player is typing. Calm_Mode disables every scare. Every Fourth_Wall_Scare goes through the Scare_Gate.
- Progress is saved in localStorage, with "Reset game".
- Murder is only implied. Nothing is graphic, and no text makes an explicit threat.
- No new sound, image, or font files. Credits stay in the README.
- File layout: `src/os/` holds the shell modules, `src/game/` holds pure game logic, `styles/` holds the CSS partials, and `tests/` holds the tests.

Strings shown in double quotes in this document are exact, user-facing text. Names marked "proposed" may change during design without changing the rest of the criterion.

### Findings from the codebase that shape these requirements

- **`src/main.js` cannot gain an import.** `tests/pythonNotes.wiring.test.js` ("src/main.js keeps its exported names and imports") pins every import statement of `src/main.js`, with its bindings. The user's rule allows existing test edits only for the version bump and the two new Thoughts, so `src/main.js` keeps every import statement as it is. `src/main.js` may still pass new options to `mountRealDesktop` and forward new Desktop hooks, because the wiring checks in `tests/chapters.static.test.js`, `tests/late.static.test.js`, `tests/endingPolish.static.test.js`, and `tests/thoughts.wiring.test.js` check only that named options exist. The Fourth_Wall shell is therefore imported by `src/os/desktop.js` and installed by `mountDesktop` (Requirement 9).
- **`src/game/progress.js` keeps importing only `./quests.js` and `./thoughts.js`.** `tests/imports.test.js` and `tests/thoughts.wiring.test.js` check exactly that set. The Scare_Id list that the Progress_Store needs for cleaning `shownScareIds` is therefore a frozen export of `src/game/progress.js` itself (proposed name `SCARE_IDS`), and the pure Fourth_Wall_Rules module reads it from there.
- **Import rules of the thought modules stay.** `src/game/thoughts.js` imports nothing, `src/game/thoughtEngine.js` imports only `./thoughts.js`, `src/os/thoughtBubble.js` imports only the engine, the catalog, `progress.js`, and `liveRegion.js`, and the Thought_Bubble never names `canFire`, `fireScare`, `registerScare`, or `noteKeystroke` (`tests/thoughts.wiring.test.js`). Only `src/main.js` may import `src/os/thoughtBubble.js` and `src/os/questNotifier.js`. The Fourth_Wall reaches the Thought system only through new Desktop hooks that `src/main.js` forwards to its existing `think(...)` function.
- **Existing Desktop tests must not see the new behavior.** Many tests mount the real Desktop with the real clock (`new Date()` when `opts.now` is missing) and pin the exact list of hooks fired (`tests/desktop.quests.test.js`, `tests/desktop.chapters.test.js`, `tests/lateChapters.flow.test.js`). A Late_Night_Message tied to the real clock would make these tests depend on the time of day. The Fourth_Wall therefore runs only when `mountDesktop` receives an explicit opt-in option, which only `src/main.js` and the new tests pass (Requirement 9.1, Requirement 9.2).
- **The Scare_Gate knows nothing about dialogs or endings.** `canFire()` checks only Calm_Mode and the typing window. Adding dialog and ending checks to the gate would change the existing scares, which is out of scope. The extra Fourth_Wall_Block (Desktop_Dialog open, Ending_Sequence active) applies to the Fourth_Wall_Scares only.
- **Ending_Sequence phases.** The Ending_Reducer phases are `idle`, `choice`, `aTyping`, `aWaitCredits`, `aToast`, `aTitle`, `aContinue`, `bSignIn`, `bScreen`, and `destroyed`. The sequence "from the ending choice until Continue or Try again" is every phase from `aTyping` through `aContinue`, and `bSignIn` and `bScreen`. While the phase is `choice`, the Ending_Choice_Dialog is open, which is a Desktop_Dialog.
- **Desktop_Dialogs.** `desktopDialogOpen()` in `src/os/desktop.js` is true while `activeDialog` (the Puzzle_Dialog, a Not_Available_Dialog, or the Ending_Choice_Dialog), the Ending_B_Screen, or the Title_Card exists.
- **Two existing thought tests read the catalog size or its trigger types.** `tests/thoughts.catalog.test.js` compares `THOUGHT_CATALOG` with a literal twelve-entry table and checks the length 12. `tests/thoughts.content.test.js` accepts only `desktopShown`, `diaryOpenedAfterSolve`, and `fileOpenedAfterSolve` with a reward file id in `isSafeTrigger`. `tests/thoughts.catchUp.test.js` compares the twelve Thoughts_Window lines of a migrated level 6 save with `THOUGHT_CATALOG.map((t) => t.text)`. These are the only edits the two new Thoughts need (Requirement 13.4).
- **Tests that read the catalog dynamically pass unchanged.** `tests/thoughts.validate.property.test.js` reads `THOUGHT_TRIGGERS` and the catalog. `tests/thoughts.file.test.js` ("the Thoughts_Window can list all twelve Thoughts") compares with `THOUGHT_CATALOG` itself. `tests/thoughts.once.property.test.js`, `tests/thoughts.order.property.test.js`, and `tests/thoughts.catchUp.property.test.js` keep their own twelve-id lists and never send the new event types, and the new Thoughts never catch up.
- **The version bump touches many progress tests.** The tests that read `PROGRESS_VERSION`, `PROGRESS_KEYS`, or the literal 7 are listed in Requirement 13.3. Generators of valid current-version Progress built with `fc.record` would produce invalid version 8 Progress without the two new fields, so they gain them.
- **Answer and word rules.** The new Thought texts contain no Answer_Code and no later Answer_Text by their levels (`t-cameback` level 0, `t-ghostcursor` level 4), no Brand_Words, Dark_Words, or Thought_Threat_Words, no key names, and neither "F12" nor "console". `tests/thoughts.content.test.js` scans every string export of `src/os/atmosphere.js` for "F12" and "console", so the new Atmosphere strings avoid both. `tests/story.changes.test.js` bans "debugger", "outerWidth", and "outerHeight" in every file under `src/`.
- **Known assets.** When this spec was written, `assets/` held these ten files: `assets/fonts/.gitkeep`, `assets/images/.gitkeep`, `assets/sounds/.gitkeep`, `assets/images/hallowin-logo.svg`, `assets/images/mira-avatar.svg`, `assets/images/team-blank.svg`, `assets/images/team-daniel.svg`, `assets/images/team-iris.svg`, `assets/images/team-tomas.svg`, and `assets/images/wallpaper.svg`. The static check only verifies that paths referenced by the files this feature adds or changes are among them. It does not check what `assets/` contains, because later features may add assets.
- **Original title.** `index.html` sets the title "Searching for the Developer That Doesn't Exist". No module under `src/` writes `document.title` today.

### Resolved ambiguities and assumptions

1. **"Fires at most once per save."** A once-only scare counts as fired when its effect starts: the File_Name_Glitch when the name swap happens, the Late_Night_Message when its toast mounts, and the Ghost_Cursor when it calls `openFile("note.txt")`. Its Scare_Id is then saved in `shownScareIds`. A request that the Scare_Gate or the Fourth_Wall_Block drops records nothing, so the scare may start on a later opportunity.
2. **The Tab_Title_Scare records nothing.** It may repeat, so it has no Scare_Id and never appears in `shownScareIds`.
3. **"May retry once" (Ghost_Cursor).** A Ghost_Attempt that ends without opening `note.txt` (player input, Calm_Mode, a Desktop_Dialog, an Ending_Sequence, or a hidden page) is a cancelled attempt. It is not saved and does not count as fired. After one cancelled attempt, the Ghost_Cursor may start exactly one more Ghost_Attempt for the same Desktop, after another full Ghost_Idle_Time. After two cancelled attempts, the Ghost_Cursor starts no more attempts for that Desktop. The attempt count is kept in memory only, so a page load or a new Desktop starts with a fresh count of two. A gate check that blocks a start is not an attempt.
4. **"About 400 ms" and "about 2 seconds".** The Fourth_Wall uses exact constants with injected timers: Glitch_Duration 400 ms, Drift_Time 2000 ms, Ghost_Pause 500 ms, and Reduced_Wait 1000 ms. Tests check them exactly with fake timers. In a real browser, timer delivery may run late, which is acceptable.
5. **"On load" for `lastSeenAt`.** The Fourth_Wall is part of the Desktop, so "on load" means when the Fourth_Wall is installed for a new Desktop (each page load that reaches the Desktop, and the Desktop mounted after the tutorial). `lastSeenAt` is also saved each time the page becomes hidden while a Desktop exists. Previous_Seen_At is read from the stored progress before the install-time save.
6. **Thoughts versus scares in Calm_Mode.** The Came_Back_Thought and the Ghost_Cursor_Thought are Thoughts. They use the Thought_Bubble's existing holds and show in Calm_Mode, like every Thought. The Came_Back_Thought needs no scare and bypasses the Scare_Gate. The Ghost_Cursor_Thought follows a scare, so it is only offered after a Ghost_Cursor that ran outside Calm_Mode. Once offered, it shows even if Calm_Mode turns on before its bubble starts.
7. **No retroactive Thoughts.** `t-cameback` and `t-ghostcursor` are Trigger_Thoughts with their own trigger events. Migration, `catchUpIds`, and the Desktop_Shown_Event catch-up walk never offer them. A queued `t-cameback` or `t-ghostcursor` that is lost to a reload before its bubble starts is not offered again by catch-up.
8. **Migrated saves and scares.** A migrated save starts with `shownScareIds: []` and `lastSeenAt: null`. Returning players may therefore see each once-only scare once. With `lastSeenAt: null`, the first Desktop after migration offers no Came_Back_Thought.
9. **Which row glitches.** The File_Name_Glitch picks one row among the unlocked Explorer_Rows with the injected Random_Source (default `Math.random`).
10. **Idle time.** Idle time is time without Player_Input while the page is visible, no Desktop_Dialog is open, and no Ending_Sequence is active. It starts again at install, at each Player_Input, when the page becomes visible, when a Desktop_Dialog closes, and when an Ending_Sequence ends.
11. **Late night while hidden or busy.** The Late_Night_Message is checked only at the Desktop_Shown_Event. If the page is hidden, a Desktop_Dialog is open, an Ending_Sequence is active, or another Atmosphere Toast is visible at the moment it would mount, it is dropped and not recorded. It may show at a later Desktop_Shown_Event inside the Late_Night_Window.

## Glossary

- **Game**: The whole HalloWin browser application.
- **Desktop**: The desktop screen created by `mountDesktop` in `src/os/desktop.js`.
- **Session_Progress**: The Desktop's in-memory progress copy, returned by `desktop.getProgress()`.
- **Desktop_Shown_Event**: The existing moment the Desktop becomes visible, reported once per Desktop through `markShown()` and the `onDesktopShown` hook.
- **Desktop_Dialog**: The Puzzle_Dialog, a Not_Available_Dialog, the Ending_Choice_Dialog, the Ending_B_Screen, or the Title_Card. A Desktop_Dialog is open exactly while `desktopDialogOpen()` in `src/os/desktop.js` returns `true`.
- **Puzzle_Dialog**: The existing shared puzzle dialog (`openPuzzleDialog` in `src/game/puzzleDialog.js`).
- **Not_Available_Dialog**: The existing Desktop dialog with the title "Not available yet", built on the shared Unlock_Dialog (`openUnlockDialog` in `src/game/unlockDialog.js`).
- **Ending_Choice_Dialog**: The existing dialog of `send_evidence.exe` with "Send the evidence" and "Close the laptop".
- **Ending_B_Screen**: The existing full screen clock shown by Ending_B.
- **Title_Card**: The existing black card of Ending_A with the game title, "She does.", and Continue.
- **Ending_Reducer**: The existing pure reducer `reduceEnding` with the state from `createEndingState` in `src/game/ending.js`.
- **Ending_Sequence**: The span in which the Desktop's Ending_Reducer phase is one of `aTyping`, `aWaitCredits`, `aToast`, `aTitle`, `aContinue`, `bSignIn`, or `bScreen`. It starts with an ending choice and ends with Continue on the Title_Card, "Try again" or Escape on the Ending_B_Screen, or the Desktop's destroy.
- **Window_Manager**: The existing modules `src/os/windowManager.js` and `src/os/windowModel.js`.
- **File_Explorer**: The existing app of `src/apps/explorer.js`, shown in the Explorer_Window.
- **Explorer_Window**: The File_Explorer window with the window id `app:explorer`.
- **Explorer_Visible**: The state in which the Explorer_Window exists in the Window_Manager state, its `minimized` is `false`, and the page is not hidden.
- **Explorer_Row**: One row element of the File_Explorer list, with the role `option`, a `data-file-id`, and an `aria-label` of the form "<name>, <status>".
- **Row_Name**: The `aria-hidden` span with the class `explorer__name` inside an Explorer_Row. It shows the file name.
- **Accessible_Name**: The `aria-label` of an Explorer_Row.
- **Explorer_Icon**: The Desktop icon element with `data-app-id="explorer"`.
- **Work_Area**: The viewport minus the Taskbar (`TASKBAR_HEIGHT`, 48 pixels).
- **Scare_Gate**: The existing gate from `createScareGate` in `src/game/scares.js`, installed by `src/main.js` with `setScareGate`. `canFire()` is `true` only outside Calm_Mode and outside the Typing_Window.
- **Scare_Registry**: The existing `registerScare` and `fireScare` of `src/game/scares.js`. `fireScare(name)` runs a registered effect only when the installed Scare_Gate allows it, and returns whether the effect ran.
- **Typing_Window**: The existing 3000 ms (`TYPING_WINDOW_MS`) after each keystroke noted by `noteKeystroke`, during which `isTyping()` returns `true`.
- **Calm_Mode**: The existing player setting that disables every scare, read through `isCalmMode` and `onCalmModeChange` of `src/os/controls.js`.
- **Reduced_Motion**: The browser state where `prefers-reduced-motion: reduce` matches, read by the Desktop's `prefersReducedMotion()`.
- **Atmosphere**: The existing module `src/os/atmosphere.js` and the object returned by `installAtmosphere`.
- **Atmosphere_Slot**: The Atmosphere's single toast slot. At most one Atmosphere Toast exists at a time.
- **Message_Toast**: A toast built by the Atmosphere's `buildMessageToast(senderName, message)`: role `group`, the name "Message from <sender>", the sender above the message, and a Close button.
- **Live_Region**: The existing shared `#live-region` element, reached through the `announce` function.
- **Quest_Notifier**: The existing `installQuestNotifier` of `src/os/questNotifier.js`, which holds Quest_Toasts while an Atmosphere Toast is visible.
- **Thought**: One entry of the Thought_Catalog.
- **Thought_Catalog**: The existing frozen `THOUGHT_CATALOG` in `src/game/thoughts.js`.
- **Trigger_Thought**: A Thought with a `trigger` and no `after`.
- **Thought_Engine**: The existing pure reducer of `src/game/thoughtEngine.js`.
- **Thought_Bubble**: The existing shell `installThoughtBubble` of `src/os/thoughtBubble.js`, installed by `src/main.js` and reached through its `think(event)` function.
- **Thoughts_Window**: The existing window of `thoughts.txt`, which lists the shown Thoughts.
- **Catch_Up_Ids**: The existing result of `catchUpIds(progress)` in `src/game/thoughts.js`.
- **Came_Back_Thought**: The new Thought `t-cameback`.
- **Ghost_Cursor_Thought**: The new Thought `t-ghostcursor`.
- **Progress_Store**: The existing module `src/game/progress.js`.
- **Chapter_Level**: The existing `chapterLevel` rule of `src/game/files.js`: the largest N from 0 to 6 such that `chapter1Complete` to `chapterNComplete` all read as exactly `true`.
- **Clock**: The Desktop's injected clock `opts.now`, read through the Desktop's `clock()` helper, which falls back to `new Date()`.
- **Local_Hour**: The `getHours()` value of the Clock's Date, in the player's local time zone.
- **Page_Hidden**: The state in which the Desktop's visibility source (`opts.isHidden`, default `document.visibilityState === "hidden"`) reports a hidden page. Changes arrive through `opts.onVisibilityChange` (default: the `visibilitychange` event).
- **Player_Input**: A `keydown`, `pointerdown`, `pointermove`, `mousedown`, `mousemove`, `wheel`, or `touchstart` event that reaches the document.
- **Idle_Time**: The time since the latest Idle_Reset while the page is not Page_Hidden, no Desktop_Dialog is open, and no Ending_Sequence is active.
- **Idle_Reset**: The Fourth_Wall install, a Player_Input, the page becoming visible, a Desktop_Dialog closing, or an Ending_Sequence ending.
- **Fourth_Wall**: The new shell module (proposed path `src/os/fourthWall.js`, proposed export `installFourthWall`) that runs the Fourth_Wall_Scares and the Came_Back check for one Desktop.
- **Fourth_Wall_Rules**: The new pure module (proposed path `src/game/fourthWallRules.js`) with the constants and decision functions of this feature: no DOM, storage, or timers.
- **Fourth_Wall_Scare**: The Tab_Title_Scare, the File_Name_Glitch, the Late_Night_Message, or the Ghost_Cursor.
- **Once_Only_Scare**: The File_Name_Glitch, the Late_Night_Message, or the Ghost_Cursor.
- **Fourth_Wall_Block**: The state in which a Desktop_Dialog is open or an Ending_Sequence is active.
- **Scare_Id**: The id of a Once_Only_Scare: `fileGlitch` (File_Name_Glitch), `lateNight` (Late_Night_Message), or `ghostCursor` (Ghost_Cursor). The frozen ordered list is `SCARE_IDS` (proposed name) in `src/game/progress.js`. Each Scare_Id is also the name the scare is registered under in the Scare_Registry.
- **Shown_Scare_Ids**: The `shownScareIds` field of Progress: the Scare_Ids of Once_Only_Scares that have started, in start order.
- **Session_Scare_Ids**: The Fourth_Wall's in-memory Shown_Scare_Ids: the stored Shown_Scare_Ids read at install, plus every Scare_Id started by this Fourth_Wall.
- **Tab_Title_Scare**: The scare that sets the document title to the Come_Back_Title while the page is hidden. It is registered in the Scare_Registry under the name `tabTitle` (proposed).
- **Come_Back_Title**: The exact text "come back..." (three ASCII full stops).
- **Original_Title**: The document title read at the moment the Tab_Title_Scare sets the Come_Back_Title.
- **File_Name_Glitch**: The scare that shows the Glitch_Name in one Row_Name for the Glitch_Duration.
- **Glitch_Name**: The exact text "n_corvin".
- **Glitch_Idle_Time**: 3000 ms of Idle_Time.
- **Glitch_Duration**: 400 ms.
- **Late_Night_Message**: The Message_Toast from "n_corvin" with the exact message "Up late again? So was she.", in the Atmosphere_Slot.
- **Late_Night_Window**: Local_Hour values 0, 1, 2, and 3, that is 00:00:00.000 to 03:59:59.999 local time.
- **Previous_Seen_At**: The `lastSeenAt` value read from the stored progress when the Fourth_Wall is installed, before the Fourth_Wall saves; `null` when missing, invalid, or unreadable.
- **Absence_Threshold**: 12 hours, 43,200,000 ms.
- **Ghost_Cursor**: The scare in which a Ghost_Cursor_Element drifts to the Ghost_Target and the Fourth_Wall then opens `note.txt`.
- **Ghost_Cursor_Element**: The original faint cursor shape drawn in code (inline SVG or CSS shapes) that the Ghost_Cursor shows.
- **Ghost_Attempt**: One run of the Ghost_Cursor, from the moment the Ghost_Cursor_Element appears until `note.txt` opens or the run is cancelled.
- **Ghost_Target**: The Explorer_Row with `data-file-id="note.txt"` while Explorer_Visible holds and that row exists, otherwise the Explorer_Icon.
- **Ghost_Idle_Time**: 20,000 ms of Idle_Time.
- **Drift_Time**: 2000 ms, the time the Ghost_Cursor_Element takes from its start point to the Ghost_Target.
- **Ghost_Pause**: 500 ms, the wait at the Ghost_Target before `note.txt` opens.
- **Reduced_Wait**: 1000 ms, the wait at the Ghost_Target under Reduced_Motion before `note.txt` opens.
- **Random_Source**: An injected function returning a number in [0, 1), default `Math.random`.
- **Brand_Words**: The list in `tests/thoughts.content.test.js`: "microsoft", "windows", "outlook", "edge", "cortana", "office", "teams", "bing", "xbox", "onedrive", "skype", "copilot", "msn", "notepad".
- **Dark_Words**: `DARK_WORDS` of `tests/quests.test.js`, as copied in `tests/thoughts.content.test.js`.
- **Threat_Words**: `THREAT_WORDS` of `tests/quests.chapters.test.js`: "threat", "hurt", "revenge", "punish", "warn", "watching", "hunt".
- **Known_Assets**: The ten files under `assets/` listed in "Findings from the codebase".
- **Test_Suite**: The automated tests under `tests/`, run with `npm test` (`node --test`).

## Requirements

### Requirement 1: Shared rules for every Fourth_Wall_Scare

**User Story:** As a player, I want the new scares to respect Calm Mode, my typing, open dialogs, and the endings, so that they never get in my way.

#### Acceptance Criteria

1. THE Fourth_Wall SHALL start each Fourth_Wall_Scare effect only from inside its Scare_Registry effect, after `fireScare` for its registered name ran that effect.
2. WHILE Calm_Mode is on, THE Fourth_Wall SHALL keep every Fourth_Wall_Scare from starting.
3. WHILE the Scare_Gate's `isTyping()` returns `true`, THE Fourth_Wall SHALL keep every Fourth_Wall_Scare from starting.
4. WHILE a Desktop_Dialog is open, THE Fourth_Wall SHALL keep every Fourth_Wall_Scare from starting.
5. WHILE an Ending_Sequence is active, THE Fourth_Wall SHALL keep every Fourth_Wall_Scare from starting.
6. IF the Scare_Gate allows a Fourth_Wall_Scare while the Fourth_Wall_Block holds, THEN THE Fourth_Wall SHALL drop that start without any visible effect and without recording a Scare_Id.
7. THE Fourth_Wall SHALL register its Player_Input listeners as passive listeners that never call `preventDefault`, `stopPropagation`, or `stopImmediatePropagation`, so that every Player_Input reaches the Game unchanged and without delay.
8. THE Fourth_Wall SHALL limit its reads of device and browser information to the Clock and the page visibility state.
9. THE Fourth_Wall SHALL access no camera, microphone, location, clipboard, file picker, notification permission, pointer lock, pointer capture, user name, or developer-tools detection.
10. WHEN a Once_Only_Scare starts, THE Fourth_Wall SHALL add its Scare_Id to the Session_Scare_Ids and save the patch `{ shownScareIds: [<Scare_Id>] }` through `updateProgress` before the start returns.
11. WHILE a Scare_Id is in the Session_Scare_Ids, THE Fourth_Wall SHALL keep that Once_Only_Scare from starting.
12. IF the save of Requirement 1.10 throws or fails, THEN THE Fourth_Wall SHALL keep the Scare_Id in the Session_Scare_Ids and continue running.
13. THE Fourth_Wall_Scares that show a toast SHALL use the Atmosphere_Slot, so that no two Atmosphere Toasts are visible at once.
14. THE Quest_Notifier and the Thought_Bubble SHALL keep their existing hold rules unchanged.
15. THE existing Wallpaper_Scare, Corvin_Message_Toast, Corvin_Second_Toast, Sign_In_Toast, and Mira_Toast SHALL keep their texts, timing, gate use, and DOM unchanged, and `createScareGate`, `canFire`, `isTyping`, `noteKeystroke`, `TYPING_WINDOW_MS`, `registerScare`, `fireScare`, `setScareGate`, and `clearScares` SHALL keep their behavior unchanged.

### Requirement 2: Tab_Title_Scare

**User Story:** As a player who switches tabs after Chapter 2, I want the tab to ask me to come back, so that the game seems to notice me leaving.

#### Acceptance Criteria

1. WHEN the page becomes hidden while the Chapter_Level of the Session_Progress is at least 2, THE Fourth_Wall SHALL call `fireScare` for the Tab_Title_Scare.
2. WHEN the Tab_Title_Scare effect runs, THE Fourth_Wall SHALL store the current document title as the Original_Title and set the document title to the Come_Back_Title.
3. WHEN the page becomes visible while the document title is the Come_Back_Title set by the Fourth_Wall, THE Fourth_Wall SHALL set the document title to the Original_Title within the same visibility event handler.
4. WHILE the Chapter_Level of the Session_Progress is below 2, THE Fourth_Wall SHALL leave the document title unchanged.
5. IF the page becomes hidden while the Come_Back_Title is already set, THEN THE Fourth_Wall SHALL keep the stored Original_Title.
6. WHEN Calm_Mode turns on while the Come_Back_Title is set, THE Fourth_Wall SHALL set the document title to the Original_Title at once.
7. WHEN the Fourth_Wall is destroyed, including through "Reset game", THE Fourth_Wall SHALL set the document title to the Original_Title if the Come_Back_Title is set.
8. THE Tab_Title_Scare SHALL be allowed to start again at every later hidden transition that meets Requirement 2.1 and Requirement 1.
9. THE Tab_Title_Scare SHALL record nothing in the Shown_Scare_Ids and SHALL save nothing.
10. THE Fourth_Wall SHALL announce nothing through the Live_Region for the Tab_Title_Scare.
11. WHILE the page is visible, THE document title SHALL equal the Original_Title whenever the Fourth_Wall has changed the title before.

### Requirement 3: File_Name_Glitch

**User Story:** As a player looking at the File Explorer after Chapter 2, I want a file name to flicker into "n_corvin" for a moment, so that I wonder whether I saw it.

#### Acceptance Criteria

1. WHEN the Idle_Time reaches the Glitch_Idle_Time while Explorer_Visible holds, the Chapter_Level of the Session_Progress is at least 2, and `fileGlitch` is not in the Session_Scare_Ids, THE Fourth_Wall SHALL call `fireScare("fileGlitch")`.
2. WHEN the File_Name_Glitch effect runs, THE Fourth_Wall SHALL pick one Explorer_Row whose status is `unlocked` with the Random_Source and set the text of its Row_Name to the Glitch_Name.
3. WHEN the Glitch_Duration has passed since the swap of Requirement 3.2, THE Fourth_Wall SHALL set the Row_Name text back to the file name.
4. WHILE the File_Name_Glitch is showing, THE Explorer_Row SHALL keep its Accessible_Name, its `aria-hidden` Row_Name, its status text, its tab order, its selection, its focus, and its click, double-click, and key handlers unchanged.
5. THE Fourth_Wall SHALL announce nothing through the Live_Region for the File_Name_Glitch.
6. WHERE Reduced_Motion is off, THE Fourth_Wall SHALL show the Glitch_Name with a flicker animation (proposed class `explorer__name--glitch`) that lasts at most the Glitch_Duration and flashes at most three times in any one second.
7. WHERE Reduced_Motion is on, THE Fourth_Wall SHALL swap the Row_Name text instantly, with no flicker animation, and swap the text back instantly after the Glitch_Duration.
8. IF the Explorer_Window closes or the File_Explorer renders its rows again during the File_Name_Glitch, THEN THE Fourth_Wall SHALL end the File_Name_Glitch with every Row_Name showing its file name.
9. WHEN Calm_Mode turns on, a Desktop_Dialog opens, an Ending_Sequence starts, or the Fourth_Wall is destroyed during the File_Name_Glitch, THE Fourth_Wall SHALL set the Row_Name text back to the file name at once and remove the flicker class.
10. WHEN the File_Name_Glitch starts, THE Fourth_Wall SHALL record `fileGlitch` by Requirement 1.10.
11. IF no Explorer_Row is unlocked when the effect runs, THEN THE Fourth_Wall SHALL show nothing and record nothing.

### Requirement 4: Late_Night_Message

**User Story:** As a player who opens the laptop after midnight, I want n_corvin to remark on the hour, so that the game feels aware of my real night.

#### Acceptance Criteria

1. WHEN the Desktop_Shown_Event occurs, the Local_Hour of the Clock is in the Late_Night_Window, and `lateNight` is not in the Session_Scare_Ids, THE Desktop SHALL request the Late_Night_Message from the Atmosphere through a new Desktop option (proposed `requestLateNightMessage`) that `src/main.js` forwards to a new Atmosphere method (proposed `requestLateNightMessage`).
2. WHILE the Local_Hour of the Clock is outside the Late_Night_Window, THE Desktop SHALL make no Late_Night_Message request.
3. THE Atmosphere SHALL register the Late_Night_Message in the Scare_Registry under the name `lateNight` and request the Late_Night_Message through its existing `requestScare` rule: fire now, and if the Scare_Gate blocks, try exactly once more after `RETRY_DELAY_MS`.
4. WHEN the Late_Night_Message effect runs, THE Atmosphere SHALL mount a Message_Toast built by `buildMessageToast(CORVIN_SENDER, "Up late again? So was she.")` into the Atmosphere_Slot through `mountToast`.
5. WHEN the Late_Night_Message mounts, THE Atmosphere SHALL announce "n_corvin: Up late again? So was she." exactly once through the Live_Region, play the notification sound once through `playNotifySound`, close the toast after `TOAST_TIMEOUT_MS` (8000 ms), report it through `onToastChange(true)`, and report `lateNight` from `visibleToastKind()`.
6. THE Late_Night_Message SHALL leave the wallpaper dimming unchanged.
7. IF Page_Hidden holds, the Fourth_Wall_Block holds, or another Atmosphere Toast is visible at the moment the Late_Night_Message effect runs, THEN THE Atmosphere SHALL drop the Late_Night_Message without mounting a toast, announcing, playing a sound, or recording a Scare_Id.
8. WHEN the Late_Night_Message mounts, THE Fourth_Wall SHALL record `lateNight` by Requirement 1.10.
9. THE Late_Night_Message SHALL close by its Close button, by its timeout, by `cancel()`, when Calm_Mode turns on, and on `destroy()`, exactly like the existing Corvin_Message_Toast.
10. WHEN an ending is chosen, THE existing `atmosphere.cancel()` call in the `onEndingChosen` callback of `src/main.js` SHALL also clear a pending Late_Night_Message retry.
11. THE Late_Night_Message SHALL read only the Local_Hour of the Clock to decide the Late_Night_Window.

### Requirement 5: lastSeenAt and the Came_Back_Thought

**User Story:** As a returning player, I want the game to notice that I came back after a long time, so that it feels like it waited for me.

#### Acceptance Criteria

1. WHEN the Fourth_Wall is installed, THE Fourth_Wall SHALL read the Previous_Seen_At from the stored progress and then save the patch `{ lastSeenAt: <Clock time in ms> }` through `updateProgress`.
2. WHEN the page becomes hidden while the Fourth_Wall is installed, THE Fourth_Wall SHALL save the patch `{ lastSeenAt: <Clock time in ms> }` through `updateProgress`, whatever the Calm_Mode, the Chapter_Level, the typing state, or the Fourth_Wall_Block.
3. WHEN the Desktop_Shown_Event occurs and the Previous_Seen_At is a finite number and the Clock time minus the Previous_Seen_At is at least the Absence_Threshold, THE Desktop SHALL fire a new hook (proposed `onCameBack`) exactly once for that Desktop, after the `onDesktopShown` hook.
4. IF the Previous_Seen_At is `null`, or the Clock time minus the Previous_Seen_At is less than the Absence_Threshold, THEN THE Desktop SHALL leave the hook of Requirement 5.3 unfired.
5. WHEN the hook of Requirement 5.3 fires, `src/main.js` SHALL call `think({ type: "cameBack" })` and no `notify(...)`.
6. THE Came_Back_Thought SHALL bypass the Scare_Gate and the Fourth_Wall_Block, and SHALL show under Calm_Mode with the Thought_Bubble's existing instant show.
7. THE Came_Back_Thought SHALL follow the existing Thought rules: the Thought_Delay, the Thought_Holds, at most one bubble per save, and a line in the Thoughts_Window once shown.
8. IF a save of Requirement 5.1 or Requirement 5.2 throws or fails, THEN THE Fourth_Wall SHALL continue running and keep the Previous_Seen_At it read.
9. THE Fourth_Wall SHALL use the Previous_Seen_At read at install for the whole life of that Desktop, so that its own install-time save never hides the absence.

### Requirement 6: Ghost_Cursor

**User Story:** As a player who stops moving after Chapter 4, I want a faint cursor that is not mine to open Mira's note, so that the laptop seems to act on its own without taking my real pointer.

#### Acceptance Criteria

1. WHEN the Idle_Time reaches the Ghost_Idle_Time while the Chapter_Level of the Session_Progress is at least 4, `ghostCursor` is not in the Session_Scare_Ids, and fewer than two Ghost_Attempts of this Desktop were cancelled, THE Fourth_Wall SHALL call `fireScare("ghostCursor")`.
2. WHEN the Ghost_Cursor effect runs, THE Fourth_Wall SHALL start a Ghost_Attempt: it SHALL add one Ghost_Cursor_Element to the Desktop with `aria-hidden="true"`, no tab stop, and `pointer-events: none`.
3. WHERE Reduced_Motion is off, THE Ghost_Cursor_Element SHALL appear at a point on the edge of the Work_Area chosen with the Random_Source and move to the center of the Ghost_Target over the Drift_Time.
4. WHERE Reduced_Motion is off, WHEN the Ghost_Cursor_Element reaches the Ghost_Target, THE Fourth_Wall SHALL wait the Ghost_Pause and then call the Desktop's `openFile("note.txt")`.
5. WHERE Reduced_Motion is on, THE Ghost_Cursor_Element SHALL appear at the center of the Ghost_Target with no movement, and THE Fourth_Wall SHALL call `openFile("note.txt")` after the Reduced_Wait.
6. WHEN the Fourth_Wall calls `openFile("note.txt")` for a Ghost_Attempt, THE Fourth_Wall SHALL remove the Ghost_Cursor_Element, record `ghostCursor` by Requirement 1.10, and fire a new Desktop hook (proposed `onGhostCursorOpened`) once.
7. WHEN the hook of Requirement 6.6 fires, `src/main.js` SHALL call `think({ type: "ghostCursorOpened" })` and no `notify(...)`.
8. IF a Player_Input arrives during a Ghost_Attempt, THEN THE Fourth_Wall SHALL remove the Ghost_Cursor_Element and clear every timer of that Ghost_Attempt in the same event handler, and SHALL open no window for that Ghost_Attempt.
9. IF Calm_Mode turns on, the page becomes hidden, a Desktop_Dialog opens, an Ending_Sequence starts, or the Fourth_Wall is destroyed during a Ghost_Attempt, THEN THE Fourth_Wall SHALL end that Ghost_Attempt as in Requirement 6.8.
10. WHEN a Ghost_Attempt ends by Requirement 6.8 or Requirement 6.9, THE Fourth_Wall SHALL count it as one cancelled attempt for this Desktop, record no Scare_Id, save nothing, and fire no hook.
11. WHEN one Ghost_Attempt of this Desktop was cancelled, THE Fourth_Wall SHALL allow exactly one more Ghost_Attempt, started only by Requirement 6.1 after a new full Ghost_Idle_Time.
12. WHILE two Ghost_Attempts of this Desktop were cancelled, THE Fourth_Wall SHALL start no further Ghost_Attempt for this Desktop.
13. THE Fourth_Wall SHALL leave the real pointer unchanged: it SHALL request no pointer lock, set no pointer capture, change no CSS `cursor` value, and dispatch no synthetic pointer, mouse, keyboard, or focus event.
14. THE Ghost_Cursor_Element SHALL be an original shape drawn in code, distinct from the system arrow image, with an opacity from 0.3 to 0.6.
15. IF neither the note.txt Explorer_Row nor the Explorer_Icon exists when the Ghost_Cursor effect runs, THEN THE Fourth_Wall SHALL start no Ghost_Attempt and count no attempt.
16. THE Fourth_Wall SHALL open `note.txt` only through the Desktop's existing `openFile`, so that the existing routing, window, and focus rules apply.

### Requirement 7: The two new Thoughts

**User Story:** As a player, I want the game's inner voice to react to my return and to the cursor I did not move, so that the scares connect to the story.

#### Acceptance Criteria

1. THE Thought_Catalog SHALL append exactly these two Trigger_Thoughts after `t-choice`, in this order:
   a. `{ id: "t-cameback", trigger: { type: "cameBack" }, level: 0, text: "You came back. I knew you would." }`;
   b. `{ id: "t-ghostcursor", trigger: { type: "ghostCursorOpened" }, level: 4, text: "I didn't click that." }`.
2. THE Thought_Catalog SHALL keep the twelve existing Thoughts first, with their ids, order, triggers, Leaders, levels, and texts unchanged.
3. THE `THOUGHT_TRIGGERS` list SHALL append `cameBack` and `ghostCursorOpened` after its three existing types.
4. THE new Thoughts SHALL pass `validateThought` with an empty problem list, and SHALL be deeply frozen like the existing Thoughts.
5. WHEN the Thought_Engine receives an event `{ type: "cameBack" }`, THE Thought_Engine SHALL offer `t-cameback` with the Due_Time `now + THOUGHT_DELAY_MS`.
6. WHEN the Thought_Engine receives an event `{ type: "ghostCursorOpened" }`, THE Thought_Engine SHALL offer `t-ghostcursor` with the Due_Time `now + THOUGHT_DELAY_MS`.
7. THE `catchUpHolds` function SHALL return `false` for `t-cameback` and `t-ghostcursor` for every Progress value, without throwing.
8. THE `catchUpIds` function and the Desktop_Shown_Event catch-up walk of the Thought_Engine SHALL never include `t-cameback` or `t-ghostcursor`.
9. WHEN a save is migrated from any version, THE Progress_Store SHALL add neither `t-cameback` nor `t-ghostcursor` to `shownThoughtIds`.
10. THE Thought_Engine SHALL keep ignoring unknown event types, and SHALL keep the behavior of every existing event type unchanged.
11. THE Thoughts_Window SHALL list a shown `t-cameback` or `t-ghostcursor` in Shown_Thought_Ids order, like every Thought.
12. THE Thought_Bubble SHALL need no change for the new Thoughts, and SHALL keep its imports and its rule of naming no Scare_Gate method other than `isTyping`.

### Requirement 8: Progress version 8

**User Story:** As a player, I want my progress kept across the update, so that I do not lose anything and the new scares stay once only.

#### Acceptance Criteria

1. THE Progress_Store SHALL set `PROGRESS_VERSION` to 8.
2. THE `PROGRESS_KEYS` list SHALL equal the version 7 list with `shownScareIds` and `lastSeenAt` inserted, in that order, directly after `shownThoughtIds`.
3. THE `defaultProgress` function SHALL return `shownScareIds: []` and `lastSeenAt: null`, with every other default unchanged.
4. THE Progress_Store SHALL export the frozen Scare_Id list `["fileGlitch", "lateNight", "ghostCursor"]` (proposed name `SCARE_IDS`) and a cleaning function (proposed name `normalizeShownScareIds`) that keeps only Scare_Ids, keeps the first occurrence and the order, returns `[]` for a non-array, and never throws.
5. THE Progress_Store SHALL treat a version 8 save as valid only when every version 7 field is valid, `shownScareIds` is an array whose every slot holds a string, and `lastSeenAt` is `null` or a finite number.
6. WHEN a valid version 8 save is loaded, THE Progress_Store SHALL return a copy with `shownQuestIds`, `shownThoughtIds`, and `shownScareIds` cleaned and no catch-up added.
7. WHEN a valid version 7 save is migrated, THE Progress_Store SHALL return version 8 Progress with every version 7 field kept, `shownQuestIds` and `shownThoughtIds` cleaned with no catch-up added, `shownScareIds: []`, and `lastSeenAt: null`.
8. WHEN a valid version 1 to 6 save is migrated, THE Progress_Store SHALL return the same result as before this feature, with `version` 8, `shownScareIds: []`, and `lastSeenAt: null` added.
9. IF the input is not a valid version 1 to 8 save, including versions 9 and higher, THEN THE Progress_Store SHALL return default Progress without throwing.
10. THE `mergeProgress` function SHALL merge `shownScareIds` by ordered union (stored order first, then new Scare_Ids in patch order, Scare_Ids only) and SHALL ignore a patch `shownScareIds` that is not an array of strings.
11. THE `mergeProgress` function SHALL merge `lastSeenAt` by maximum when the patch value is a finite number, SHALL keep the stored value when the patch value is `null`, missing, or not a finite number, and SHALL treat a stored `null` as lower than every finite number.
12. THE `mergeProgress` function SHALL keep every existing merge rule unchanged.
13. THE `serializeProgress` function SHALL write the keys in `PROGRESS_KEYS` order, with `shownScareIds` cleaned.
14. FOR ALL valid version 8 Progress values, deserializing the serialized value SHALL produce an equal value, and serializing again SHALL produce the same string (round-trip property).
15. WHEN "Reset game" runs, THE Progress_Store SHALL return default Progress with `shownScareIds: []`, `lastSeenAt: null`, and only the Calm_Mode setting kept.
16. THE Progress_Store SHALL keep importing only `./quests.js` and `./thoughts.js`.
17. THE Desktop's `DESKTOP_FIELDS` SHALL stay unchanged, so that the Desktop's own saves never write `shownScareIds` or `lastSeenAt`.

### Requirement 9: Installation, wiring, and teardown

**User Story:** As a maintainer, I want the new behavior installed in one place and off by default, so that every existing screen and test keeps working.

#### Acceptance Criteria

1. WHERE `mountDesktop` receives the new opt-in option (proposed `fourthWall: true`), THE Desktop SHALL install exactly one Fourth_Wall for that Desktop.
2. WHERE `mountDesktop` receives no opt-in option, THE Desktop SHALL behave exactly as before this feature: no new listener, timer, title change, save, hook call, request, or element.
3. THE `src/main.js` call of `mountRealDesktop` SHALL pass the opt-in option, the Late_Night_Message request of Requirement 4.1, and the hooks of Requirement 5.3 and Requirement 6.6.
4. THE file `src/main.js` SHALL keep every import statement and every binding unchanged.
5. THE Fourth_Wall module SHALL be imported only by `src/os/desktop.js`, and SHALL import neither `src/os/thoughtBubble.js` nor `src/os/questNotifier.js`.
6. THE Fourth_Wall SHALL take the Clock, timers, Random_Source, visibility source, Calm_Mode source, Reduced_Motion check, storage functions, and document as injectable dependencies with browser defaults, so that tests run on the fake DOM with fake timers.
7. WHEN "Reset game" is confirmed in the Start_Menu, THE Desktop SHALL destroy the Fourth_Wall before the Reset continues, in the same handler that stops the Countdown.
8. WHEN the Fourth_Wall is destroyed, THE Fourth_Wall SHALL restore the document title by Requirement 2.7, end a File_Name_Glitch by Requirement 3.9, end a Ghost_Attempt by Requirement 6.9, clear every timer, remove every listener and element it added, save nothing, and fire no hook.
9. WHEN the Desktop is destroyed, THE Desktop SHALL destroy its Fourth_Wall.
10. WHILE the Fourth_Wall is destroyed, THE Fourth_Wall SHALL ignore every later event, timer, and call.
11. THE `desktop.destroy` wrapper in `src/main.js` SHALL keep calling `thoughts.destroy()`, `quests.destroy()`, `atmosphere.destroy()`, and `destroyDesktop()` in that order.
12. IF a Fourth_Wall dependency throws, THEN THE Fourth_Wall SHALL skip the affected effect and keep the Desktop working.

### Requirement 10: Look, accessibility, and motion

**User Story:** As a player who uses a keyboard, a screen reader, or reduced motion, I want the new effects to stay out of my way.

#### Acceptance Criteria

1. THE new styles SHALL live in a new partial (proposed `styles/fourthWall.css`) imported once by `styles/main.css` after `pythonNotes.css` and before the first style rule.
2. THE Ghost_Cursor_Element SHALL be drawn above the Desktop windows and the Taskbar and below the `#dialog-layer`.
3. THE new styles SHALL declare no animation or transition under `.calm-mode` and under `@media (prefers-reduced-motion: reduce)`.
4. THE new styles SHALL declare no `cursor` property.
5. THE Fourth_Wall SHALL move no focus, except the focus change that the existing `openFile` causes when the Ghost_Cursor opens `note.txt`.
6. THE Late_Night_Message SHALL keep the existing Message_Toast accessibility: role `group`, the name "Message from n_corvin", no `role="status"`, and a single Live_Region announcement.
7. THE Tab_Title_Scare, the File_Name_Glitch, and the Ghost_Cursor SHALL make no Live_Region announcement.

### Requirement 11: Content, branding, privacy, and assets

**User Story:** As the author, I want the new texts and code to follow the project rules, so that the game stays original, non-graphic, and respectful of the player's device.

#### Acceptance Criteria

1. THE new player-visible texts SHALL be exactly the Come_Back_Title, the Glitch_Name, "Up late again? So was she.", "n_corvin: Up late again? So was she.", "You came back. I knew you would.", and "I didn't click that.".
2. THE new player-visible texts SHALL contain no Brand_Words, Dark_Words, or Threat_Words as whole words, ignoring case, and neither "F12" nor "console".
3. THE new Thought texts SHALL contain no Answer_Code of any puzzle and no Answer_Text of a puzzle after their level, ignoring case.
4. THE new Thought texts SHALL be printable ASCII with ASCII apostrophes and full stops.
5. THE code and CSS files that this feature adds or changes SHALL reference no path under `assets/` other than the Known_Assets.
6. THE feature SHALL add no sound, image, or font file.
7. THE files that this feature adds SHALL contain none of these names: `getUserMedia`, `mediaDevices`, `geolocation`, `requestPointerLock`, `setPointerCapture`, `showOpenFilePicker`, `FileReader`, `clipboard`, `Notification`, `userAgent`, `debugger`, `outerWidth`, `outerHeight`.
8. THE feature SHALL add no new app, Desktop icon, Taskbar pinned app, Start_Menu entry, Story_File, quest, or Note.

### Requirement 12: New automated tests

**User Story:** As a developer, I want the new scares tested without a browser, so that regressions are caught fast.

#### Acceptance Criteria

1. THE Fourth_Wall_Rules, the Thought_Catalog, the Thought_Engine, and the Progress_Store SHALL be importable by `node --test` with no DOM, Pyodide, storage, or real timer access, and THE Fourth_Wall SHALL run on `tests/fakeDom.js` with fake timers and a fake store.
2. THE Test_Suite SHALL include example-based unit tests for:
   a. the shared rules: for each Fourth_Wall_Scare, no start under Calm_Mode, no start inside the Typing_Window (a keystroke 2999 ms earlier blocks, 3000 ms earlier allows), no start while each kind of Desktop_Dialog is open (Puzzle_Dialog, Not_Available_Dialog, Ending_Choice_Dialog, Ending_B_Screen, Title_Card), and no start in each Ending_Sequence phase;
   b. once per save: each Once_Only_Scare starts once, records its Scare_Id once, and does not start again after a reload with the saved Progress; a failed save keeps it from repeating in the same Desktop;
   c. the Tab_Title_Scare: the Come_Back_Title while hidden after Chapter 2, no change at Chapter_Level 1, the Original_Title restored at once when visible, restored on destroy, on Reset, and when Calm_Mode turns on while hidden, repeat on a second hide, and no save;
   d. the File_Name_Glitch: no glitch before the Glitch_Idle_Time (2999 ms) and a glitch at 3000 ms, no glitch while the Explorer_Window is closed or minimized, the Glitch_Name for 400 ms then the real name, the Accessible_Name and the other row attributes unchanged during the glitch, the flicker class outside Reduced_Motion, the instant swap under Reduced_Motion, the early restore of Requirement 3.8 and Requirement 3.9, and once per save;
   e. the Late_Night_Message: the Local_Hour edges 23:59 (no request), 00:00 (request), 03:59 (request), and 04:00 (no request); the exact toast DOM from the Message_Toast builder, sound, 8000 ms timeout, and single announcement; the retry after a typing block; the drop of Requirement 4.7; and once per save;
   f. lastSeenAt and the Came_Back_Thought: the install-time save, the save on each hidden transition, the Absence_Threshold edges (43,199,999 ms: no hook; 43,200,000 ms: hook), no hook for a `null` Previous_Seen_At, the hook after `onDesktopShown`, `t-cameback` shown under Calm_Mode, `t-cameback` listed in the Thoughts_Window, and `t-cameback` shown at most once per save;
   g. the Ghost_Cursor: no attempt before Chapter_Level 4 or before 20,000 ms of Idle_Time, the drift to the note.txt Explorer_Row while Explorer_Visible holds and to the Explorer_Icon otherwise, `openFile("note.txt")` after the Drift_Time plus the Ghost_Pause, the Reduced_Motion path with the Reduced_Wait, the element attributes of Requirement 6.2, cancel on each kind of Player_Input during the drift and during the pause with no window opened, the single retry after a new full Ghost_Idle_Time, no third attempt, the `t-ghostcursor` Thought after a completed attempt, and once per save;
   h. the new Thoughts: the exact catalog entries, trigger types, freezing, validation, the two engine events, and no catch-up for any migrated version;
   i. version 8 Progress: `PROGRESS_VERSION`, key order, defaults, `SCARE_IDS`, the cleaning function, an invalid `shownScareIds` or `lastSeenAt`, the migration of one valid version 1, 5, 6, and 7 save each with literal expected results, a newer version 9, the `lastSeenAt` merge by maximum, the `shownScareIds` merge by union, and Reset;
   j. the wiring: `mountDesktop` without the opt-in option adds no listener, timer, element, title change, save, or hook; `src/main.js` passes the opt-in option and forwards the two new hooks only to `think(`; the Fourth_Wall is imported only by `src/os/desktop.js`;
   k. the static checks: the assets rule of Requirement 11.5 with the ten Known_Assets, the banned names of Requirement 11.7, no `cursor` property in the new partial, the motion guards of Requirement 10.3, and the content rules of Requirement 11.2 to Requirement 11.4.
3. THE Test_Suite SHALL include fast-check property tests for:
   a. no Fourth_Wall_Scare starts in Calm_Mode, while typing, while a Desktop_Dialog is open, or during an Ending_Sequence: for any timeline of Player_Input, keystrokes, Calm_Mode changes, Desktop_Dialog opens and closes, ending choices and ends, visibility changes, Chapter_Level changes, Clock values, and time advances, every observed start happens outside all four conditions;
   b. each Once_Only_Scare starts at most once across reloads: for any such timeline with reloads (a new Fourth_Wall from the saved Progress), failed saves, and Desktop_Shown_Events, each Scare_Id starts at most once per save, except after "Reset game";
   c. the tab title is the Original_Title whenever the page is visible: for any such timeline, after every visibility event that reports a visible page, after destroy, and after Calm_Mode turns on, the document title equals the Original_Title;
   d. the Ghost_Cursor never opens a window after any Player_Input during its drift: for any timeline with Player_Input at any time inside or outside Ghost_Attempts, no `openFile` call follows a Player_Input inside the same Ghost_Attempt, at most two Ghost_Attempts start per Desktop, and at most one completes per save;
   e. migration never throws and keeps every field: for any input, `migrateProgress` and `deserializeProgress` return valid version 8 Progress with keys exactly in `PROGRESS_KEYS` order; for any valid version 1 to 7 save, every existing field keeps its expected value and the two new fields are `[]` and `null`; for any valid version 8 save, every field is kept with cleaned id lists; other inputs give default Progress;
   f. merge never lowers `lastSeenAt` and never removes a Scare_Id: for any interleaving of saves from the Fourth_Wall and the existing writers through `updateProgress`, including stale snapshots, invalid values, and failed saves, the stored `lastSeenAt` never decreases and the stored `shownScareIds` never loses an id, except through Reset;
   g. deserialize then serialize is stable for any valid version 8 Progress.
4. THE Test_Suite SHALL put each property test in its own file under `tests/`, with `numRuns` of at least 100, tagged with the feature name `hallowin-fourth-wall`, the property number, and the requirements it validates.
5. THE Test_Suite SHALL treat every test in this Requirement as required; none SHALL be marked optional.
6. THE Test_Suite SHALL run with `npm test` (`node --test`) as a single run, with no watch mode.

### Requirement 13: Existing tests stay green

**User Story:** As a maintainer, I want every earlier test to keep passing, with only the edits that the version bump and the two new Thoughts make necessary.

#### Acceptance Criteria

1. THE Test_Suite SHALL pass every existing test after this feature is added.
2. THE Test_Suite SHALL limit edits to existing test files to the files and edits listed in Requirement 13.3 to Requirement 13.5.
3. THE Test_Suite SHALL apply these version 8 edit kinds only, and only where a check would otherwise fail:
   a. the current version 7 becomes 8 in expected values, version checks, and valid current-version fixtures and generators;
   b. the fields `shownScareIds` and `lastSeenAt` are added: with the defaults `[]` and `null` in expected default and reset objects; in valid current-version fixtures; as `fc.shuffledSubarray` of the exported Scare_Ids and as `null` or a finite number in valid current-version generators; and directly after `shownThoughtIds`, in that order, in expected key-order lists;
   c. valid version 7 saves count as older saves: expected migration results of valid version 1 to 7 saves gain `version` 8, `shownScareIds: []`, and `lastSeenAt: null`, with every other expected value unchanged;
   d. the "unknown or newer version" example 8 becomes 9, generated invalid version ranges that start at 8 start at 9, and the value 8 leaves lists of invalid versions;
   e. independent per-version validity oracles gain a version 8 entry with the version 7 fields plus the two new fields;
   f. the merge reference tables (writer ownership, list fields) gain a Fourth_Wall writer that owns `shownScareIds` and `lastSeenAt`, and the reference model merges `shownScareIds` by ordered union and `lastSeenAt` by maximum;
   g. test names and comments that say "v7" or "version 7" for the current version may say "v8" or "version 8".
   h. in `tests/progress.v4.migrate.property.test.js`, `tests/progress.v5.migrate.property.test.js`, and `tests/progress.v6.migrate.property.test.js` only, the `brokenV6` generator picks the key to break from `version` and the version 6 fields only, because a version 6 save has no `shownScareIds` or `lastSeenAt` to break (approved by the user during implementation).
4. THE Test_Suite SHALL apply these Thought_Catalog edits only:
   a. `tests/thoughts.catalog.test.js`, only the test "THOUGHT_CATALOG equals the R1.1 table in order" and its `EXPECTED` list: `EXPECTED` gains the two entries of Requirement 7.1, appended after `t-choice`, and the length check 12 becomes 14; the `LEADERS` check and every other test stay;
   b. `tests/thoughts.content.test.js`, only the function `isSafeTrigger`: it also returns `true` for a trigger whose `type` is `cameBack` or `ghostCursorOpened`, and its comment may name them;
   c. `tests/thoughts.catchUp.test.js`, only the test "a migrated version 5 save at level 6 shows no bubble on load and the Thoughts_Window lists twelve lines": the expected lines `THOUGHT_CATALOG.map((t) => t.text)` become the texts of the twelve Thoughts in its `ALL_IDS` list, and the length check of 12 stays.
5. THE edits of Requirement 13.3 SHALL apply only to these files:
   - edit kinds a to g: `tests/progress.merge.property.test.js`, `tests/progress.migrate.property.test.js`, `tests/progress.migrate.test.js`, `tests/progress.reset.property.test.js`, `tests/progress.roundtrip.property.test.js`, `tests/progress.shownIds.property.test.js`, `tests/progress.v1.property.test.js`, `tests/progress.v2tov3.property.test.js`, `tests/progress.v3.test.js`, `tests/progress.v4.legacy.property.test.js`, `tests/progress.v4.merge.property.test.js`, `tests/progress.v4.migrate.property.test.js`, `tests/progress.v4.reset.property.test.js`, `tests/progress.v4.roundtrip.property.test.js`, `tests/progress.v4.test.js`, `tests/progress.v5.legacy.property.test.js`, `tests/progress.v5.merge.property.test.js`, `tests/progress.v5.migrate.property.test.js`, `tests/progress.v5.reset.property.test.js`, `tests/progress.v5.roundtrip.property.test.js`, `tests/progress.v5.test.js`, `tests/progress.v6.merge.property.test.js`, `tests/progress.v6.migrate.property.test.js`, `tests/progress.v6.roundtrip.property.test.js`, `tests/progress.v6.test.js`, `tests/progress.v7.migrate.property.test.js`, `tests/progress.v7.roundtrip.property.test.js`, and `tests/progress.v7.test.js`;
   - edit kinds a, b, and g only: `tests/pythonNotes.markTutorialComplete.property.test.js` (its valid current-version generator and its comments);
   - edit kinds a and g only: `tests/pythonNotes.quests.test.js` (the two `version` checks of 7 and the comments that name version 7) and `tests/thoughts.catchUp.test.js` (only the `p.version` check of 7, in addition to Requirement 13.4c).
6. WHEN an existing test is edited under this Requirement, THE edited test SHALL still check the same kinds of behavior as before, with the same or larger `numRuns`.
7. THE Test_Suite SHALL keep every other existing test file unchanged, including `tests/imports.test.js`, `tests/pythonNotes.wiring.test.js`, `tests/thoughts.wiring.test.js`, `tests/thoughts.file.test.js`, `tests/thoughts.validate.property.test.js`, `tests/thoughts.once.property.test.js`, `tests/thoughts.order.property.test.js`, `tests/thoughts.holds.property.test.js`, `tests/thoughts.catchUp.property.test.js`, `tests/thoughts.explorerFiles.property.test.js`, `tests/thoughts.styles.test.js`, `tests/thoughtBubble.test.js`, every `tests/atmosphere*`, `tests/corvin*`, `tests/secondToast*`, and `tests/scares*` file, every `tests/endingPolish*` file, `tests/endings.test.js`, every `tests/desktop*` file, `tests/explorer.test.js`, every `tests/windowManager*` and `tests/windowModel*` file, every `tests/files*` file, every `tests/quest*` and `tests/questEngine.*` file, `tests/late.static.test.js`, `tests/chapters.static.test.js`, `tests/story.changes.test.js`, `tests/package.test.js`, `tests/screens.test.js`, `tests/boot.title.test.js`, every `tests/pythonNotes.*` file other than the two in Requirement 13.5, every `tests/teamPage*`, `tests/teamRestore*`, and `tests/restore.ending*` file, `tests/progress.corrupt.property.test.js`, `tests/progress.reset.v2.property.test.js`, `tests/progress.calmDefault.property.test.js`, `tests/questSim.js`, `tests/thoughtSim.js`, `tests/endingPolish.fixture.js`, and `tests/fakeDom.js` (which may only gain new helpers).
8. THE Test_Suite SHALL edit no existing spec under `.kiro/specs/`.

### Requirement 14: Documentation

**User Story:** As a maintainer or judge, I want the docs to match the game.

#### Acceptance Criteria

1. THE README SHALL gain a "Fourth wall" section under "Features" that describes each Fourth_Wall_Scare and the Came_Back_Thought: its trigger, its once-per-save or repeat rule, the Ghost_Cursor retry rule, the behavior under Calm_Mode and Reduced_Motion, and the fact that the Game reads only the local time and the page visibility.
2. THE README SHALL note that saved progress moved to version 8 with the fields `shownScareIds` and `lastSeenAt`, that version 1 to 7 saves migrate automatically, and that migrated saves get no bubble for `t-cameback` or `t-ghostcursor`.
3. THE README SHALL list the new files in the "File map" section and the new tests in the "Tests" section, and SHALL list each edited existing test file with the reason for the edit.
4. THE README "Credits" section SHALL state that this feature adds no sound, image, or font file and that the Ghost_Cursor_Element is drawn in code.
5. THE manual QA checklist (`docs/manual-qa.md`) SHALL gain a "Fourth wall" section that covers the tab title while hidden and on return, Reset and Calm_Mode while hidden, the File_Name_Glitch with and without Reduced_Motion and with a screen reader (the row name is read unchanged), the Late_Night_Message (by setting the device clock or an injected clock), the Came_Back_Thought after 12 hours (by editing `lastSeenAt` in localStorage), the Ghost_Cursor to the Explorer_Row and to the Explorer_Icon, cancel by moving the pointer and by a key press, the retry, Reduced_Motion, Calm_Mode for every scare, no scare while typing or with each Desktop_Dialog open, no scare during an ending, once per save across reloads, a version 7 save migration, and the window sizes at 1280x720 and 1920x1080.
6. THE manual QA checklist SHALL update its saved progress items to name version 8.
