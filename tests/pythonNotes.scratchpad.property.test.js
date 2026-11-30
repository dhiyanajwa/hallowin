import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { makeDoc, keyEvent } from "./fakeDom.js";
import { renderScratchpad, EMPTY_OUTPUT_TEXT } from "../src/apps/pythonEditor.js";
import { buildFeedback } from "../src/chapters/tutorial.js";

// Feature: hallowin-python-notes, Property 4: The Scratchpad forwards code unchanged and ignores stale results
// **Validates: Requirements 6.4, 6.13, 12.3c**

// Rejection types the Scratchpad shows as a Friendly_Message.
const FEEDBACK_TYPES = ["error", "timeout", "output-overflow"];

// Lets queued promise callbacks (then/catch chains) run.
function flush() {
  return new Promise((resolve) => setImmediate(resolve));
}

// Fake Python_Runner that stays `ready` and records every run().
// Each run returns a promise the test settles by hand.
function makeFakeRunner() {
  return {
    status: "ready",
    onStatusChange: null,
    calls: [],
    run(code) {
      let settle;
      const promise = new Promise((resolve, reject) => {
        settle = { resolve, reject };
      });
      this.calls.push({ code, ...settle });
      return promise;
    },
    restart: () => Promise.resolve(),
  };
}

// Renders a Scratchpad on a fresh fake DOM and returns its parts.
function setup() {
  const doc = makeDoc();
  const contentEl = doc.createElement("div");
  doc.body.appendChild(contentEl);
  const runner = makeFakeRunner();
  const pad = renderScratchpad(contentEl, {
    runner,
    noteKeystroke: () => {},
    announce: () => {},
    isDialogOpen: () => false,
    doc,
  });
  return {
    doc,
    runner,
    pad,
    codeBox: contentEl.querySelector("textarea.scratchpad__code-box"),
    runButton: contentEl.querySelector("button.scratchpad__run"),
    output: contentEl.querySelector("pre.scratchpad__output"),
  };
}

// Puts text in the Code_Box the way the player would (typing) or by setCode.
function placeCode(ui, code, via) {
  if (via === "type") {
    ui.codeBox.value = code;
    ui.codeBox.dispatch("input", { target: ui.codeBox });
  } else {
    ui.pad.setCode(code);
  }
}

// Starts a run by the Run_Button or by Ctrl+Enter in the Code_Box.
function triggerRun(ui, trigger) {
  if (trigger === "button") ui.runButton.dispatch("click", {});
  else ui.codeBox.dispatch("keydown", keyEvent("Enter", { ctrlKey: true }));
}

// Settles a recorded run with a generated outcome.
function settle(call, outcome) {
  if (outcome.kind === "resolve") call.resolve({ stdout: outcome.stdout });
  else call.reject(outcome.err);
}

// The Output_Area text a current (not stale) run should leave, given the text before.
function expectedOutput(outcome, before) {
  if (outcome.kind === "resolve") return outcome.stdout === "" ? EMPTY_OUTPUT_TEXT : outcome.stdout;
  if (FEEDBACK_TYPES.includes(outcome.err.type)) return buildFeedback(outcome.err);
  return before; // not-ready and superseded change nothing
}

// Any string, including empty, whitespace-only, tabs, CRLF, quotes,
// backslashes, and non-ASCII text, to catch trimming or escaping.
const anyCode = fc.oneof(
  fc.string({ maxLength: 120 }),
  fc.fullUnicodeString({ maxLength: 60 }),
  fc
    .array(
      fc.constantFrom("", " ", "\t", "\n", "\r\n", "\r", '"', "'", "\\", "\\n", "é", "日本", "😀", "print(", ")"),
      { maxLength: 30 }
    )
    .map((parts) => parts.join(""))
);

const via = fc.constantFrom("type", "setCode");
const trigger = fc.constantFrom("button", "ctrlEnter");

// Run_Result outcomes: resolved stdout or any rejection type the runner uses.
const outcome = fc.oneof(
  fc.record({ kind: fc.constant("resolve"), stdout: fc.oneof(fc.constant(""), anyCode) }),
  fc.record({
    kind: fc.constant("reject"),
    err: fc.oneof(
      fc.record({
        type: fc.constant("error"),
        errorType: fc.constantFrom("SyntaxError", "NameError", "TypeError"),
        message: fc.string({ maxLength: 40 }),
        lineNumber: fc.option(fc.integer({ min: 1, max: 50 }), { nil: null }),
      }),
      fc.constantFrom(
        { type: "timeout" },
        { type: "output-overflow" },
        { type: "not-ready" },
        { type: "superseded" }
      )
    ),
  })
);

test("Property 4: every run passes the exact Code_Box text to run exactly once", async () => {
  const step = fc.record({ code: anyCode, via, trigger });
  await fc.assert(
    fc.asyncProperty(fc.array(step, { minLength: 1, maxLength: 6 }), async (steps) => {
      const ui = setup();
      for (const s of steps) {
        placeCode(ui, s.code, s.via);
        assert.ok(Object.is(ui.codeBox.value, s.code));
        const before = ui.runner.calls.length;
        triggerRun(ui, s.trigger);
        assert.equal(ui.runner.calls.length, before + 1);
        assert.ok(Object.is(ui.runner.calls[before].code, s.code));
        assert.equal(ui.output.textContent, "");
        await flush();
        // Nothing else reaches run() while the run is pending.
        assert.equal(ui.runner.calls.length, before + 1);
      }
      ui.pad.dispose();
    }),
    { numRuns: 200 }
  );
});

test("Property 4: a Run_Result after dispose, a newer run, or setCode leaves the Output_Area unchanged", async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.record({
        staleBy: fc.constantFrom("dispose", "newerRun", "setCode"),
        firstCode: anyCode,
        laterCode: anyCode,
        via,
        trigger,
        priorOutcome: fc.option(outcome, { nil: null }),
        newerOutcome: fc.option(outcome, { nil: null }),
        staleOutcome: outcome,
      }),
      async (c) => {
        const ui = setup();
        // Optionally leave some text in the Output_Area from an earlier run.
        if (c.priorOutcome) {
          placeCode(ui, c.firstCode, c.via);
          triggerRun(ui, c.trigger);
          settle(ui.runner.calls[0], c.priorOutcome);
          await flush();
        }
        placeCode(ui, c.firstCode, c.via);
        triggerRun(ui, c.trigger);
        const staleCall = ui.runner.calls[ui.runner.calls.length - 1];
        assert.ok(Object.is(staleCall.code, c.firstCode));

        if (c.staleBy === "dispose") {
          ui.pad.dispose();
        } else if (c.staleBy === "setCode") {
          ui.pad.setCode(c.laterCode);
        } else {
          placeCode(ui, c.laterCode, c.via);
          triggerRun(ui, c.trigger);
          const newer = ui.runner.calls[ui.runner.calls.length - 1];
          assert.notEqual(newer, staleCall);
          // Optionally let the newer run finish first, so its text is on screen.
          if (c.newerOutcome) {
            const before = ui.output.textContent;
            settle(newer, c.newerOutcome);
            await flush();
            assert.equal(ui.output.textContent, expectedOutput(c.newerOutcome, before));
          }
        }

        const snapshot = ui.output.textContent;
        settle(staleCall, c.staleOutcome);
        await flush();
        assert.equal(ui.output.textContent, snapshot);
        ui.pad.dispose();
      }
    ),
    { numRuns: 200 }
  );
});

test("Property 4: over any command sequence, runs forward exact code and only the current result shows", async () => {
  const command = fc.oneof(
    fc.record({ kind: fc.constant("place"), code: anyCode, via }),
    fc.record({ kind: fc.constant("run"), trigger }),
    fc.record({ kind: fc.constant("settle"), pick: fc.nat(), outcome })
  );
  await fc.assert(
    fc.asyncProperty(
      fc.array(command, { maxLength: 20 }),
      fc.boolean(),
      fc.array(fc.tuple(fc.nat(), outcome), { maxLength: 25 }),
      async (commands, disposeAtEnd, finalSettles) => {
        const ui = setup();
        let code = "";
        let pending = []; // { call, stale }
        let disposed = false;

        const markAllStale = () => pending.forEach((p) => (p.stale = true));

        const settleOne = async (pick, out) => {
          if (pending.length === 0) return;
          const [entry] = pending.splice(pick % pending.length, 1);
          const before = ui.output.textContent;
          settle(entry.call, out);
          await flush();
          const want = entry.stale || disposed ? before : expectedOutput(out, before);
          assert.equal(ui.output.textContent, want);
        };

        for (const cmd of commands) {
          if (cmd.kind === "place") {
            placeCode(ui, cmd.code, cmd.via);
            if (cmd.via === "setCode") markAllStale();
            code = cmd.code;
            assert.ok(Object.is(ui.codeBox.value, code));
          } else if (cmd.kind === "run") {
            const before = ui.runner.calls.length;
            triggerRun(ui, cmd.trigger);
            assert.equal(ui.runner.calls.length, before + 1);
            const call = ui.runner.calls[before];
            assert.ok(Object.is(call.code, code));
            assert.equal(ui.output.textContent, "");
            markAllStale();
            pending.push({ call, stale: false });
          } else {
            await settleOne(cmd.pick, cmd.outcome);
          }
        }

        if (disposeAtEnd) {
          ui.pad.dispose();
          disposed = true;
          markAllStale();
        }
        for (const [pick, out] of finalSettles) await settleOne(pick, out);
        if (!disposed) ui.pad.dispose();
      }
    ),
    { numRuns: 200 }
  );
});
