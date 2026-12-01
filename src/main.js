// Entry point: loads progress, applies Calm Mode, and routes between screens.
// Flow: boot -> lock -> sticky note -> tutorial -> success -> desktop.
import { initCalmMode, isCalmMode, onCalmModeChange, mountControls, unmountControls } from './os/controls.js';
import { createScareGate, setScareGate } from './game/scares.js';
import { PythonRunner } from './game/pythonRunner.js';
import { getSharedLiveRegion } from './game/liveRegion.js';
import { loadProgress } from './game/progress.js';
import { showBootScreen } from './os/boot.js';
import { mountLockScreen } from './os/lockscreen.js';
import { showStickyNote } from './apps/notes.js';
import { showTutorialProblem, connectRunner, connectHints } from './chapters/tutorial.js';
import { runSuccessTransition } from './os/successTransition.js';
import { mountDesktop as mountRealDesktop } from './os/desktop.js';
import { installAtmosphere } from './os/atmosphere.js';
import { installQuestNotifier } from './os/questNotifier.js';
import { installThoughtBubble } from './os/thoughtBubble.js';
import { logConsoleMessage } from './game/devConsole.js';
// ARG clue in the developer console. Top level, so "Reset game" does not repeat it.
logConsoleMessage();

const root = document.getElementById('root');
const live = getSharedLiveRegion(document);
const announce = (text) => live.announce(text);

// Calm Mode (saved value or reduced-motion default) is applied before any screen renders.
// If storage is unavailable or corrupt, loadProgress returns defaults.
initCalmMode();

// Every keystroke feeds the Scare_Gate typing window (Requirement 13.3).
document.addEventListener('keydown', () => gate.noteKeystroke());

// One scare gate for the whole session, installed before the Boot_Screen registers scares.
const gate = createScareGate({ isCalmMode });
setScareGate(gate);

// One runner. Pyodide starts loading now, so it is usually ready by the tutorial.
const runner = new PythonRunner();
runner.start().catch(() => {
  // Load failures show in the tutorial through the runner status ('load-error').
});

// Visibility_Source for the Thought_Bubble (R12.3). The bubble never reads the document itself.
const visibilitySource = Object.freeze({
  isPageHidden: () => document.visibilityState === 'hidden',
  subscribe(fn) {
    const handler = () => fn(document.visibilityState === 'hidden');
    document.addEventListener('visibilitychange', handler);
    return () => document.removeEventListener('visibilitychange', handler);
  },
});

// Tracks what is on screen so a reset can tear it down.
let teardown = () => {};

function resetToBoot() {
  teardown();
  teardown = () => {};
  root.replaceChildren();
  start();
}

// Mounts the real Desktop plus the Wallpaper_Scare, the Quest_Notifier, and the Thought_Bubble.
// destroy() stops the bubble, then the notifier, then the atmosphere (timers, toast,
// dimming), then the desktop (windows, timers, listeners).
function mountDesktop(parent) {
  let atmosphere = null;
  let quests = null;
  let thoughts = null;
  // Desktop and atmosphere callbacks are created before the notifier exists: no-op until then.
  const notify = (event) => {
    if (quests) quests.notify(event);
  };
  // Same for the Thought_Bubble, installed after the notifier.
  const think = (event) => {
    if (thoughts) thoughts.notify(event);
  };
  const desktop = mountRealDesktop(parent, {
    announce,
    onReset: resetToBoot,
    noteKeystroke: () => gate.noteKeystroke(),
    runner,
    requestWallpaperScare: () => atmosphere && atmosphere.requestWallpaperScare(),
    requestCorvinMessage: () => atmosphere && atmosphere.requestCorvinMessage(),
    requestCorvinSecond: () => atmosphere && atmosphere.requestCorvinSecond(),
    // Ending_B's Sign_In_Toast; the Desktop reports the choice (cancel below) first.
    showSignInToast: (o) => atmosphere && atmosphere.showSignIn(o),
    // Ending_A's Mira_Toast before the Title_Card (R2.13).
    showMiraToast: (o) => atmosphere && atmosphere.showMiraToast(o),
    onCountdownEnded: () => notify({ type: 'countdownEnded' }),
    // Clear any Atmosphere Toast or pending scare retry when an ending starts,
    // then tell both listeners (R12.1).
    onEndingChosen: (choice) => {
      if (atmosphere) atmosphere.cancel();
      notify({ type: 'endingChosen', choice });
      think({ type: 'endingChosen', choice });
    },
    // Each forwarded callback sends the same event to both listeners (R12.1).
    onDesktopShown: () => {
      notify({ type: 'desktopShown' });
      think({ type: 'desktopShown' });
    },
    onAppOpened: (appId) => notify({ type: 'appOpened', appId }),
    onDiaryOpenedAfterSolve: () => {
      notify({ type: 'diaryOpenedAfterSolve' });
      think({ type: 'diaryOpenedAfterSolve' });
    },
    onFileOpenedAfterSolve: (fileId) => {
      notify({ type: 'fileOpenedAfterSolve', fileId });
      think({ type: 'fileOpenedAfterSolve', fileId });
    },
    onDialogOpen: () => {
      notify({ type: 'dialogOpened' });
      think({ type: 'dialogOpened' });
    },
    onDialogClose: () => {
      notify({ type: 'dialogClosed' });
      think({ type: 'dialogClosed' });
    },
    // Fourth_Wall (R9.3): the Late_Night_Message request and two Thought-only hooks.
    fourthWall: true,
    isTyping: () => gate.isTyping(),
    requestLateNightMessage: () => atmosphere && atmosphere.requestLateNightMessage(),
    onCameBack: () => think({ type: 'cameBack' }),
    onGhostCursorOpened: () => think({ type: 'ghostCursorOpened' }),
  });
  atmosphere = installAtmosphere({
    dimEl: desktop.dimEl,
    toastHost: desktop.toastHost,
    announce,
    onCalmModeChange,
    onToastChange: (visible) => notify({ type: visible ? 'wallpaperShown' : 'wallpaperClosed' }),
    // The Fourth_Wall records a shown Late_Night_Message and decides when it must drop.
    onLateNightShown: () => desktop.recordLateNightShown(),
    isLateNightBlocked: () => desktop.isLateNightBlocked(),
  });
  quests = installQuestNotifier({
    toastHost: desktop.toastHost,
    announce,
    isTyping: () => gate.isTyping(),
    getProgress: () => desktop.getProgress(),
    openApp: desktop.openApp,
    openFile: desktop.openFile,
    focusFallback: desktop.focusIconGrid,
    isWallpaperToastVisible: () => atmosphere.isToastVisible(),
    doc: document,
  });
  // Reads only isTyping() from the Scare_Gate (R3.18) and page visibility through visibilitySource.
  thoughts = installThoughtBubble({
    host: desktop.thoughtHost,
    announce,
    isTyping: () => gate.isTyping(),
    visibility: visibilitySource,
    isCalm: isCalmMode,
    getProgress: () => desktop.getProgress(),
    onShownChange: (ids) => desktop.setShownThoughtIds(ids),
    focusFallback: desktop.focusIconGrid,
    doc: document,
  });
  const destroyDesktop = desktop.destroy;
  desktop.destroy = () => {
    thoughts.destroy();
    quests.destroy();
    atmosphere.destroy();
    destroyDesktop();
  };
  return desktop;
}

function mountScreenControls(container) {
  const bar = mountControls(container, { onReset: resetToBoot });
  return () => unmountControls(bar);
}

function showDesktop() {
  const desktop = mountDesktop(root);
  teardown = () => desktop.destroy();
  desktop.markShown(); // Desktop_Shown_Event on page load
}

function showBoot() {
  const boot = showBootScreen(root, { onDone: () => showLock() });
  const unmount = mountScreenControls(boot.controlsHost);
  teardown = () => {
    boot.destroy();
    unmount();
  };
}

function showLock() {
  teardown();
  root.replaceChildren();
  const lock = mountLockScreen(root, { isCalmMode });
  const unmountControlsBar = mountScreenControls(lock.element);
  let connection = null;
  let tutorial = null;
  let note = null;

  teardown = () => {
    if (connection) connection.dispose();
    if (tutorial) tutorial.close();
    if (note && note.element.isConnected) note.element.remove();
    unmountControlsBar();
    lock.destroy();
  };

  const showTutorial = () => {
    lock.passwordArea.replaceChildren(); // the tutorial replaces the password box
    tutorial = showTutorialProblem({
      parent: lock.passwordArea,
      noteKeystroke: () => gate.noteKeystroke(),
      onRun: (code) => connection.run(code),
      onHint: () => {},
    });
    connection = connectRunner(tutorial, runner, {
      announce,
      onSuccess: () => {
        const { desktop, done } = runSuccessTransition({
          root,
          lockScreenEl: lock.element,
          mountDesktop,
          feedbackEl: tutorial.feedback,
          announce,
        });
        const oldTeardown = teardown;
        teardown = () => {
          oldTeardown();
          desktop.destroy();
        };
        // Stop the lock screen clock once the fade has removed it, then report
        // the Desktop_Shown_Event (markShown is a no-op if the Desktop was destroyed).
        done.then(() => {
          lock.destroy();
          desktop.markShown();
        });
      },
      doc: document,
    });
    connectHints(tutorial, { announce, doc: document });
  };

  if (loadProgress().stickyDismissed) {
    showTutorial();
  } else {
    note = showStickyNote({ parent: lock.element, onDismiss: showTutorial });
  }
}

function start() {
  const progress = loadProgress();
  if (progress.tutorialComplete) {
    showDesktop();
  } else if (progress.bootSeen) {
    showLock();
  } else {
    showBoot();
  }
}

start();
