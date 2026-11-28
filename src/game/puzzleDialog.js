// Puzzle_Dialog: a puzzle (lesson, prompt, Code_Box, buttons, feedback, hints)
// shown inside the shared Unlock_Dialog. Browser-only (uses the DOM).

import { openUnlockDialog } from './unlockDialog.js';
import { checkOutput } from './puzzle.js';
import { loadProgress, saveProgress } from './progress.js';
import {
  handleCodeBoxKeydown,
  connectRunner,
  connectHints,
  RUN_BUTTON_LABEL,
  HINT_BUTTON_LABEL,
  FEEDBACK,
} from '../chapters/tutorial.js';

export const PUZZLE_INTRO_TEXT = 'To unlock this file, solve the problem below.';
export const CANCEL_BUTTON_LABEL = 'Cancel';

// Opens the dialog inside `parent`. `onSolved({ stdout })` is called once on a
// correct run. Cancel and Escape exist only when `onCancel` is given; they
// dispose the dialog (late results are ignored) and then call `onCancel()`.
// Returns { dialog, close, dispose }.
export function openPuzzleDialog({
  parent,
  definition,
  runner,
  noteKeystroke = () => {},
  announce = () => {},
  load = loadProgress,
  save = saveProgress,
  onSolved = () => {},
  onCancel,
  fallbackFocus,
  doc = globalThis.document,
}) {
  const hasCancel = typeof onCancel === 'function';
  let disposed = false;
  const rawAnnounce = announce;
  announce = (text) => {
    if (!disposed) rawAnnounce(text);
  };
  let solved = false;
  let connection = null;

  const make = (tag, className, text) => {
    const el = doc.createElement(tag);
    el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  };

  const content = make('div', 'puzzle tutorial');

  const intro = make('p', 'puzzle__intro', PUZZLE_INTRO_TEXT);
  content.appendChild(intro);

  if (Array.isArray(definition.lesson) && definition.lesson.length > 0) {
    const lesson = make('div', 'puzzle__lesson');
    lesson.setAttribute('aria-label', 'Lesson');
    lesson.setAttribute('role', 'group');
    for (const line of definition.lesson) {
      lesson.appendChild(make('p', 'puzzle__lesson-line', line));
    }
    content.appendChild(lesson);
  }

  const prompt = make('p', 'puzzle__prompt tutorial__prompt', definition.prompt);

  const codeBox = make('textarea', 'puzzle__code-box tutorial__code-box');
  codeBox.setAttribute('aria-label', 'Python code');
  codeBox.setAttribute('spellcheck', 'false');
  codeBox.setAttribute('autocomplete', 'off');
  codeBox.rows = 5;
  codeBox.value = definition.starterCode;

  const buttons = make('div', 'puzzle__buttons tutorial__buttons');
  const runButton = make('button', 'puzzle__run tutorial__run', RUN_BUTTON_LABEL);
  runButton.type = 'button';
  const hintButton = make('button', 'puzzle__hint-button tutorial__hint-button', HINT_BUTTON_LABEL);
  hintButton.type = 'button';
  buttons.append(runButton, hintButton);
  let cancelButton = null;
  if (hasCancel) {
    cancelButton = make('button', 'puzzle__cancel', CANCEL_BUTTON_LABEL);
    cancelButton.type = 'button';
    buttons.appendChild(cancelButton);
  }

  const status = make('p', 'puzzle__status tutorial__status');
  const feedback = make('p', 'puzzle__feedback tutorial__feedback');
  const hints = make('div', 'puzzle__hints tutorial__hints');

  content.append(prompt, codeBox, buttons, status, feedback, hints);

  const cancel = () => {
    dispose();
    onCancel();
  };

  const dialog = openUnlockDialog(parent, {
    content,
    doc,
    fallbackFocus,
    onEscape: hasCancel ? cancel : undefined,
  });

  const ui = { codeBox, runButton, hintButton, status, feedback, hints };

  const getCode = () => codeBox.value;
  let run = () => {};

  codeBox.addEventListener('keydown', (event) =>
    handleCodeBoxKeydown(event, {
      container: dialog.element,
      codeBox,
      noteKeystroke,
      onRun: () => run(getCode()),
    }),
  );
  runButton.addEventListener('click', () => run(getCode()));
  if (cancelButton) cancelButton.addEventListener('click', cancel);

  connection = connectRunner(ui, runner, {
    announce,
    doc,
    check: (stdout) => checkOutput(stdout, definition.expectedOutput),
    wrongText: definition.wrongText || FEEDBACK.wrong,
    successText: definition.successText,
    onSuccess: (stdout) => {
      if (disposed || solved) return;
      solved = true;
      onSolved({ stdout });
    },
  });
  run = connection.run;

  connectHints(ui, {
    announce,
    loadProgress: load,
    saveProgress: save,
    doc,
    hints: ['', ...definition.hints],
    hintKey: definition.hintKey,
  });

  dialog.setInitialFocus(codeBox);

  function dispose() {
    if (disposed) return;
    disposed = true;
    if (connection) connection.dispose();
  }

  return {
    dialog,
    close() {
      dispose();
      dialog.close();
    },
    dispose,
  };
}
