// Tutorial chapter: pure logic (hints, feedback text, fixed content) and the
// Code_Box UI. No top-level browser references, so it imports under Node.

import { openUnlockDialog } from '../game/unlockDialog.js';
import { getFocusable } from '../game/focusTrap.js';
import { checkAnswer } from '../game/answerChecker.js';
import { loadProgress as defaultLoadProgress, saveProgress as defaultSaveProgress } from '../game/progress.js';

export const TUTORIAL_PROMPT =
  'The laptop wants a password. Make the computer say the password "open" ' +
  'by changing print("___") so it prints open.';

export const TUTORIAL_INITIAL_CODE = 'print("___")';

export const MAX_HINT_LEVEL = 3;

// Hint text by level (index 0 is unused; level 0 means no hint shown).
export const HINT_TEXTS = Object.freeze([
  '',
  'Look at what is between the quotation marks.',
  'Replace the underscores with the password word.',
  'print("open")',
]);

// Normalize any value to a valid hint level (integer 0..3).
function clampLevel(level) {
  if (!Number.isFinite(level)) return 0;
  return Math.min(MAX_HINT_LEVEL, Math.max(0, Math.trunc(level)));
}

// Hint reducer: each Hint click advances one level, capped at 3.
export function nextHintLevel(level) {
  return Math.min(MAX_HINT_LEVEL, clampLevel(level) + 1);
}

// All hints visible at a level, in order: level 2 shows hints 1 and 2.
export function visibleHints(level) {
  const shown = [];
  for (let i = 1; i <= clampLevel(level); i++) shown.push(HINT_TEXTS[i]);
  return shown;
}

export const FEEDBACK = Object.freeze({
  wrong: 'Wrong password. The laptop stays locked.',
  errorPrefix: 'The laptop is resisting you.',
  timeout: 'The laptop is stuck in a loop. Try again.',
  overflow: 'The laptop is overwhelmed. Try again.',
  loadError: "The laptop can't think right now. Check your connection and reload.",
  success: 'Password accepted. Welcome back, Mira.',
});

// Build the exact Feedback_Message text for a run outcome.
// outcome: { type: 'success' | 'wrong' | 'timeout' | 'output-overflow' |
//   'load-error' | 'error', errorType?, message?, lineNumber? }
export function buildFeedback(outcome) {
  switch (outcome && outcome.type) {
    case 'success':
      return FEEDBACK.success;
    case 'wrong':
      return FEEDBACK.wrong;
    case 'timeout':
      return FEEDBACK.timeout;
    case 'output-overflow':
      return FEEDBACK.overflow;
    case 'load-error':
      return FEEDBACK.loadError;
    case 'error': {
      let text = `${FEEDBACK.errorPrefix} ${outcome.errorType}: ${outcome.message}`;
      if (outcome.errorType === 'SyntaxError' && outcome.lineNumber != null) {
        text += ` (line ${outcome.lineNumber})`;
      }
      return text;
    }
    default:
      throw new Error('Unknown outcome type');
  }
}

// ---------------------------------------------------------------------------
// Code_Box UI
// ---------------------------------------------------------------------------

export const RUN_BUTTON_LABEL = 'Run Code';
export const HINT_BUTTON_LABEL = 'Hint';

// Moves focus from the Code_Box to the next (or previous, with Shift) control
// in `container`, wrapping at the ends. Never inserts a tab character.
export function moveFocusFromCodeBox(event, container, codeBox) {
  event.preventDefault();
  const items = getFocusable(container);
  if (items.length === 0) return;
  const index = items.indexOf(codeBox);
  const step = event.shiftKey ? -1 : 1;
  const next = index === -1 ? 0 : (index + step + items.length) % items.length;
  items[next].focus();
}

// Keydown handler for the Code_Box. Returns the action taken:
// 'tab' | 'run' | null. Every key counts as a keystroke for the scare gate.
export function handleCodeBoxKeydown(event, { container, codeBox, noteKeystroke, onRun }) {
  if (noteKeystroke) noteKeystroke();
  if (event.key === 'Tab') {
    // Stop here so the dialog's focus trap does not also act on this key.
    if (event.stopPropagation) event.stopPropagation();
    moveFocusFromCodeBox(event, container, codeBox);
    return 'tab';
  }
  if (event.key === 'Enter' && event.ctrlKey) {
    event.preventDefault();
    onRun();
    return 'run';
  }
  return null;
}

// Builds the Tutorial_Problem inside the shared Unlock_Dialog and focuses the
// Code_Box. `onRun(code)` receives the exact Code_Box text; Ctrl+Enter and the
// Run button both call it. `noteKeystroke` comes from the scare gate.
// Returns { dialog, codeBox, runButton, hintButton, feedback, status, getCode, close }.
export function showTutorialProblem({
  parent,
  onRun = () => {},
  onHint = () => {},
  noteKeystroke = () => {},
  doc = globalThis.document,
}) {
  const content = doc.createElement('div');
  content.className = 'tutorial';

  const prompt = doc.createElement('p');
  prompt.className = 'tutorial__prompt';
  prompt.textContent = TUTORIAL_PROMPT;

  const codeBox = doc.createElement('textarea');
  codeBox.className = 'tutorial__code-box';
  codeBox.setAttribute('aria-label', 'Python code');
  codeBox.setAttribute('spellcheck', 'false');
  codeBox.setAttribute('autocomplete', 'off');
  codeBox.rows = 5;
  codeBox.value = TUTORIAL_INITIAL_CODE;

  const buttons = doc.createElement('div');
  buttons.className = 'tutorial__buttons';

  const runButton = doc.createElement('button');
  runButton.type = 'button';
  runButton.className = 'tutorial__run';
  runButton.textContent = RUN_BUTTON_LABEL;

  const hintButton = doc.createElement('button');
  hintButton.type = 'button';
  hintButton.className = 'tutorial__hint-button';
  hintButton.textContent = HINT_BUTTON_LABEL;

  buttons.append(runButton, hintButton);

  // Empty areas filled by later tasks (loading status, feedback, hints).
  const status = doc.createElement('p');
  status.className = 'tutorial__status';
  const feedback = doc.createElement('p');
  feedback.className = 'tutorial__feedback';
  const hints = doc.createElement('div');
  hints.className = 'tutorial__hints';

  content.append(prompt, codeBox, buttons, status, feedback, hints);

  const dialog = openUnlockDialog(parent, { content, doc });

  const getCode = () => codeBox.value;
  const run = () => onRun(getCode());

  codeBox.addEventListener('keydown', (event) =>
    handleCodeBoxKeydown(event, { container: dialog.element, codeBox, noteKeystroke, onRun: run }),
  );
  runButton.addEventListener('click', run);
  hintButton.addEventListener('click', () => onHint());

  dialog.setInitialFocus(codeBox);

  return {
    dialog,
    codeBox,
    runButton,
    hintButton,
    status,
    feedback,
    hints,
    getCode,
    close: () => dialog.close(),
  };
}

// ---------------------------------------------------------------------------
// Runner wiring (loading, running, and error states)
// ---------------------------------------------------------------------------

export const STATUS_TEXT = Object.freeze({
  loading: 'Loading Python...',
  ready: 'Python is ready.',
  running: 'Running...',
});
export const RETRY_BUTTON_LABEL = 'Try again';

// Connects the Tutorial_Problem UI to a PythonRunner.
// - Run (button and Ctrl+Enter) forwards the exact Code_Box text to runner.run.
// - Run is disabled while status is not 'ready' (loading, running, load-error).
// - Shows and announces "Loading Python..." and the ready state.
// - On 'load-error' shows the failure message and a retry button (restart()).
// - Timeout, overflow, and Python error rejections render buildFeedback text.
// - A successful run calls onResult(stdout); 10.6 supplies the answer check.
// `ui` is the object returned by showTutorialProblem. Returns { dispose }.
export function connectRunner(
  ui,
  runner,
  {
    announce = () => {},
    onResult = () => {},
    onSuccess = () => {},
    doc = globalThis.document,
    check = checkAnswer,
    wrongText = FEEDBACK.wrong,
    successText = buildFeedback({ type: 'success' }),
  } = {},
) {
  let retryButton = null;

  const removeRetry = () => {
    if (retryButton) {
      if (retryButton.remove) retryButton.remove();
      retryButton = null;
    }
  };

  const showFeedback = (text) => {
    ui.feedback.textContent = text;
    announce(text);
  };

  const applyStatus = (status) => {
    ui.runButton.disabled = status !== 'ready';
    if (status !== 'load-error') removeRetry();
    if (status === 'loading' || status === 'ready' || status === 'running') {
      ui.status.textContent = STATUS_TEXT[status];
      // Running is visible but not announced; loading and ready are announced.
      if (status !== 'running') announce(STATUS_TEXT[status]);
    } else if (status === 'load-error') {
      ui.status.textContent = '';
      showFeedback(buildFeedback({ type: 'load-error' }));
      if (!retryButton) {
        retryButton = doc.createElement('button');
        retryButton.type = 'button';
        retryButton.className = 'tutorial__retry';
        retryButton.textContent = RETRY_BUTTON_LABEL;
        retryButton.addEventListener('click', () => {
          runner.restart().catch(() => {});
        });
        ui.status.after
          ? ui.status.after(retryButton)
          : ui.status.parentNode.appendChild(retryButton);
      }
    }
  };

  const previous = runner.onStatusChange;
  runner.onStatusChange = (status) => {
    if (previous) previous(status);
    applyStatus(status);
  };
  applyStatus(runner.status || 'loading');

  const run = (code) => {
    if (runner.status !== 'ready') return Promise.resolve();
    // Feedback from the previous run stays visible until this run starts.
    ui.feedback.textContent = '';
    return runner.run(code).then(
      (result) => {
        const { correct } = check(result.stdout);
        if (correct) {
          showFeedback(successText);
          onSuccess(result.stdout);
        } else {
          showFeedback(wrongText);
        }
        onResult(result.stdout, { correct });
      },
      (err) => {
        if (!err || err.type === 'not-ready' || err.type === 'superseded') return;
        if (['timeout', 'output-overflow', 'error', 'load-error'].includes(err.type)) {
          showFeedback(buildFeedback(err));
        }
      },
    );
  };

  return {
    run,
    dispose() {
      runner.onStatusChange = previous;
      removeRetry();
    },
  };
}

// ---------------------------------------------------------------------------
// Hints (reducer-driven, persisted)
// ---------------------------------------------------------------------------

// Connects the Hint button. Restores the saved hintLevel and shows all hints
// up to it. Each click advances one level (capped at 3), keeps earlier hints
// visible, announces the new hint, and persists hintLevel with saveProgress.
// `ui` is the object returned by showTutorialProblem. Returns { getLevel }.
export function connectHints(
  ui,
  {
    announce = () => {},
    loadProgress = defaultLoadProgress,
    saveProgress = defaultSaveProgress,
    doc = globalThis.document,
    hints = HINT_TEXTS,
    hintKey = 'hintLevel',
  } = {},
) {
  const maxLevel = Math.max(0, hints.length - 1);
  const clamp = (n) => Math.min(maxLevel, clampLevel(n));
  let level = 0;
  try {
    level = clamp(loadProgress()[hintKey]);
  } catch {
    level = 0;
  }

  const render = () => {
    ui.hints.textContent = '';
    for (let i = 1; i <= level; i++) {
      const text = hints[i];
      const p = doc.createElement('p');
      p.className = 'tutorial__hint';
      p.textContent = text;
      ui.hints.appendChild(p);
    }
  };
  render();

  ui.hintButton.addEventListener('click', () => {
    const next = Math.min(maxLevel, nextHintLevel(level));
    if (next === level) return;
    level = next;
    render();
    announce(hints[level]);
    try {
      saveProgress({ ...loadProgress(), [hintKey]: level });
    } catch {
      // Persistence failures are ignored.
    }
  });

  return { getLevel: () => level };
}
