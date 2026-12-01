# Requirements Document

## Introduction

This feature polishes both endings of "Searching for the Developer That Doesn't Exist" (HalloWin).

- **Ending_A** ("Send the evidence") replaces the single-line Mira message and the two-line credits. The `mira.txt` window types a nine-paragraph letter. A message toast from `mira_hale` follows, then a full-screen Title_Card ("Searching for the Developer That Doesn't Exist", then "She does."), then a Credits_Window with seven lines.
- **Ending_B** ("Close the laptop") replaces the flow between the Sign_In_Toast and the Ending_B_Screen. An `unknown.txt` Notes window opens by itself and types three lines. The existing black Ending_B_Screen then shows one new line under the date.
- In both endings, the player can finish the self-typing text early with the Typing_Shortcut: a click on the typed article, or Enter while the article has focus. There is no visible skip button.

The feature reuses the existing modules and changes them only by adding to them, except for the text and sequence changes listed here:

- the Ending_Reducer `reduceEnding` in `src/game/ending.js` (pure, no imports);
- the Desktop ending effects in `src/os/desktop.js` (`runEndingEffect`, `openMiraMessage`, `typeNext`, `openCreditsWindow`, `showEndingB`, `cancelEnding`);
- the Notes_Renderer `renderNotes` in `src/apps/notes.js`;
- the Window_Manager in `src/os/windowManager.js`;
- the single Atmosphere toast slot in `src/os/atmosphere.js`;
- the shared Live_Region (`src/game/liveRegion.js`, reached through the Desktop `announce` option);
- the existing Calm_Mode and Reduced_Motion rules: the Desktop reads `isCalm() || prefersReducedMotion()` once, at choice time, as the reducer's `reduced` flag;
- `styles/endings.css` for every new style;
- `src/main.js` for the new wiring.

These existing behaviors change on purpose:

- `MIRA_MESSAGE` changes from "You found me. Now they can't say I don't exist." to the full Mira_Letter_Text.
- `creditsLines` returns the seven Credits_Lines instead of the game title and "All characters are fictional.".
- After the letter, the `credits` timer now shows the Mira_Toast. The Credits_Window opens after the Title_Card instead of 2 seconds after the letter.
- Choosing "Close the laptop" now also schedules an `unknown` timer. `SIGN_IN_HOLD_MS` changes from 2000 ms to the full time from the choice to the Ending_B_Screen (8280 ms), so the Ending_B_Screen still appears on one timer that starts at the choice.

Requirement 14 lists every existing test file that must change because of these text and sequence changes, with each exact edit. Every other existing test file stays unchanged. No other spec changes. Progress, its version, and its fields do not change.

The project rules in `.kiro/steering/project-rules.md` apply: no Microsoft logos, names, or branding (the game's own "Notes" window, never "Notepad"); scares never trigger while the player is typing; Calm_Mode disables every scare; progress stays in localStorage with "Reset game"; murder is only implied, nothing is graphic, and nothing is an explicit threat; no new sound, image, or font files; small readable functions with short comments.

### Exact text conventions

Strings in double quotes are exact user-facing text. In this document:

- every apostrophe is the straight apostrophe U+0027 (`'`);
- the dash in "— Mira Hale, developer" is the em dash U+2014, followed by one space U+0020;
- each separator in "print() · variables · slicing · lists · for loops · if / else · functions" is the middle dot U+00B7 with one space U+0020 on each side.

### Assumptions where the request leaves details open

Each assumption is based on the existing code and can change during review. A change to a timing assumption also changes the matching constant in Requirement 9.

1. **Paragraphs.** Each of the nine letter lines is its own paragraph. One blank line separates two paragraphs. The Mira_Letter_Text is the nine lines joined by `"\n\n"`. The Unknown_Text is its three lines joined by `"\n"`, with no blank lines.
2. **Typing speed.** Typing keeps the existing rate of one character every 40 ms (`TYPE_INTERVAL_MS`). A line break counts as one character. "Line by line" means the lines fill in order, one character at a time. There is no extra pause per line. The letter therefore takes about 20 seconds and the Unknown_Text 3.28 seconds.
3. **Mira_Toast timing and sound.** The Mira_Toast appears 2000 ms (the existing `CREDITS_DELAY_MS`) after the letter is complete or its window is closed. Like the existing Sign_In_Toast, it is silent when the ending was chosen under Calm_Mode or Reduced_Motion. It is also silent when Calm_Mode is on at the moment it appears. Like every Atmosphere Toast today, turning Calm_Mode on while the Mira_Toast is visible removes it.
4. **Title_Card timing.** The Title_Card appears 3000 ms after the Mira_Toast. "She does." appears 1500 ms after the Title_Card in every mode, because a pause is not motion. The Title_Card fades in over 1.5 seconds (the existing `FADE_MS`) only outside Calm_Mode and Reduced_Motion.
5. **Continue_Button.** The Continue_Button appears together with "She does." and gets focus then. Before that, focus is on the Title_Card itself. Escape acts as the Continue_Button once the Continue_Button is shown, as Escape acts as "Try again" on the Ending_B_Screen.
6. **Credits behind the Title_Card.** The Credits_Window opens behind the Title_Card at the moment the Continue_Button appears. The Continue_Button removes the Title_Card and moves focus to the Credits_Window. This keeps the existing contract, checked by `tests/ending.reducer.property.test.js`, that every accepted Ending_A reaches the `openCredits` effect through timers alone.
7. **Unknown_Window timing.** The Unknown_Window opens 2000 ms (the old Sign_In_Toast hold) after the choice. The Ending_B_Screen appears 3000 ms after the Unknown_Text would finish typing, so `SIGN_IN_HOLD_MS` is 2000 + 82 × 40 + 3000 = 8280 ms. Under Calm_Mode or Reduced_Motion the Unknown_Text shows at once and the Ending_B_Screen still appears at 8280 ms.
8. **Unknown_Window closed early.** If the player closes the Unknown_Window before typing ends, typing stops and the Ending_B_Screen still appears at `SIGN_IN_HOLD_MS`. If typing is still running when the Ending_B_Screen appears, the Unknown_Text completes at once.
9. **Unchanged parts.** The Sign_In_Toast text, sound rule, and Calm_Mode rule, the Ending_B_Screen clock, date, fade, "Try again", and Escape, the Ending_Choice_Dialog, the one save per choice, and the Ending_Rank merge stay as they are.
10. **Windows after an ending.** The `mira.txt`, Credits, and `unknown.txt` windows stay open after their ending, as `mira.txt` does today. A replayed ending first closes an earlier window with the same id, without an ending event, so the sequence plays again in order.
11. **Reduced flag.** As today, the `reduced` flag is read once, at choice time. Only the Mira_Toast sound (assumption 3) and the CSS guards for the fades also follow Calm_Mode at show time.
12. **Typing_Shortcut and key handling.** The Typing_Shortcut follows the existing Enter handling of the thought bubble (`src/os/thoughtBubble.js`) and the Explorer rows (`src/apps/explorer.js`): the article's own listener handles Enter, calls `preventDefault`, and does not stop propagation. The click listener does not stop propagation either, so the Window_Manager still raises and focuses the window on the pointer press. The shortcut handler itself makes no Scare_Keystroke. The existing document-level `keydown` listener in `src/main.js` still counts the Enter keydown for the Scare_Gate exactly as it counts every other key today. The shortcut changes nothing about keystroke or scare gating beyond those existing rules. For the letter, the shortcut reports the same `typingDone` event as the last typed character, so the later steps keep their normal delays, measured from the shortcut.

## Glossary

- **Game**: The whole HalloWin browser application.
- **Desktop**: The desktop screen created by `mountDesktop` in `src/os/desktop.js`.
- **Desktop_Root**: The element returned as `desktop.element`. The Ending_B_Screen is appended to it, outside the inert subtree.
- **Icon_Grid**: The Desktop icon grid, focused by `focusIconGrid`.
- **Window_Manager**: The existing module `src/os/windowManager.js`. Its `open` focuses the new window and announces "<title> opened". Its `close` runs the window's render cleanup.
- **Notes_Renderer**: The existing `renderNotes` function in `src/apps/notes.js`. It renders one `p.notes-article__line` per line inside an `article`.
- **Live_Region**: The existing shared `#live-region` element, reached through the Desktop `announce` option.
- **Atmosphere**: The existing module `src/os/atmosphere.js` (`installAtmosphere`). It owns one toast slot, so at most one Atmosphere Toast is visible.
- **Atmosphere_Toast**: A text notification shown in the Atmosphere toast slot.
- **Sign_In_Toast**: The existing Atmosphere_Toast "New sign-in from an unknown device" of Ending_B, shown by `showSignIn` without the Scare_Gate.
- **Mira_Toast**: The new Atmosphere_Toast of Ending_A from the sender "mira_hale" with the message "See you on the team page.".
- **Scare_Gate**: The existing gate from `createScareGate`. `fireScare` runs a registered scare only when `canFire()` is true.
- **Calm_Mode**: The existing player setting that disables every scare.
- **Reduced_Motion**: The browser state where `prefers-reduced-motion: reduce` matches.
- **Reduced_Ending**: The reducer state where `reduced` is `true`: Calm_Mode or Reduced_Motion was active when the player chose an ending.
- **Desktop_Dialog**: Any dialog the Desktop reports through `onDialogOpen` and `onDialogClose`: the Puzzle_Dialog, the Not_Available_Dialog, the Ending_Choice_Dialog, the Ending_B_Screen, and the new Title_Card. While a Desktop_Dialog is open, the Desktop subtree behind it is inert.
- **Ending_Reducer**: The existing pure function `reduceEnding(state, event)` in `src/game/ending.js`, which returns `{ state, effects }`. Its state is `{ phase, choice, reduced }`.
- **Ending_Effect**: One entry of the `effects` list the Ending_Reducer returns. The Desktop runs the Ending_Effects in order.
- **Ending_Timer**: Any timer the Desktop starts for an ending: a `schedule` effect timer and every typing timer.
- **Ending_Choice_Dialog**: The existing dialog of `send_evidence.exe` with the buttons "Send the evidence" and "Close the laptop".
- **Ending_A**: The ending that follows "Send the evidence".
- **Ending_B**: The ending that follows "Close the laptop".
- **Mira_Letter_Lines**: The nine paragraphs of Mira's letter, in this order:
  1. "If you're reading this, you sent it."
  2. "A year ago I locked everything inside this laptop and hoped someone would care enough to learn how to open it."
  3. "You did. One print() at a time."
  4. "Daniel took my work, and then he took my name. He made it look like I was never here."
  5. "But code keeps records. Every file you opened was proof that I existed."
  6. "I'm safe. I have been for a while. I just couldn't come back while nobody believed me."
  7. "Now they will."
  8. "Thank you for not closing the laptop."
  9. "— Mira Hale, developer"
- **Mira_Letter_Text**: The Mira_Letter_Lines joined by `"\n\n"`. The existing export `MIRA_MESSAGE` holds this text.
- **Mira_Message_Window**: The existing Notes window with the id `file:mira.txt` and the title "mira.txt".
- **Title_Card**: The new full-screen overlay of Ending_A: an element with the class `title-card`, appended to the Desktop_Root.
- **Title_Line**: The first Title_Card line, "Searching for the Developer That Doesn't Exist", taken from the existing `GAME_TITLE` in `src/os/boot.js`.
- **Title_Second_Line**: The second Title_Card line, "She does.".
- **Continue_Button**: The Title_Card button with the class `title-card__continue` and the label "Continue".
- **Credits_Window**: The existing Notes window with the id `ending:credits` and the title "Credits".
- **Credits_Lines**: The seven Credits_Window lines, in this order:
  1. "What you learned"
  2. "print() · variables · slicing · lists · for loops · if / else · functions"
  3. "You can open Python Notes any time."
  4. "Written and built by Dhiya Najwa"
  5. "Made with Kiro for Kiroween 2026"
  6. "All characters are fictional."
  7. "Thank you for learning."
- **Unknown_Lines**: The three lines of Ending_B's note, in this order: "Good choice.", "Some things are better left closed.", "She was never really here anyway.".
- **Unknown_Text**: The Unknown_Lines joined by `"\n"`. It has 82 characters.
- **Unknown_Window**: The new Notes window with the id `file:unknown.txt` and the title "unknown.txt".
- **Typing_Window**: The Mira_Message_Window or the Unknown_Window while its text types by itself.
- **Final_Text**: The full text of a Typing_Window: the Mira_Letter_Text or the Unknown_Text.
- **Typing_Shortcut**: The player action that finishes a Typing_Window early: a `click` on the window's article (including a click on one of its paragraphs), or an Enter `keydown` whose target is the article while the article has focus. The Typing_Shortcut has no visible control.
- **Shown_Text**: The text a Typing_Window shows: the `textContent` of its `p.notes-article__line` elements, in order, joined by `"\n"`.
- **Ending_B_Screen**: The existing full-screen black overlay `div.ending-b` with "11:52 PM", "October 31", and the "Try again" button.
- **Ending_B_Note**: The new Ending_B_Screen line "The laptop is off. The logins aren't.".
- **Scare_Keystroke**: A call to the Desktop `noteKeystroke` option, which the Scare_Gate and the Quest_Engine count as player typing.
- **Test_Suite**: All tests under `tests/`, run with `npm test` (`node --test`) as a single run.

## Requirements

### Requirement 1: Mira's letter in Ending_A

**User Story:** As a player who sent the evidence, I want to read Mira's full letter as she types it, so that the ending explains what happened to her.

#### Acceptance Criteria

1. WHEN Ending_A starts, THE Desktop SHALL open the Mira_Message_Window through the Window_Manager, rendered by the Notes_Renderer without the handwriting font, with a focusable article labelled "mira.txt".
2. THE Mira_Message_Window SHALL show the Mira_Letter_Lines in the Glossary order, with exactly one blank line between two paragraphs, so that the Shown_Text of the complete letter equals the Mira_Letter_Text.
3. WHILE Ending_A is not a Reduced_Ending, THE Desktop SHALL type the Mira_Letter_Text by itself, one character every 40 ms, with a line break counting as one character, starting with an empty Shown_Text.
4. WHILE Ending_A is a Reduced_Ending, THE Desktop SHALL show the full Mira_Letter_Text at once.
5. WHEN Ending_A starts, THE Desktop SHALL announce the full Mira_Letter_Text once through the Live_Region, and SHALL announce no partial text.
6. WHEN the last character of the Mira_Letter_Text appears, THE Desktop SHALL report the end of typing to the Ending_Reducer once.
7. WHEN the player closes the Mira_Message_Window before typing ends, THE Desktop SHALL stop the typing and report the close to the Ending_Reducer once, and the Ending_A sequence SHALL continue with the Mira_Toast.
8. WHILE the Mira_Message_Window types, THE Desktop SHALL keep the line being typed visible by scrolling the article to its end after each typed character.
9. THE Mira_Message_Window SHALL show each blank line as one line of empty vertical space, while the `textContent` of its paragraph stays `""`.
10. WHILE the Mira_Message_Window types, WHEN the player uses the Typing_Shortcut on its article, THE Desktop SHALL show the full Mira_Letter_Text at once, cancel the pending typing Ending_Timer, and scroll the article to its end.
11. WHILE the Mira_Message_Window types, WHEN the player uses the Typing_Shortcut on its article, THE Desktop SHALL report the end of typing (`typingDone`) to the Ending_Reducer, so that the Mira_Toast request follows `CREDITS_DELAY_MS` after the shortcut, the Title_Card `TITLE_CARD_DELAY_MS` after the Mira_Toast request, and the Title_Second_Line with the Credits_Window `TITLE_LINE_DELAY_MS` after the Title_Card.
12. THE Desktop SHALL report `typingDone` at most once for each Ending_A run, whether typing ends with the last typed character or with the Typing_Shortcut.
13. IF the player uses the Typing_Shortcut on the Mira_Message_Window while no typing runs (after typing has ended, after an earlier Typing_Shortcut, or in a Reduced_Ending), THEN THE Desktop SHALL leave the Shown_Text, the Ending_Timers, the Ending_Reducer state, and the Live_Region unchanged.
14. WHEN the player uses the Typing_Shortcut on the Mira_Message_Window, THE Desktop SHALL keep the single announcement of the full Mira_Letter_Text of criterion 5 and SHALL make no further announcement.
15. WHEN the player uses the Typing_Shortcut, THE Desktop SHALL treat the Typing_Shortcut as a player action: the shortcut handler SHALL make no Scare_Keystroke and dispatch no event, SHALL call `preventDefault` on the Enter `keydown`, and SHALL let the `keydown` and the `click` propagate, so that the existing document-level `keydown` listener in `src/main.js` and the Window_Manager see them exactly as they see any other key or click.
16. THE Mira_Message_Window SHALL offer the Typing_Shortcut through its article only, with no visible skip button, no new control, and no new hint text.
17. IF the player presses Enter while the article of the Mira_Message_Window does not have focus, THEN THE Desktop SHALL handle the key as before this feature and SHALL leave the typing running.

### Requirement 2: Mira_Toast after the letter

**User Story:** As a player, I want a short message from Mira after her letter, so that I know she is safe, even in Calm_Mode.

#### Acceptance Criteria

1. WHEN 2000 ms have passed after the Mira_Letter_Text is complete or the Mira_Message_Window is closed, THE Desktop SHALL request the Mira_Toast once through a new optional `showMiraToast({ silent })` option of `mountDesktop`.
2. WHEN `showMiraToast` is called, THE Atmosphere SHALL show the Mira_Toast in its single toast slot, replacing any visible Atmosphere_Toast, with the sender line "mira_hale" and the message "See you on the team page.".
3. THE Atmosphere SHALL show the Mira_Toast as story text, without the Scare_Gate and without reading the typing state.
4. WHILE Calm_Mode is on, THE Atmosphere SHALL still show the Mira_Toast when `showMiraToast` is called.
5. WHEN the Mira_Toast appears, THE Atmosphere SHALL announce "mira_hale: See you on the team page." once through the Live_Region.
6. IF Ending_A is a Reduced_Ending, or Calm_Mode is on when the Mira_Toast appears, THEN THE Desktop SHALL pass `silent: true` and THE Atmosphere SHALL play no sound for the Mira_Toast.
7. WHERE `silent` is `false`, THE Atmosphere SHALL play the existing synthesized notification sound once for the Mira_Toast.
8. THE Mira_Toast SHALL use the existing message toast look (`toast toast--message`), with `role="group"`, the accessible name "Message from mira_hale", the shared close button, and no wallpaper dimming.
9. THE Mira_Toast SHALL close after 8 seconds or when the player activates its close button.
10. WHEN Calm_Mode is turned on while the Mira_Toast is visible, THE Atmosphere SHALL remove the Mira_Toast in the same way as every other Atmosphere_Toast.
11. WHEN the Atmosphere is destroyed, THE Atmosphere SHALL remove the Mira_Toast, cancel its timer, and return `false` from later `showMiraToast` calls.
12. THE Atmosphere SHALL keep the Wallpaper_Scare toast, both `n_corvin` toasts, and the Sign_In_Toast unchanged, including their DOM, texts, timing, and sound rules.
13. THE Game SHALL wire `showMiraToast` in `src/main.js` to the Atmosphere next to the existing `showSignInToast` wiring.
14. IF the `showMiraToast` option is missing or throws, THEN THE Desktop SHALL continue the Ending_A sequence with the Title_Card.

### Requirement 3: Title_Card

**User Story:** As a player, I want a title card that answers the game's title, so that the ending lands before the credits.

#### Acceptance Criteria

1. WHEN 3000 ms have passed after the Mira_Toast request, THE Desktop SHALL show the Title_Card in the Desktop_Root, covering the whole viewport in black, above the Taskbar, with the Title_Line.
2. WHEN the Title_Card appears, THE Desktop SHALL move focus to the Title_Card element, keep focus inside the Title_Card, make the rest of the Desktop inert, and call `onDialogOpen` once.
3. WHEN the Title_Card appears, THE Desktop SHALL announce the Title_Line once through the Live_Region.
4. WHEN 1500 ms have passed after the Title_Card appears, THE Desktop SHALL add the Title_Second_Line under the Title_Line and the Continue_Button under the Title_Second_Line, announce "She does." once through the Live_Region, and move focus to the Continue_Button.
5. WHEN the Title_Second_Line appears, THE Desktop SHALL open the Credits_Window behind the Title_Card before the Continue_Button gets focus.
6. WHILE Ending_A is not a Reduced_Ending, THE Title_Card SHALL fade in from transparent to black over 1.5 seconds, and the Title_Second_Line SHALL fade in when it appears.
7. WHILE Ending_A is a Reduced_Ending, or Calm_Mode is on, or Reduced_Motion is active, THE Title_Card and the Title_Second_Line SHALL appear with no fade or other animation.
8. WHEN the player activates the Continue_Button, or presses Escape while the Continue_Button is shown, THE Desktop SHALL remove the Title_Card, end the inert state, call `onDialogClose` once, and move focus to the Credits_Window.
9. WHILE the Continue_Button is not yet shown, THE Desktop SHALL ignore Escape on the Title_Card.
10. THE Title_Card SHALL have `role="dialog"`, `aria-modal="true"`, and an accessible name equal to the Title_Line.
11. WHILE the Title_Card is shown, THE Desktop SHALL treat the Title_Card as a Desktop_Dialog, so that `send_evidence.exe`, the Python Notes app, and the Quest_Notifier behave as they do while the Ending_B_Screen is shown.
12. IF the Credits_Window is not open when the player activates the Continue_Button, THEN THE Desktop SHALL move focus to the Icon_Grid.

### Requirement 4: Credits_Window

**User Story:** As a player, I want credits that sum up what I learned, so that I know I can keep practicing Python.

#### Acceptance Criteria

1. THE Credits_Window SHALL show the seven Credits_Lines in the Glossary order and nothing else, rendered by the Notes_Renderer without the handwriting font, with a focusable article labelled "Credits".
2. THE `creditsLines` function SHALL return a new array of the seven Credits_Lines on every call and SHALL ignore any argument, so that the existing calls `creditsLines(GAME_TITLE)` keep working.
3. THE Credits_Window SHALL keep its existing id `ending:credits` and title "Credits".
4. THE Credits_Window SHALL show the game title only through the Title_Card, and SHALL no longer show the Title_Line as a credits line.

### Requirement 5: Replaying Ending_A

**User Story:** As a player, I want to see the whole Ending_A again when I choose it again, so that I can share it or read it again.

#### Acceptance Criteria

1. WHEN the player activates the Continue_Button, THE Ending_Reducer SHALL return to the `idle` phase, so that `send_evidence.exe` opens the Ending_Choice_Dialog again.
2. WHEN Ending_A starts again, THE Desktop SHALL close an earlier Mira_Message_Window and an earlier Credits_Window without sending any ending event, and SHALL then play the same sequence: letter, Mira_Toast, Title_Card, Title_Second_Line with the Credits_Window, and Continue_Button.
3. WHEN Ending_A replays, THE Desktop SHALL save `endingChosen: "A"` through one Desktop save and call `onEndingChosen("A")` once, as today.
4. WHILE an Ending_A sequence runs, from the choice until the Continue_Button is activated, THE Desktop SHALL keep `send_evidence.exe` from opening a second Ending_Choice_Dialog.

### Requirement 6: unknown.txt in Ending_B

**User Story:** As a player who closed the laptop, I want an unsettling note to appear by itself, so that Ending_B feels eerie without anything graphic.

#### Acceptance Criteria

1. WHEN 2000 ms have passed after the player chose "Close the laptop", THE Desktop SHALL open the Unknown_Window through the Window_Manager, rendered by the Notes_Renderer without the handwriting font, with a focusable article labelled "unknown.txt".
2. WHILE Ending_B is not a Reduced_Ending, THE Desktop SHALL type the Unknown_Text by itself, one character every 40 ms, with a line break counting as one character, starting with an empty Shown_Text.
3. WHILE Ending_B is a Reduced_Ending, THE Desktop SHALL show the full Unknown_Text at once.
4. THE Unknown_Window SHALL show the Unknown_Lines in the Glossary order, with no blank lines, so that the Shown_Text of the complete note equals the Unknown_Text.
5. WHEN the Unknown_Window opens, THE Desktop SHALL announce the full Unknown_Text once through the Live_Region, and SHALL announce no partial text.
6. WHEN the player closes the Unknown_Window before typing ends, THE Desktop SHALL stop the typing, and the Ending_B_Screen SHALL still appear at its scheduled time.
7. WHEN the Ending_B_Screen appears while the Unknown_Window is still typing, THE Desktop SHALL stop the typing and show the full Unknown_Text.
8. WHILE the Unknown_Window types, THE Desktop SHALL keep the line being typed visible by scrolling the article to its end after each typed character.
9. WHEN Ending_B starts again, THE Desktop SHALL close an earlier Unknown_Window first and then play the same sequence.
10. THE Sign_In_Toast SHALL keep its text, its single announcement, its notification sound rule (silent for a Reduced_Ending), and its display under Calm_Mode, and SHALL still appear when the player chooses "Close the laptop".
11. WHILE the Unknown_Window types, WHEN the player uses the Typing_Shortcut on its article, THE Desktop SHALL show the full Unknown_Text at once, cancel the pending typing Ending_Timer, and scroll the article to its end.
12. WHEN the player uses the Typing_Shortcut on the Unknown_Window, THE Desktop SHALL send no event to the Ending_Reducer and SHALL keep the pending `screen` Ending_Timer, so that the Ending_B_Screen still appears `SIGN_IN_HOLD_MS` (8280 ms) after the choice.
13. IF the player uses the Typing_Shortcut on the Unknown_Window while no typing runs (after typing has ended, after an earlier Typing_Shortcut, or in a Reduced_Ending), THEN THE Desktop SHALL leave the Shown_Text, the Ending_Timers, the Ending_Reducer state, and the Live_Region unchanged.
14. WHEN the player uses the Typing_Shortcut on the Unknown_Window, THE Desktop SHALL keep the single announcement of the full Unknown_Text of criterion 5 and SHALL make no further announcement.
15. THE Unknown_Window SHALL follow the same Typing_Shortcut rules as the Mira_Message_Window in Requirement 1, criteria 15 to 17: a player action with no Scare_Keystroke, `preventDefault` on Enter with propagation kept, no visible skip button, and no effect from Enter while the article does not have focus.

### Requirement 7: Ending_B_Screen

**User Story:** As a player, I want the black screen to hint that Mira is still out there, so that Ending_B leaves a question open.

#### Acceptance Criteria

1. WHEN `SIGN_IN_HOLD_MS` (8280 ms) have passed after the player chose "Close the laptop", THE Desktop SHALL show the Ending_B_Screen.
2. THE Ending_B_Screen SHALL show, in this order, the existing "11:52 PM", the existing "October 31", the Ending_B_Note in a `p.ending-b__note` element with the id `ending-b-note`, and the existing "Try again" button.
3. THE Ending_B_Screen SHALL reference the Ending_B_Note through `aria-describedby="ending-b-note"` and SHALL keep its existing `role="dialog"`, `aria-modal="true"`, and `aria-labelledby="ending-b-time"`.
4. THE Ending_B_Screen SHALL keep its existing fade rule (class `ending-b ending-b--fade` outside a Reduced_Ending, class `ending-b` for a Reduced_Ending), its focus on "Try again", its focus trap, its inert Desktop, and its single `onDialogOpen` call.
5. WHEN the player activates "Try again" or presses Escape on the Ending_B_Screen, THE Desktop SHALL keep the existing behavior: remove the Ending_B_Screen, call `onDialogClose` once, move focus to the Icon_Grid, and keep `send_evidence.exe` openable.

### Requirement 8: Shared typing rules

**User Story:** As a player, I want the self-typing text to behave the same in both endings, so that it never interferes with my input or the scares.

#### Acceptance Criteria

1. THE Desktop SHALL change only the text of a Typing_Window while typing, and SHALL make no Scare_Keystroke and dispatch no keyboard event, so that typing counts as no player keystroke for the Scare_Gate and the Quest_Engine.
2. WHILE a Typing_Window types, THE Shown_Text SHALL equal `typedPrefix(Final_Text, n)`, where `n` is the number of characters typed so far, so that the Shown_Text is always a prefix of the Final_Text.
3. THE `src/game/ending.js` module SHALL provide a pure function `typedLines(text, count)` that returns `typedPrefix(text, count).split("\n")`, and the Desktop SHALL render a Typing_Window from `typedLines` through the Notes_Renderer or by setting paragraph text to the same lines.
4. IF `typedLines` receives a non-string text or a count that is not a finite number, THEN THE `typedLines` function SHALL return `[""]` without throwing.
5. THE Desktop SHALL type at most one Typing_Window at a time, and SHALL start each typing step through an Ending_Timer.

### Requirement 9: Ending_Reducer contract

**User Story:** As a developer, I want the ending sequences to stay inside the pure Ending_Reducer, so that every step is testable without the DOM.

#### Acceptance Criteria

1. THE Ending_Reducer SHALL keep its state shape `{ phase, choice, reduced }`, its existing phases, and the new phases `aToast`, `aTitle`, and `aContinue`, and `createEndingState()` SHALL still return `{ phase: "idle", choice: null, reduced: false }`.
2. THE `src/game/ending.js` module SHALL export these constants with these values: `TYPE_INTERVAL_MS` 40 (unchanged), `CREDITS_DELAY_MS` 2000 (unchanged value, now the delay from the letter's end to the Mira_Toast), `TITLE_CARD_DELAY_MS` 3000, `TITLE_LINE_DELAY_MS` 1500, `ENDING_A_CREDITS_MS` equal to `CREDITS_DELAY_MS + TITLE_CARD_DELAY_MS + TITLE_LINE_DELAY_MS` (6500), `UNKNOWN_DELAY_MS` 2000, `UNKNOWN_HOLD_MS` 3000, `SIGN_IN_HOLD_MS` equal to `UNKNOWN_DELAY_MS + UNKNOWN_TEXT.length * TYPE_INTERVAL_MS + UNKNOWN_HOLD_MS` (8280), and `FADE_MS` 1500 (unchanged).
3. THE `src/game/ending.js` module SHALL export the texts `MIRA_LETTER_LINES` (frozen), `MIRA_MESSAGE` (the Mira_Letter_Text), `TITLE_SECOND_LINE` ("She does."), `CONTINUE_LABEL` ("Continue"), `CREDITS_LINES` (frozen), `UNKNOWN_TITLE` ("unknown.txt"), `UNKNOWN_LINES` (frozen), `UNKNOWN_TEXT` (the Unknown_Text), and `ENDING_B_NOTE` (the Ending_B_Note), and SHALL keep every existing export with its existing name.
4. THE `src/game/ending.js` module SHALL stay pure, with no import, no DOM, no clock, and no storage access.
5. THE Ending_Reducer SHALL make exactly these transitions, where "unchanged" marks a transition that exists today with the same effects:

   | Phase | Event | Next phase | Ending_Effects, in order | Status |
   |---|---|---|---|---|
   | `idle` | `open` | `choice` | `openChoice` | unchanged |
   | `choice` | `cancel` | `idle` | `closeChoice` | unchanged |
   | `choice` | `choose` A, not reduced | `aTyping` | `save("A")`, `closeChoice`, `reportChoice("A")`, `openMessage({ instant: false })` | unchanged |
   | `choice` | `choose` A, reduced | `aWaitCredits` | `save("A")`, `closeChoice`, `reportChoice("A")`, `openMessage({ instant: true })`, `schedule("credits", CREDITS_DELAY_MS)` | unchanged |
   | `choice` | `choose` B | `bSignIn` | `save("B")`, `closeChoice`, `reportChoice("B")`, `showSignIn({ silent: reduced })`, `schedule("unknown", UNKNOWN_DELAY_MS)`, `schedule("screen", SIGN_IN_HOLD_MS)` | changed |
   | `aTyping` | `typingDone` or `messageClosed` | `aWaitCredits` | `stopTyping`, `schedule("credits", CREDITS_DELAY_MS)` | unchanged |
   | `aWaitCredits` | `timer` `credits` | `aToast` | `showMiraToast({ silent: reduced })`, `schedule("titleCard", TITLE_CARD_DELAY_MS)` | changed |
   | `aToast` | `timer` `titleCard` | `aTitle` | `showTitleCard({ fade: !reduced })`, `schedule("titleLine", TITLE_LINE_DELAY_MS)` | new |
   | `aTitle` | `timer` `titleLine` | `aContinue` | `openCredits`, `showTitleLine` | new |
   | `aContinue` | `continue` | `idle` | `removeTitleCard` | new |
   | `bSignIn` | `timer` `unknown` | `bSignIn` | `openUnknown({ instant: reduced })` | new |
   | `bSignIn` | `timer` `screen` | `bScreen` | `showEndingB({ fade: !reduced })` | unchanged |
   | `bScreen` | `tryAgain` | `idle` | `removeEndingB` | unchanged |
   | any phase except `destroyed` | `destroy` | `destroyed` | `cancelAll` | unchanged, now also for `aToast`, `aTitle`, and `aContinue` |

6. IF the Ending_Reducer receives any phase and event pair outside the table in criterion 5, a malformed state, or a malformed event, THEN THE Ending_Reducer SHALL return the same state object and no Ending_Effects, without throwing.
7. WHILE the phase is `destroyed`, THE Ending_Reducer SHALL return no Ending_Effects for every event.
8. THE Ending_Reducer SHALL emit `save` only for a `choose` with `"A"` or `"B"` in the `choice` phase, so that every new transition saves nothing.

### Requirement 10: Desktop effects for the new steps

**User Story:** As a developer, I want each new Ending_Effect to map to one small Desktop action, so that the Desktop stays thin.

#### Acceptance Criteria

1. WHEN the Desktop runs `showMiraToast`, THE Desktop SHALL call the optional `showMiraToast` option with `{ silent: effect.silent || isCalm() }` inside a `try`.
2. WHEN the Desktop runs `showTitleCard`, THE Desktop SHALL build the Title_Card of Requirement 3, with the class `title-card title-card--fade` when `fade` is `true` and the class `title-card` otherwise.
3. WHEN the Desktop runs `showTitleLine`, THE Desktop SHALL add the Title_Second_Line and the Continue_Button to the Title_Card, announce "She does.", and focus the Continue_Button.
4. WHEN the Desktop runs `openCredits`, THE Desktop SHALL open the Credits_Window with the Credits_Lines.
5. WHEN the Continue_Button is activated or Escape is pressed while the Continue_Button is shown, THE Desktop SHALL send the `continue` event to the Ending_Reducer.
6. WHEN the Desktop runs `removeTitleCard`, THE Desktop SHALL do the steps of Requirement 3.8.
7. WHEN the Desktop runs `openUnknown`, THE Desktop SHALL open the Unknown_Window of Requirement 6, typed or instant as the effect says.
8. WHEN the Desktop runs `showEndingB`, THE Desktop SHALL also do Requirement 6.7 and add the Ending_B_Note of Requirement 7.2.
9. WHERE the new optional options of this feature are not passed to `mountDesktop`, THE Desktop SHALL run every other flow exactly as before.

### Requirement 11: Cancellation, Reset, and saving

**User Story:** As a player, I want leaving or resetting the game to stop every ending step at once, so that nothing appears afterwards.

#### Acceptance Criteria

1. WHEN the Desktop is destroyed during any phase of Ending_A or Ending_B, THE Desktop SHALL cancel every Ending_Timer, remove the Title_Card and the Ending_B_Screen without calling `onDialogClose`, and leave no pending Ending_Timer.
2. WHEN the player confirms "Reset game" during any phase of Ending_A or Ending_B, THE Desktop SHALL send `destroy` to the Ending_Reducer before the existing reset continues, so that criterion 1 applies.
3. WHILE the Desktop is destroyed, THE Desktop SHALL change no window text, open no window, show no Atmosphere_Toast, call no option callback, and save nothing in response to a pending timer, a window close, or a button click.
4. THE feature SHALL save no new Progress field and SHALL keep `PROGRESS_VERSION`, the Progress keys, and the one `endingChosen` save per choice unchanged.
5. THE feature SHALL store no typing position, no Title_Card state, and no open window in localStorage.

### Requirement 12: Accessibility and content

**User Story:** As a player using a keyboard, a screen reader, Calm_Mode, or Reduced_Motion, I want the new windows and screens to work like the existing ones.

#### Acceptance Criteria

1. THE Mira_Message_Window, the Unknown_Window, and the Credits_Window SHALL open, focus, move, resize, minimize, maximize, scroll, and close through the Window_Manager with the same mouse and keyboard support as the existing `messages.db` Notes window.
2. THE Title_Card, the Title_Second_Line, the Continue_Button, the Mira_Toast, the Ending_B_Note, and the text of the new windows SHALL show text at 16px (1rem) or larger, with a contrast ratio of at least 4.5:1 against their backgrounds.
3. THE Continue_Button SHALL be reachable with Tab, activate with Enter and Space, and show a visible focus ring.
4. THE feature SHALL put every new style in `styles/endings.css`, with every `font-size` at 1rem or larger.
5. THE new user-facing text SHALL contain no Microsoft product name, logo, or branding, including the brand word list of `tests/late.static.test.js`.
6. THE new user-facing text SHALL contain none of the gore and threat words of `tests/late.static.test.js`, and SHALL contain no "F12" and no "console" in any letter case.
7. THE new user-facing text SHALL imply what happened to Mira only through her letter and the notes, with no violence, gore, or explicit threat.
8. THE feature SHALL add no sound, image, or font file, no new app, no Desktop icon, no Taskbar pinned app, and no Start_Menu entry.
9. THE feature SHALL keep the text of the Sign_In_Toast, the Ending_Choice_Dialog, "11:52 PM", "October 31", and "Try again" unchanged.

### Requirement 13: Unchanged behavior

**User Story:** As a maintainer, I want everything outside the two endings to behave exactly as before.

#### Acceptance Criteria

1. THE Desktop SHALL keep the Ending_Choice_Dialog, its Escape behavior, its focus, and its `onDialogOpen` and `onDialogClose` calls unchanged.
2. THE Desktop SHALL keep one `endingChosen` save per choice, the Ending_Rank merge (`null` < `"B"` < `"A"`), and the `onEndingChosen` call unchanged.
3. THE team page restore rule SHALL stay unchanged: Mira's card is restored exactly when the saved `endingChosen` is `"A"`.
4. THE Atmosphere SHALL keep every existing export, scare name, toast kind, and the result of `buildCorvinToast()` with no argument unchanged.

### Requirement 14: Existing test edits

**User Story:** As a maintainer, I want the exact list of existing test edits, so that I can check that every edit comes from the changed ending texts or the replaced ending sequences.

#### Acceptance Criteria

1. THE Test_Suite SHALL pass every existing test after this feature is added, with only the edits listed in criterion 2.
2. THE Test_Suite SHALL apply exactly these edits to `tests/endings.test.js`, and no other edit to that file:
   a. In the import from `"../src/game/ending.js"`, add `ENDING_A_CREDITS_MS`, `TITLE_CARD_DELAY_MS`, and `UNKNOWN_DELAY_MS` to the named imports. No import is removed.
   b. In the test `` `choice + choose B (reduced ${reduced}) shows the sign-in and schedules the screen` ``, insert the line `{ type: "schedule", name: "unknown", ms: UNKNOWN_DELAY_MS },` between `{ type: "showSignIn", silent: reduced },` and `{ type: "schedule", name: "screen", ms: SIGN_IN_HOLD_MS },`.
   c. Rename the test `"aWaitCredits + timer credits opens the credits and returns to idle"` to `"aWaitCredits + timer credits shows the Mira toast and schedules the title card"`, and replace `"idle", [{ type: "openCredits" }]` with `"aToast", [{ type: "showMiraToast", silent: false }, { type: "schedule", name: "titleCard", ms: TITLE_CARD_DELAY_MS }]`.
   d. In the test `"typedPrefix clamps the count to the message"`, replace the expected `"Y"` with `"I"`, `"You f"` with `"If yo"`, and `"Yo"` with `"If"`.
   e. Rename the test `"creditsLines gives the game title, then the fiction line"` to `"creditsLines gives the seven credits lines in order"`, and replace the expected array `["Searching for the Developer That Doesn't Exist", "All characters are fictional."]` with the seven Credits_Lines in the Glossary order. The call `creditsLines(GAME_TITLE)` stays.
   f. Replace the helper `const miraText = (f) => windowEl(f, "file:mira.txt").querySelector("p.notes-article__line").textContent;` with `const miraText = (f) => lineTexts(windowEl(f, "file:mira.txt")).join("\n");`.
   g. Rename the test `"Ending_A saves once, types one character per 40 ms, and opens the credits 2000 ms later"` to `"Ending_A saves once, types one character per 40 ms, and opens the credits after the title card"`. In that test, replace `tick(CREDITS_DELAY_MS - 1);` with `advance(ENDING_A_CREDITS_MS - 1);`, and replace the expected `[GAME_TITLE, "All characters are fictional."]` with the seven Credits_Lines in the Glossary order.
   h. In the test `` `Ending_A under ${mode} shows the full message at once` ``, replace `tick(CREDITS_DELAY_MS - 1);` with `advance(ENDING_A_CREDITS_MS - 1);`.
   i. In the test `"closing the Mira_Message_Window early stops the typing and still opens the credits"`, replace `tick(CREDITS_DELAY_MS - 1);` with `advance(ENDING_A_CREDITS_MS - 1);`.
   j. In the test `"send_evidence.exe opens the Ending_Choice_Dialog again after Ending_A and after Ending_B"`, replace `advance(TYPE_INTERVAL_MS * MIRA_MESSAGE.length + CREDITS_DELAY_MS);` with `advance(TYPE_INTERVAL_MS * MIRA_MESSAGE.length + ENDING_A_CREDITS_MS);`, and insert the line `f.desktop.element.find(cls("title-card__continue")).dispatch("click");` directly after `assert.equal(windowIds(f).includes("ending:credits"), true);`.
3. THE edits of criterion 2 SHALL be justified as follows: edits a, d, e, f, and the expected lines in g come from the changed `MIRA_MESSAGE` and Credits_Lines texts; edit b comes from the replaced flow between the Sign_In_Toast and the Ending_B_Screen; edits c, g (timing), h, i, and j come from the Mira_Toast and Title_Card that the replaced Ending_A places before the Credits_Window.
4. THE Test_Suite SHALL keep every other existing test file unchanged, including these files that read ending texts or timings:
   - `tests/ending.reducer.property.test.js`, because every accepted Ending_A still reaches `openCredits` through timers alone (Requirement 9.5) and every new transition saves nothing;
   - `tests/pythonNotes.dialogGuard.test.js`, because the Ending_B_Screen still appears after one `mock.timers.tick(SIGN_IN_HOLD_MS)` from the choice, with the hooks `onDialogOpen`, `onDialogClose`, `onDialogOpen`;
   - `tests/late.static.test.js`, because `ending.js` stays import-free, every existing export stays a string or function, `main.js` still passes the four existing callbacks, every `font-size` in `styles/endings.css` stays at 1rem or larger, and the new `MIRA_MESSAGE` and Credits_Lines contain no brand, gore, or threat word;
   - `tests/thoughts.content.test.js`, because every string export of `ending.js` and `atmosphere.js` and every Credits_Line contains no "F12" and no "console";
   - `tests/secondToast.test.js` and every other `tests/atmosphere*`, `tests/corvin*`, and `tests/scares*` file, because the Atmosphere changes are additive.
5. WHEN an existing test is edited under criterion 2, THE edited test SHALL still check the same kinds of behavior as before: exact effect lists, exact texts, the per-character typing loop, one announcement of the full message, no Scare_Keystroke, the Credits_Window opening time, no pending timer after the credits, and reopening after both endings.

### Requirement 15: New example-based tests

**User Story:** As a developer, I want every new text, step, and timing checked without a browser, so that regressions are caught fast.

#### Acceptance Criteria

1. THE Test_Suite SHALL include `tests/endingPolish.texts.test.js` that checks: the exact Mira_Letter_Lines, Credits_Lines, Unknown_Lines, Title_Second_Line, Continue label, Ending_B_Note, and Mira_Toast sender, message, and announcement; `MIRA_MESSAGE` equal to the lines joined by `"\n\n"` and `UNKNOWN_TEXT` equal to the lines joined by `"\n"`; `UNKNOWN_TEXT.length === 82`; the code points U+0027, U+2014, and U+00B7 at their places and no curly quote; every timing constant of Requirement 9.2; `creditsLines()` and `creditsLines(GAME_TITLE)` returning equal new arrays; and no brand, gore, threat, "F12", or "console" word in any new text.
2. THE Test_Suite SHALL include `tests/endingPolish.reducer.test.js` that checks every new and changed row of Requirement 9.5 for both `reduced` values, `destroy` from `aToast`, `aTitle`, and `aContinue`, and the ignored pairs `aToast` + `continue`, `aTitle` + `continue`, `aTitle` + `timer` `titleCard`, `aContinue` + `open`, `aContinue` + `timer` `titleLine`, `bScreen` + `timer` `unknown`, and `idle` + `continue`, each returning the same state object and no Ending_Effects.
3. THE Test_Suite SHALL include `tests/endingPolish.endingA.test.js`, on the fake DOM with mocked timers, that checks: the letter typed at 40 ms per character with the Shown_Text equal to `typedPrefix(MIRA_MESSAGE, n)` at chosen steps, the blank-line paragraphs, the scroll to the end, one announcement of the full letter, no Scare_Keystroke; the instant letter under Calm_Mode and under Reduced_Motion; the `showMiraToast` call 2000 ms after the letter with `silent: false`, and with `silent: true` under Calm_Mode, under Reduced_Motion, and when Calm_Mode turns on after the choice; the Title_Card at 3000 ms after the toast with its role, name, focus, inert Desktop, one `onDialogOpen`, the fade class only outside a Reduced_Ending, and one announcement of the Title_Line; the Title_Second_Line, Continue_Button, focus, and announcement at 1500 ms; Escape ignored before the Continue_Button and acting as Continue after it; the Credits_Window open behind the Title_Card with the seven Credits_Lines; Continue removing the Title_Card, one `onDialogClose`, and focus on the Credits_Window; Continue focusing the Icon_Grid when the Credits_Window was closed; a missing or throwing `showMiraToast` option; a full replay of Ending_A with the earlier windows closed first; and the Typing_Shortcut on the letter: a click on the article and, in a separate test, Enter with the article focused, each during typing, show the full Mira_Letter_Text at once, leave no pending typing timer, and add no character on later ticks; the shortcut reports `typingDone` once, shown by exactly one `showMiraToast` call `CREDITS_DELAY_MS` after the shortcut, the Title_Card `TITLE_CARD_DELAY_MS` later, and the Credits_Window `ENDING_A_CREDITS_MS` after the shortcut, measured with the mocked clock; the Enter `keydown` has `defaultPrevented` set and still reaches a document-level listener; a click or Enter after typing has ended, after an earlier shortcut, and in a Reduced_Ending changes no text, timer, reducer state, or announcement; Enter while the article does not have focus (for example on the window title bar) leaves the typing running; the shortcut makes no `noteKeystroke` call; and the full letter is announced exactly once.
4. THE Test_Suite SHALL include `tests/endingPolish.endingB.test.js`, on the fake DOM with mocked timers, that checks: the Unknown_Window at 2000 ms with its title, font, and label; typing at 40 ms per character with the Shown_Text equal to `typedPrefix(UNKNOWN_TEXT, n)`; the instant note under Calm_Mode and under Reduced_Motion; one announcement of the full note and no Scare_Keystroke; the Ending_B_Screen at exactly `SIGN_IN_HOLD_MS` with the Ending_B_Note between the date and "Try again" and its `aria-describedby`; the full note when the screen appears during typing; an early close of the Unknown_Window stopping the typing while the screen still appears on time; "Try again" and Escape unchanged; a replay of Ending_B with the earlier Unknown_Window closed first; and the Typing_Shortcut on the note: a click on the article and, in a separate test, Enter with the article focused, each during typing, show the full Unknown_Text at once, leave no pending typing timer, and add no character on later ticks; the shortcut sends no Ending_Reducer event and the Ending_B_Screen still appears at exactly `SIGN_IN_HOLD_MS` after the choice; repeated clicks and Enter presses, a shortcut after typing has ended, and a shortcut in a Reduced_Ending change nothing; Enter while the article does not have focus leaves the typing running; the shortcut makes no `noteKeystroke` call; and the full note is announced exactly once.
5. THE Test_Suite SHALL include `tests/endingPolish.cancel.test.js`, on the fake DOM with mocked timers, that checks for each phase `aTyping`, `aWaitCredits`, `aToast`, `aTitle`, `aContinue`, `bSignIn` before and after the Unknown_Window opens, and `bScreen`: `destroy()` and a confirmed "Reset game" leave no pending timer, no Title_Card, and no Ending_B_Screen, and later ticks, window closes, and button clicks change no text, open no window, call no option callback, and save nothing.
6. THE Test_Suite SHALL include `tests/endingPolish.miraToast.test.js` that checks the Mira_Toast DOM, class, role, accessible name, sender, message, one announcement, one sound when `silent` is `false`, no sound when `silent` is `true`, display under Calm_Mode and with a blocking Scare_Gate, the 8000 ms close, the close button, no dimming, replacement of a visible Atmosphere_Toast, removal when Calm_Mode turns on, and `false` after destroy.
7. THE Test_Suite SHALL include `tests/endingPolish.static.test.js` that checks: `src/game/ending.js` has no import; `src/main.js` passes `showMiraToast` to `mountRealDesktop`; every `font-size` in `styles/endings.css` is at least 1rem; `styles/endings.css` has the `.calm-mode` and `prefers-reduced-motion` guards that set `animation: none` for `.title-card--fade`; and every path under `assets/` referenced in the code and CSS files this feature changes (`src/game/ending.js`, `src/os/desktop.js`, `src/os/atmosphere.js`, `src/main.js`, and `styles/endings.css`) names an asset file that existed before this feature: a `.gitkeep` file under `assets/fonts`, `assets/images`, or `assets/sounds`, or one of the seven SVGs `assets/images/hallowin-logo.svg`, `assets/images/mira-avatar.svg`, `assets/images/team-blank.svg`, `assets/images/team-daniel.svg`, `assets/images/team-iris.svg`, `assets/images/team-tomas.svg`, and `assets/images/wallpaper.svg`. The test SHALL check only these references and SHALL NOT compare the whole `assets/` file list, so that later features can add assets.
8. THE Test_Suite SHALL treat every test of Requirements 15 and 16 as required; none SHALL be marked optional.

### Requirement 16: New property tests

**User Story:** As a developer, I want property tests for the ending logic and the typing, so that random sequences cannot break the endings.

#### Acceptance Criteria

1. THE Test_Suite SHALL include `tests/endingPolish.reducer.property.test.js`: for any start state (valid states of every phase plus malformed values) and any sequence of events (every event type of Requirement 9.5 with any `choice`, `reduced`, and timer `name`, plus malformed events), `reduceEnding` never throws, always returns an object with a known phase and an `effects` array, returns no Ending_Effects for every event after a `destroy`, and emits `save` only for a valid `choose` in the `choice` phase.
2. THE Test_Suite SHALL include `tests/endingPolish.typedText.property.test.js`: for any string text and any count (including negative, fractional, huge, and `NaN` values) and for the Mira_Letter_Text and the Unknown_Text with every count from 0 to their length, `typedLines(text, count).join("\n")` equals `typedPrefix(text, count)`, is a prefix of the text, every line except the last equals the matching line of the full text, and the last line is a prefix of the matching full line.
3. THE Test_Suite SHALL include `tests/endingPolish.desktopTyping.property.test.js`: on the fake DOM with mocked timers, for any timeline of time advances, early window closes, Calm_Mode changes, and Typing_Shortcut actions (clicks on the article and Enter with the article focused, in any order and any number, including after typing has ended) during Ending_A and Ending_B, the Shown_Text of each Typing_Window is a prefix of its Final_Text at every sample, never gets shorter while its window is open, equals the Final_Text right after any Typing_Shortcut used while it types, and equals the Final_Text after typing ends without an early close; `typingDone` reaches the Ending_Reducer at most once per Ending_A run; and the `noteKeystroke` option is never called.
4. THE Test_Suite SHALL include `tests/endingPolish.destroy.property.test.js`: on the fake DOM with mocked timers, for any timeline of choices, time advances, window closes, Continue and "Try again" clicks, and one `destroy()` or confirmed "Reset game" at a random point, no pending Ending_Timer remains after the destroy, and nothing afterwards changes window text, opens a window, shows a toast, calls an option callback, or saves.
5. THE Test_Suite SHALL put each property test in its own file with `numRuns` of at least 100, tagged with `Feature: hallowin-ending-polish`, the property number, and the requirements it validates.
6. THE Test_Suite SHALL run with `npm test` (`node --test`) as a single run, with no watch mode.

### Requirement 17: Documentation

**User Story:** As a maintainer or judge, I want the docs to match the new endings.

#### Acceptance Criteria

1. THE README SHALL replace the Ending A and Ending B descriptions in the Chapters 4 to 6 section with the new sequences: the letter, the Mira_Toast and its Calm_Mode rule, the Title_Card and its fade rule, the seven Credits_Lines, replay, the Unknown_Window, the Ending_B_Note, the new timings, and the Typing_Shortcut: the player can finish the typing of the letter or of `unknown.txt` early by clicking the typed text or by pressing Enter while the text has focus, with no visible skip button.
2. THE README credits section SHALL state that the Title_Card, the Unknown_Window, and the new Credits_Window are text only, that the Mira_Toast reuses the synthesized notification sound and is silent in Calm_Mode and with reduced motion, and that the feature adds no sound, image, or font file.
3. THE README SHALL list the new test files of Requirements 15 and 16 in its test list.
4. THE `docs/manual-qa.md` file SHALL replace the section 23 checks that expect "You found me. Now they can't say I don't exist.", typing "in about 2 seconds", a Credits_Window "about 2 seconds" after the message with the game title and "All characters are fictional.", and the Ending_B_Screen "About 2 seconds later", with checks for the new texts and timings.
5. THE `docs/manual-qa.md` file SHALL add manual checks for: the letter typing, paragraphs, scrolling, and one screen reader announcement; the Mira_Toast in normal mode, in Calm_Mode (shown, silent), and with reduced motion; the Title_Card fade, the second line after about 1.5 seconds, focus, Tab, Escape, and Continue; the Credits_Window lines and focus; replaying Ending_A; the Unknown_Window typing, instant note, and early close; the Ending_B_Note; Reset and reload during each ending step; keyboard-only and screen reader use; viewport sizes 1280x720 and 1920x1080; and the Typing_Shortcut: a click on the letter during typing and a click on `unknown.txt` during typing each show the full text at once, Enter with the article focused shows the full text at once, Enter while the article does not have focus leaves the typing running, the Ending_A sequence continues after the shortcut with the Mira_Toast about 2 seconds later and the Title_Card about 3 seconds after that, the Ending_B_Screen still appears about 8.3 seconds after "Close the laptop", and a click or Enter after typing has ended changes nothing.

## Out of Scope

New sound, image, or font files; new Progress fields or a version bump; changes to the Ending_Choice_Dialog, the Sign_In_Toast text, the Scare_Gate rules, the team page, quests, thoughts, or Python Notes; a visible skip button or any other visible control for the typing (the Typing_Shortcut of Requirements 1 and 6 is in scope and has no visible control); auto-closing the ending windows; and changes to any other spec.
