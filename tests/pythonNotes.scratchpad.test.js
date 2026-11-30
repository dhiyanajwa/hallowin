// Scratchpad unit tests with a fake Python_Runner (Requirement 12.2f).
// Covers runs, keys, statuses, results, stale results, announcements, and the
// status chain shared with a Puzzle_Dialog's connectRunner.
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeDoc, keyEvent } from "./fakeDom.js";
import { FOCUSABLE_SELECTOR } from "../src/game/focusTrap.js";
import {
  renderScratchpad,
  CODE_BOX_LABEL,
  OUTPUT_LABEL,
  EMPTY_OUTPUT_TEXT,
  LONG_OUTPUT_CHARS,
} from "../src/apps/pythonEditor.js";
import {
  buildFeedback,
  connectRunner,
  FEEDBACK,
  RETRY_BUTTON_LABEL,
  RUN_BUTTON_LABEL,
  STATUS_TEXT,
} from "../src/chapters/tutorial.js";

// Fake Python_Runner. run() records the code, goes to "running" like the real
// runner, and returns a promise the test settles with finish() or fail().
function makeRunner(status = "ready") {
  const runner = {
    status,
    onStatusChange: null,
    calls: [],
    runs: [],
    restarts: 0,
    run(code) {
      this.calls.push(code);
      let settle;
      const promise = new Promise((resolve, reject) => {
        settle = { resolve, reject };
      });
      this.runs.push(settle);
      this.setStatus("running");
      return promise;
    },
    restart() {
      this.restarts += 1;
      return Promise.resolve();
    },
    setStatus(next) {
      this.status = next;
      if (typeof this.onStatusChange === "function") this.onStatusChange(next);
    },
    // Ends run i like the real runner: back to "ready", then settle.
    finish(i, stdout) {
      this.setStatus("ready");
      this.runs[i].resolve({ stdout });
    },
    fail(i, err, nextStatus = "ready") {
      this.setStatus(nextStatus);
      this.runs[i].reject(err);
    },
  };
  return runner;
}

// Lets the Scratchpad's promise handlers run (microtasks only, no timers).
async function flush() {
  for (let i = 0; i < 10; i += 1) await null;
}

// The fake DOM cannot match ":not(...)" selectors, so emulate the browser's
// FOCUSABLE_SELECTOR on the Scratchpad root for the Tab tests.
function emulateFocusable(root) {
  const original = root.querySelectorAll.bind(root);
  root.querySelectorAll = (sel) => {
    if (sel !== FOCUSABLE_SELECTOR) return original(sel);
    return root.descendants().filter((el) => {
      if (["BUTTON", "TEXTAREA", "INPUT", "SELECT"].includes(el.tagName)) return !el.disabled;
      const tabindex = el.getAttribute("tabindex");
      return tabindex !== null && tabindex !== "-1";
    });
  };
}

// Opens a Scratchpad on the fake DOM and returns handles to its parts.
function open({ runner = makeRunner(), dialogOpen = () => false } = {}) {
  const doc = makeDoc();
  const contentEl = doc.createElement("div");
  const announced = [];
  let keystrokes = 0;
  const pad = renderScratchpad(contentEl, {
    runner,
    noteKeystroke: () => {
      keystrokes += 1;
    },
    announce: (text) => announced.push(text),
    isDialogOpen: dialogOpen,
    doc,
  });
  const root = pad.element;
  const q = (sel) => root.querySelector(sel);
  return {
    doc,
    runner,
    pad,
    root,
    announced,
    keystrokes: () => keystrokes,
    codeBox: q("textarea.scratchpad__code-box"),
    runButton: q("button.scratchpad__run"),
    status: q("p.scratchpad__status"),
    output: q("pre.scratchpad__output"),
    retry: () => q("button.scratchpad__retry"),
  };
}

const ctrlEnter = () => keyEvent("Enter", { ctrlKey: true });

// A minimal Puzzle_Dialog UI for the real connectRunner.
function makeDialogUi() {
  return {
    codeBox: { value: "" },
    runButton: { disabled: false },
    status: { textContent: "" },
    feedback: { textContent: "" },
  };
}

// ---------------------------------------------------------------------------
// Layout and running
// ---------------------------------------------------------------------------

test("Scratchpad has a named Code_Box, Run_Button, status line, and Output region", () => {
  const s = open();
  assert.equal(s.codeBox.getAttribute("aria-label"), CODE_BOX_LABEL);
  assert.equal(CODE_BOX_LABEL, "Python code");
  assert.equal(s.runButton.textContent, RUN_BUTTON_LABEL);
  assert.ok(s.status);
  assert.equal(s.output.getAttribute("aria-label"), OUTPUT_LABEL);
  assert.equal(s.output.getAttribute("role"), "region");
  assert.equal(s.codeBox.value, "");
  assert.equal(s.output.textContent, "");
});

test("Run_Button passes the exact Code_Box text to run once", () => {
  const s = open();
  const code = '  print("a  b")\t\r\nprint(\'\\n\')\n\n  ';
  s.codeBox.value = code;
  s.runButton.dispatch("click");
  assert.equal(s.runner.calls.length, 1);
  assert.ok(Object.is(s.runner.calls[0], code));
});

test("Ctrl+Enter in the Code_Box runs the exact text once", () => {
  const s = open();
  s.codeBox.value = "x = 1\nprint(x)";
  const event = s.codeBox.dispatch("keydown", ctrlEnter());
  assert.ok(event.defaultPrevented);
  assert.deepEqual(s.runner.calls, ["x = 1\nprint(x)"]);
});

test("a run clears the previous output before calling run", async () => {
  const s = open();
  s.runButton.dispatch("click");
  s.runner.finish(0, "first\n");
  await flush();
  assert.equal(s.output.textContent, "first\n");
  s.runButton.dispatch("click");
  assert.equal(s.output.textContent, "");
  assert.equal(s.runner.calls.length, 2);
});

test("plain Enter and other keys do not run", () => {
  const s = open();
  s.codeBox.dispatch("keydown", keyEvent("Enter"));
  s.codeBox.dispatch("keydown", keyEvent("a"));
  assert.equal(s.runner.calls.length, 0);
});

// ---------------------------------------------------------------------------
// Keys
// ---------------------------------------------------------------------------

test("every key in the Code_Box calls noteKeystroke", () => {
  const s = open();
  emulateFocusable(s.root);
  const keys = [keyEvent("a"), keyEvent("Enter"), keyEvent("Tab"), keyEvent("Backspace"), ctrlEnter()];
  keys.forEach((k) => s.codeBox.dispatch("keydown", k));
  assert.equal(s.keystrokes(), keys.length);
});

test("Tab moves focus forward without inserting a tab", () => {
  const s = open();
  emulateFocusable(s.root);
  s.codeBox.value = "print(1)";
  s.codeBox.focus();
  const event = s.codeBox.dispatch("keydown", keyEvent("Tab"));
  assert.ok(event.defaultPrevented);
  assert.equal(s.codeBox.value, "print(1)");
  assert.equal(s.doc.activeElement, s.runButton);
  assert.equal(s.runner.calls.length, 0);
});

test("Shift+Tab moves focus backward (wrapping) without inserting a tab", () => {
  const s = open();
  emulateFocusable(s.root);
  s.codeBox.focus();
  const event = s.codeBox.dispatch("keydown", keyEvent("Tab", { shiftKey: true }));
  assert.ok(event.defaultPrevented);
  assert.equal(s.codeBox.value, "");
  assert.equal(s.doc.activeElement, s.output);
});

// ---------------------------------------------------------------------------
// Runner status
// ---------------------------------------------------------------------------

test("while loading: Run_Button disabled, Ctrl+Enter and clicks ignored, status text shown", () => {
  const s = open({ runner: makeRunner("loading") });
  assert.equal(s.runButton.disabled, true);
  assert.equal(s.status.textContent, STATUS_TEXT.loading);
  s.codeBox.value = "print(1)";
  s.codeBox.dispatch("keydown", ctrlEnter());
  s.runButton.dispatch("click");
  assert.equal(s.runner.calls.length, 0);
  assert.equal(s.keystrokes(), 1);
  s.runner.setStatus("ready");
  assert.equal(s.runButton.disabled, false);
  assert.equal(s.status.textContent, STATUS_TEXT.ready);
});

test("a runner with no status yet counts as loading", () => {
  const s = open({ runner: makeRunner(null) });
  assert.equal(s.runButton.disabled, true);
  assert.equal(s.status.textContent, STATUS_TEXT.loading);
});

test("while running: Run_Button disabled, Ctrl+Enter ignored, status text shown", async () => {
  const s = open();
  s.runButton.dispatch("click");
  assert.equal(s.runner.status, "running");
  assert.equal(s.runButton.disabled, true);
  assert.equal(s.status.textContent, STATUS_TEXT.running);
  s.codeBox.dispatch("keydown", ctrlEnter());
  s.runButton.dispatch("click");
  assert.equal(s.runner.calls.length, 1);
  s.runner.finish(0, "");
  await flush();
  assert.equal(s.runButton.disabled, false);
  assert.equal(s.status.textContent, STATUS_TEXT.ready);
});

test("load-error shows the buildFeedback text and a Try again button that calls restart", () => {
  const s = open({ runner: makeRunner("loading") });
  s.runner.setStatus("load-error");
  assert.equal(s.status.textContent, buildFeedback({ type: "load-error" }));
  assert.equal(s.status.textContent, FEEDBACK.loadError);
  assert.equal(s.runButton.disabled, true);
  const retry = s.retry();
  assert.ok(retry, "Try again button is shown");
  assert.equal(retry.textContent, RETRY_BUTTON_LABEL);
  assert.equal(RETRY_BUTTON_LABEL, "Try again");
  retry.dispatch("click");
  assert.equal(s.runner.restarts, 1);
  // A repeated load-error keeps a single button.
  s.runner.setStatus("load-error");
  assert.equal(s.root.querySelectorAll("button.scratchpad__retry").length, 1);
  // Reloading removes the button.
  s.runner.setStatus("loading");
  assert.equal(s.retry(), null);
  assert.equal(s.status.textContent, STATUS_TEXT.loading);
});

test("a Scratchpad opened during load-error shows the retry state at once", () => {
  const s = open({ runner: makeRunner("load-error") });
  assert.equal(s.status.textContent, FEEDBACK.loadError);
  assert.ok(s.retry());
  s.retry().dispatch("click");
  assert.equal(s.runner.restarts, 1);
});

// ---------------------------------------------------------------------------
// Results
// ---------------------------------------------------------------------------

test("stdout shows in a pre block with every space and line break kept", async () => {
  const s = open();
  const stdout = "  a  b\n\tc  \n\n   end\n";
  s.runButton.dispatch("click");
  s.runner.finish(0, stdout);
  await flush();
  assert.equal(s.output.tagName, "PRE");
  assert.equal(s.output.textContent, stdout);
});

test("empty stdout shows the empty-output text", async () => {
  const s = open();
  s.runButton.dispatch("click");
  s.runner.finish(0, "");
  await flush();
  assert.equal(EMPTY_OUTPUT_TEXT, "The program printed nothing.");
  assert.equal(s.output.textContent, EMPTY_OUTPUT_TEXT);
});

const FEEDBACK_CASES = [
  ["error with a line number", { type: "error", errorType: "SyntaxError", message: "invalid syntax", lineNumber: 2 }],
  ["error without a line number", { type: "error", errorType: "NameError", message: "name 'x' is not defined" }],
  ["timeout", { type: "timeout" }],
  ["output-overflow", { type: "output-overflow" }],
];

for (const [name, err] of FEEDBACK_CASES) {
  test(`${name} shows the buildFeedback text in the Output_Area`, async () => {
    const s = open();
    s.runButton.dispatch("click");
    s.runner.fail(0, err);
    await flush();
    assert.equal(s.output.textContent, buildFeedback(err));
  });
}

test("the Friendly_Messages match the puzzle texts", async () => {
  const s = open();
  s.runButton.dispatch("click");
  s.runner.fail(0, { type: "error", errorType: "SyntaxError", message: "bad", lineNumber: 3 });
  await flush();
  assert.equal(s.output.textContent, `${FEEDBACK.errorPrefix} SyntaxError: bad (line 3)`);
  s.runButton.dispatch("click");
  s.runner.fail(1, { type: "timeout" });
  await flush();
  assert.equal(s.output.textContent, FEEDBACK.timeout);
  s.runButton.dispatch("click");
  s.runner.fail(2, { type: "output-overflow" });
  await flush();
  assert.equal(s.output.textContent, FEEDBACK.overflow);
});

for (const type of ["not-ready", "superseded"]) {
  test(`a ${type} rejection changes nothing in the Output_Area`, async () => {
    const s = open();
    s.runButton.dispatch("click");
    s.runner.finish(0, "kept\n");
    await flush();
    // The next run clears the output; the rejection then changes nothing.
    s.runButton.dispatch("click");
    const before = s.announced.length;
    s.runner.fail(1, { type }, "ready");
    await flush();
    assert.equal(s.output.textContent, "");
    assert.ok(!s.announced.slice(before).some((t) => t !== STATUS_TEXT.ready));
  });
}

// ---------------------------------------------------------------------------
// Stale results
// ---------------------------------------------------------------------------

test("a result after dispose is ignored", async () => {
  const s = open();
  s.runButton.dispatch("click");
  s.pad.dispose();
  s.runner.finish(0, "late\n");
  await flush();
  assert.equal(s.output.textContent, "");
  assert.ok(!s.announced.includes("late\n"));
});

test("a rejection after dispose is ignored", async () => {
  const s = open();
  s.runButton.dispatch("click");
  s.pad.dispose();
  s.runner.fail(0, { type: "timeout" });
  await flush();
  assert.equal(s.output.textContent, "");
});

test("an older run's result is ignored after a newer run starts", async () => {
  const s = open();
  s.codeBox.value = "old";
  s.runButton.dispatch("click");
  s.runner.setStatus("ready");
  s.codeBox.value = "new";
  s.runButton.dispatch("click");
  assert.deepEqual(s.runner.calls, ["old", "new"]);
  s.runner.runs[0].resolve({ stdout: "old result\n" });
  await flush();
  assert.equal(s.output.textContent, "");
  s.runner.finish(1, "new result\n");
  await flush();
  assert.equal(s.output.textContent, "new result\n");
  assert.ok(!s.announced.includes("old result\n"));
});

test("an older run's rejection is ignored after a newer run starts", async () => {
  const s = open();
  s.runButton.dispatch("click");
  s.runner.setStatus("ready");
  s.runButton.dispatch("click");
  s.runner.runs[0].reject({ type: "timeout" });
  await flush();
  assert.equal(s.output.textContent, "");
});

test("setCode replaces the text exactly, clears the output, and makes a pending run stale", async () => {
  const s = open();
  s.runButton.dispatch("click");
  s.runner.finish(0, "shown\n");
  await flush();
  s.runButton.dispatch("click");
  const example = 'word = "lantern"\nprint(word[::-1])';
  s.pad.setCode(example);
  assert.equal(s.codeBox.value, example);
  assert.equal(s.output.textContent, "");
  s.runner.finish(1, "stale\n");
  await flush();
  assert.equal(s.output.textContent, "");
  assert.ok(!s.announced.includes("stale\n"));
  // The new code runs as set.
  s.runButton.dispatch("click");
  assert.ok(Object.is(s.runner.calls[2], example));
});

test("focusCodeBox focuses the Code_Box", () => {
  const s = open();
  s.pad.focusCodeBox();
  assert.equal(s.doc.activeElement, s.codeBox);
});

test("after dispose, status changes no longer update the Scratchpad", () => {
  const s = open();
  s.pad.dispose();
  s.runner.setStatus("loading");
  assert.equal(s.status.textContent, STATUS_TEXT.ready);
  assert.equal(s.runButton.disabled, false);
});

// ---------------------------------------------------------------------------
// Announcements (Requirements 7.2, 8.3, 8.4)
// ---------------------------------------------------------------------------

test("the output text is announced once when a run finishes", async () => {
  const s = open();
  s.runButton.dispatch("click");
  s.runner.finish(0, "hi there\n");
  await flush();
  assert.equal(s.announced.filter((t) => t === "hi there\n").length, 1);
});

test("the empty-output text and Friendly_Messages are announced once", async () => {
  const s = open();
  s.runButton.dispatch("click");
  s.runner.finish(0, "");
  await flush();
  assert.equal(s.announced.filter((t) => t === EMPTY_OUTPUT_TEXT).length, 1);
  s.runButton.dispatch("click");
  s.runner.fail(1, { type: "timeout" });
  await flush();
  assert.equal(s.announced.filter((t) => t === FEEDBACK.timeout).length, 1);
});

test("output longer than 500 characters is announced as a line count", async () => {
  const s = open();
  const stdout = "abcd\n".repeat(120); // 600 characters, 120 lines
  assert.ok(stdout.length > LONG_OUTPUT_CHARS);
  s.runButton.dispatch("click");
  s.runner.finish(0, stdout);
  await flush();
  assert.equal(s.output.textContent, stdout);
  assert.equal(s.announced.filter((t) => t === "The program printed 120 lines.").length, 1);
  assert.ok(!s.announced.includes(stdout));
});

test("output of exactly 500 characters is announced in full", async () => {
  const s = open();
  const stdout = "x".repeat(499) + "\n";
  assert.equal(stdout.length, LONG_OUTPUT_CHARS);
  s.runButton.dispatch("click");
  s.runner.finish(0, stdout);
  await flush();
  assert.equal(s.announced.filter((t) => t === stdout).length, 1);
});

test("loading and ready are announced once per change, running never", async () => {
  const s = open({ runner: makeRunner("loading") });
  assert.deepEqual(s.announced, [STATUS_TEXT.loading]);
  s.runner.setStatus("loading");
  assert.deepEqual(s.announced, [STATUS_TEXT.loading]);
  s.runner.setStatus("ready");
  s.runner.setStatus("ready");
  assert.deepEqual(s.announced, [STATUS_TEXT.loading, STATUS_TEXT.ready]);
  s.runButton.dispatch("click");
  s.runner.finish(0, "ok\n");
  await flush();
  assert.ok(!s.announced.includes(STATUS_TEXT.running));
  assert.deepEqual(s.announced, [STATUS_TEXT.loading, STATUS_TEXT.ready, STATUS_TEXT.ready, "ok\n"]);
});

test("the opening status is announced once", () => {
  const s = open();
  assert.deepEqual(s.announced, [STATUS_TEXT.ready]);
});

test("nothing is announced while a Desktop_Dialog is open", async () => {
  let dialogOpen = true;
  const s = open({ runner: makeRunner("loading"), dialogOpen: () => dialogOpen });
  s.runner.setStatus("ready");
  s.runButton.dispatch("click");
  s.runner.finish(0, "quiet\n");
  await flush();
  s.runButton.dispatch("click");
  s.runner.fail(1, { type: "timeout" });
  await flush();
  s.runner.setStatus("load-error");
  assert.deepEqual(s.announced, []);
  // The UI still updates while silent.
  assert.equal(s.output.textContent, FEEDBACK.timeout);
  // Announcements resume after the dialog closes.
  dialogOpen = false;
  s.runner.setStatus("loading");
  assert.deepEqual(s.announced, [STATUS_TEXT.loading]);
});

test("nothing is announced after dispose", async () => {
  const s = open();
  s.runButton.dispatch("click");
  s.pad.dispose();
  const before = s.announced.length;
  s.runner.finish(0, "late\n");
  s.runner.setStatus("loading");
  await flush();
  assert.equal(s.announced.length, before);
});

// ---------------------------------------------------------------------------
// Status chain with a Puzzle_Dialog (Requirement 6.12)
// ---------------------------------------------------------------------------

test("dialog handler keeps updates: Scratchpad opened, dialog opened, Scratchpad disposed first", () => {
  const runner = makeRunner("ready");
  const s = open({ runner });
  const ui = makeDialogUi();
  const dialogAnnounced = [];
  const connection = connectRunner(ui, runner, { announce: (t) => dialogAnnounced.push(t) });

  runner.setStatus("loading");
  assert.equal(ui.status.textContent, STATUS_TEXT.loading);
  assert.equal(s.status.textContent, STATUS_TEXT.loading);

  s.pad.dispose();
  runner.setStatus("ready");
  assert.equal(ui.status.textContent, STATUS_TEXT.ready);
  assert.equal(ui.runButton.disabled, false);
  runner.setStatus("running");
  assert.equal(ui.status.textContent, STATUS_TEXT.running);
  assert.equal(ui.runButton.disabled, true);
  runner.setStatus("ready");
  assert.equal(ui.status.textContent, STATUS_TEXT.ready);
  assert.equal(s.status.textContent, STATUS_TEXT.loading, "disposed Scratchpad stays quiet");
  assert.deepEqual(dialogAnnounced, [STATUS_TEXT.ready, STATUS_TEXT.loading, STATUS_TEXT.ready, STATUS_TEXT.ready]);

  connection.dispose();
  runner.setStatus("loading");
  assert.equal(ui.status.textContent, STATUS_TEXT.ready, "closed dialog no longer updates");
  assert.equal(s.status.textContent, STATUS_TEXT.loading);
});

test("dialog handler keeps updates: Scratchpad opened, dialog opened, dialog closed first", () => {
  const runner = makeRunner("ready");
  const s = open({ runner });
  const ui = makeDialogUi();
  const connection = connectRunner(ui, runner, {});

  runner.setStatus("running");
  assert.equal(ui.status.textContent, STATUS_TEXT.running);
  assert.equal(ui.runButton.disabled, true);
  assert.equal(s.status.textContent, STATUS_TEXT.running);
  runner.setStatus("ready");
  assert.equal(ui.status.textContent, STATUS_TEXT.ready);
  assert.equal(ui.runButton.disabled, false);

  connection.dispose();
  runner.setStatus("loading");
  assert.equal(ui.status.textContent, STATUS_TEXT.ready, "closed dialog no longer updates");
  assert.equal(s.status.textContent, STATUS_TEXT.loading, "Scratchpad still updates");
  assert.equal(s.runButton.disabled, true);

  s.pad.dispose();
  runner.setStatus("ready");
  assert.equal(s.status.textContent, STATUS_TEXT.loading);
});

test("dialog handler keeps updates: dialog opened, Scratchpad opened and disposed", () => {
  const runner = makeRunner("ready");
  const ui = makeDialogUi();
  const connection = connectRunner(ui, runner, {});
  const s = open({ runner });

  runner.setStatus("loading");
  assert.equal(ui.status.textContent, STATUS_TEXT.loading);
  assert.equal(s.status.textContent, STATUS_TEXT.loading);

  s.pad.dispose();
  runner.setStatus("ready");
  assert.equal(ui.status.textContent, STATUS_TEXT.ready);
  assert.equal(ui.runButton.disabled, false);
  assert.equal(s.status.textContent, STATUS_TEXT.loading);

  connection.dispose();
  runner.setStatus("running");
  assert.equal(ui.status.textContent, STATUS_TEXT.ready);
});

test("a second Scratchpad after the first is disposed under an open dialog keeps both chains", () => {
  const runner = makeRunner("ready");
  const first = open({ runner });
  const ui = makeDialogUi();
  const connection = connectRunner(ui, runner, {});
  first.pad.dispose();
  const second = open({ runner });

  runner.setStatus("loading");
  assert.equal(ui.status.textContent, STATUS_TEXT.loading);
  assert.equal(second.status.textContent, STATUS_TEXT.loading);
  assert.equal(first.status.textContent, STATUS_TEXT.ready);

  second.pad.dispose();
  runner.setStatus("ready");
  assert.equal(ui.status.textContent, STATUS_TEXT.ready);
  assert.equal(second.status.textContent, STATUS_TEXT.loading);
  connection.dispose();
});
