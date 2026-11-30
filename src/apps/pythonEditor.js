// Scratchpad app: a calm place to run small Python programs.
// It runs code on the shared Python_Runner and shows what the program printed.
// It is free practice only: nothing is graded, saved, or played aloud.
// The Code_Box keys reach the scare gate only through the `noteKeystroke`
// function the Desktop passes in.
import {
  handleCodeBoxKeydown,
  STATUS_TEXT,
  RUN_BUTTON_LABEL,
  RETRY_BUTTON_LABEL,
  buildFeedback,
} from '../chapters/tutorial.js';

export const CODE_BOX_LABEL = 'Python code';
export const OUTPUT_LABEL = 'Output';
export const EMPTY_OUTPUT_TEXT = 'The program printed nothing.';
// Output longer than this is announced as a line count instead of in full.
export const LONG_OUTPUT_CHARS = 500;

// Rejection types that show a Friendly_Message in the Output_Area.
const FEEDBACK_TYPES = Object.freeze(['error', 'timeout', 'output-overflow']);

// Statuses announced through the Live_Region (never "running").
const ANNOUNCED_STATUSES = Object.freeze(['loading', 'ready', 'load-error']);

const noop = () => {};

// Counts the lines of a text; a final line break does not start a new line.
export function countLines(text) {
  const lines = String(text).split('\n');
  if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop();
  return lines.length;
}

// The Live_Region text for a finished run's Output_Area text.
export function outputAnnouncement(text) {
  if (text.length <= LONG_OUTPUT_CHARS) return text;
  return `The program printed ${countLines(text)} lines.`;
}

// The visible status line text for a runner status.
function statusText(status) {
  if (Object.prototype.hasOwnProperty.call(STATUS_TEXT, status)) return STATUS_TEXT[status];
  if (status === 'load-error') return buildFeedback({ type: 'load-error' });
  return '';
}

// Wraps runner.onStatusChange: the previous handler is always called first,
// so an open Puzzle_Dialog keeps every update. Returns an unsubscribe function.
// Unsubscribing restores the previous handler only if nobody wrapped this one
// since; otherwise this link stays in the chain as a plain pass-through.
function subscribeStatus(runner, onStatus) {
  const previous = typeof runner.onStatusChange === 'function' ? runner.onStatusChange : noop;
  let active = true;
  const handler = (status) => {
    try {
      previous(status);
    } finally {
      if (active) onStatus(status);
      // Drop this inactive link once it is the outermost handler again.
      else if (runner.onStatusChange === handler) runner.onStatusChange = previous;
    }
  };
  runner.onStatusChange = handler;
  return () => {
    active = false;
    if (runner.onStatusChange === handler) runner.onStatusChange = previous;
  };
}

// Creates an element with a class name.
function make(doc, tag, className) {
  const el = doc.createElement(tag);
  el.className = className;
  return el;
}

// Builds the Scratchpad elements: Code_Box, Run_Button, status line, Output_Area.
function buildLayout(doc) {
  const root = make(doc, 'div', 'scratchpad');

  const codeBox = make(doc, 'textarea', 'scratchpad__code-box');
  codeBox.setAttribute('aria-label', CODE_BOX_LABEL);
  codeBox.setAttribute('spellcheck', 'false');
  codeBox.setAttribute('autocomplete', 'off');
  codeBox.rows = 6;
  codeBox.value = '';

  const controls = make(doc, 'div', 'scratchpad__controls');
  const runButton = make(doc, 'button', 'scratchpad__run');
  runButton.type = 'button';
  runButton.textContent = RUN_BUTTON_LABEL;
  controls.appendChild(runButton);

  const status = make(doc, 'p', 'scratchpad__status');

  // Monospace block so spaces and line breaks stay; focusable for scrolling.
  const output = make(doc, 'pre', 'scratchpad__output');
  output.setAttribute('role', 'region');
  output.setAttribute('aria-label', OUTPUT_LABEL);
  output.setAttribute('tabindex', '0');
  output.textContent = '';

  root.append(codeBox, controls, status, output);
  return { root, codeBox, controls, runButton, status, output };
}

// Puts the Scratchpad root into the window content element.
function mount(contentEl, root) {
  if (typeof contentEl.replaceChildren === 'function') contentEl.replaceChildren(root);
  else contentEl.appendChild(root);
}

// Renders the Scratchpad into `contentEl` and connects it to `runner`.
// Returns { element, setCode(text), focusCodeBox, dispose }.
export function renderScratchpad(
  contentEl,
  {
    runner,
    noteKeystroke = noop,
    announce = noop,
    isDialogOpen = () => false,
    doc = globalThis.document,
  } = {},
) {
  const ui = buildLayout(doc);
  mount(contentEl, ui.root);

  let disposed = false;
  let runToken = 0; // the current run; any other token is stale
  let lastStatus = null;
  let retryButton = null;

  // Live_Region announcement, silent while a Desktop_Dialog is open.
  const say = (text) => {
    if (disposed) return;
    try {
      if (isDialogOpen()) return;
      announce(text);
    } catch {
      // A failing announcer never breaks the Scratchpad.
    }
  };

  // Shows a finished run's text and announces it once.
  const showOutput = (text) => {
    ui.output.textContent = text;
    say(outputAnnouncement(text));
  };

  // Makes any in-flight run stale.
  const invalidate = () => {
    runToken += 1;
  };

  // Adds the "Try again" button once; it reloads Python.
  const showRetry = () => {
    if (retryButton) return;
    retryButton = make(doc, 'button', 'scratchpad__retry');
    retryButton.type = 'button';
    retryButton.textContent = RETRY_BUTTON_LABEL;
    retryButton.addEventListener('click', () => {
      if (disposed) return;
      try {
        Promise.resolve(runner.restart()).catch(noop);
      } catch {
        // A failed restart leaves the button in place for another try.
      }
    });
    ui.controls.appendChild(retryButton);
  };

  const hideRetry = () => {
    if (retryButton) retryButton.remove();
    retryButton = null;
  };

  // Mirrors a runner status: Run_Button state, status line, retry button,
  // and one announcement per change.
  const applyStatus = (status) => {
    ui.runButton.disabled = status !== 'ready';
    ui.status.textContent = statusText(status);
    if (status === 'load-error') showRetry();
    else hideRetry();
    if (status === lastStatus) return;
    lastStatus = status;
    if (ANNOUNCED_STATUSES.includes(status)) say(statusText(status));
  };

  // Handles a resolved run for the given token.
  const onResult = (token, result) => {
    if (disposed || token !== runToken) return;
    const stdout = result && typeof result.stdout === 'string' ? result.stdout : '';
    showOutput(stdout === '' ? EMPTY_OUTPUT_TEXT : stdout);
  };

  // Handles a rejected run; not-ready and superseded change nothing.
  const onFailure = (token, err) => {
    if (disposed || token !== runToken) return;
    if (!err || !FEEDBACK_TYPES.includes(err.type)) return;
    showOutput(buildFeedback(err));
  };

  // Runs the exact Code_Box text once, only while Python is ready.
  const run = () => {
    if (disposed || runner.status !== 'ready') return;
    ui.output.textContent = '';
    invalidate();
    const token = runToken;
    let pending;
    try {
      pending = runner.run(ui.codeBox.value);
    } catch (err) {
      pending = Promise.reject(err);
    }
    Promise.resolve(pending).then(
        (result) => onResult(token, result),
        (err) => onFailure(token, err),
      );
  };

  ui.codeBox.addEventListener('keydown', (event) =>
    handleCodeBoxKeydown(event, {
      container: ui.root,
      codeBox: ui.codeBox,
      noteKeystroke,
      onRun: run,
    }),
  );
  ui.runButton.addEventListener('click', run);

  const unsubscribe = subscribeStatus(runner, applyStatus);
  applyStatus(runner.status || 'loading');

  return {
    element: ui.root,
    // Replaces the Code_Box text exactly, clears the output, and drops any run.
    setCode(text) {
      if (disposed) return;
      ui.codeBox.value = typeof text === 'string' ? text : String(text ?? '');
      ui.output.textContent = '';
      invalidate();
    },
    focusCodeBox() {
      if (!disposed) ui.codeBox.focus();
    },
    // Stops status updates and makes every later Run_Result stale.
    dispose() {
      if (disposed) return;
      disposed = true;
      invalidate();
      unsubscribe();
      hideRetry();
    },
  };
}
