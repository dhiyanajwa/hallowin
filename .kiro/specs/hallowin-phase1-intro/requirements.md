# Requirements Document

## Introduction

HalloWin Phase 1 delivers the intro of the educational horror game "Search History: The Last Login". The player finds the laptop of Mira Hale, a programmer who vanished on Halloween a year ago. The laptop runs a fake Windows 11 style desktop called HalloWin in the browser. Phase 1 covers the boot animation, the lock screen, Mira's sticky note, the tutorial Python unlock, the success transition to an empty placeholder desktop, Calm Mode, and saved progress. The full desktop, taskbar, start menu, apps, and chapters are out of scope.

The game is a static site built with plain HTML, CSS, and JavaScript. Pyodide runs the player's Python in the browser. No backend is used. All visuals and sounds are original or royalty-free, and no Microsoft logos, names, or branding appear.

## Glossary

- **HalloWin**: The fake Windows 11 style operating system shown in the browser.
- **Game**: The complete browser application for Phase 1.
- **Boot_Screen**: The screen that shows a black background, then the HalloWin logo with a loading indicator.
- **Lock_Screen**: The screen showing Mira's avatar, her name, a clock, and the password area.
- **Password_Area**: The region of the Lock_Screen that holds the password box, or the Tutorial_Problem after the Sticky_Note is dismissed.
- **Sticky_Note**: The note.txt window displayed over the Lock_Screen with Mira's message.
- **Tutorial_Problem**: The Python problem that replaces the password box: complete `print("___")` so the computer says the password "open".
- **Code_Box**: The text input where the player types Python code.
- **Run_Button**: The button labelled "Run Code".
- **Hint_Button**: The button labelled "Hint".
- **Python_Runner**: The main-thread module that sends the player's Python to the Python_Worker, enforces the execution time limit, and returns captured output or an error.
- **Python_Worker**: The Web Worker that loads Pyodide and executes the player's Python off the main thread.
- **Output_Cap**: The maximum captured standard output length of one run, 10,000 characters.
- **Execution_Start**: The moment the Python_Worker begins executing the player's code, after Pyodide has finished loading.
- **Answer_Checker**: A pure function that decides whether the captured output of the player's program is correct. The function takes plain values as input, returns a result, and does not use the DOM, Pyodide, or storage.
- **Unlock_Dialog**: The shared "Access Denied" dialog component through which every locked item opens.
- **Feedback_Message**: An in-world message shown to the player after a run, in the voice of the laptop.
- **Calm_Mode**: A player setting that disables every scare and scary effect.
- **Scare**: Any sudden or unsettling visual or audio effect, such as a flicker, glitch, or jump sound.
- **Progress_Store**: The module that saves and loads game progress in localStorage.
- **Placeholder_Desktop**: The empty desktop shown after a successful unlock in Phase 1.
- **Reset_Option**: The control labelled "Reset game" that clears saved progress.
- **Success_Chime**: The soft sound played when the Tutorial_Problem is solved.

## Requirements

### Requirement 1: Boot animation

**User Story:** As a player, I want to see the laptop start up, so that I feel I have switched on a real machine.

#### Acceptance Criteria

1. WHEN the Game loads with no saved progress, THE Boot_Screen SHALL display a black screen for 1 second.
2. WHEN the black screen period ends, THE Boot_Screen SHALL display the HalloWin logo with a loading indicator.
3. WHEN the loading indicator has been displayed for 3 seconds, THE Game SHALL transition from the Boot_Screen to the Lock_Screen.
4. THE Boot_Screen SHALL use an original HalloWin logo that contains no Microsoft logos, names, or branding.
5. WHEN the player presses the Escape key or the Enter key during the Boot_Screen, THE Game SHALL transition to the Lock_Screen immediately.
6. WHILE Calm Mode is enabled, THE Boot_Screen SHALL display the logo and loading indicator without flicker or glitch effects.

### Requirement 2: Lock screen

**User Story:** As a player, I want a Windows 11 style lock screen with Mira's identity, so that I know whose laptop this is.

#### Acceptance Criteria

1. WHEN the Lock_Screen is displayed, THE Lock_Screen SHALL show Mira's avatar, the name "Mira Hale", a clock, and a password box.
2. THE Lock_Screen SHALL update the clock once per minute with the current local time in 12-hour or 24-hour format matching the browser locale.
3. WHILE the password box is displayed, THE Lock_Screen SHALL show a blinking text cursor in the password box.
4. WHILE Calm Mode is enabled, THE Lock_Screen SHALL display the cursor blink at a rate no faster than 1 blink per second.
5. THE Lock_Screen SHALL use original assets and styling that resemble a modern flat desktop without using Microsoft branding.

### Requirement 3: Sticky note

**User Story:** As a player, I want to read Mira's message, so that I understand the story and how the game works.

#### Acceptance Criteria

1. WHEN the Lock_Screen is displayed and the Sticky_Note has not been dismissed, THE Game SHALL display the Sticky_Note as a window titled "note.txt" over the Lock_Screen.
2. THE Sticky_Note SHALL display the following message in handwriting-style text, with the line breaks shown here:

   "If you're reading this, you found my laptop.
   My name is Mira. If I'm not back by Halloween, something happened to me.
   Everything I know is locked inside this computer. I locked it myself, on purpose.
   To open a file, you must solve the problem it asks. It's Python. Don't be scared. I'll teach you everything you need.
   Take your time. Read the emails. Learn. Then solve.
   And if the computer starts acting strange... don't panic. It's only trying to help you.
   Probably.
   - Mira"
3. THE Sticky_Note SHALL include a button labelled "OK, I'll help".
4. WHEN the player activates the "OK, I'll help" button, THE Game SHALL close the Sticky_Note and display the Tutorial_Problem in the Password_Area.
5. WHEN the Sticky_Note opens, THE Game SHALL move keyboard focus to the "OK, I'll help" button.
6. WHILE the Sticky_Note is displayed, THE Game SHALL keep keyboard focus within the Sticky_Note.

### Requirement 4: Tutorial problem display

**User Story:** As a player, I want a small Python problem in place of the password box, so that I learn Python by unlocking the laptop.

#### Acceptance Criteria

1. WHEN the Sticky_Note is dismissed, THE Password_Area SHALL display the prompt text explaining that `print("___")` should make the computer say the password "open".
2. THE Password_Area SHALL display a Code_Box pre-filled with `print("___")`.
3. THE Password_Area SHALL display a Run_Button labelled "Run Code" and a Hint_Button labelled "Hint".
4. THE Code_Box SHALL accept multi-line text input.
5. THE Code_Box SHALL display text in a monospaced font at a size of at least 16 pixels.
6. WHEN the Tutorial_Problem is displayed, THE Game SHALL move keyboard focus to the Code_Box.
7. THE Game SHALL present the Tutorial_Problem through the shared Unlock_Dialog component.

### Requirement 5: Running player code

**User Story:** As a player, I want my Python to run for real, so that I learn actual Python behavior.

#### Acceptance Criteria

1. WHEN the player activates the Run_Button, THE Python_Runner SHALL send the Code_Box contents to the Python_Worker for execution using Pyodide.
2. WHEN the player presses Ctrl+Enter in the Code_Box, THE Game SHALL perform the same action as activating the Run_Button.
3. THE Python_Worker SHALL load Pyodide and execute player code in a Web Worker, separate from the main thread.
4. WHILE Pyodide is loading, THE Game SHALL display the status "Loading Python..." and disable the Run_Button.
5. WHEN the status "Loading Python..." is displayed, THE Game SHALL announce the status to assistive technology through a live region.
6. WHEN Pyodide finishes loading, THE Game SHALL remove the "Loading Python..." status, enable the Run_Button, and announce to assistive technology through a live region that Python is ready.
7. WHEN the player's code finishes executing, THE Python_Runner SHALL return the text written to standard output.
8. WHEN Execution_Start occurs, THE Python_Runner SHALL start a 5-second execution timer.
9. THE Python_Runner SHALL exclude the time spent loading Pyodide from the 5-second execution timer.
10. IF the 5-second execution timer expires before the player's code finishes, THEN THE Python_Runner SHALL terminate the Python_Worker and start a new Python_Worker.
11. IF the 5-second execution timer expires, THEN THE Game SHALL display the Feedback_Message "The laptop is stuck in a loop. Try again."
12. WHILE a new Python_Worker is loading Pyodide after a restart caused by a timeout or an Output_Cap overflow, THE Game SHALL display the status "Loading Python..." and disable the Run_Button until Pyodide has finished loading.
13. IF Pyodide fails to load, THEN THE Game SHALL display the Feedback_Message "The laptop can't think right now. Check your connection and reload." and enable a retry button.
14. WHILE player code is executing, THE Game SHALL disable the Run_Button.
15. THE Python_Worker SHALL execute player code without access to network requests or browser page elements.
16. IF the captured standard output of the player's code exceeds the Output_Cap, THEN THE Python_Runner SHALL terminate the Python_Worker and start a new Python_Worker.
17. IF the captured standard output exceeds the Output_Cap, THEN THE Game SHALL display the Feedback_Message "The laptop is overwhelmed. Try again."
18. WHEN the Python_Runner starts a new Python_Worker, THE Python_Worker SHALL load Pyodide from the browser cache when a cached copy is available.
19. WHEN the Python_Worker starts executing a run, THE Python_Worker SHALL provide a clean Python namespace that contains no variables, functions, or imports from any earlier run.

### Requirement 6: Answer checking

**User Story:** As a player, I want any correct way of printing "open" to work, so that I am judged on what my program does.

#### Acceptance Criteria

1. WHEN the Python_Runner returns output, THE Answer_Checker SHALL compare the output to the expected value "open" and not the source code.
2. WHEN the output, after removing a single trailing newline, is exactly "open", THE Answer_Checker SHALL return a correct result.
3. WHEN the output differs from "open" in any other way, THE Answer_Checker SHALL return an incorrect result.
4. THE Answer_Checker SHALL return a correct result for each of the programs `print("open")`, `print('open')`, `print("op" + "en")`, `x = "open"` followed by `print(x)`, and `print("""open""")`.
5. THE Answer_Checker SHALL return an incorrect result for output "Open", "OPEN", " open", "open ", "opened", and the empty string.
6. THE Answer_Checker SHALL return an incorrect result for a program whose source text contains `open` but whose output is not "open".
7. THE Answer_Checker SHALL return the same result for the same output on every call.
8. THE Answer_Checker SHALL compute its result from its input arguments only, without reading or writing the DOM, Pyodide, or storage.

### Requirement 7: Wrong answers and Python errors

**User Story:** As a player, I want friendly in-world feedback, so that mistakes feel like part of the story and not like failure.

#### Acceptance Criteria

1. IF the Answer_Checker returns an incorrect result, THEN THE Game SHALL display the Feedback_Message "Wrong password. The laptop stays locked." and keep the Lock_Screen locked.
2. IF the player's code raises a Python error, THEN THE Game SHALL display the Feedback_Message "The laptop is resisting you." followed by the Python error type and message.
3. IF the player's code raises a SyntaxError, THEN THE Game SHALL include the line number of the error in the Feedback_Message.
4. WHEN the player edits the Code_Box after a Feedback_Message is displayed, THE Game SHALL keep the Feedback_Message visible until the next run.
5. THE Game SHALL announce each Feedback_Message to assistive technology through a live region.
6. THE Game SHALL display each Feedback_Message without Scare effects.

### Requirement 8: Hints

**User Story:** As a player, I want progressive hints, so that I can get help without being given the answer too soon.

#### Acceptance Criteria

1. WHEN the player activates the Hint_Button for the first time on the Tutorial_Problem, THE Game SHALL display hint level 1, a nudge that tells the player to look at what is between the quotation marks.
2. WHEN the player activates the Hint_Button for the second time, THE Game SHALL display hint level 2, a narrower clue that tells the player to replace the underscores with the password word.
3. WHEN the player activates the Hint_Button for the third time, THE Game SHALL display hint level 3, the full answer `print("open")`.
4. WHEN the player activates the Hint_Button after hint level 3 has been displayed, THE Game SHALL display hint level 3 again.
5. WHEN a new hint level is displayed, THE Game SHALL keep all previously displayed hint levels visible.
6. THE Game SHALL announce each new hint level to assistive technology through a live region.
7. WHEN the player reloads the page during the Tutorial_Problem, THE Progress_Store SHALL restore the highest hint level the player has seen.

### Requirement 9: Successful unlock

**User Story:** As a player, I want a satisfying unlock, so that solving the problem feels rewarding.

#### Acceptance Criteria

1. WHEN the Answer_Checker returns a correct result, THE Game SHALL play the Success_Chime.
2. WHEN the Answer_Checker returns a correct result, THE Game SHALL display the Feedback_Message "Password accepted. Welcome back, Mira."
3. WHEN the Success_Chime starts, THE Game SHALL fade the screen from the Lock_Screen to the Placeholder_Desktop over 2 seconds.
4. THE Placeholder_Desktop SHALL display an empty desktop background with no icons, taskbar, or start menu.
5. WHEN the Placeholder_Desktop is displayed, THE Progress_Store SHALL save that the tutorial unlock is complete.
6. IF the browser blocks audio playback, THEN THE Game SHALL continue the fade without the Success_Chime.
7. WHILE Calm Mode is enabled, THE Game SHALL play the Success_Chime at its normal soft volume and fade without flicker.
8. THE Game SHALL use a royalty-free or self-made Success_Chime that is credited in the README.

### Requirement 10: Calm Mode

**User Story:** As a player who dislikes scares, I want a Calm Mode, so that I can play without scary effects.

#### Acceptance Criteria

1. THE Game SHALL provide a Calm Mode toggle that is visible on the Boot_Screen, the Lock_Screen, and the Placeholder_Desktop.
2. WHEN the player turns Calm Mode on, THE Game SHALL disable every Scare immediately.
3. WHILE Calm Mode is enabled, THE Game SHALL suppress all Scare effects, including flicker, glitch, screen shake, and sudden sounds.
4. WHEN the player changes the Calm Mode setting, THE Progress_Store SHALL save the setting in localStorage.
5. WHEN the Game loads, THE Game SHALL apply the saved Calm Mode setting before the Boot_Screen displays.
6. WHERE the browser reports a preference for reduced motion, THE Game SHALL enable Calm Mode by default when no saved setting exists.
7. THE Game SHALL expose the Calm Mode toggle as a control with an accessible name and a pressed or checked state.
8. WHILE a keystroke has occurred in the Code_Box within the last 3 seconds, THE Game SHALL suppress every Scare.

### Requirement 11: Saved progress and reset

**User Story:** As a player, I want my progress saved, so that a refresh does not restart the intro.

#### Acceptance Criteria

1. WHEN the player dismisses the Sticky_Note, THE Progress_Store SHALL save that the Sticky_Note was dismissed.
2. WHEN the Lock_Screen is first displayed, THE Progress_Store SHALL save that the boot sequence has been seen.
3. WHEN the Game loads and the boot sequence has been seen, THE Game SHALL skip the Boot_Screen and display the Lock_Screen.
4. WHEN the Game loads and the Sticky_Note was dismissed, THE Game SHALL display the Tutorial_Problem without the Sticky_Note.
5. WHEN the Game loads and the tutorial unlock is complete, THE Game SHALL display the Placeholder_Desktop.
6. THE Game SHALL provide a Reset_Option labelled "Reset game" that is reachable from the Boot_Screen, the Lock_Screen, and the Placeholder_Desktop.
7. WHEN the player activates the Reset_Option, THE Game SHALL ask the player to confirm before clearing progress.
8. WHEN the player confirms the reset, THE Progress_Store SHALL remove all HalloWin progress from localStorage and THE Game SHALL restart at the Boot_Screen.
9. WHEN the player confirms the reset, THE Progress_Store SHALL keep the saved Calm Mode setting.
10. IF localStorage is unavailable or contains data that cannot be parsed, THEN THE Progress_Store SHALL start the Game from the Boot_Screen with default settings and THE Game SHALL continue to run.
11. THE Progress_Store SHALL save a version number with the saved data.
12. FOR ALL valid progress objects, serializing then deserializing SHALL produce an equivalent progress object (round-trip property).
13. FOR ALL valid progress objects, saving the same object twice SHALL produce the same stored data as saving it once (idempotence).

### Requirement 12: Keyboard accessibility and readability

**User Story:** As a player using a keyboard on a normal laptop, I want to operate the whole intro and read it comfortably, so that the game is usable for me.

#### Acceptance Criteria

1. THE Game SHALL allow every interactive control in Phase 1 to be operated with the keyboard alone.
2. THE Game SHALL display a visible focus indicator on every focused control.
3. THE Game SHALL follow a tab order that matches the visual order of controls on each screen.
4. WHEN the player presses Tab inside the Code_Box, THE Game SHALL move focus to the next control and not insert a tab character.
5. THE Game SHALL display body text at a size of at least 16 pixels and keep text-to-background contrast at a ratio of at least 4.5 to 1.
6. THE Game SHALL lay out all Phase 1 screens without horizontal scrolling at viewport sizes from 1280 by 720 pixels to 1920 by 1080 pixels.
7. THE Game SHALL provide a text alternative for Mira's avatar and the HalloWin logo.
8. WHERE the browser reports a preference for reduced motion, THE Game SHALL replace fades and animations with instant changes.

### Requirement 13: Project constraints and static delivery

**User Story:** As the developer, I want the game to follow the project rules, so that it can be hosted as a static site with original assets.

#### Acceptance Criteria

1. THE Game SHALL run from static files without any backend service.
2. THE Game SHALL be built with plain HTML, CSS, and JavaScript, and use Pyodide to run Python.
3. THE Game SHALL organize its source files under the folder structure defined in project-rules.md, with index.html at the repository root.
4. THE Game SHALL use only original or royalty-free images, sounds, and fonts.
5. THE Game SHALL list the credits for every sound and image in the README.
6. THE Game SHALL contain no Microsoft logos, names, or branding.
7. THE Game SHALL keep each application in its own source file.

### Requirement 14: Automated tests for the answer checker

**User Story:** As the developer, I want unit tests for the Answer_Checker, so that valid solutions keep working as the game grows.

#### Acceptance Criteria

1. THE Game SHALL include unit tests for the Answer_Checker in the tests folder.
2. THE unit tests SHALL verify that the Answer_Checker accepts output produced by `print("open")`, `print('open')`, `print("op" + "en")`, a variable assigned "open" and printed, and `print("""open""")`.
3. THE unit tests SHALL verify that the Answer_Checker rejects the outputs "Open", "OPEN", " open", "open ", "opened", "", and "open\nopen".
4. THE unit tests SHALL verify that the Answer_Checker accepts "open" and "open\n".
5. THE unit tests SHALL verify that the Answer_Checker bases its result on output only, by passing source text and output separately and confirming that source text does not change the result.
6. FOR ALL strings that are not equal to "open" or "open\n", THE Answer_Checker SHALL return an incorrect result (property test).
7. THE unit tests SHALL run from a single command without a browser, without Pyodide, and without a DOM or storage mock.
8. THE Game SHALL provide an npm script named "test" in package.json that runs `node --test`, so that `npm test` runs the unit tests.
